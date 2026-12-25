import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../../',import.meta.url));
const backend=createRequire(root+'backend/package.json');
backend('ts-node').register({project:root+'backend/tsconfig.json',transpileOnly:true});
const {ConfigService}=backend('@nestjs/config');
const {LocalAsyncRuntimeService}=backend(root+'backend/src/jobs/local-async-runtime.service.ts');
let delivered=[];
const runtime=new LocalAsyncRuntimeService(new ConfigService(),{},{},{},{sendSystemNotification:async d=>{delivered.push(d);}});
const sentinels={
  internalActor:'qa-unused-admin-audit-actor',staffReason:'qa-unused-operator-note',walletAddress:'qa-unused-transfer-destination',
  txHash:'qa-unused-chain-transaction',ledgerPostingId:'qa-unused-ledger-posting',rawToken:'qa-unused-session-token',
  providerTrace:'qa-unused-feed-private-trace',kycDocument:'qa-unused-private-evidence',counterparty:'qa-unused-counterparty',
};
const event=(type,payload={},aggregateType,aggregateId='qa-owned-receipt')=>({type,aggregateType,aggregateId,version:1,
  idempotencyKey:'qa-synthetic-outbox-id',payload:{userId:'qa-owned-user',...payload,...sentinels}});
const transfer=(payload)=>({...event('TRANSFER_COMPLETED',payload,'INTERNAL_TRANSFER'),payload});
const amount={amount:'1.125',asset:'USDT'};
const rows=[
  [transfer({userId:'qa-owned-user',...amount,sourceScope:'MAIN',destinationScope:'SPOT',...sentinels}),
    ['qa-owned-user'],'Wallet transfer completed','1.125 USDT transferred from Funding to Spot.','INTERNAL_TRANSFER'],
  [transfer({fromUserId:'qa-sender',toUserId:'qa-recipient',...amount,...sentinels}),
    ['qa-sender','qa-recipient'],['Transfer sent','Transfer received'],
    ['1.125 USDT sent to another NEXI user.','1.125 USDT received from another NEXI user.'],'INTERNAL_TRANSFER'],
  [event('DEPOSIT_CREDITED',amount),['qa-owned-user'],'Deposit confirmed','1.125 USDT credited to Funding.'],
  [event('DEPOSIT_CLAIM_SUBMITTED',{claimedAmount:'1.125',asset:'USDT',network:'ERC20'},'DepositClaim'),
    ['qa-owned-user'],'Deposit claim submitted','1.125 USDT deposit claim submitted for review on ERC20.'],
  [event('DEPOSIT_CLAIM_APPROVED',amount,'DepositClaim'),['qa-owned-user'],'Deposit claim approved','Your deposit claim was approved for processing.'],
  [event('DEPOSIT_CLAIM_CREDITED',amount,'DepositClaim'),['qa-owned-user'],'Deposit claim credited','1.125 USDT credited to Funding.','DepositClaim'],
  [event('WITHDRAWAL_RESERVED',{...amount,network:'ERC20'},'WITHDRAWAL'),['qa-owned-user'],'Withdrawal requested',
    '1.125 USDT withdrawal requested on ERC20.','WITHDRAWAL'],
  [event('WITHDRAWAL_APPROVED',{...amount,fee:'0.1'},'WITHDRAWAL'),['qa-owned-user'],'Withdrawal approved',
    '1.125 USDT plus the 0.1 USDT fee was deducted from Funding. No external blockchain payment is sent by NEXI.'],
  [event('WITHDRAWAL_APPROVED',{...amount,fee:null},'WITHDRAWAL'),['qa-owned-user'],'Withdrawal approved',
    'Withdrawal approval was recorded. Review Wallet Activity for the available accounting details. NEXI does not send external blockchain payments.'],
  [event('WITHDRAWAL_REJECTED',amount,'WITHDRAWAL'),['qa-owned-user'],'Withdrawal rejected','Your USDT withdrawal was rejected and reserved funds released.'],
  [event('SPOT_ORDER_RESERVED',{...amount,pair:'BTCUSDT',side:'BUY'},'SPOT_ORDER'),['qa-owned-user'],'Spot order accepted','BUY BTCUSDT: 1.125 order quantity reserved.','SPOT_ORDER'],
  [event('SPOT_TRADE_EXECUTED',{...amount,pair:'BTCUSDT',price:'41000',buyerUserId:'qa-buyer',sellerUserId:'qa-seller'},'SPOT_TRADE'),
    ['qa-buyer','qa-seller'],'Spot trade executed','1.125 units of BTCUSDT traded at 41000.','SPOT_TRADE'],
  [event('SPOT_ORDER_CANCELLED',{orderId:'91af0ca0-e131-4f37-9c5c-6f93e430885d'},'SPOT_ORDER'),['qa-owned-user'],'Spot order cancelled',
    'Order 91af0ca0-e131-4f37-9c5c-6f93e430885d was cancelled.'],
  [event('BINARY_POSITION_OPENED',{side:'UP',pair:'BTCUSDT',stake:'1.125'},'BINARY_POSITION'),['qa-owned-user'],'Options position opened',
    'UP on BTCUSDT: 1.125 USDT stake reserved.','BINARY_POSITION'],
  [event('BINARY_POSITION_SETTLED',{state:'WIN',stake:'1.125',asset:'USDT',payout:'1.5'},'BINARY_POSITION'),['qa-owned-user'],'Options position settled',
    'WIN: 1.125 USDT stake, 1.5 USDT payout.','BINARY_POSITION'],
  [event('BINARY_SETTLEMENT_DELAYED',amount,'BINARY_POSITION'),['qa-owned-user'],'Options settlement delay recorded',
    'Verified settlement data was unavailable when this delay was recorded. Check Options History for the latest status.'],
  [event('KYC_DECISION',{decision:'APPROVED'}),['qa-owned-user'],'Identity verification approved','Your identity verification was approved.'],
];
const outputs=[];
for(const [entry,users,title,body,referenceType] of rows){
  delivered=[];
  await runtime.notifyCustomerEvent(entry);
  assert.deepEqual(delivered.map(d=>d.userId),users);
  for(const [i,d] of delivered.entries()){
    assert.equal(d.title,typeof title==='string'?title:title[i]);
    assert.equal(d.body,typeof body==='string'?body:body[i]);
    assert.deepEqual(d.metadata,referenceType?{activityReferenceId:'qa-owned-receipt',sourceRecordType:referenceType}:undefined);
    const customerPart=JSON.stringify([d.title,d.body,d.metadata]);
    assert(Object.values(sentinels).every(v=>!customerPart.includes(v)));
    assert(users.every(u=>!customerPart.includes(u)));
  }
  outputs.push({event:entry.type,receipts:delivered.length,titles:delivered.map(d=>d.title),bodies:delivered.map(d=>d.body),reference:referenceType??null,
    fullInternalOrderIdInCopy:entry.type==='SPOT_ORDER_CANCELLED'});
}
for(const probe of [event('SPOT_ORDER_RESERVED',{...amount,pair:'BTCUSDT',side:'BUY'},'DEPOSIT'),
  event('SPOT_ORDER_RESERVED',{...amount,pair:'BTCUSDT',side:'BUY'},'SPOT_ORDER','qa/invalid?receipt')]){
  delivered=[];
  await runtime.notifyCustomerEvent(probe);
  assert.equal(delivered[0]?.metadata,undefined);
}
console.log(JSON.stringify({status:'SOURCE_TEMPLATE_ONLY_NO_WORKER_OR_REAL_NOTICE',rows:outputs,extraPayloadCanariesSuppressed:true,wrongOrMalformedReferencesOmitted:true}));
