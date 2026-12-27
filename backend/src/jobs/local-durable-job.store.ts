import { createHash, randomUUID } from 'node:crypto';
import { LocalSqliteBridgeService } from '../sqlite/local-sqlite-bridge.service';
import type { SqliteBridgeParameter } from '../sqlite/sqlite-bridge.service';

export type LocalDurableJob = {
  id: string; queue: string; logicalKey: string; envelope: string; contentHash: string;
  state: 'PENDING' | 'COMPLETED' | 'FAILED'; attempts: number; generation: number; generationAttempts: number;
  availableAt: number; leaseToken: string | null; leaseUntil: number | null;
  lastError: string | null; createdAt: number; updatedAt: number; completedAt: number | null;
};
type FailedDurableJob = Pick<LocalDurableJob, 'id'|'queue'|'logicalKey'|'state'|'generation'|'attempts'|'generationAttempts'|'availableAt'|'leaseUntil'|'lastError'|'updatedAt'>;
export type DurableJobReplayReceipt = {
  id:string; queue:string; previousGeneration:number; generation:number;
  attempts:number; generationAttempts:number; replayedAt:number; auditId:string; replayed:boolean;
};
type StoredReplayReceipt = Omit<DurableJobReplayReceipt,'replayed'> & {adminId:string; reason:string};
type DurableJobReplayHistory = {generation:number;attempts:number;generationAttempts:number;lastError:string|null;replayedAt:number};
const QUEUES = new Set(['domain-events', 'notifications', 'integration-jobs']);
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const integer = (value: number, min = 0, max = Number.MAX_SAFE_INTEGER) => {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error('Invalid bounded journal integer');
};

/** VPS-only durable dispatch journal, sharing the financial bridge connection.
 * Apply the additive local schema before activation. Valkey is only transport.
 * Each claim MUST use a fresh random token. Effects remain domain-idempotent:
 * a lease fences journal acknowledgments, not an external provider operation.
 */
export class LocalDurableJobStore {
  constructor(private readonly bridge: LocalSqliteBridgeService) {}

  async record(queue: string, key: string, envelope: unknown, now: number): Promise<{id: string; replayed: boolean}> {
    integer(now);
    if (!QUEUES.has(queue) || typeof key !== 'string' || !key.length || key.length > 512) throw new Error('Invalid queue identity');
    const body = JSON.stringify(envelope, (_key, value) => value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value);
    if (!body || Buffer.byteLength(body) > 1_048_576) throw new Error('Invalid bounded journal content');
    const id = hash(JSON.stringify([queue, key])); const contentHash = hash(body);
    const result = await this.bridge.batch([
      {sql: 'INSERT INTO LocalDurableJob (id,queue,logicalKey,envelope,contentHash,availableAt,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(queue,logicalKey) DO NOTHING', params:[id,queue,key,body,contentHash,now,now,now]},
      {sql:'SELECT * FROM LocalDurableJob WHERE queue = ? AND logicalKey = ?', params:[queue,key]},
    ]);
    const row = result.results[1].results?.[0] as LocalDurableJob;
    if (!row || row.contentHash !== contentHash) throw new Error('Conflicting durable job content');
    return {id:row.id, replayed:result.results[0].meta?.changes === 0};
  }

  async pending(now: number, limit = 10, after?: Pick<LocalDurableJob, 'availableAt'|'id'>): Promise<LocalDurableJob[]> {
    integer(now); integer(limit, 1, 1000);
    if (after) integer(after.availableAt);
    return (await this.bridge.select<LocalDurableJob>(
      "SELECT * FROM LocalDurableJob WHERE state = 'PENDING' AND availableAt <= ? AND (leaseUntil IS NULL OR leaseUntil <= ?) AND (? IS NULL OR availableAt > ? OR (availableAt = ? AND id > ?)) ORDER BY availableAt,id LIMIT ?",
      [now,now,after?.availableAt ?? null,after?.availableAt ?? null,after?.availableAt ?? null,after?.id ?? null,limit])).results;
  }

  private async update(sql: string, params: SqliteBridgeParameter[]): Promise<LocalDurableJob | null> {
    const result = await this.bridge.batch([{sql,params}]);
    return (result.results[0].results?.[0] as LocalDurableJob) ?? null;
  }

  async claim(id: string, generation: number, generationAttempts: number, token: string, now: number, leaseMs: number): Promise<LocalDurableJob | null> {
    integer(generation); integer(generationAttempts);
    integer(now); integer(leaseMs, 1, 3_600_000); integer(now + leaseMs);
    if (typeof token !== 'string' || !token.length || token.length > 128) throw new Error('Fresh lease token required');
    return this.update("UPDATE LocalDurableJob SET leaseToken = ?, leaseUntil = ?, attempts = attempts + 1, generationAttempts = generationAttempts + 1, updatedAt = ? WHERE id = ? AND generation = ? AND generationAttempts = ? AND state = 'PENDING' AND availableAt <= ? AND (leaseUntil IS NULL OR leaseUntil <= ?) RETURNING *", [token,now+leaseMs,now,id,generation,generationAttempts,now,now]);
  }

  async complete(id: string, token: string, now: number): Promise<boolean> {
    integer(now);
    return !!await this.update("UPDATE LocalDurableJob SET state = 'COMPLETED', completedAt = ?, updatedAt = ?, leaseToken = NULL, leaseUntil = NULL WHERE id = ? AND state = 'PENDING' AND leaseToken = ? AND leaseUntil > ? RETURNING *", [now,now,id,token,now]);
  }

