import { SqliteFinancialCommandGateway } from "../../../backend/src/sqlite/sqlite-financial-command.gateway";

import { createRequire } from 'node:module';
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');

describe('D1 outbox statements execute as SQLite data statements', () => {
  it.each([undefined, { sql: '1=1', params: [] }, { sql: '1=0', params: [] }])('preserves field alignment and guard %j', (guard) => {
    const db = new DatabaseSync(':memory:');
    try {
      db.exec('CREATE TABLE EventOutbox (id TEXT, idempotencyKey TEXT, aggregateType TEXT, aggregateId TEXT, eventType TEXT, eventVersion INTEGER, correlationId TEXT, payload TEXT, state TEXT, availableAt TEXT, attempts INTEGER, createdAt TEXT, updatedAt TEXT)');
      const gateway = new SqliteFinancialCommandGateway({} as any);
      const statement = (gateway as any).eventOutboxStatement({ idempotencyKey: 'test-key', aggregateType: 'Currency', aggregateId: '3', eventType: 'CURRENCY_UPDATED', correlationId: 'test-correlation', payload: { enabled: true }, guard });
      db.prepare(statement.sql).run(...statement.params);
      const row = db.prepare('SELECT * FROM EventOutbox').get();
      if (guard?.sql === '1=0') expect(row).toBeUndefined();
      else expect(row).toMatchObject({ idempotencyKey: 'test-key', aggregateType: 'Currency', aggregateId: '3', eventType: 'CURRENCY_UPDATED', eventVersion: 1, correlationId: 'test-correlation', payload: '{"enabled":true}', state: 'PENDING', attempts: 0 });
    } finally { db.close(); }
  });

  it("does not reclaim a row another publisher rescheduled after selection", async () => {
    const db = new DatabaseSync(':memory:');
    try {
      db.exec(`CREATE TABLE EventOutbox (id TEXT, idempotencyKey TEXT, aggregateType TEXT,
        aggregateId TEXT, eventType TEXT, eventVersion INTEGER, correlationId TEXT,
        payload TEXT, state TEXT, availableAt TEXT, attempts INTEGER,
        claimedAt TEXT, leaseToken TEXT, createdAt TEXT, updatedAt TEXT);
        INSERT INTO EventOutbox VALUES ('event-1','original','User','u','KYC_DECISION',1,
        NULL,'{}','PENDING',datetime('now','-1 minute'),0,NULL,NULL,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);`);
      let reschedule = true;
      const gateway = new SqliteFinancialCommandGateway({
        select: async (sql: string, params: any[]) => {
          const results = db.prepare(sql).all(...params);
          if (reschedule) {
            reschedule = false;
            db.exec("UPDATE EventOutbox SET state='RETRY', availableAt=datetime('now','+1 minute'), attempts=1");
          }
          return { results };
        },
        batch: async (statements: { sql: string; params: any[] }[]) => ({
          results: statements.map(({ sql, params }) => ({
            meta: { changes: Number(db.prepare(sql).run(...params).changes) },
          })),
        }),
      } as any);
      jest.spyOn(gateway, 'isEnabled').mockReturnValue(true);
      await expect(gateway.claimPendingEventOutbox()).resolves.toEqual([]);
      expect(db.prepare('SELECT attempts, leaseToken FROM EventOutbox').get())
        .toEqual({ attempts: 1, leaseToken: null });
      db.exec("UPDATE EventOutbox SET availableAt=datetime('now','-1 second')");
      await expect(gateway.claimPendingEventOutbox()).resolves.toMatchObject([
        { id: 'event-1', attempts: 2, leaseToken: expect.any(String) },
      ]);
    } finally { db.close(); }
  });
});
