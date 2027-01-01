import Database from 'better-sqlite3';
import { spotStopCheckpointStatement, spotStopThresholdReached, spotStopTriggerStatements } from './spot-stop-trigger';

function fixture(side: string) {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE MarketPair (id TEXT PRIMARY KEY, symbol TEXT NOT NULL);
    CREATE TABLE MarketQuoteSnapshot (id TEXT PRIMARY KEY, pairId TEXT NOT NULL, provider TEXT NOT NULL, source TEXT NOT NULL, sequence TEXT NOT NULL, price TEXT NOT NULL, observedAt TEXT NOT NULL, receivedAt TEXT NOT NULL);
    CREATE TABLE Gate2SpotOrder (id TEXT PRIMARY KEY, userId TEXT NOT NULL, pair TEXT NOT NULL, side TEXT NOT NULL, type TEXT NOT NULL, reserveScope TEXT NOT NULL, status TEXT NOT NULL, triggeredAt TEXT, triggerQuoteId TEXT, triggerProvider TEXT, triggerSource TEXT, triggerObservedAt TEXT, triggerSequence TEXT, triggerScanSequence TEXT NOT NULL DEFAULT '0', stopPrice TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL);
    CREATE TABLE EventOutbox (id TEXT PRIMARY KEY, idempotencyKey TEXT UNIQUE NOT NULL, aggregateType TEXT NOT NULL, aggregateId TEXT NOT NULL, eventType TEXT NOT NULL, eventVersion INTEGER NOT NULL, correlationId TEXT NOT NULL, payload TEXT NOT NULL, state TEXT NOT NULL, availableAt TEXT NOT NULL, attempts INTEGER NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL);
    INSERT INTO MarketPair VALUES ('pair-1','BTCUSDT');
  `);
  db.exec("ALTER TABLE Gate2SpotOrder ADD COLUMN reservedAmount TEXT NOT NULL DEFAULT '101'; ALTER TABLE Gate2SpotOrder ADD COLUMN remaining TEXT NOT NULL DEFAULT '1'; ALTER TABLE Gate2SpotOrder ADD COLUMN filled TEXT NOT NULL DEFAULT '0';");
  db.prepare('INSERT INTO Gate2SpotOrder (id,userId,pair,side,type,reserveScope,status,triggeredAt,triggerQuoteId,triggerProvider,triggerSource,triggerObservedAt,triggerSequence,triggerScanSequence,stopPrice,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run('order-1','user-1','BTCUSDT',side,'STOP','SPOT','OPEN',null,null,null,null,null,null,'0','100','2026-01-01T00:00:00.000+00:00','2026-01-01T00:00:00.000+00:00');
  return db;
}

function runTrigger(db: Database.Database, price: string, sequence: string, side: string, overrides: { pairId?: string; observedAt?: string; receivedAt?: string; insert?: boolean } = {}) {
  const observation = {
    id: `quote-${sequence}`, pairId: overrides.pairId ?? 'pair-1', provider: 'canonical', source: 'provider:spot',
    sequence, price, observedAt: overrides.observedAt ?? '2026-01-01T00:00:01.000+00:00',
    receivedAt: overrides.receivedAt ?? '2026-01-01T00:00:01.100+00:00',
  };
  if (overrides.insert !== false) db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
    .run(observation.id, observation.pairId, observation.provider, observation.source, sequence, price, observation.observedAt, observation.receivedAt);
  if (!spotStopThresholdReached(side, '100', price)) return;
  const statements = spotStopTriggerStatements({ orderId: 'order-1', userId: 'user-1', quoteId: observation.id,
    pairId: observation.pairId, provider: observation.provider, source: observation.source, sequence,
    price, observedAt: observation.observedAt, staleAfterMs: 30_000, afterSequence: '0' });
  return db.transaction(() => statements.map(({ sql, params }) => {
    const statement = db.prepare(sql);
    return statement.reader ? statement.all(...params) : statement.run(...params);
  }))();
}

describe('Spot stop trigger transaction', () => {
  it.each([['BUY', '100'], ['SELL', '99.99']] as const)('records a qualifying %s snapshot once', (side, price) => {
    const db = fixture(side);
    expect(spotStopThresholdReached(side, '100', price)).toBe(true);
    runTrigger(db, price, '2', side);
    runTrigger(db, price, '2', side, { insert: false });
    expect((db.prepare('SELECT triggerQuoteId FROM Gate2SpotOrder WHERE id=?').get('order-1') as { triggerQuoteId: string }).triggerQuoteId).toBe('quote-2');
    expect(db.prepare('SELECT reservedAmount,remaining,filled FROM Gate2SpotOrder WHERE id=?').get('order-1')).toEqual({ reservedAmount: '101', remaining: '1', filled: '0' });
    expect((db.prepare('SELECT count(*) AS n FROM EventOutbox WHERE eventType=?').get('SPOT_ORDER_TRIGGERED') as { n: number }).n).toBe(1);
    db.close();
  });

  it('rejects a non-crossing, wrong-pair, stale, pre-order, or canceled observation', () => {
    const db = fixture('BUY');
    expect(spotStopThresholdReached('BUY', '100', '99.99')).toBe(false);
    runTrigger(db, '99.99', '2', 'BUY');
    runTrigger(db, '101', '3', 'BUY', { pairId: 'other-pair' });
    runTrigger(db, '101', '4', 'BUY', { receivedAt: '2026-01-01T00:01:00.000+00:00' });
    runTrigger(db, '101', '5', 'BUY', { observedAt: '2025-12-31T23:59:59.000+00:00' });
    db.prepare("UPDATE Gate2SpotOrder SET status='CANCELED' WHERE id=?").run('order-1');
    runTrigger(db, '101', '6', 'BUY');
    expect((db.prepare('SELECT count(*) AS n FROM EventOutbox').get() as { n: number }).n).toBe(0);
    db.close();
  });

  it('advances only an evaluated page and refuses a stale cursor or a canceled order', () => {
    const db = fixture('BUY');
    db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
      .run('quote-2','pair-1','canonical','provider:spot','2','99','2026-01-01T00:00:02.000+00:00','2026-01-01T00:00:02.100+00:00');
    const advance = spotStopCheckpointStatement({ orderId: 'order-1', userId: 'user-1', afterSequence: '0', throughSequence: '2' });
    expect(db.prepare(advance.sql).run(...advance.params).changes).toBe(1);
    expect(db.prepare(advance.sql).run(...advance.params).changes).toBe(0);
    expect((db.prepare('SELECT triggerScanSequence FROM Gate2SpotOrder WHERE id=?').get('order-1') as { triggerScanSequence: string }).triggerScanSequence).toBe('2');
    db.prepare("UPDATE Gate2SpotOrder SET status='CANCELED' WHERE id='order-1'").run();
    const next = spotStopCheckpointStatement({ orderId: 'order-1', userId: 'user-1', afterSequence: '2', throughSequence: '3' });
    expect(db.prepare(next.sql).run(...next.params).changes).toBe(0);
    db.close();
  });

  it('does not activate from an observation at or behind the durable cursor', () => {
    const db = fixture('BUY');
    db.prepare("UPDATE Gate2SpotOrder SET triggerScanSequence='2' WHERE id='order-1'").run();
    runTrigger(db, '101', '2', 'BUY');
    expect((db.prepare('SELECT triggeredAt FROM Gate2SpotOrder WHERE id=?').get('order-1') as { triggeredAt: string | null }).triggeredAt).toBeNull();
    db.close();
  });
});
