import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { SqliteBridgeService } from './sqlite-bridge.service';
import { financialDecimal } from '../financial/exact-financial-decimal';

export interface AdminFinancialQueueInput {
  limit?: number;
  cursor?: string;
  status?: string;
  asset?: string;
  network?: string;
  search?: string;
  reference?: string;
}
type Kind = 'deposit' | 'withdrawal';

// Both observed deposits and manual claims share the operator queue. Never
// return a private proof storage key; the existing guarded proof route owns it.
const DEPOSIT = `SELECT d.id,d.userId,d.asset,d.network,d.address,d.txHash,d.amount,d.confirmations,d.requiredConfirmations,d.state,d.createdAt,coalesce(d.observedAt,d.createdAt) AS observedAt,d.creditedAt,0 AS manualClaim,0 AS hasProof,0 AS sourceKind FROM "Gate2Deposit" d
UNION ALL
SELECT c.id,c.userId,c.asset,c.network,c.destinationAddressSnapshot,c.txHash,c.claimedAmount,0,0,c.state,c.submittedAt,c.submittedAt,CASE WHEN c.state='CREDITED' THEN c.reviewedAt END,1,CASE WHEN length(c.proofObjectKey)>0 THEN 1 ELSE 0 END,1 FROM "DepositClaim" c`;
const WITHDRAWAL = `SELECT w.id,w.userId,w.asset,w.network,w.address,w.txHash,w.amount,w.fee,w.reservedAmount,w.state,w.createdAt,w.reviewReason,w.providerState,0 AS sourceKind,
EXISTS(SELECT 1 FROM "LedgerPosting" p WHERE p.referenceId=w.id AND p.referenceType='GATE2_WITHDRAWAL_APPROVAL' AND p.kind='SETTLEMENT') AS approvalPostingExists FROM "Gate2Withdrawal" w`;
const statusSql = {
  deposit: `CASE state WHEN 'OBSERVED' THEN 'detected' WHEN 'PENDING_REVIEW' THEN 'detected' WHEN 'CONFIRMING' THEN 'confirming' WHEN 'APPROVED' THEN 'confirmed' WHEN 'CREDITED' THEN 'credited' WHEN 'REJECTED' THEN 'failed' WHEN 'FAILED' THEN 'failed' WHEN 'UNAVAILABLE' THEN 'unavailable' ELSE 'unknown' END`,
  withdrawal: `CASE state WHEN 'PENDING_REVIEW' THEN 'pending_review' WHEN 'ADDITIONAL_REVIEW' THEN 'pending_review' WHEN 'APPROVED' THEN 'approved' WHEN 'SETTLED' THEN 'approved' WHEN 'FAILED' THEN 'approved' WHEN 'REJECTED' THEN 'rejected' ELSE 'unknown' END`,
};
const statuses = { deposit: ['detected','confirming','confirmed','credited','failed','unavailable'], withdrawal: ['pending_review','approved','rejected'] };

function wireDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const input = typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(value) ? value.replace(' ', 'T') + 'Z' : value;
  if (typeof input !== 'string' && typeof input !== 'number') throw new ServiceUnavailableException('Queue timestamp unavailable');
  const date = new Date(input);
  if (!Number.isFinite(date.getTime())) throw new ServiceUnavailableException('Queue timestamp unavailable');
  return date.toISOString();
}

