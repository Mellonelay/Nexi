import { mkdtempSync, rmSync, writeFileSync, truncateSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MarketQuoteRetentionScheduler } from "../../../backend/src/market/market-quote-retention.scheduler";

describe('MarketQuoteRetentionScheduler', () => {
  const oldScheduler = process.env.NEXI_SCHEDULER_ENABLED;
  const oldRetention = process.env.NEXI_MARKET_QUOTE_RETENTION_ENABLED;
  const d1 = { isEnabled: jest.fn(() => true), $executeRaw: jest.fn(async () => 5) };

  afterEach(() => {
    if (oldScheduler === undefined) delete process.env.NEXI_SCHEDULER_ENABLED;
    else process.env.NEXI_SCHEDULER_ENABLED = oldScheduler;
    if (oldRetention === undefined) delete process.env.NEXI_MARKET_QUOTE_RETENTION_ENABLED;
    else process.env.NEXI_MARKET_QUOTE_RETENTION_ENABLED = oldRetention;
    jest.restoreAllMocks();
    d1.$executeRaw.mockClear();
  });

  it('does not delete until both scheduler and explicit retention flag are enabled', async () => {
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    delete process.env.NEXI_MARKET_QUOTE_RETENTION_ENABLED;
    const scheduler = new MarketQuoteRetentionScheduler(d1 as never);
    expect(await scheduler.removeExpiredQuoteSnapshots()).toBe(0);
    expect(d1.$executeRaw).not.toHaveBeenCalled();
  });

  it('deletes in bounded batches with a 72-hour cutoff and protects the latest row', async () => {
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    process.env.NEXI_MARKET_QUOTE_RETENTION_ENABLED = 'true';
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-11T12:00:00.000Z'));
    const scheduler = new MarketQuoteRetentionScheduler(d1 as never);
    expect(await scheduler.removeExpiredQuoteSnapshots()).toBe(5);
    const [parts, cutoff, expiryWindowMs, batchSize] = d1.$executeRaw.mock.calls[0] as unknown as [TemplateStringsArray, string, number, number];
    const sql = Array.from(parts).join('?');
    expect(cutoff).toBe('2026-10-08T12:00:00.000Z');
    expect(expiryWindowMs).toBe(30_000);
    expect(batchSize).toBe(50);
    expect(sql).toContain("WHERE rowid IN");
    expect(sql).toContain("SELECT snapshot.rowid");
    expect(sql).toContain('DELETE FROM "MarketQuoteSnapshot"');
    expect(sql).toContain('LEFT JOIN "MarketQuoteLatest"');
    expect(sql).toContain('latest."id" IS NULL');
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('FROM "Gate2BinaryPosition" AS pending');
    expect(sql).toContain("pending.\"state\" IN ('ACTIVE','SETTLING','SETTLEMENT_DELAYED')");
    expect(sql).toContain('julianday(snapshot."observedAt")>=julianday(pending."expiresAt")');
    expect(sql).toContain('ORDER BY snapshot."receivedAt" ASC');
    expect(sql).not.toContain('MarketKline');
  });

  it('yields between batches and caps the normal tick at 2500 rows', async () => {
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    process.env.NEXI_MARKET_QUOTE_RETENTION_ENABLED = 'true';
    const config = { get: (name: string) => name === 'NEXI_MARKET_QUOTE_RETENTION_CATCHUP_ENABLED' ? undefined : process.env[name] };
    jest.useFakeTimers({ doNotFake: ['performance'] });
    try {
      for (let i = 0; i < 50; i += 1) d1.$executeRaw.mockResolvedValueOnce(50);
      const scheduler = new MarketQuoteRetentionScheduler(d1 as never, config as never);
      const running = scheduler.removeExpiredQuoteSnapshots();
      await Promise.resolve();
      expect(d1.$executeRaw).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(499);
      expect(d1.$executeRaw).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(1);
      expect(d1.$executeRaw).toHaveBeenCalledTimes(2);
      await jest.runAllTimersAsync();
      expect(await running).toBe(2500);
      expect(d1.$executeRaw).toHaveBeenCalledTimes(50);
    } finally {
      jest.useRealTimers();
    }
  });

  it('monitors the 20 GB main+WAL budget without blocking financial writes', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nexi-market-budget-'));
    const db = join(dir, 'test.sqlite');
    try {
      writeFileSync(db, '');
      truncateSync(db, 11_900_000_000); // sparse test fixture, no 12 GB disk allocation
      writeFileSync(db + '-wal', '');
      truncateSync(db + '-wal', 200_000_000);
      const config = { get: (name: string) => name === 'NEXI_LOCAL_SQLITE_PATH' ? db : undefined };
      const scheduler = new MarketQuoteRetentionScheduler(d1 as never, config as never);
      const logger = (scheduler as unknown as { logger: { warn: (message: string) => void } }).logger;
      const warn = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
      expect(scheduler.checkSqliteCapacity()).toBeUndefined();
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('warning'));
      truncateSync(db, 1_000_000_000);
      warn.mockClear();
      expect(scheduler.checkSqliteCapacity()).toBeUndefined();
      expect(warn).not.toHaveBeenCalled();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('does not overlap concurrent cleanup calls', async () => {
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    process.env.NEXI_MARKET_QUOTE_RETENTION_ENABLED = 'true';
    let unblock!: (value: number) => void;
    d1.$executeRaw.mockImplementationOnce(() => new Promise<number>((resolve) => { unblock = resolve; }));
    const scheduler = new MarketQuoteRetentionScheduler(d1 as never);
    const first = scheduler.removeExpiredQuoteSnapshots();
    expect(await scheduler.removeExpiredQuoteSnapshots()).toBe(0);
    unblock(1);
    expect(await first).toBe(1);
    expect(d1.$executeRaw).toHaveBeenCalledTimes(1);
  });
});