  async retry(id: string, token: string, now: number, nextAt: number, errorCode: string, maxAttempts = 6): Promise<boolean> {
    integer(now); integer(nextAt,now); integer(maxAttempts,1,100);
    if (!/^[A-Z0-9_]{1,160}$/.test(errorCode)) throw new Error('Bounded non-sensitive error code required');
    return !!await this.update("UPDATE LocalDurableJob SET state = CASE WHEN generationAttempts >= ? THEN 'FAILED' ELSE 'PENDING' END, availableAt = ?, updatedAt = ?, lastError = ?, leaseToken = NULL, leaseUntil = NULL WHERE id = ? AND state = 'PENDING' AND leaseToken = ? AND leaseUntil > ? RETURNING *", [maxAttempts,nextAt,now,errorCode,id,token,now]);
  }

  async failed(limit = 100, after?: Pick<LocalDurableJob, 'updatedAt' | 'id'>): Promise<FailedDurableJob[]> {
    integer(limit, 1, 500);
    if (after) {
      integer(after.updatedAt);
      if (!/^[a-f0-9]{64}$/.test(after.id)) throw new Error('Invalid failed-job cursor');
    }
    const cursorClause = after ? " AND (updatedAt > ? OR (updatedAt = ? AND id > ?))" : "";
    const params = after ? [after.updatedAt, after.updatedAt, after.id, limit] : [limit];
    return (await this.bridge.select<FailedDurableJob>(
      "SELECT id,queue,logicalKey,state,generation,attempts,generationAttempts,availableAt,leaseUntil,lastError,updatedAt FROM LocalDurableJob WHERE state = 'FAILED'" +
        cursorClause + " ORDER BY updatedAt,id LIMIT ?", params)).results;
  }

  /** Original generation is the operation identity; audit and journal transition commit together. */
  async replayFailed(id: string, expectedGeneration: number, now: number, operator: {adminId:string;reason:string}): Promise<DurableJobReplayReceipt | null> {
    integer(now); integer(expectedGeneration,0,Number.MAX_SAFE_INTEGER-1);
    const reason = operator.reason.trim();
    if (!/^[a-f0-9]{64}$/.test(id) || !operator.adminId || reason.length < 3 || reason.length > 500)
      throw new Error('Invalid durable replay identity');
    const auditId = randomUUID();
    const details = JSON.stringify({previousGeneration:expectedGeneration,generation:expectedGeneration+1,reason});
    // First history row is the generation fence. A stale or duplicate command
    // performs no subsequent writes. The bridge uses BEGIN IMMEDIATE.
    const result = await this.bridge.batchGuardedByFirstRow([
      {sql:"INSERT INTO LocalDurableJobReplayHistory (journalId,generation,attempts,generationAttempts,lastError,replayedAt) SELECT id,generation,attempts,generationAttempts,lastError,? FROM LocalDurableJob WHERE id = ? AND state = 'FAILED' AND generation = ? AND leaseToken IS NULL AND leaseUntil IS NULL ON CONFLICT(journalId,generation) DO NOTHING RETURNING journalId,generation",params:[now,id,expectedGeneration]},
      {sql:"UPDATE LocalDurableJob SET state = 'PENDING',generation = generation + 1,generationAttempts = 0,availableAt = ?,leaseToken = NULL,leaseUntil = NULL,completedAt = NULL,updatedAt = ? WHERE id = ? AND state = 'FAILED' AND generation = ? AND leaseToken IS NULL AND leaseUntil IS NULL RETURNING id",params:[now,now,id,expectedGeneration]},
      // A successful UPDATE is required to insert the audit. If a database
      // trigger or inconsistent state suppressed it, the NOT NULL audit adminId
      // fails inside the transaction rather than certifying a partial replay.
      {sql:"INSERT INTO AdminAuditLog (id,adminId,action,target,details,createdAt) VALUES (?,CASE WHEN EXISTS (SELECT 1 FROM LocalDurableJob WHERE id = ? AND generation = ? AND state = 'PENDING' AND generationAttempts = 0) THEN ? ELSE NULL END,'LOCAL_DURABLE_JOB_REPLAYED',?,?,CURRENT_TIMESTAMP)",params:[auditId,id,expectedGeneration+1,operator.adminId,id,details]},
    ]);
    const recorded = (result.results[0].results?.length ?? 0) === 1;
    const rows = (await this.bridge.select<StoredReplayReceipt>(
      "SELECT h.journalId AS id,j.queue,h.generation AS previousGeneration,h.generation+1 AS generation,h.attempts,0 AS generationAttempts,h.replayedAt,a.id AS auditId,a.adminId,json_extract(a.details,'$.reason') AS reason FROM LocalDurableJobReplayHistory h JOIN LocalDurableJob j ON j.id=h.journalId JOIN AdminAuditLog a ON a.target=h.journalId AND a.action='LOCAL_DURABLE_JOB_REPLAYED' AND json_extract(a.details,'$.previousGeneration')=h.generation AND json_extract(a.details,'$.generation')=h.generation+1 WHERE h.journalId=? AND h.generation=? LIMIT 2",[id,expectedGeneration])).results;
    const row = rows[0];
    if (rows.length !== 1 || row.adminId !== operator.adminId || row.reason !== reason) {
      if (recorded) throw new Error('Durable replay receipt could not be confirmed');
      return null;
    }
    const {adminId: _adminId,reason: _reason,...receipt} = row;
    return {...receipt,replayed:!recorded};
  }

  async replayHistory(id: string): Promise<DurableJobReplayHistory[]> {
    return (await this.bridge.select<DurableJobReplayHistory>(
      "SELECT generation,attempts,generationAttempts,lastError,replayedAt FROM LocalDurableJobReplayHistory WHERE journalId = ? ORDER BY generation",[id])).results;
  }
}
