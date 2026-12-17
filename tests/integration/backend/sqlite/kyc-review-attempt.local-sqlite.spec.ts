import { ConfigService } from '@nestjs/config';
import Database from 'better-sqlite3';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteFinancialCommandGateway } from '../../../../backend/src/sqlite/sqlite-financial-command.gateway';
import { SqliteBridgeService } from '../../../../backend/src/sqlite/sqlite-bridge.service';
import { LocalSqliteBridgeService } from '../../../../backend/src/sqlite/local-sqlite-bridge.service';

describe('KYC review attempt lifecycle on SQLite', () => {
  let dir: string;
  let filename: string;
  let bridge: LocalSqliteBridgeService;
  let gateway: SqliteFinancialCommandGateway;
  const old = process.env.D1_RUNTIME_ENABLED;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'nexi-kyc-attempt-'));
    filename = join(dir, 'fixture.sqlite');
    const db = new Database(filename);
    db.exec(readFileSync(new URL('../../../../backend/prisma/migrations-d1/0001_initial.sql', import.meta.url), 'utf8'));
    db.exec(readFileSync(new URL('../../../../backend/prisma/migrations-d1/0024_kyc_review_attempt_history.sql', import.meta.url), 'utf8'));
    db.prepare('INSERT INTO "User" ("id","userCode","displayName","updatedAt") VALUES (?,?,?,CURRENT_TIMESTAMP)').run('owner-1', 1, 'Owner');
    db.prepare(`INSERT INTO "User" ("id","userCode","displayName","role","updatedAt") VALUES (?,?,?, ?,CURRENT_TIMESTAMP)`).run('admin-1', 2, 'Reviewer', 'ADMIN');
    db.close();
    process.env.D1_RUNTIME_ENABLED = 'true';
    const config = { get: (key: string) => key === 'NEXI_LOCAL_SQLITE_PATH' ? filename : undefined } as unknown as ConfigService;
    bridge = new LocalSqliteBridgeService(config);
    gateway = new SqliteFinancialCommandGateway(bridge as unknown as SqliteBridgeService);
  });

  afterEach(() => {
    bridge.onModuleDestroy();
    rmSync(dir, { recursive: true, force: true });
    if (old === undefined) delete process.env.D1_RUNTIME_ENABLED;
    else process.env.D1_RUNTIME_ENABLED = old;
  });

  const submission = (idempotencyKey: string, firstName: string, idFront: string) => ({
    userId: 'owner-1', firstName, lastName: 'Applicant', dob: '1990-01-01',
    country: 'MM', documentType: 'PASSPORT', documentUrl: '', idFront, idBack: null, idempotencyKey,
  });

  it('preserves prior attempts across repeated requests, resubmissions and exact replays', async () => {
    const firstInput = submission('submit-attempt-key-0001', 'First', 'kyc-evidence/owner-1/evidence-1');
    const first = await gateway.submitKyc(firstInput);
    await expect(gateway.submitKyc(firstInput)).resolves.toMatchObject({ id: first.id });
    await expect(gateway.submitKyc({ ...firstInput, firstName: 'Changed' })).rejects.toThrow();

    const decision1 = { id: String(first.id), decision: 'MORE_INFO_REQUESTED' as const, reason: 'Provide the reverse side of the identity document.', adminId: 'admin-1', idempotencyKey: 'decision-key-0001' };
    await gateway.decideKyc(decision1);
    await expect(gateway.decideKyc(decision1)).resolves.toMatchObject({ replayed: true, status: 'MORE_INFO_REQUESTED' });

    const second = await gateway.submitKyc(submission('submit-attempt-key-0002', 'Second', 'kyc-evidence/owner-1/evidence-2'));
    expect(second).toMatchObject({ parentAttemptId: first.id, attemptNumber: 2, status: 'PENDING' });
    const decision2 = { ...decision1, id: String(second.id), reason: 'Provide a clearer reverse-side document image.', idempotencyKey: 'decision-key-0002' };
    await gateway.decideKyc(decision2);

    const third = await gateway.submitKyc(submission('submit-attempt-key-0003', 'Third', 'kyc-evidence/owner-1/evidence-3'));
    expect(third).toMatchObject({ parentAttemptId: second.id, attemptNumber: 3, status: 'PENDING' });
    await gateway.decideKyc({ ...decision1, id: String(third.id), decision: 'APPROVED', reason: 'Evidence reviewed and accepted.', idempotencyKey: 'decision-key-0003' });

    const attempts = await bridge.select<{ id: string; parentAttemptId: string | null; status: string; idFront: string }>(
      'SELECT "id","parentAttemptId","status","idFront" FROM "KycReviewAttempt" WHERE "userId"=? ORDER BY "attemptNumber"', ['owner-1'],
    );
    expect(attempts.results).toEqual([
      expect.objectContaining({ id: first.id, parentAttemptId: null, status: 'MORE_INFO_REQUESTED', idFront: firstInput.idFront }),
      expect.objectContaining({ id: second.id, parentAttemptId: first.id, status: 'MORE_INFO_REQUESTED', idFront: 'kyc-evidence/owner-1/evidence-2' }),
      expect.objectContaining({ id: third.id, parentAttemptId: second.id, status: 'APPROVED', idFront: 'kyc-evidence/owner-1/evidence-3' }),
    ]);
    const evidence = await bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM "KycReviewEvent" WHERE "eventType" IN ('SUBMITTED','MORE_INFO_REQUESTED','DECISION')`);
    const outbox = await bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM "EventOutbox" WHERE "aggregateType"='KYC'`);
    const audit = await bridge.select<{ count: number }>(`SELECT COUNT(*) AS count FROM "AdminAuditLog" WHERE "action"='KYC_DECISION'`);
    expect(evidence.results[0].count).toBe(6);
    expect(outbox.results[0].count).toBe(6);
    expect(audit.results[0].count).toBe(3);
  });
});