export async function readAdminFinancialQueue(bridge: SqliteBridgeService, kind: Kind, input: AdminFinancialQueueInput) {
  const limit = input.limit ?? 10;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new BadRequestException('Invalid queue limit');
  const stamp = kind === 'deposit' ? 'observedAt' : 'createdAt';
  const date = `COALESCE(CASE WHEN typeof(${stamp}) IN ('integer','real') THEN julianday(${stamp}/1000.0,'unixepoch') ELSE julianday(${stamp}) END,0)`;
  const base = `SELECT b.*,(SELECT u."userCode" FROM "User" u WHERE u."id"=b.userId AND u."userCode" BETWEEN 100000 AND 999999) AS userCode,${statusSql[kind]} AS status,${date} AS sortTime FROM (${kind === 'deposit' ? DEPOSIT : WITHDRAWAL}) b`;
  const where = ['1=1'];
  const args: Array<string|number|null> = [];
  const status = input.status?.trim();
  if (status && status !== 'all') {
    if (status === 'pending') where.push(kind === 'deposit' ? "status IN ('detected','confirming','confirmed','unavailable')" : "status='pending_review'");
    else {
      if (!statuses[kind].includes(status)) throw new BadRequestException('Invalid queue state');
      where.push('status=?'); args.push(status);
    }
  }
  for (const k of ['asset','network'] as const) {
    if (input[k]?.trim()) { where.push(`${k}=? COLLATE NOCASE`); args.push(input[k]!.trim()); }
  }
  if (input.search?.trim()) {
    where.push(`instr(lower(id||' '||userId||' '||coalesce((SELECT CAST(u."userCode" AS TEXT) FROM "User" u WHERE u."id"=q.userId),'')||' '||asset||' '||network||' '||coalesce(txHash,'')${kind === 'withdrawal' ? "||' '||address" : ""}),lower(?))>0`);
    args.push(input.search.trim());
  }
  if (input.reference?.trim()) { where.push('id=?'); args.push(input.reference.trim()); }
  const filter = where.join(' AND ');
  const signature = createHash('sha256').update(JSON.stringify([kind,filter,args])).digest('hex');
  let cursorSql = '';
  const cursorArgs: Array<string|number|null> = [];
  if (input.cursor) {
    let c: unknown;
    try { c = JSON.parse(Buffer.from(input.cursor,'base64url').toString('utf8')); }
    catch { throw new BadRequestException('Invalid queue cursor'); }
    if (!Array.isArray(c) || c.length !== 4 || typeof c[0] !== 'number' || !Number.isFinite(c[0]) ||
        ![0,1].includes(c[1]) || typeof c[2] !== 'string' || !c[2] || c[2].length > 128 || c[3] !== signature)
      throw new BadRequestException('Invalid queue cursor');
    cursorSql = ' AND (sortTime<? OR (sortTime=? AND (sourceKind>? OR (sourceKind=? AND id>?))))';
    cursorArgs.push(c[0],c[0],c[1],c[1],c[2]);
  }
  const fields = kind === 'deposit'
    ? ['id','userId','userCode','asset','network','address','txHash','amount','confirmations','requiredConfirmations','state','createdAt','observedAt','creditedAt','manualClaim','hasProof','sourceKind','sortTime']
    : ['id','userId','userCode','asset','network','address','txHash','amount','fee','reservedAmount','state','createdAt','reviewReason','providerState','approvalPostingExists','sourceKind','sortTime'];
  const jsonFields = fields.map(x => `'${x}',p.${x}`).join(',');
  // One SQLite statement establishes page, filtered size, global counts and
  // facets on the same read snapshot. Only page-sized rows cross the bridge.
  const sql = `SELECT (SELECT json_group_array(json_object(${jsonFields})) FROM (SELECT * FROM (${base}) q WHERE ${filter}${cursorSql} ORDER BY sortTime DESC,sourceKind ASC,id ASC LIMIT ?) p) AS rows,
    (SELECT json_group_array(json_object('status',s.status,'count',s.n)) FROM (SELECT status,COUNT(*) n FROM (${base}) GROUP BY status) s) AS counts,
    (SELECT COUNT(*) FROM (${base}) q WHERE ${filter}) AS filteredCount,
    (SELECT json_group_array(asset) FROM(SELECT DISTINCT asset FROM (${base}) ORDER BY asset)) AS assets,
    (SELECT json_group_array(network) FROM(SELECT DISTINCT network FROM (${base}) ORDER BY network)) AS networks`;
  const result = await bridge.select<{rows:string;counts:string;filteredCount:number;assets:string;networks:string}>(sql,[...args,...cursorArgs,limit+1,...args]);
  const r = result.results[0];
  if (!r) throw new ServiceUnavailableException('Queue read unavailable');
  const all = JSON.parse(r.rows) as Record<string,unknown>[];
  const counts: Record<string,number> = Object.fromEntries(statuses[kind].map(s => [s,0]));
  for (const x of JSON.parse(r.counts) as {status:string;count:number}[]) {
    if (!Object.prototype.hasOwnProperty.call(counts,x.status) || !Number.isSafeInteger(x.count) || x.count < 0)
      throw new ServiceUnavailableException('Queue state unavailable');
    counts[x.status] = x.count;
  }
  const total = Object.values(counts).reduce((a,b) => a+b,0);
  const pending = kind === 'deposit' ? counts.detected+counts.confirming+counts.confirmed+counts.unavailable : counts.pending_review;
  const rows = all.slice(0,limit);
  const last = rows.at(-1);
  const nextCursor = all.length > limit && last ? Buffer.from(JSON.stringify([last.sortTime,last.sourceKind,last.id,signature])).toString('base64url') : null;
  return {
    rows: rows.map(({sortTime,sourceKind,...row}) => ({
      ...row, amount: financialDecimal(String(row.amount)).toFixed(),
      ...(kind === 'deposit' ? {manualClaim:row.manualClaim===1,hasProof:row.hasProof===1,observedAt:wireDate(row.observedAt),creditedAt:wireDate(row.creditedAt)} : {approvalPostingExists:row.approvalPostingExists===1,fee:financialDecimal(String(row.fee)).toFixed(),reservedAmount:financialDecimal(String(row.reservedAmount)).toFixed()}),
      createdAt:wireDate(row.createdAt),
    })),
    counts,total,pending,filteredCount:Number(r.filteredCount),nextCursor,
    assets:JSON.parse(r.assets) as string[],networks:JSON.parse(r.networks) as string[],
  };
}
