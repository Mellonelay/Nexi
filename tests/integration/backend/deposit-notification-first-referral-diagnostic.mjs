import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {readdirSync,readFileSync,statSync} from 'node:fs';
import {join} from 'node:path';
const root=fileURLToPath(new URL('../../../',import.meta.url));
const backend=createRequire(join(root,'backend/package.json'));
backend('ts-node').register({project:join(root,'backend/tsconfig.json'),transpileOnly:true});
const Database=backend('better-sqlite3');
const {ReferralVipService}=backend(join(root,'backend/src/referral-vip/referral-vip.service.ts'));
const {LocalAsyncRuntimeService}=backend(join(root,'backend/src/jobs/local-async-runtime.service.ts'));
const {ConfigService}=backend('@nestjs/config');
const d=new Database(':memory:');
const history=[];
let noticeCalls=0,financialCalls=0,statement;
try{
  d.pragma('foreign_keys=OFF');
  const directory=join(root,'backend/prisma/migrations-d1');
  for(const f of readdirSync(directory).filter(n=>/^\d{4}_/.test(n)).sort()) {
    const p=join(directory,f);
    d.exec(readFileSync(statSync(p).isDirectory()?join(p,'migration.sql'):p,'utf8'));
  }
  const synthetic={userId:'diagnostic-only-customer',asset:'USDT',amount:'1.25',creditPostingId:'diagnostic-only-credit-projection',creditedAt:'2026-12-22T00:00:00.000Z'};
  const deposit='diagnostic-only-claim-projection';
  // Only the immutable existing source projection is simulated. No real claim,
  // user, referral qualification, ledger posting or notification rows are seeded.
  const bridge={
    isEnabled:()=>true,
    select:async(sql,params=[])=>{
      if(sql.includes('AS "creditedAt"')&&sql.includes('WHERE d."id"=?')) {
        assert.deepEqual(params,[deposit]);history.push('credited-projection');
        return {results:[synthetic]};
      }
      if(sql.includes('UNION ALL SELECT')&&sql.includes('FROM "DepositInvalidationRecovery"')) {
        assert.deepEqual(params,[synthetic.userId,synthetic.userId]);history.push('first-credited-projection');
        return {results:[{sourceType:'DEPOSIT_CLAIM',sourceId:deposit,asset:synthetic.asset,amount:synthetic.amount,creditedAt:synthetic.creditedAt}]};
      }
      if(sql.includes('FROM "Affiliate"')){
        assert.deepEqual(params,[synthetic.userId]);history.push('no-referrer-projection');
        return {results:[{referredBy:null}]};
      }
      history.push(sql.includes('SystemConfig')?'canonical-policy-read':'canonical-migration-select');
      return {results:d.prepare(sql).all(...params)};
    },
    batch:async statements=>{
      assert.equal(statements.length,1);
      const [s]=statements;
      assert(s.sql.startsWith('INSERT OR IGNORE INTO "ReferralFirstDepositDecision"'),
        'Unexpected non-diagnostic mutation; no other write permitted');
      history.push('first-deposit-decision-insert');
      statement={placeholders:(s.sql.match(/\?/g)||[]).length,parameters:s.params.length};
      // Exact unmodified statement from shipped service reaches the actual
      // native driver. Transaction is in-memory only.
      d.prepare(s.sql).run(...s.params);
      throw Error('Expected original parameter failure before a decision can be stored');
    }
  };
  const financial={convertExactAmount(){financialCalls++;throw Error('Unexpected conversion');},
    postReferralReward(){financialCalls++;throw Error('Unexpected economic command');}};
  const referral=new ReferralVipService(bridge,financial);
  const sink={async sendSystemNotification(){noticeCalls++;}};
  const runtime=new LocalAsyncRuntimeService(new ConfigService(),bridge,{}, {},sink,referral);
  assert.equal(await referral.getVipPolicy(),null,'Default fixture migration must not configure VIP base asset');
  assert.equal(await referral.getReferralRewardPolicy(),null,'Default fixture migration must not configure referral payouts');
  history.length=0;
  const exactEvent={type:'DEPOSIT_CLAIM_CREDITED',version:1,aggregateType:'DepositClaim',aggregateId:deposit,idempotencyKey:'diagnostic-only-event',
    payload:{depositId:deposit,userId:synthetic.userId,asset:synthetic.asset,amount:synthetic.amount,postingId:synthetic.creditPostingId}};
  let failure;
  try{await runtime.notifyCustomerEvent(exactEvent);}catch(err){failure={name:err.name,message:err.message};}
  assert(failure&&/parameter|bind/i.test(failure.message));
  assert.deepEqual(statement,{placeholders:12,parameters:11});
  assert.equal(noticeCalls,0);
  assert.equal(financialCalls,0);
  assert.equal(d.prepare('SELECT count(*) AS n FROM ReferralFirstDepositDecision').get().n,0);
  console.log(JSON.stringify({status:'EXACT_DEPOSIT_HANDLER_BINDING_FAILURE_REPRODUCED',scope:'checked-in services and actual in-memory SQLite driver; credited/no-referrer projection stubbed; no economic command or real notice',error:failure,statement,history,noticeSinkCalls:noticeCalls,financialCalls,decisionRows:0}));
}finally{d.close();}
