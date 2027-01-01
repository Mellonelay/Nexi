import Database from 'better-sqlite3';
import { SqliteFinancialCommandGateway } from '../sqlite/sqlite-financial-command.gateway';
import { SpotService } from './spot.service';

type Statement = { sql: string; params?: Array<string | number | boolean | null> };

class FixtureBridge {
  constructor(private readonly db: Database.Database) {}
  isEnabled() { return true; }
  async select<T>(sql: string, params: Array<string | number | null> = []) {
    return { results: this.db.prepare(sql).all(...params) as T[] };
  }
  async batch(statements: Statement[]) {
    const results = this.db.transaction(() => statements.map(({ sql, params = [] }) => {
      const statement = this.db.prepare(sql);
      if (statement.reader) {
        const rows = statement.all(...params);
        return { results: rows, meta: { changes: rows.length } };
      }
      const result = statement.run(...params);
      return { results: [], meta: { changes: result.changes } };
    }))();
    return { results };
  }
}

function fixture() {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE MarketPair (id TEXT PRIMARY KEY, symbol TEXT NOT NULL);
    CREATE TABLE MarketQuoteSnapshot (id TEXT PRIMARY KEY, pairId TEXT NOT NULL, provider TEXT NOT NULL, source TEXT NOT NULL, sequence TEXT NOT NULL, price TEXT NOT NULL, observedAt TEXT NOT NULL, receivedAt TEXT NOT NULL);
    CREATE TABLE MarketQuoteLatest (pairId TEXT PRIMARY KEY, sequence TEXT NOT NULL);
    CREATE TABLE Gate2SpotOrder (id TEXT PRIMARY KEY, userId TEXT NOT NULL, pair TEXT NOT NULL, baseAsset TEXT NOT NULL DEFAULT 'BTC', quoteAsset TEXT NOT NULL DEFAULT 'USDT', idempotencyKey TEXT, side TEXT NOT NULL, type TEXT NOT NULL, reserveScope TEXT NOT NULL, status TEXT NOT NULL, amount TEXT NOT NULL DEFAULT '1', filled TEXT NOT NULL DEFAULT '0', remaining TEXT NOT NULL DEFAULT '1', price TEXT, reservedAmount TEXT NOT NULL DEFAULT '0', reserveAsset TEXT NOT NULL DEFAULT 'USDT', feeRate TEXT NOT NULL DEFAULT '0', correlationId TEXT NOT NULL DEFAULT 'corr', triggeredAt TEXT, triggerQuoteId TEXT, triggerProvider TEXT, triggerSource TEXT, triggerObservedAt TEXT, triggerSequence TEXT, triggerScanSequence TEXT NOT NULL, stopPrice TEXT, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL);
    CREATE TABLE Gate2SpotTrade (id TEXT PRIMARY KEY, buyerOrderId TEXT NOT NULL, sellerOrderId TEXT NOT NULL, pair TEXT NOT NULL, baseAsset TEXT NOT NULL, quoteAsset TEXT NOT NULL, price TEXT NOT NULL, amount TEXT NOT NULL, buyerFee TEXT NOT NULL, sellerFee TEXT NOT NULL, idempotencyKey TEXT UNIQUE NOT NULL, createdAt TEXT NOT NULL);
    CREATE TABLE SpotMarginPosition (id TEXT PRIMARY KEY, accountId TEXT NOT NULL, entryOrderId TEXT, status TEXT NOT NULL);
    CREATE TABLE SpotMarginAccount (id TEXT PRIMARY KEY, userId TEXT, baseAsset TEXT, pair TEXT, quoteAsset TEXT);
    CREATE TABLE EventOutbox (id TEXT PRIMARY KEY, idempotencyKey TEXT UNIQUE NOT NULL, aggregateType TEXT NOT NULL, aggregateId TEXT NOT NULL, eventType TEXT NOT NULL, eventVersion INTEGER NOT NULL, correlationId TEXT NOT NULL, payload TEXT NOT NULL, state TEXT NOT NULL, availableAt TEXT NOT NULL, attempts INTEGER NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL);
    CREATE TABLE LedgerAccount (id TEXT PRIMARY KEY, userId TEXT NOT NULL, asset TEXT NOT NULL, scope TEXT NOT NULL, status TEXT NOT NULL, available TEXT NOT NULL, locked TEXT NOT NULL, updatedAt TEXT);
    CREATE TABLE LedgerIdempotency (id TEXT PRIMARY KEY NOT NULL, idempotencyKey TEXT UNIQUE NOT NULL, operation TEXT NOT NULL, accountId TEXT, debitPostingId TEXT, creditPostingId TEXT, createdAt TEXT, updatedAt TEXT);
    CREATE TABLE LedgerPosting (id TEXT PRIMARY KEY, accountId TEXT NOT NULL, asset TEXT NOT NULL, kind TEXT NOT NULL, amount TEXT NOT NULL, availableDelta TEXT NOT NULL, lockedDelta TEXT NOT NULL, referenceType TEXT NOT NULL, referenceId TEXT NOT NULL, idempotencyKey TEXT NOT NULL, correlationId TEXT NOT NULL, economicGroup TEXT NOT NULL, createdAt TEXT, metadata TEXT);
    CREATE TABLE LedgerAuditEvent (id TEXT PRIMARY KEY, accountId TEXT NOT NULL, postingId TEXT NOT NULL, eventType TEXT NOT NULL, idempotencyKey TEXT NOT NULL, correlationId TEXT NOT NULL, details TEXT, createdAt TEXT);
    CREATE TABLE Activity (id TEXT PRIMARY KEY, userId TEXT NOT NULL, type TEXT NOT NULL, status TEXT NOT NULL, referenceType TEXT, referenceId TEXT, idempotencyKey TEXT UNIQUE, ledgerCorrelationId TEXT, ledgerPostingId TEXT, asset TEXT, amount TEXT, details TEXT, createdAt TEXT);
    INSERT INTO MarketPair VALUES ('pair-1','BTCUSDT');
    INSERT INTO Gate2SpotOrder (id,userId,pair,side,type,reserveScope,status,price,triggerScanSequence,stopPrice,createdAt,updatedAt)
      VALUES ('stop-1','user-1','BTCUSDT','BUY','STOP','SPOT','OPEN','110','1','100','2026-01-01T00:00:00.000+00:00','2026-01-01T00:00:00.000+00:00');
    INSERT INTO MarketQuoteSnapshot VALUES ('quote-1','pair-1','canonical','provider:spot','1','99','2026-01-01T00:00:01.000+00:00','2026-01-01T00:00:01.100+00:00');
  `);
  const gateway = new SqliteFinancialCommandGateway(new FixtureBridge(db) as never);
  // Keep only the unrelated active-pair and matching dependencies at their service boundary.
  gateway.getActiveMarketPair = async () => ({ id: 'pair-1', symbol: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT' });
  const service = new SpotService(gateway, { emitOrderBookUpdate() {} } as never);
  return { db, gateway, service };
}

describe('Spot stop recovery through SpotService and SQLite gateway', () => {
  it('initializes the exact accepted reservation cursor inside the ledger transaction and preserves it on replay', async () => {
    const { db, gateway } = fixture();
    db.prepare("INSERT INTO MarketQuoteLatest VALUES ('pair-1','42')").run();
    db.prepare("INSERT INTO LedgerAccount VALUES ('reserve-account','reserve-user','USDT','SPOT','ACTIVE','200','0',CURRENT_TIMESTAMP)").run();
    const cmd = { userId: 'reserve-user', pair: 'BTCUSDT', baseAsset: 'BTC', quoteAsset: 'USDT',
      side: 'BUY', type: 'STOP', amount: '1', price: '100', stopPrice: '99', reserveAsset: 'USDT',
      reserveScope: 'SPOT', reservedAmount: '100.1', feeRate: '0.001',
      idempotencyKey: 'reserve-new-stop', correlationId: 'reserve-new-stop' };
    const accepted = await gateway.reserveSpotOrder(cmd);
    expect(accepted).toMatchObject({ status: 'OPEN', triggerScanSequence: '42', triggeredAt: null, reservedAmount: '100.1' });
    expect(await gateway.getBalance('reserve-account')).toEqual({ available: '99.9', locked: '100.1' });
    db.prepare("UPDATE MarketQuoteLatest SET sequence='43' WHERE pairId='pair-1'").run();
    const replay = await gateway.reserveSpotOrder(cmd);
    expect(replay.id).toBe(accepted.id);
    expect(replay.triggerScanSequence).toBe('42');
    expect(await gateway.getBalance('reserve-account')).toEqual({ available: '99.9', locked: '100.1' });
    expect(db.prepare("SELECT count(*) AS count FROM LedgerPosting WHERE referenceType='GATE2_SPOT_ORDER_RESERVE'").get()).toEqual({count:1});
    expect(db.prepare("SELECT count(*) AS count FROM EventOutbox WHERE eventType='SPOT_ORDER_RESERVED'").get()).toEqual({count:1});
    db.close();
  });

  it('observes a quote committed after order listing, checkpoints non-triggers, and resumes after service restart', async () => {
    const { db, gateway, service } = fixture();
    // This quote arrives after the order page is read but before its observation scan.
    db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
      .run('quote-2','pair-1','canonical','provider:spot','2','99','2026-01-01T00:00:02.000+00:00','2026-01-01T00:00:02.100+00:00');
    await service.evaluateStopOrders('BTCUSDT');
    expect((await gateway.getSpotOrder('user-1','stop-1'))?.triggerScanSequence).toBe('2');

    // A later qualifying quote is found by a new service instance; no process-local cursor is required.
    db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
      .run('quote-3','pair-1','canonical','provider:spot','3','100.01','2026-01-01T00:00:03.000+00:00','2026-01-01T00:00:03.100+00:00');
    const restarted = new SpotService(gateway, { emitOrderBookUpdate() {} } as never);
    await restarted.evaluateStopOrders('BTCUSDT');
    const order = await gateway.getSpotOrder('user-1','stop-1');
    expect(order?.triggerQuoteId).toBe('quote-3');
    expect(order?.triggerSequence).toBe('3');
    expect((await gateway.listPendingSpotLimitPairs()).includes('BTCUSDT')).toBe(false);
    await restarted.evaluateStopOrders('BTCUSDT');
    expect((db.prepare('SELECT count(*) AS count FROM EventOutbox WHERE eventType=\'SPOT_ORDER_TRIGGERED\'').get() as { count: number }).count).toBe(1);
    db.close();
  });

  it('evaluates SQLite UTC order times and ISO quote times in a non-UTC process', async () => {
    const { db, gateway, service } = fixture();
    db.prepare("UPDATE Gate2SpotOrder SET createdAt='2026-01-01 00:00:00.000' WHERE id='stop-1'").run();
    db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
      .run('quote-2','pair-1','canonical','provider:spot','2','100.01','2026-01-01T00:00:03.000Z','2026-01-01T00:00:03.100Z');
    await service.evaluateStopOrders('BTCUSDT');
    expect((await gateway.getSpotOrder('user-1','stop-1'))?.triggerQuoteId).toBe('quote-2');
    db.close();
  });

  it('ignores pre-order history and evaluates retained out-of-order rows by canonical sequence', async () => {
    const { db, gateway, service } = fixture();
    db.prepare("UPDATE MarketQuoteSnapshot SET price='100.5' WHERE id='quote-1'").run();
    db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
      .run('quote-3','pair-1','canonical','provider:spot','3','100.01','2026-01-01T00:00:03.000+00:00','2026-01-01T00:00:03.100+00:00');
    db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
      .run('quote-2','pair-1','canonical','provider:spot','2','99','2026-01-01T00:00:02.000+00:00','2026-01-01T00:00:02.100+00:00');
    await service.evaluateStopOrders('BTCUSDT');
    expect((await gateway.getSpotOrder('user-1','stop-1'))?.triggerQuoteId).toBe('quote-3');
    expect((await gateway.getSpotOrder('user-1','stop-1'))?.triggerSequence).toBe('3');
    db.close();
  });

  it('excludes waiting STOPs from matchable pairs and allows an activated STOP to recover', async () => {
    const { db, gateway } = fixture();
    expect(await gateway.getSpotOrderBook('BTCUSDT')).toMatchObject({ bids: [], asks: [], state: 'UNAVAILABLE' });
    db.prepare("INSERT INTO Gate2SpotOrder (id,userId,pair,side,type,reserveScope,status,price,triggeredAt,triggerScanSequence,stopPrice,createdAt,updatedAt) VALUES ('limit-1','user-2','BTCUSDT','SELL','LIMIT','SPOT','OPEN','99',NULL,'0',NULL,'2026-01-01T00:00:00.000+00:00','2026-01-01T00:00:00.000+00:00')").run();
    expect(await gateway.listPendingSpotLimitPairs()).toEqual([]);
    db.prepare("UPDATE Gate2SpotOrder SET triggeredAt=CURRENT_TIMESTAMP,triggerQuoteId='quote-2' WHERE id='stop-1'").run();
    expect(await gateway.listPendingSpotLimitPairs()).toEqual(['BTCUSDT']);
    db.close();
  });

  it('does not fill a triggered buy STOP across a limit-price gap', async () => {
    const { db, gateway } = fixture();
    db.prepare("UPDATE Gate2SpotOrder SET triggeredAt=CURRENT_TIMESTAMP,triggerQuoteId='quote-2',price='100' WHERE id='stop-1'").run();
    db.prepare("INSERT INTO Gate2SpotOrder (id,userId,pair,side,type,reserveScope,status,price,triggerScanSequence,stopPrice,createdAt,updatedAt) VALUES ('ask-1','user-2','BTCUSDT','SELL','LIMIT','SPOT','OPEN','101','0',NULL,'2026-01-01T00:00:00.000+00:00','2026-01-01T00:00:00.000+00:00')").run();
    expect(await gateway.matchSpotOrder({ pair: 'BTCUSDT' })).toBeNull();
    expect((await gateway.getSpotOrder('user-1','stop-1'))?.filled).toBe('0');
    db.close();
  });

  it('prices an older waiting STOP at the opposing order that actually rested first, releasing the exact price improvement', async () => {
    const { db, gateway } = fixture();
    db.exec(`
      UPDATE Gate2SpotOrder SET createdAt='2026-01-01 00:00:00', triggeredAt='2026-01-01 00:00:03', reservedAmount='110' WHERE id='stop-1';
      INSERT INTO Gate2SpotOrder (id,userId,pair,side,type,reserveScope,status,price,triggerScanSequence,reserveAsset,reservedAmount,createdAt,updatedAt)
      VALUES ('ask-1','user-2','BTCUSDT','SELL','LIMIT','SPOT','OPEN','100','0','BTC','1','2026-01-01 00:00:02','2026-01-01 00:00:02');
      INSERT INTO LedgerAccount VALUES ('buyer-quote','user-1','USDT','SPOT','ACTIVE','0','110',CURRENT_TIMESTAMP),
      ('buyer-base','user-1','BTC','SPOT','ACTIVE','0','0',CURRENT_TIMESTAMP),
      ('seller-base','user-2','BTC','SPOT','ACTIVE','0','1',CURRENT_TIMESTAMP),
      ('seller-quote','user-2','USDT','SPOT','ACTIVE','0','0',CURRENT_TIMESTAMP);
    `);
    const trade = await gateway.matchSpotOrder({ pair: 'BTCUSDT' });
    expect(trade).toMatchObject({ buyerOrderId: 'stop-1', sellerOrderId: 'ask-1', price: '100', amount: '1' });
    expect(await gateway.getBalance('buyer-quote')).toEqual({ available: '10', locked: '0' });
    expect(await gateway.getBalance('seller-quote')).toEqual({ available: '100', locked: '0' });
    expect(await gateway.getBalance('buyer-base')).toEqual({ available: '1', locked: '0' });
    expect(await gateway.matchSpotOrder({ pair: 'BTCUSDT' })).toBeNull();
    expect(db.prepare("SELECT count(*) AS count FROM Gate2SpotTrade").get()).toEqual({ count: 1 });
    db.close();
  });

  it('gives a resting equal-price limit priority over a later-activated STOP in book and matcher', async () => {
    const { db, gateway } = fixture();
    db.exec(`
      UPDATE Gate2SpotOrder SET triggeredAt='2026-01-01 00:00:03.900', reservedAmount='110' WHERE id='stop-1';
      INSERT INTO Gate2SpotOrder (id,userId,pair,side,type,reserveScope,status,price,triggerScanSequence,reserveAsset,reservedAmount,createdAt,updatedAt)
      VALUES ('rested-buy','user-3','BTCUSDT','BUY','LIMIT','SPOT','OPEN','110','0','USDT','110','2026-01-01T00:00:03.200Z','2026-01-01T00:00:03.200Z'),
      ('ask-1','user-2','BTCUSDT','SELL','LIMIT','SPOT','OPEN','100','0','BTC','1','2026-01-01T00:00:04.000Z','2026-01-01T00:00:04.000Z');
      INSERT INTO LedgerAccount VALUES ('rested-quote','user-3','USDT','SPOT','ACTIVE','0','110',CURRENT_TIMESTAMP),
      ('rested-base','user-3','BTC','SPOT','ACTIVE','0','0',CURRENT_TIMESTAMP),
      ('stop-quote','user-1','USDT','SPOT','ACTIVE','0','110',CURRENT_TIMESTAMP),
      ('stop-base','user-1','BTC','SPOT','ACTIVE','0','0',CURRENT_TIMESTAMP),
      ('seller-base','user-2','BTC','SPOT','ACTIVE','0','1',CURRENT_TIMESTAMP),
      ('seller-quote','user-2','USDT','SPOT','ACTIVE','0','0',CURRENT_TIMESTAMP);
    `);
    expect((await gateway.getSpotOrderBook('BTCUSDT')).bids).toMatchObject([{ orderId: 'rested-buy' }, { orderId: 'stop-1' }]);
    expect(await gateway.matchSpotOrder({ pair: 'BTCUSDT' })).toMatchObject({ buyerOrderId: 'rested-buy', sellerOrderId: 'ask-1', price: '110' });
    expect(await gateway.getBalance('stop-quote')).toEqual({ available: '0', locked: '110' });
    db.close();
  });

  it('cancels a partially filled STOP and releases only its exact remaining reservation once', async () => {
    const { db, gateway } = fixture();
    db.prepare("UPDATE Gate2SpotOrder SET status='PARTIALLY_FILLED',filled='0.4',remaining='0.6',reservedAmount='60.6' WHERE id='stop-1'").run();
    db.prepare("INSERT INTO LedgerAccount VALUES ('account-1','user-1','USDT','SPOT','ACTIVE','10','60.6',CURRENT_TIMESTAMP)").run();
    const canceled = await gateway.cancelSpotOrder('user-1','stop-1');
    expect(canceled.status).toBe('CANCELED');
    expect(canceled.reservedAmount).toBe('0');
    expect(db.prepare("SELECT available,locked FROM LedgerAccount WHERE id='account-1'").get()).toEqual({ available: '70.6', locked: '0' });
    expect(db.prepare("SELECT amount,availableDelta,lockedDelta FROM LedgerPosting WHERE referenceType='GATE2_SPOT_ORDER_CANCEL_RELEASE'").get()).toEqual({ amount: '60.6', availableDelta: '60.6', lockedDelta: '-60.6' });
    await gateway.cancelSpotOrder('user-1','stop-1');
    expect((db.prepare("SELECT count(*) AS count FROM LedgerPosting WHERE referenceType='GATE2_SPOT_ORDER_CANCEL_RELEASE'").get() as { count: number }).count).toBe(1);
    expect((db.prepare("SELECT count(*) AS count FROM EventOutbox WHERE eventType='SPOT_ORDER_CANCELLED'").get() as { count: number }).count).toBe(1);
    db.close();
  });

  it('serializes trigger-versus-cancel in either order without duplicate release or trigger', async () => {
    const first = fixture();
    first.db.prepare("UPDATE Gate2SpotOrder SET reservedAmount='101' WHERE id='stop-1'").run();
    first.db.prepare("INSERT INTO LedgerAccount VALUES ('account-1','user-1','USDT','SPOT','ACTIVE','0','101',CURRENT_TIMESTAMP)").run();
    first.db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
      .run('quote-2','pair-1','canonical','provider:spot','2','100.01','2026-01-01T00:00:02.000+00:00','2026-01-01T00:00:02.100+00:00');
    await first.gateway.triggerSpotOrder('user-1','stop-1', { id:'quote-2',pairId:'pair-1',provider:'canonical',source:'provider:spot',sequence:'2',price:'100.01',observedAt:'2026-01-01T00:00:02.000+00:00' }, '1');
    await first.gateway.cancelSpotOrder('user-1','stop-1');
    expect((await first.gateway.getSpotOrder('user-1','stop-1'))?.triggerQuoteId).toBe('quote-2');
    expect((await first.gateway.getSpotOrder('user-1','stop-1'))?.status).toBe('CANCELED');
    expect((first.db.prepare("SELECT count(*) AS count FROM EventOutbox WHERE eventType IN ('SPOT_ORDER_TRIGGERED','SPOT_ORDER_CANCELLED')").get() as { count: number }).count).toBe(2);
    first.db.close();

    const second = fixture();
    second.db.prepare("UPDATE Gate2SpotOrder SET reservedAmount='101' WHERE id='stop-1'").run();
    second.db.prepare("INSERT INTO LedgerAccount VALUES ('account-1','user-1','USDT','SPOT','ACTIVE','0','101',CURRENT_TIMESTAMP)").run();
    second.db.prepare('INSERT INTO MarketQuoteSnapshot VALUES (?,?,?,?,?,?,?,?)')
      .run('quote-2','pair-1','canonical','provider:spot','2','100.01','2026-01-01T00:00:02.000+00:00','2026-01-01T00:00:02.100+00:00');
    await second.gateway.cancelSpotOrder('user-1','stop-1');
    const lateTrigger = await second.gateway.triggerSpotOrder('user-1','stop-1', { id:'quote-2',pairId:'pair-1',provider:'canonical',source:'provider:spot',sequence:'2',price:'100.01',observedAt:'2026-01-01T00:00:02.000+00:00' }, '1');
    expect(lateTrigger).toBeNull();
    expect((second.db.prepare("SELECT count(*) AS count FROM EventOutbox WHERE eventType='SPOT_ORDER_TRIGGERED'").get() as { count: number }).count).toBe(0);
    expect((second.db.prepare("SELECT count(*) AS count FROM LedgerPosting WHERE referenceType='GATE2_SPOT_ORDER_CANCEL_RELEASE'").get() as { count: number }).count).toBe(1);
    second.db.close();
  });
});
