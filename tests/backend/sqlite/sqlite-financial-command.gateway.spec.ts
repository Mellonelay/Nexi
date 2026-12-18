import { readFileSync } from "node:fs";
import { BadRequestException } from "@nestjs/common";
import { execFileSync } from "node:child_process";
import { SqliteFinancialCommandGateway } from "../../../backend/src/sqlite/sqlite-financial-command.gateway";
import {
  SqliteBridgeBatchStatement,
  SqliteBridgeService,
} from "../../../backend/src/sqlite/sqlite-bridge.service";

// Node 24 can finalize native statements after Jest's VM teardown.
// Keep these two SQL syntax probes in a child that closes SQLite before exit.
function sqliteFixtureSelect(ddl: string, sql: string, params: unknown[] = []): Record<string, unknown>[] {
  const script = `
    const fs = require('node:fs');
    const Database = require('better-sqlite3');
    const { ddl, sql, params } = JSON.parse(fs.readFileSync(0, 'utf8'));
    const db = new Database(':memory:');
    try {
      db.exec(ddl);
      process.stdout.write(JSON.stringify(db.prepare(sql).all(...params)));
    } finally {
      db.close();
    }
  `;
  return JSON.parse(execFileSync(process.execPath, ['-e', script], {
    cwd: process.cwd(),
    encoding: 'utf8',
    input: JSON.stringify({ ddl, sql, params }),
    timeout: 10_000,
    maxBuffer: 1_048_576,
  })) as Record<string, unknown>[];
}

// The gateway remaps physical rollback guards to the original logical result indexes.
// These unit mocks model counts only; real SQLite rollback is covered by transaction fixtures.
function isProjectionGuard(statement: SqliteBridgeBatchStatement): boolean {
  return statement.sql.includes('SELECT NULL, ?, ? WHERE changes()') &&
    /^(?:REQUIRED_PROJECTION_|LEDGER_(?:POSTING|IDEMPOTENCY_LINK|AUDIT|ACTIVITY|OUTBOX)$|PAIRED_TRANSFER_(?!DEBIT$|CREDIT$))/.test(String(statement.params?.[1] ?? ""));
}
function logicalBatchResults(statements: SqliteBridgeBatchStatement[], changes: (index: number) => number) {
  let logical = 0;
  return { results: statements.map(statement => ({
    success: true,
    meta: { changes: isProjectionGuard(statement) ? 0 : changes(logical++) },
  })) };
}

describe("SqliteFinancialCommandGateway", () => {
  const account = {
    id: "account-1",
    userId: "user-1",
    asset: "USDT",
    scope: "MAIN",
    status: "ACTIVE",
    available: "10.00",
    locked: "0.00",
  };

  const createBridge = (overrides: Partial<Record<string, jest.Mock>> = {}) => {
    const bridge = {
      isEnabled: jest.fn().mockReturnValue(true),
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        if (sql.includes("LedgerAccount")) return { results: [account] };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
          results: statements.map((_, index) => ({
            success: true,
            meta: {
              changes:
                index === 1 || index === 3 || index === 5 || index === 6
                  ? 1
                  : 0,
            },
          })),
        })),
      batchGuardedByFirstRow: jest.fn().mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
        results: statements.map((_, index) => ({ success: true, results: index === 0 ? [{ id: "mock" }] : [], meta: { changes: 1 } })),
      })),
      ...overrides,
    } as unknown as SqliteBridgeService;
    return bridge;
  };

  it("requires an enabled capability on each active pair asset in execution and conversion eligibility", async () => {
    const bridge = createBridge({ select: jest.fn().mockResolvedValue({ results: [] }) });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await gateway.getActiveMarketPair("BTCUSDT");
    const executionSql = (bridge.select as jest.Mock).mock.calls.at(-1)[0] as string;
    await gateway.listActiveConversionMarketPairs();
    const conversionSql = (bridge.select as jest.Mock).mock.calls.at(-1)[0] as string;
    const ddl = `
      CREATE TABLE "MarketAsset" ("id" TEXT PRIMARY KEY, "symbol" TEXT, "status" TEXT);
      CREATE TABLE "MarketAssetCapability" ("id" TEXT PRIMARY KEY, "assetId" TEXT, "status" TEXT, "tradingEnabled" INTEGER);
      CREATE TABLE "MarketPair" ("id" TEXT PRIMARY KEY, "symbol" TEXT, "baseAssetId" TEXT, "quoteAssetId" TEXT, "status" TEXT);
      INSERT INTO "MarketAsset" VALUES
        ('btc','BTC','ACTIVE'), ('usdt','USDT','ACTIVE'), ('tsla','TSLA','ACTIVE'),
        ('multi','MULTI','ACTIVE'), ('baseoff','BASEOFF','ACTIVE'),
        ('quoteoff','QUOTEOFF','ACTIVE'), ('inactive','INACTIVE','ACTIVE'),
        ('disabledbase','DISABLEDBASE','DISABLED'), ('disabledquote','DISABLEDQUOTE','DISABLED');
      INSERT INTO "MarketAssetCapability" VALUES
        ('btc-cap','btc','ACTIVE',1), ('usdt-cap','usdt','ACTIVE',1),
        ('tsla-cap','tsla','ACTIVE',1), ('multi-cap-1','multi','ACTIVE',1),
        ('multi-cap-2','multi','ACTIVE',1), ('baseoff-cap','baseoff','ACTIVE',0),
        ('quoteoff-cap','quoteoff','ACTIVE',0), ('inactive-cap','inactive','ACTIVE',1),
        ('disabledbase-cap','disabledbase','ACTIVE',1), ('disabledquote-cap','disabledquote','ACTIVE',1);
      INSERT INTO "MarketPair" VALUES
        ('btc-pair','BTCUSDT','btc','usdt','ACTIVE'),
        ('tsla-pair','TSLAUSDT','tsla','usdt','ACTIVE'),
        ('multi-pair','MULTIUSDT','multi','usdt','ACTIVE'),
        ('baseoff-pair','BASEOFFUSDT','baseoff','usdt','ACTIVE'),
        ('quoteoff-pair','QUOTEOFFUSDT','multi','quoteoff','ACTIVE'),
        ('inactive-pair','INACTIVEUSDT','inactive','usdt','INACTIVE'),
        ('disabledbase-pair','DISABLEDBASEUSDT','disabledbase','usdt','ACTIVE'),
        ('disabledquote-pair','DISABLEDQUOTEUSDT','btc','disabledquote','ACTIVE');
    `;
    expect(sqliteFixtureSelect(ddl, executionSql, ["BTCUSDT"])).toEqual([
      { id: "btc-pair", symbol: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT" },
    ]);
    expect(sqliteFixtureSelect(ddl, executionSql, ["MULTIUSDT"])).toEqual([
      { id: "multi-pair", symbol: "MULTIUSDT", baseAsset: "MULTI", quoteAsset: "USDT" },
    ]);
    for (const symbol of ["BASEOFFUSDT", "QUOTEOFFUSDT", "INACTIVEUSDT", "DISABLEDBASEUSDT", "DISABLEDQUOTEUSDT"]) {
      expect(sqliteFixtureSelect(ddl, executionSql, [symbol])).toEqual([]);
    }
    const conversionPairs = sqliteFixtureSelect(ddl, conversionSql).map((row) => row.symbol);
    expect(conversionPairs).toEqual(["BTCUSDT", "MULTIUSDT", "TSLAUSDT"]);
    expect(conversionSql).toContain('baseCapability."assetId"=p."baseAssetId"');
    expect(conversionSql).toContain('quoteCapability."assetId"=p."quoteAssetId"');
    expect(executionSql).toContain('baseCapability."assetId"=p."baseAssetId"');
    expect(executionSql).toContain('quoteCapability."assetId"=p."quoteAssetId"');
  });

  beforeEach(() => {
    process.env.D1_RUNTIME_ENABLED = "true";
  });

  afterEach(() => {
    delete process.env.D1_RUNTIME_ENABLED;
  });

  it("keeps Margin order cancellation behind the position workflow", async () => {
    for (const status of ["OPEN", "CANCELED"]) {
      const bridge = createBridge({
        select: jest.fn().mockResolvedValue({
          results: [{ id: "entry-order", userId: "owner-1", reserveScope: "MARGIN", status }],
        }),
      });
      const gateway = new SqliteFinancialCommandGateway(bridge);
      await expect(gateway.cancelSpotOrder("owner-1", "entry-order"))
        .rejects.toThrow("Margin orders must be managed from the Margin position");
      expect(bridge.batchGuardedByFirstRow).not.toHaveBeenCalled();
    }
  });

  describe('conversion quote idempotency isolation', () => {
    it('does not return a quote owned by another request after an insert-or-ignore race', async () => {
      const command = {
        id: 'quote-new',
        userId: 'user-new',
        fromAsset: 'BTC',
        toAsset: 'USDT',
        accountScope: 'SPOT' as const,
        inputAmount: '1',
        rate: '10',
        outputAmount: '10',
        provider: 'test-provider',
        source: 'test-source',
        evidenceId: 'test-evidence',
        configurationVersion: 1,
        expiresAt: '2026-12-04T00:00:30.000Z',
        quoteKey: 'shared-quote-key',
      };
      const bridge = createBridge({
        select: jest.fn(async (sql: string) => sql.includes('Gate2ConversionQuote')
          ? { results: [{
              id: 'private-quote',
              userId: 'other-user',
              fromAsset: 'ETH',
              toAsset: 'USDT',
              accountScope: 'MAIN',
              inputAmount: '5',
              quoteKey: command.quoteKey,
            }] }
          : { results: [] }),
      });
      const gateway = new SqliteFinancialCommandGateway(bridge);

      await expect(gateway.createConversionQuote(command)).rejects.toThrow(
        'Conversion quote idempotency key conflict',
      );
    });
  });

  describe('generic Ledger original-intent replay', () => {
    const command = {
      accountId: 'account-1', asset: 'USDT', amount: '1.2500',
      referenceType: 'AFFILIATE_REWARD', referenceId: 'referred-user',
      idempotencyKey: 'reward:first-deposit:referred-user',
    };
    const original = {
      accountId: 'account-1', asset: 'USDT', amount: '1.25',
      kind: 'CREDIT', referenceType: 'AFFILIATE_REWARD',
      referenceId: 'referred-user',
    };

    function replayBridge(posting: Record<string, unknown> | null) {
      return createBridge({
        select: jest.fn(async (sql: string) => {
          if (sql.includes('FROM "LedgerIdempotency"'))
            return { results: [{ id: 'idem-1', operation: 'CREDIT', accountId: 'account-1', debitPostingId: 'posting-1' }] };
          if (sql.includes('FROM "LedgerPosting"'))
            return { results: posting ? [posting] : [] };
          if (sql.includes('FROM "LedgerAccount"'))
            return { results: [account] };
          return { results: [] };
        }),
      });
    }

    it('replays a matching original decimal amount without another financial write', async () => {
      const bridge = replayBridge(original);
      await expect(new SqliteFinancialCommandGateway(bridge).credit(command))
        .resolves.toMatchObject({ postingId: 'posting-1', replayed: true });
      expect(bridge.batch).not.toHaveBeenCalled();
    });

    it.each([
      { amount: '2.50' },
      { asset: 'BTC' },
      { referenceId: 'different-customer' },
      { referenceType: 'OTHER_REWARD' },
    ])('rejects changed original terms on replay: %j', async (changed) => {
      const bridge = replayBridge(original);
      await expect(new SqliteFinancialCommandGateway(bridge).credit({ ...command, ...changed }))
        .rejects.toThrow('Idempotency key belongs to different ledger terms');
      expect(bridge.batch).not.toHaveBeenCalled();
    });

    it('does not claim a successful replay without the original persisted posting', async () => {
      const bridge = replayBridge(null);
      await expect(new SqliteFinancialCommandGateway(bridge).credit(command))
        .rejects.toThrow('Idempotency key belongs to different ledger terms');
      expect(bridge.batch).not.toHaveBeenCalled();
    });
  });

  describe("public market pair query validation", () => {
    it.each([undefined, "", "   "])(
      "rejects missing/empty active pair %s without hitting SQLite",
      async (pair) => {
        const bridge = createBridge();
        const gateway = new SqliteFinancialCommandGateway(bridge);
        await expect(
          gateway.getActiveMarketPair(pair as string),
        ).rejects.toThrow(BadRequestException);
        expect(bridge.select).not.toHaveBeenCalled();
      },
    );

    it.each([undefined, "", "   "])(
      "rejects missing/empty Spot book and trades %s without hitting SQLite",
      async (pair) => {
        const bridge = createBridge();
        const gateway = new SqliteFinancialCommandGateway(bridge);
        await expect(gateway.getSpotOrderBook(pair as string)).rejects.toThrow(
          BadRequestException,
        );
        await expect(
          gateway.listSpotTradesForPair(pair as string),
        ).rejects.toThrow(BadRequestException);
        expect(bridge.select).not.toHaveBeenCalled();
      },
    );
  });

  it("executes the Admin mining subscription query against SQLite", async () => {
    const ddl = 'CREATE TABLE "MiningSubscription" ("id" TEXT, "planId" TEXT, "userId" TEXT, "createdAt" TEXT); CREATE TABLE "MiningPlan" ("id" TEXT, "name" TEXT, "currency" TEXT, "dailyYieldDecimal" TEXT, "lockupPeriod" INTEGER); CREATE TABLE "User" ("id" TEXT, "email" TEXT);';
    const bridge = createBridge({
      select: jest.fn(async (sql: string) => ({
        results: sqliteFixtureSelect(ddl, sql),
      })),
    });
    await expect(
      new SqliteFinancialCommandGateway(bridge).listAllMiningSubscriptions(),
    ).resolves.toEqual([]);
  });

  it("returns canonical ledger accounts rather than legacy wallet balances for Admin", async () => {
    const ddl = `
      CREATE TABLE "Wallet" ("id" TEXT, "userId" TEXT, "balance" TEXT, "updatedAt" TEXT);
      CREATE TABLE "LedgerAccount" ("id" TEXT, "userId" TEXT, "asset" TEXT, "scope" TEXT, "status" TEXT, "available" TEXT, "locked" TEXT, "updatedAt" TEXT);
      CREATE TABLE "LedgerPosting" ("id" TEXT, "accountId" TEXT, "asset" TEXT, "kind" TEXT, "amount" TEXT, "referenceId" TEXT, "createdAt" TEXT);
      CREATE TABLE "User" ("id" TEXT, "email" TEXT);
      INSERT INTO "User" VALUES ('user-1', 'u@example.test');
      INSERT INTO "Wallet" VALUES ('legacy', 'user-1', '999', '2026-01-01');
      INSERT INTO "LedgerAccount" VALUES ('account-1', 'user-1', 'USDT', 'MARGIN', 'ACTIVE', '12.50', '2.00', '2026-01-02');
      INSERT INTO "LedgerPosting" VALUES ('posting-1', 'account-1', 'USDT', 'DEBIT', '2.00', 'ref-1', '2026-01-02');
    `;
    const bridge = createBridge({
      select: jest.fn(async (sql: string) => ({
        results: sqliteFixtureSelect(ddl, sql),
      })),
    });
    await expect(
        new SqliteFinancialCommandGateway(bridge).listAdminWallets(),
      ).resolves.toEqual([
        expect.objectContaining({
          id: "account-1",
          userId: "user-1",
          asset: "USDT",
          scope: "MARGIN",
          available: "12.50",
          locked: "2.00",
        }),
      ]);
      await expect(
        new SqliteFinancialCommandGateway(bridge).listAdminLedger(),
      ).resolves.toEqual([
        expect.objectContaining({
          id: "posting-1",
          userId: "user-1",
          asset: "USDT",
          scope: "MARGIN",
          amount: "2.00",
        }),
      ]);
  });

  describe("financial quote freshness", () => {
    const now = Date.parse("2026-10-08T01:00:00Z");
    let clock: jest.SpyInstance;
    let previousThreshold: string | undefined;

    beforeEach(() => {
      previousThreshold = process.env.NEXI_MARKET_STALE_AFTER_MS;
      process.env.NEXI_MARKET_STALE_AFTER_MS = "30000";
      clock = jest.spyOn(Date, "now").mockReturnValue(now);
    });

    afterEach(() => {
      clock.mockRestore();
      if (previousThreshold === undefined)
        delete process.env.NEXI_MARKET_STALE_AFTER_MS;
      else process.env.NEXI_MARKET_STALE_AFTER_MS = previousThreshold;
    });

    const quote = (observedAge: number, receivedAge: number) => ({
      id: "quote-1",
      pairId: "pair-1",
      symbol: "USDHKD",
      provider: "biquote",
      source: "biquote:signalr",
      sequence: "90440",
      price: "7.8",
      state: "LIVE",
      observedAt: new Date(now - observedAge).toISOString(),
      receivedAt: new Date(now - receivedAge).toISOString(),
    });

    it.each([
      [31000, 1000],
      [1000, 31000],
    ])(
      "rejects stale evidence with observation age %i and receipt age %i",
      async (observedAge, receivedAge) => {
        const bridge = createBridge({
          select: jest
            .fn()
            .mockResolvedValue({ results: [quote(observedAge, receivedAge)] }),
        });
        const gateway = new SqliteFinancialCommandGateway(bridge);
        await expect(gateway.getLiveMarketQuote("pair-1")).resolves.toBeNull();
        expect(bridge.batch).not.toHaveBeenCalled();
      },
    );

    it("returns fresh evidence with freshness measured from the older timestamp", async () => {
      const bridge = createBridge({
        select: jest.fn().mockResolvedValue({ results: [quote(2000, 1000)] }),
      });
      const gateway = new SqliteFinancialCommandGateway(bridge);
      await expect(gateway.getLiveMarketQuote("pair-1")).resolves.toMatchObject(
        { freshnessMs: 2000, sequence: "90440" },
      );
      expect(bridge.batch).not.toHaveBeenCalled();
    });
  });

  it("resolves a six-digit NEXI recipient code through D1 without loading a full user record", async () => {
    const bridge = createBridge({
      select: jest.fn().mockResolvedValue({
        results: [
          {
            id: "user-2",
            userCode: 123456,
            email: "recipient@example.test",
            displayName: "Recipient",
            role: "USER",
          },
        ],
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(gateway.getUserByUserCode(123456)).resolves.toMatchObject({
      id: "user-2",
      userCode: 123456,
    });
    expect(bridge.select).toHaveBeenCalledWith(
      expect.stringContaining('WHERE "userCode"=?'),
      [123456],
    );
  });

  it("uses exact decimal strings and an atomic D1 batch for credit", async () => {
    const bridge = createBridge();
    const gateway = new SqliteFinancialCommandGateway(bridge);

    const result = await gateway.credit({
      accountId: "account-1",
      asset: "usdt",
      amount: "0.10",
      referenceType: "TEST",
      referenceId: "credit-1",
      idempotencyKey: "credit-key-1",
    });

    expect(result).toMatchObject({
      accountId: "account-1",
      available: "10",
      locked: "0",
      replayed: false,
    });
    expect(bridge.batch).toHaveBeenCalledTimes(1);
    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.filter(isProjectionGuard)).toHaveLength(4);
    expect(statements).toHaveLength(7);
    expect(statements[3].params).toContain("0.1");
  });

  it("rejects insufficient funds before emitting a financial batch", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        return { results: [{ ...account, available: "0.01" }] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.debit({
        accountId: "account-1",
        asset: "USDT",
        amount: "1",
        referenceType: "TEST",
        referenceId: "debit-1",
        idempotencyKey: "debit-key-1",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("returns a completed idempotent posting without issuing another batch", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency"))
          return {
            results: [
              {
                operation: "CREDIT",
                accountId: "account-1",
                debitPostingId: "posting-1",
                creditPostingId: null,
                id: "idem-1",
              },
            ],
          };
        if (sql.includes('FROM "LedgerPosting"'))
          return { results: [{
            accountId: "account-1", asset: "USDT", amount: "1",
            kind: "CREDIT", referenceType: "TEST", referenceId: "credit-1",
          }] };
        return { results: [account] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.credit({
        accountId: "account-1",
        asset: "USDT",
        amount: "1",
        referenceType: "TEST",
        referenceId: "credit-1",
        idempotencyKey: "credit-key-1",
      }),
    ).resolves.toMatchObject({ postingId: "posting-1", replayed: true });
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("records the single approval posting and guards historical replay with persisted state and posting evidence", () => {
    const source = readFileSync(new URL("../../../backend/src/sqlite/sqlite-financial-command.gateway.ts", import.meta.url), "utf8");
    const approvalStart = source.indexOf("  async approveWithdrawal(");
    const approvalEnd = source.indexOf("  async settleBinaryPosition(", approvalStart);
    const releaseStart = source.indexOf("  async releaseWithdrawal(");
    const releaseEnd = source.indexOf("  private async originalWithdrawalReservation(", releaseStart);
    expect(approvalStart).toBeGreaterThanOrEqual(0);
    expect(approvalEnd).toBeGreaterThan(approvalStart);
    expect(releaseStart).toBeGreaterThanOrEqual(0);
    expect(releaseEnd).toBeGreaterThan(releaseStart);
    const approval = source.slice(approvalStart, approvalEnd);
    const release = source.slice(releaseStart, releaseEnd);
    expect(approval).toContain("GATE2_WITHDRAWAL_APPROVAL");
    expect(approval).toContain("WITHDRAWAL_APPROVED");
    expect(approval).toContain('withdrawal.state !== "APPROVED"');
    expect(approval).toContain("approvalPostings.results.length !== 1");
    expect(approval).toContain("Withdrawal approval audit has no matching internal Ledger posting; debit is not established");
    expect(release).toContain('AND "state" IN (\'PENDING_REVIEW\',\'ADDITIONAL_REVIEW\')');
    expect(source).not.toContain("async completeWithdrawalAtomic(");
    expect(source).not.toContain("async settleWithdrawalAtomic(");
  });

  it("marks overdue loans and emits one idempotent outbox event per transition", async () => {
    const bridge = createBridge({
      select: jest.fn().mockResolvedValue({
        results: [
          { id: "loan-1", userId: "user-1", dueDate: "2026-08-01T00:00:00.000Z" },
          { id: "loan-2", userId: "user-2", dueDate: "2026-08-02T00:00:00.000Z" },
        ],
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
          results: statements.map((_, index) => ({
            success: true,
            meta: { changes: index % 2 === 0 ? 1 : 1 },
          })),
        })),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.markOverdueLoans("2026-09-01T00:00:00.000Z"),
    ).resolves.toEqual({ count: 2 });

    expect(bridge.select).toHaveBeenCalledWith(
      expect.stringContaining('FROM "LoanApplication"'),
      ["2026-09-01T00:00:00.000Z"],
    );
    expect(bridge.batch).toHaveBeenCalledTimes(1);
    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements).toHaveLength(4);
    expect(statements[0].sql).toContain("SET \"status\"='OVERDUE'");
    expect(statements[1].sql).toContain("EventOutbox");
    expect(statements[1].sql).toContain(
      'WHERE EXISTS (SELECT 1 FROM "LoanApplication"',
    );
    expect(statements[1].params).toContain("LOAN_OVERDUE");
    expect(statements[3].params).toContain(
      "event:loan:overdue:loan-2:2026-08-02T00:00:00.000Z",
    );
  });

  it("creates a D1 loan application with a guarded submission outbox event", async () => {
    const bridge = createBridge({
      select: jest.fn().mockResolvedValue({
        results: [
          {
            id: "loan-apply-1",
            userId: "user-1",
            status: "PENDING",
            amountDecimal: "10",
            currency: "USDT",
            term: 30,
            durationDays: 30,
            interestRateDecimal: "0.1",
            totalRepaymentDecimal: "11",
            collateral: null,
            collateralImg: null,
          },
        ],
      }),
      batch: jest.fn().mockResolvedValue({
        results: [
          { success: true, meta: { changes: 1 } },
          { success: true, meta: { changes: 1 } },
        ],
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.applyLoan({
        id: "loan-apply-1",
        userId: "user-1",
        amount: "10",
        currency: "USDT",
        term: 30,
        durationDays: 30,
        interestRate: "0.1",
        totalRepayment: "11",
        productSnapshot: { currency: "USDT", durationDays: 30 },
      }),
    ).resolves.toMatchObject({ id: "loan-apply-1" });

    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements).toHaveLength(2);
    expect(statements[0].sql).toContain("LoanApplication");
    expect(statements[1].sql).toContain("EventOutbox");
    expect(statements[1].params).toContain("LOAN_APPLICATION_SUBMITTED");
  });

  it("rejects changed loan parameters when the deterministic application id already exists", async () => {
    const bridge = createBridge({
      select: jest.fn().mockResolvedValue({
        results: [
          {
            id: "loan-apply-1",
            userId: "user-1",
            amountDecimal: "10",
            currency: "USDT",
            term: 30,
            durationDays: 30,
            interestRateDecimal: "0.1",
            totalRepaymentDecimal: "11",
            collateral: null,
            collateralImg: null,
          },
        ],
      }),
      batch: jest.fn().mockResolvedValue({
        results: [
          { success: true, meta: { changes: 0 } },
          { success: true, meta: { changes: 0 } },
        ],
      }),
    });
    await expect(
      new SqliteFinancialCommandGateway(bridge).applyLoan({
        id: "loan-apply-1",
        userId: "user-1",
        amount: "12",
        currency: "USDT",
        term: 30,
        durationDays: 30,
        interestRate: "0.1",
        totalRepayment: "13.2",
        productSnapshot: { currency: "USDT", durationDays: 30 },
      }),
    ).rejects.toThrow("different parameters");
  });

  it("rejects a changed repayment amount under an existing loan repayment key", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('FROM "LoanApplication"'))
          return {
            results: [
              {
                id: "loan-1",
                userId: "user-1",
                status: "ACTIVE",
                currency: "USDT",
                totalRepaymentDecimal: "11",
              },
            ],
          };
        if (sql.includes('FROM "LoanRepayment" WHERE "id"'))
          return { results: [{ id: "repayment-1", amountDecimal: "2" }] };
        return { results: [] };
      }),
    });
    await expect(
      new SqliteFinancialCommandGateway(bridge).repayLoan({
        userId: "user-1",
        loanId: "loan-1",
        amount: "1",
        idempotencyKey: "loan-repay-key-1",
      }),
    ).rejects.toThrow("different amount");
  });

  it("posts a same-user Wallet transfer once with one Activity and one outbox event", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        if (sql.includes("LedgerAccount"))
          return {
            results: [account, { ...account, id: "account-2", scope: "SPOT" }],
          };
        return { results: [] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const result = await gateway.pairedTransfer({
      debitAccountId: "account-1",
      creditAccountId: "account-2",
      asset: "USDT",
      amount: "1.25",
      referenceType: "WALLET_ACCOUNT_TRANSFER",
      referenceId: "wallet-transfer",
      idempotencyKey: "wallet-transfer-key",
      sameUserTransfer: {
        userId: "user-1",
        fromScope: "MAIN",
        toScope: "SPOT",
      },
    });
    expect(result.replayed).toBe(false);
    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.filter(isProjectionGuard)).toHaveLength(7);
    expect(statements).toHaveLength(12);
    expect(
      statements.filter((statement) =>
        statement.sql.includes('INSERT OR IGNORE INTO "Activity"'),
      ),
    ).toHaveLength(1);
    expect(JSON.parse(String(statements[10].params[10]))).toMatchObject({
      direction: "PAIRED_TRANSFER",
      sourceScope: "MAIN",
      destinationScope: "SPOT",
      sourceAccountId: "account-1",
      destinationAccountId: "account-2",
    });
    expect(statements[11].sql).toContain("EventOutbox");
  });

  it("replays an identical paired transfer and rejects an idempotency collision", async () => {
    let idempotencyLookups = 0;
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency")) {
          idempotencyLookups += 1;
          return idempotencyLookups === 1
            ? { results: [] }
            : {
                results: [
                  {
                    id: "ledger-idem-1",
                    operation: "PAIRED_TRANSFER",
                    accountId: "account-1",
                    debitPostingId: "debit-1",
                    creditPostingId: "credit-1",
                  },
                ],
              };
        }
        if (sql.includes('FROM "LedgerPosting"'))
          return {
            results: [
              {
                id: "debit-1",
                accountId: "account-1",
                asset: "USDT",
                amount: "1.25",
                referenceType: "WALLET_ACCOUNT_TRANSFER",
                referenceId: "wallet-transfer",
              },
              {
                id: "credit-1",
                accountId: "account-2",
                asset: "USDT",
                amount: "1.25",
                referenceType: "WALLET_ACCOUNT_TRANSFER",
                referenceId: "wallet-transfer",
              },
            ],
          };
        if (sql.includes("LedgerAccount"))
          return {
            results: [account, { ...account, id: "account-2", scope: "SPOT" }],
          };
        return { results: [] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const command = {
      debitAccountId: "account-1",
      creditAccountId: "account-2",
      asset: "USDT",
      amount: "1.25",
      referenceType: "WALLET_ACCOUNT_TRANSFER",
      referenceId: "wallet-transfer",
      idempotencyKey: "wallet-transfer-key",
      sameUserTransfer: {
        userId: "user-1",
        fromScope: "MAIN",
        toScope: "SPOT",
      },
    };
    await gateway.pairedTransfer(command);
    expect((await gateway.pairedTransfer(command)).replayed).toBe(true);
    await expect(
      gateway.pairedTransfer({ ...command, amount: "1.5" }),
    ).rejects.toThrow("Idempotency key belongs to another financial transfer");
    expect(bridge.batch).toHaveBeenCalledTimes(1);
  });

  it("rejects a same-user transfer whose account owner or scope does not match", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        if (sql.includes("LedgerAccount"))
          return {
            results: [account, { ...account, id: "account-2", scope: "SPOT" }],
          };
        return { results: [] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(
      gateway.pairedTransfer({
        debitAccountId: "account-1",
        creditAccountId: "account-2",
        asset: "USDT",
        amount: "1",
        referenceType: "WALLET_ACCOUNT_TRANSFER",
        referenceId: "wallet-transfer",
        idempotencyKey: "wallet-transfer-key",
        sameUserTransfer: {
          userId: "user-2",
          fromScope: "MAIN",
          toScope: "SPOT",
        },
      }),
    ).rejects.toThrow("Wallet transfer account ownership or scope mismatch");
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("rejects a same-user transfer when available funds are insufficient", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        if (sql.includes("LedgerAccount"))
          return {
            results: [
              { ...account, available: "0.5", locked: "10" },
              { ...account, id: "account-2", scope: "SPOT" },
            ],
          };
        return { results: [] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(
      gateway.pairedTransfer({
        debitAccountId: "account-1",
        creditAccountId: "account-2",
        asset: "USDT",
        amount: "1",
        referenceType: "WALLET_ACCOUNT_TRANSFER",
        referenceId: "wallet-transfer",
        idempotencyKey: "wallet-transfer-key",
        sameUserTransfer: {
          userId: "user-1",
          fromScope: "MAIN",
          toScope: "SPOT",
        },
      }),
    ).rejects.toThrow("Insufficient available funds");
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("keeps the internal transfer record and audit in the same D1 batch", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        if (sql.includes("LedgerAccount"))
          return {
            results: [
              account,
              { ...account, id: "account-2", userId: "user-2" },
            ],
          };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
          results: statements.map((_, index) => ({
            success: true,
            meta: { changes: [1, 3, 5, 6, 11].includes(index) ? 1 : 0 },
          })),
        })),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await gateway.pairedTransfer({
      debitAccountId: "account-1",
      creditAccountId: "account-2",
      asset: "USDT",
      amount: "1.25",
      referenceType: "TRANSFER",
      referenceId: "transfer-1",
      idempotencyKey: "transfer-key-1",
      internalTransfer: {
        transferId: "transfer-1",
        fromUserId: "user-1",
        toUserId: "user-2",
      },
    });

    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.filter(isProjectionGuard)).toHaveLength(11);
    expect(statements).toHaveLength(16);
    expect(statements[11].sql).toContain("Gate2InternalTransfer");
    expect(statements[12].sql).toContain("TRANSFER_PAIRED");
    expect(statements[13].sql).toContain("TRANSFER_RECEIVED");
    expect(statements[14].sql).toContain("GATE2_INTERNAL_TRANSFER_RECEIVED");
    expect(statements[15].sql).toContain("EventOutbox");
  });

  it("reserves funds and creates a Spot order in the same D1 batch", async () => {
    let orderLookup = 0;
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("Gate2SpotOrder")) {
          orderLookup += 1;
          return {
            results:
              orderLookup > 1
                ? [{ id: "order-1", userId: "user-1", status: "OPEN" }]
                : [],
          };
        }
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        if (sql.includes("LedgerAccount")) return { results: [account] };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => logicalBatchResults(statements, index => [1, 3, 7].includes(index) ? 1 : 0)),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    const result = await gateway.reserveSpotOrder({
      userId: "user-1",
      pair: "BTCUSDT",
      baseAsset: "BTC",
      quoteAsset: "USDT",
      side: "BUY",
      type: "LIMIT",
      amount: "0.1",
      price: "100",
      stopPrice: null,
      reserveAsset: "USDT",
      reserveScope: "MAIN",
      reservedAmount: "9.01",
      feeRate: "0.001",
      idempotencyKey: "spot-order-key-1",
      correlationId: "spot-order-key-1",
    });

    expect(result).toEqual(
      expect.objectContaining({ id: "order-1", status: "OPEN" }),
    );
    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(statements).toHaveLength(9);
    expect(statements[1].sql).toContain("LedgerAccount");
    expect(statements[7].sql).toContain("Gate2SpotOrder");
    expect(statements[7].params).toContain("BTCUSDT");
    expect(statements[8].sql).toContain("EventOutbox");
  });

  it("replays a Spot reservation only when the original order terms match", async () => {
    const order = {
      id: "order-1",
      userId: "user-1",
      pair: "BTCUSDT",
      baseAsset: "BTC",
      quoteAsset: "USDT",
      side: "BUY",
      type: "LIMIT",
      amount: "0.1",
      price: "100",
      stopPrice: null,
      reserveAsset: "USDT",
      reserveScope: "MAIN",
      reservedAmount: "9.01",
      feeRate: "0.001",
      correlationId: "spot-order-key-1",
      idempotencyKey: "spot-order-key-1",
      status: "OPEN",
    };
    const bridge = createBridge({
      select: jest
        .fn()
        .mockImplementation(async (sql: string) =>
          sql.includes("Gate2SpotOrder")
            ? { results: [order] }
            : { results: [] },
        ),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const command = {
      userId: "user-1",
      pair: "BTCUSDT",
      baseAsset: "BTC",
      quoteAsset: "USDT",
      side: "BUY",
      type: "LIMIT",
      amount: "0.10",
      price: "100.00",
      stopPrice: null,
      reserveAsset: "USDT",
      reserveScope: "MAIN",
      reservedAmount: "9.010",
      feeRate: "0.0010",
      idempotencyKey: "spot-order-key-1",
      correlationId: "spot-order-key-1",
    };
    await expect(gateway.reserveSpotOrder(command)).resolves.toMatchObject({
      id: "order-1",
    });
    await expect(
      gateway.reserveSpotOrder({ ...command, amount: "0.2" }),
    ).rejects.toThrow("idempotency key was reused");
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("atomically borrows before reserving the margin entry order", async () => {
    let orderLookup = 0;
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("Gate2SpotOrder")) {
          orderLookup += 1;
          return {
            results: orderLookup > 1 ? [{ id: "order-1", status: "OPEN" }] : [],
          };
        }
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        if (sql.includes("LedgerAccount"))
          return {
            results: [{ ...account, scope: "MARGIN", available: "25.00" }],
          };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => logicalBatchResults(statements, index => [1, 3, 8, 10, 14].includes(index) ? 1 : 0)),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await gateway.reserveSpotOrder({
      userId: "user-1",
      pair: "BTCUSDT",
      baseAsset: "BTC",
      quoteAsset: "USDT",
      side: "SELL",
      type: "LIMIT",
      amount: "1.25",
      price: "100",
      stopPrice: null,
      reserveAsset: "BTC",
      reserveScope: "MARGIN",
      reservedAmount: "1.25",
      feeRate: "0.001",
      idempotencyKey: "margin-entry-key-1",
      correlationId: "margin-entry-key-1",
      borrow: {
        accountId: "account-1",
        asset: "BTC",
        amount: "1.25",
        referenceType: "SPOT_MARGIN_BORROW",
        referenceId: "margin-open-1",
        idempotencyKey: "margin:borrow:margin-open-1",
        correlationId: "margin-open-1",
        economicGroup: "margin-account-1",
      },
    });

    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(statements).toHaveLength(16);
    expect(statements[0].sql).toContain("LedgerIdempotency");
    expect(statements[3].sql).toContain("LedgerPosting");
    expect(statements[7].sql).toContain("LedgerIdempotency");
    expect(statements[14].sql).toContain("Gate2SpotOrder");
  });

  it("repays only an owned canceled and unfilled Margin borrow in one guarded ledger batch", async () => {
    const marginAccount = {
      ...account,
      scope: "MARGIN",
      available: "60",
      locked: "0",
    };
    const original = {
      id: "borrow-posting-1",
      accountId: "account-1",
      asset: "USDT",
      amount: "10",
      correlationId: "margin-open-old",
      economicGroup: "isolated-margin-1",
    };
    const order = {
      id: "entry-order-old",
      status: "CANCELED",
      filled: "0",
      reservedAmount: "0",
    };
    let recorded: { id: string; accountId: string; asset: string; amount: string; kind: string; referenceType: string; referenceId: string; key: string } | undefined;
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string, params: unknown[]) => {
        if (sql.includes('FROM "LedgerPosting" WHERE "id"=? AND "idempotencyKey"=?')) {
          return { results: recorded && params[0] === recorded.id && params[1] === recorded.key ? [recorded] : [] };
        }
        if (sql.includes('FROM "LedgerPosting" p JOIN'))
          return { results: [original] };
        if (sql.includes('FROM "Gate2SpotOrder"')) return { results: [order] };
        if (sql.includes('FROM "LedgerIdempotency"'))
          return {
            results: recorded
              ? [
                  {
                    operation: "DEBIT",
                    accountId: "account-1",
                    debitPostingId: recorded.id,
                  },
                ]
              : [],
          };
        if (sql.includes('FROM "LedgerAccount"'))
          return { results: [marginAccount] };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => {
          const posting = statements.filter(statement => !isProjectionGuard(statement))[3].params!.map(String);
          const [id, accountId, asset, kind, amount, , , referenceType, referenceId, key] = posting;
          recorded = { id, accountId, asset, kind, amount, referenceType, referenceId, key };
          return logicalBatchResults(statements, index => [1, 3, 7].includes(index) ? 1 : 0);
        }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await gateway.repayUnmatchedMarginBorrow("user-1", "margin-open-old");
    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.filter(isProjectionGuard)).toHaveLength(5);
    expect(statements).toHaveLength(8);
    expect(statements[0].sql).toContain(
      'NOT EXISTS (\n          SELECT 1 FROM "SpotMarginPosition"',
    );
    expect(statements[0].sql).toContain('"Gate2SpotTrade"');
    expect(statements[0].sql).toContain(
      '"SPOT_MARGIN_BORROW"'.replaceAll('"', "'"),
    );
    expect(statements[3].params).toContain("SPOT_MARGIN_ORPHAN_REPAYMENT");
    expect(statements[7].sql).toContain('"EventOutbox"');
    await expect(
      gateway.repayUnmatchedMarginBorrow("user-1", "margin-open-old"),
    ).resolves.toMatchObject({ replayed: true });
    expect(bridge.batch).toHaveBeenCalledTimes(1);
  });

  it("rejects repayment when a Margin entry was not fully canceled and released", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('FROM "LedgerPosting" p JOIN'))
          return {
            results: [
              {
                id: "borrow-1",
                accountId: "account-1",
                asset: "USDT",
                amount: "10",
                correlationId: "original",
                economicGroup: null,
              },
            ],
          };
        if (sql.includes('FROM "Gate2SpotOrder"'))
          return {
            results: [
              {
                id: "entry-1",
                status: "OPEN",
                filled: "0",
                reservedAmount: "10",
              },
            ],
          };
        return { results: [] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(
      gateway.repayUnmatchedMarginBorrow("user-1", "margin-open-old"),
    ).rejects.toThrow("Margin entry must be canceled");
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("matches crossing Spot orders with one atomic D1 batch and no incompatible locking syntax", async () => {
    const buy = {
      id: "buy-1",
      userId: "buyer-1",
      pair: "BTCUSDT",
      baseAsset: "BTC",
      quoteAsset: "USDT",
      side: "BUY",
      status: "OPEN",
      type: "LIMIT",
      amount: "1",
      filled: "0",
      remaining: "1",
      price: "100",
      reservedAmount: "100.1",
      feeRate: "0.001",
      reserveAsset: "USDT",
      reserveScope: "MAIN",
      createdAt: "2026-08-27T00:00:00.000Z",
    };
    const sell = {
      id: "sell-1",
      userId: "seller-1",
      pair: "BTCUSDT",
      baseAsset: "BTC",
      quoteAsset: "USDT",
      side: "SELL",
      status: "OPEN",
      type: "LIMIT",
      amount: "1",
      filled: "0",
      remaining: "1",
      price: "99",
      reservedAmount: "1",
      feeRate: "0.001",
      reserveAsset: "BTC",
      reserveScope: "MAIN",
      createdAt: "2026-08-27T00:00:01.000Z",
    };
    const accounts = [
      {
        ...account,
        id: "buyer-usdt",
        userId: "buyer-1",
        asset: "USDT",
        locked: "100.1",
      },
      {
        ...account,
        id: "seller-btc",
        userId: "seller-1",
        asset: "BTC",
        available: "0",
        locked: "1",
      },
      {
        ...account,
        id: "buyer-btc",
        userId: "buyer-1",
        asset: "BTC",
        available: "0",
      },
      {
        ...account,
        id: "seller-usdt",
        userId: "seller-1",
        asset: "USDT",
        available: "0",
      },
    ];
    let tradeLookup = 0;
    const bridge = createBridge({
      select: jest
        .fn()
        .mockImplementation(async (sql: string, params: unknown[] = []) => {
          if (sql.includes("Gate2SpotTrade")) {
            tradeLookup += 1;
            return tradeLookup === 1
              ? { results: [] }
              : { results: [{ id: "trade-1", pair: "BTCUSDT", amount: "1" }] };
          }
          if (sql.includes('FROM "Gate2SpotOrder"'))
            return { results: [buy, sell] };
          if (sql.includes('WHERE "userId" = ?')) {
            const user = String(params[0]);
            const asset = String(params[1]);
            return {
              results: accounts
                .filter((row) => row.userId === user && row.asset === asset)
                .slice(0, 1),
            };
          }
          if (sql.includes('FROM "LedgerAccount"'))
            return { results: accounts };
          return { results: [] };
        }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) =>
          logicalBatchResults(statements, index =>
            ({ 2: 1, 3: 1, 4: 1, 5: 1, 7: 5, 8: 1, 9: 5, 10: 1, 11: 2, 12: 2, 13: 1 } as Record<number, number>)[index] ?? 0
          )),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    const result = await gateway.matchSpotOrder({ pair: "BTCUSDT" });

    expect(result).toEqual(
      expect.objectContaining({ id: "trade-1", pair: "BTCUSDT", amount: "1" }),
    );
    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.some(isProjectionGuard)).toBe(true);
    expect(statements).toHaveLength(14);
    for (const [, statement] of physical.entries()) {
      expect(statement.params ?? []).toHaveLength(
        statement.sql.match(/\?/g)?.length ?? 0,
      );
    }
    expect(statements[12].sql).toContain("Gate2SpotOrder");
    expect(statements[13].sql).toContain('"EventOutbox"');
  });

  it("credits a deposit with ledger, guarded state, audit, and outbox in one batch", async () => {
    const deposit = {
      id: "deposit-atomic-1",
      userId: "user-1",
      asset: "USDT",
      amount: "2.50",
      confirmations: 12,
      requiredConfirmations: 6,
      state: "CONFIRMING",
      creditPostingId: null,
    };
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("Gate2Deposit")) return { results: [deposit] };
        if (sql.includes("LedgerAccount")) return { results: [account] };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
          ...logicalBatchResults(statements, index => [0, 1, 3, 4, 5, 6, 8, 9, 10].includes(index) ? 1 : 0),
        })),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.creditDepositAtomic("deposit-atomic-1", "operator-confirmed"),
    ).resolves.toMatchObject({ id: "deposit-atomic-1" });

    expect(bridge.batch).toHaveBeenCalledTimes(1);
    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.some(isProjectionGuard)).toBe(true);
    expect(statements).toHaveLength(11);
    expect(statements[1].sql).toContain('"available"=?');
    expect(statements[6].sql).toContain("SET \"state\"='CREDITED'");
    expect(statements[8].sql).toContain("Gate2OperationAudit");
    expect(statements[9].sql).toContain('INSERT OR IGNORE INTO "Activity"');
    expect(statements[9].params).toContain("deposit-atomic-1");
    expect(statements[10].sql).toContain("EventOutbox");
  });

  it("rejects a deposit atomically and publishes a replay-safe outbox event", async () => {
    const deposit = {
      id: "deposit-reject-1",
      userId: "user-1",
      asset: "USDT",
      amount: "2.50",
      confirmations: 1,
      requiredConfirmations: 6,
      state: "CONFIRMING",
      creditPostingId: null,
    };
    const bridge = createBridge({
      select: jest
        .fn()
        .mockImplementation(async (sql: string) =>
          sql.includes("Gate2Deposit")
            ? { results: [deposit] }
            : { results: [] },
        ),
      batch: jest.fn().mockImplementation(async (statements: SqliteBridgeBatchStatement[]) =>
        logicalBatchResults(statements, index => index === 1 ? 0 : 1)),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.rejectDepositAtomic(
        "deposit-reject-1",
        "invalid proof",
        "admin-1",
        "reject-key-1",
      ),
    ).resolves.toMatchObject({ id: "deposit-reject-1" });

    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.some(isProjectionGuard)).toBe(true);
    expect(statements).toHaveLength(5);
    expect(statements[0].sql).toContain("SET \"state\"='REJECTED'");
    expect(statements[2].sql).toContain("Gate2OperationAudit");
    expect(statements[4].sql).toContain("EventOutbox");
    expect(statements[4].params).toContain(
      "event:deposit:reject:deposit-reject-1",
    );
  });

  it("freezes active accounts with the dedicated ADMIN_FROZEN state", async () => {
    const bridge = createBridge({
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
          results: statements.map(() => ({
            success: true,
            meta: { changes: 1 },
          })),
        })),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.setUserLedgerFreeze({
        userId: "user-1",
        frozen: true,
        reason: "security review",
        idempotencyKey: "freeze-1",
        adminId: "admin-1",
      }),
    ).resolves.toMatchObject({ frozen: true, replayed: false });

    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[0].sql).toContain('"status"=?');
    expect(statements[0].params).toEqual(["ADMIN_FROZEN", "user-1", "ACTIVE"]);
  });

  it("does not unfreeze ledger accounts held by another restriction", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('"EventOutbox"')) return { results: [] };
        if (sql.includes('"LedgerAccount"')) return { results: [] };
        return { results: [] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.setUserLedgerFreeze({
        userId: "user-1",
        frozen: false,
        reason: "review complete",
        idempotencyKey: "unfreeze-1",
        adminId: "admin-1",
      }),
    ).rejects.toThrow("No ledger accounts are eligible");
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("rejects an Admin debit that would make available funds negative", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('"LedgerIdempotency"')) return { results: [] };
        if (sql.includes('"LedgerAccount"'))
          return { results: [{ ...account, available: "1.00" }] };
        return { results: [] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.applyAdminFinancialCorrection({
        userId: "user-1",
        asset: "USDT",
        scope: "MAIN",
        amount: "2",
        direction: "DEBIT",
        idempotencyKey: "corr-insufficient",
        reason: "correct balance",
        adminId: "admin-1",
      }),
    ).rejects.toThrow("cannot satisfy the requested mutation");
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("replays an identical Admin correction once and rejects changed parameters", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('"LedgerAccount"')) return { results: [account] };
        if (sql.includes('"LedgerIdempotency"'))
          return {
            results: [
              {
                id: "idem-1",
                operation: "CREDIT",
                accountId: "account-1",
                debitPostingId: "posting-1",
                creditPostingId: null,
              },
            ],
          };
        if (sql.includes('"LedgerPosting"'))
          return {
            results: [
              {
                accountId: "account-1",
                asset: "USDT",
                kind: "CREDIT",
                amount: "2",
                referenceId: "admin-correction:corr-replay",
                metadata: JSON.stringify({ reason: "reconcile", adminId: "admin-1" }),
              },
            ],
          };
        if (sql.includes('"AdminAuditLog"')) return { results: [{
          id: "audit-replay-1",
          details: JSON.stringify({
            userId: "user-1", asset: "USDT", scope: "MAIN",
            amount: "2", direction: "CREDIT", reason: "reconcile",
            adminId: "admin-1", idempotencyKey: "corr-replay",
            postingId: "posting-1",
          }),
        }] };
        return { results: [] };
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const command = {
      userId: "user-1",
      asset: "USDT",
      scope: "MAIN" as const,
      amount: "2",
      direction: "CREDIT" as const,
      idempotencyKey: "corr-replay",
      reason: "reconcile",
      adminId: "admin-1",
    };

    await expect(
      gateway.applyAdminFinancialCorrection(command),
    ).resolves.toMatchObject({ replayed: true, auditId: "audit-replay-1" });
    await expect(
      gateway.applyAdminFinancialCorrection(command),
    ).resolves.toMatchObject({ replayed: true, auditId: "audit-replay-1" });
    await expect(
      gateway.applyAdminFinancialCorrection({ ...command, amount: "3" }),
    ).rejects.toThrow("idempotency key was reused with different parameters");
    await expect(
      gateway.applyAdminFinancialCorrection({ ...command, adminId: "another-admin" }),
    ).rejects.toThrow("idempotency key was reused with different parameters");
    expect(bridge.batch).not.toHaveBeenCalled();
  });

  it("guards a concurrent Admin correction against a stale account balance", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('"LedgerIdempotency"')) return { results: [] };
        if (sql.includes('"LedgerAccount"')) return { results: [account] };
        return { results: [] };
      }),
      batch: jest.fn().mockResolvedValue({
        results: [
          { success: true, meta: { changes: 1 } },
          { success: true, meta: { changes: 0 } },
          { success: true, meta: { changes: 0 } },
        ],
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.applyAdminFinancialCorrection({
        userId: "user-1",
        asset: "USDT",
        scope: "MAIN",
        amount: "2",
        direction: "CREDIT",
        idempotencyKey: "corr-concurrent",
        reason: "reconcile",
        adminId: "admin-1",
      }),
    ).rejects.toThrow();
    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[1].sql).toContain('"available"=?');
    expect(statements[1].sql).toContain("\"status\"='ACTIVE'");
  });

  it("rejects an Admin correction to an ADMIN_FROZEN account", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('"LedgerIdempotency"')) return { results: [] };
        if (sql.includes('"LedgerAccount"'))
          return { results: [{ ...account, status: "ADMIN_FROZEN" }] };
        return { results: [] };
      }),
      batch: jest.fn().mockResolvedValue({
        results: Array.from({ length: 9 }, () => ({
          success: true,
          meta: { changes: 0 },
        })),
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.applyAdminFinancialCorrection({
        userId: "user-1",
        asset: "USDT",
        scope: "MAIN",
        amount: "2",
        direction: "CREDIT",
        idempotencyKey: "corr-frozen",
        reason: "reconcile",
        adminId: "admin-1",
      }),
    ).rejects.toThrow();
    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[0].sql).toContain("\"status\"='ACTIVE'");
    expect(statements[1].sql).toContain("\"status\"='ACTIVE'");
  });

  it("executes a direct Admin financial correction atomically without governance approval", async () => {
    let statements: SqliteBridgeBatchStatement[] = [];
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes("LedgerIdempotency")) return { results: [] };
        if (sql.includes("LedgerAccount")) return { results: [account] };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (batch: SqliteBridgeBatchStatement[]) => {
          statements = batch;
          return {
            results: batch.map((_, index) => ({
              success: true,
              meta: { changes: [1, 3, 11, 13].includes(index) ? 1 : 0 },
            })),
          };
        }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const result = await gateway.applyAdminFinancialCorrection({
      userId: "user-1",
      asset: "USDT",
      scope: "MAIN",
      amount: "2",
      direction: "CREDIT",
      idempotencyKey: "corr-1",
      reason: "reconcile",
      adminId: "admin-executor",
    });
    expect(result.replayed).toBe(false);
    expect(typeof result.auditId).toBe("string");
    const auditInsert = statements.find((statement) => statement.sql.includes('"AdminAuditLog"'));
    expect(result.auditId).toBe(auditInsert?.params[0]);
    const requiredGuards = statements.filter(statement => statement.sql.includes('"LedgerIdempotency"') && statement.sql.includes('WHERE changes() = 0'));
    expect(requiredGuards).toHaveLength(7); // Existing balance transition guard and six required projection guards.
    expect(statements[4].params[1]).toBe('REQUIRED_PROJECTION_3');
    expect(statements[14].params[1]).toBe('REQUIRED_PROJECTION_8');
    expect(statements).toHaveLength(15);
    const activity = statements.find((statement) => statement.sql.includes('"Activity"'));
    expect(activity).toBeDefined();
    expect(activity!.params).toHaveLength((activity!.sql.match(/\?/g) ?? []).length);
    const sql = statements.map((statement) => statement.sql).join("\n");
    expect(sql).toContain('"LedgerPosting"');
    expect(sql).toContain('"Activity"');
    expect(sql).toContain('"AdminAuditLog"');
    expect(sql).toContain('"EventOutbox"');
    expect(sql).not.toContain('"AdminGovernanceCommand"');
  });

  it("updates canonical D1 currency controls with audit and outbox evidence", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('SELECT "id" FROM "AdminAuditLog"'))
          return { results: [{ id: "currency-audit-1" }] };
        if (sql.includes('FROM "Currency" WHERE "id"=?')) {
          return {
            results: [
              {
                id: 1,
                symbol: "USDT",
                minDeposit: 10,
                maxDeposit: 10000,
                depositEnabled: 1,
                withdrawEnabled: 1,
              },
            ],
          };
        }
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
          results: statements.map(() => ({
            success: true,
            meta: { changes: 1 },
          })),
        })),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.updateAdminCurrency({
        id: 1,
        patch: { minDeposit: 25, maxDeposit: 5000, depositEnabled: false },
        adminId: "admin-1",
        reason: "adjust wallet limits",
        idempotencyKey: "currency-config-12345678",
      }),
    ).resolves.toMatchObject({ id: 1, symbol: "USDT" });

    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(
      statements.some((statement) =>
        statement.sql.includes('UPDATE "Currency"'),
      ),
    ).toBe(true);
    expect(
      statements.some((statement) =>
        statement.sql.includes('INSERT OR IGNORE INTO "EventOutbox"'),
      ),
    ).toBe(true);
    expect(
      statements.some((statement) =>
        statement.sql.includes('INSERT INTO "AdminAuditLog"'),
      ),
    ).toBe(true);
  });

  it("does not emit currency audit or outbox when the symbol already exists", async () => {
    const bridge = createBridge({
      batch: jest.fn().mockResolvedValue({
        results: [
          { success: true, meta: { changes: 0 } },
          { success: true, meta: { changes: 0 } },
          { success: true, meta: { changes: 0 } },
        ],
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      (gateway as any).createAdminCurrency({
        symbol: "BTC",
        name: "Bitcoin",
        adminId: "admin-1",
        reason: "Configure the BTC wallet asset",
        idempotencyKey: "wallet-currency-btc-conflict",
      }),
    ).rejects.toThrow("Currency symbol already exists");

    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[1].sql).toContain("WHERE changes()=1");
    expect(statements[2].sql).toContain("changes()=1");
  });

  it("defaults new Wallet currencies to disabled with canonical configuration defaults", () => {
    const gateway = new SqliteFinancialCommandGateway(createBridge());
    expect(
      (gateway as any).adminCurrencyPayload({
        symbol: " usdt ",
        name: " Tether ",
        adminId: "admin-1",
        reason: "Configure the Tether wallet asset",
        idempotencyKey: "wallet-currency-usdt-0001",
      }),
    ).toEqual({
      symbol: "USDT",
      name: "Tether",
      logo: null,
      rate: "1.0",
      minDeposit: "10.0",
      maxDeposit: "10000.0",
      minWithdrawal: "10.0",
      maxWithdrawal: "10000.0",
      withdrawalFee: "1.0",
      depositEnabled: false,
      withdrawEnabled: false,
      confirmationCount: 3,
      decimals: 18,
      isActive: false,
    });
  });

  it("creates and updates Mining plans through D1 with Admin audit and EventOutbox", async () => {
    const plan = {
      id: "plan-1",
      name: "Basic",
      currency: "USDT",
      lockupPeriod: 7,
      dailyYield: "0.02",
      dailyYieldDecimal: "0.02",
      minDeposit: "10",
      minDepositDecimal: "10",
      maxDeposit: "100",
      maxDepositDecimal: "100",
      isActive: 0,
    };
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('FROM "AdminAuditLog"')) return { results: [] };
        if (sql.includes('FROM "MiningPlan"')) return { results: [plan] };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
          results: statements.map(() => ({
            success: true,
            meta: { changes: 1 },
          })),
        })),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const command = {
      id: "plan-1",
      name: "Basic",
      currency: "USDT",
      lockupPeriod: 7,
      dailyYield: "0.02",
      minDeposit: "10",
      maxDeposit: "100",
      isActive: false,
      adminId: "admin-1",
      reason: "reviewed plan change",
      idempotencyKey: "mining-plan-key-01",
    };

    await expect(gateway.createMiningPlan(command)).resolves.toMatchObject({
      id: "plan-1",
    });
    await expect(gateway.updateMiningPlan(command)).resolves.toMatchObject({
      id: "plan-1",
    });

    const createStatements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const updateStatements = (bridge.batch as jest.Mock).mock
      .calls[1][0] as SqliteBridgeBatchStatement[];
    for (const statements of [createStatements, updateStatements]) {
      expect(statements).toHaveLength(3);
      expect(statements[1].sql).toContain('INSERT INTO "AdminAuditLog"');
      expect(statements[2].sql).toContain(
        'INSERT OR IGNORE INTO "EventOutbox"',
      );
      expect(statements[2].sql).toContain("changes()=1");
      const audit = JSON.parse(String(statements[1].params[4]));
      expect(audit.reason).toBe(command.reason);
      expect(audit.idempotencyKey).toBe(command.idempotencyKey);
    }
    expect(createStatements[0].sql).toContain(
      'INSERT OR IGNORE INTO "MiningPlan"',
    );
    expect(updateStatements[0].sql).toContain('UPDATE "MiningPlan"');
    expect(createStatements[0].params).toContain(0);
    expect(createStatements[0].sql).toContain('(SELECT COUNT(*) FROM "MiningPlan") < 7');
    expect(updateStatements[0].params).toContain(0);
  });

  it("rejects an eighth Mining plan at the SQLite write boundary, including disabled plan count", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('FROM "AdminAuditLog"')) return { results: [] };
        if (sql.includes('COUNT(*) AS "count" FROM "MiningPlan"')) return { results: [{ count: 7 }] };
        return { results: [] };
      }),
      batch: jest.fn().mockResolvedValue({
        results: [
          { meta: { changes: 0 } },
          { meta: { changes: 0 } },
          { meta: { changes: 0 } },
        ],
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const command = {
      id: "plan-8",
      name: "Plan 8",
      currency: "USDT",
      lockupPeriod: 7,
      dailyYield: "0.02",
      minDeposit: "10",
      maxDeposit: "100",
      isActive: false,
      adminId: "admin-1",
      reason: "reviewed plan change",
      idempotencyKey: "mining-plan-key-08",
    };

    await expect(gateway.createMiningPlan(command)).rejects.toThrow(
      "Mining plans are limited to 7 total, including disabled plans",
    );
    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[0].sql).toContain('(SELECT COUNT(*) FROM "MiningPlan") < 7');
    expect(statements[0].sql).not.toContain('WHERE "isActive"=1');
  });

  it("keeps inactive Mining plans visible to Admin without exposing them in the Public list", async () => {
    const bridge = createBridge({
      select: jest
        .fn()
        .mockResolvedValue({ results: [{ id: "inactive-plan", isActive: 0 }] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(gateway.listAdminMiningPlans()).resolves.toEqual([
      { id: "inactive-plan", isActive: 0 },
    ]);
    expect(bridge.select).toHaveBeenCalledWith(
      expect.not.stringContaining('WHERE "isActive"=1'),
    );
  });

  it("lists disabled loan plans for Admin while retaining the Public active-only query", async () => {
    const bridge = createBridge({
      select: jest.fn().mockResolvedValue({ results: [{ id: "disabled-loan", isActive: 0 }] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(gateway.listAdminLoanPlans()).resolves.toEqual([
      { id: "disabled-loan", isActive: 0 },
    ]);
    expect(bridge.select).toHaveBeenCalledWith(
      expect.not.stringContaining('WHERE "isActive"=1'),
      [],
    );
  });

  it("renames a Binary duration through a versioned D1 config update with audit and outbox", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (
          sql.includes('FROM "Gate2BinaryConfiguration"') &&
          sql.includes('ORDER BY "version" DESC')
        ) {
          return {
            results: [
              {
                id: "cfg-60",
                pair: "BTCUSDT",
                durationSeconds: 60,
                payoutRate: "0.85",
                lossRate: "0",
                minStake: "1",
                maxStake: "1000",
                settlementDelaySeconds: 0,
                version: 3,
                enabled: 1,
              },
            ],
          };
        }
        if (sql.includes('SELECT "id" FROM "Gate2BinaryConfiguration"'))
          return { results: [] };
        if (sql.includes('WHERE "id"=?'))
          return {
            results: [
              {
                id: "cfg-next",
                pair: "BTCUSDT",
                durationSeconds: 90,
                version: 4,
                enabled: 1,
              },
            ],
          };
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => ({
          results: statements.map(() => ({
            success: true,
            meta: { changes: 1 },
          })),
        })),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.updateBinaryConfiguration({
        pair: "BTCUSDT",
        sourceDurationSeconds: 60,
        durationSeconds: 90,
        payoutRate: 0.88,
        minStake: 5,
        maxStake: 500,
        enabled: true,
        adminId: "admin-1",
        reason: "edit option box",
        idempotencyKey: "binary-config-12345678",
      }),
    ).resolves.toMatchObject({ durationSeconds: 90, version: 4 });

    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.some(isProjectionGuard)).toBe(true);
    expect(statements[0].sql).toContain('UPDATE "Gate2BinaryConfiguration"');
    expect(statements[1].sql).toContain(
      'INSERT INTO "Gate2BinaryConfiguration"',
    );
    expect(
      statements.some((statement) => statement.sql.includes("AdminAuditLog")),
    ).toBe(true);
    expect(
      statements.some((statement) => statement.sql.includes("EventOutbox")),
    ).toBe(true);
  });

  it("keeps Wallet funding capability independent from market capabilities", async () => {
    const bridge = createBridge({
      select: jest
        .fn()
        .mockResolvedValue({ results: [{ id: "wallet-network-1" }] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(
      gateway.hasAssetCapability("USDT", "TRC20", "deposit"),
    ).resolves.toBe(true);
    const [sql, params] = (bridge.select as jest.Mock).mock.calls[0];
    expect(sql).toContain('FROM "Currency"');
    expect(sql).toContain('JOIN "WalletNetwork"');
    expect(sql).not.toContain("MarketAsset");
    expect(params).toEqual(["USDT", "TRC20"]);
  });

  it("creates Wallet networks disabled with atomic Admin audit and outbox", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('SELECT "id" FROM "AdminAuditLog"'))
          return { results: [{ id: "wallet-network-audit-1" }] };
        if (sql.includes('FROM "AdminAuditLog"')) return { results: [] };
        if (sql.includes('FROM "Currency"')) return { results: [{ id: 3 }] };
        if (sql.includes('FROM "WalletNetwork"'))
          return { results: [{ id: "network-1", code: "BASE", isActive: 0 }] };
        return { results: [] };
      }),
      batch: jest.fn().mockResolvedValue({
        results: [0, 1, 2].map(() => ({
          success: true,
          meta: { changes: 1 },
        })),
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(
      gateway.createAdminWalletNetwork({
        currencyId: 3,
        code: "base",
        name: "Base",
        adminId: "admin-1",
        reason: "Configure Base wallet network",
        idempotencyKey: "wallet-net-base-0001",
      }),
    ).resolves.toMatchObject({ id: "network-1", code: "BASE", isActive: 0 });
    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[0].sql).toContain(
      'INSERT OR IGNORE INTO "WalletNetwork"',
    );
    expect(statements[0].sql).toContain("VALUES (?,?,?,?,0,0,0");
    expect(statements[1].sql).toContain("AdminAuditLog");
    expect(statements[2].sql).toContain("EventOutbox");
  });

  it("binds new deposit addresses to configured Wallet networks and keeps them inactive", async () => {
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('FROM "DepositAddress" d JOIN "AdminAuditLog"'))
          return { results: [] };
        if (sql.includes('FROM "Currency"'))
          return { results: [{ id: 3, symbol: "ETH" }] };
        if (sql.includes('FROM "WalletNetwork"'))
          return { results: [{ id: "wallet-net-base", code: "BASE" }] };
        if (sql.includes('FROM "DepositAddress" WHERE "id"=?'))
          return {
            results: [
              {
                id: "address-1",
                walletNetworkId: "wallet-net-base",
                isActive: 0,
              },
            ],
          };
        return { results: [] };
      }),
      batch: jest.fn().mockImplementation(async (statements: SqliteBridgeBatchStatement[]) =>
        logicalBatchResults(statements, () => 1)),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(
      gateway.createAdminDepositAddress({
        currencyId: 3,
        network: "base",
        address: "0x12345678",
        adminId: "admin-1",
        reason: "Configure deposit address",
        idempotencyKey: "wallet-address-base-01",
      }),
    ).resolves.toMatchObject({
      walletNetworkId: "wallet-net-base",
      isActive: 0,
    });
    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.some(isProjectionGuard)).toBe(true);
    expect(statements[0].sql).toContain('"walletNetworkId"');
    expect(statements[0].sql).toContain("VALUES (?,?,?,?,?,?,0");
    expect(statements[1].sql).toContain("AdminAuditLog");
    expect(statements[2].sql).toContain("EventOutbox");
  });

  it("serves deposit destinations only through active Wallet asset, network, and address authority", async () => {
    const bridge = createBridge();
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(gateway.listDepositDestinations()).resolves.toEqual([]);
    const [sql] = (bridge.select as jest.Mock).mock.calls[0];
    expect(sql).toContain('JOIN "WalletNetwork"');
    expect(sql).toContain('w."isActive"=1');
    expect(sql).toContain('w."depositEnabled"=1');
    expect(sql).not.toContain("MarketNetwork");
  });

  it("updates Wallet network controls with replay-safe audit and outbox", async () => {
    const network = {
      id: "wallet-net-1",
      isActive: 0,
      depositEnabled: 0,
      withdrawEnabled: 0,
    };
    const bridge = createBridge({
      select: jest.fn().mockImplementation(async (sql: string) => {
        if (sql.includes('SELECT "id" FROM "AdminAuditLog"'))
          return { results: [{ id: "wallet-network-update-audit-1" }] };
        if (sql.includes('FROM "AdminAuditLog"')) return { results: [] };
        if (sql.includes('FROM "WalletNetwork"')) return { results: [network] };
        return { results: [] };
      }),
      batch: jest.fn().mockResolvedValue({
        results: [0, 1, 2].map(() => ({
          success: true,
          meta: { changes: 1 },
        })),
      }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(
      gateway.updateAdminWalletNetwork({
        id: "wallet-net-1",
        patch: { isActive: true, depositEnabled: true },
        adminId: "admin-1",
        reason: "Enable deposits",
        idempotencyKey: "wallet-net-enable-01",
      }),
    ).resolves.toMatchObject({ id: "wallet-net-1" });
    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[0].sql).toContain('UPDATE "WalletNetwork"');
    expect(statements[0].params).toEqual([1, 1, "wallet-net-1"]);
    expect(statements[1].sql).toContain("AdminAuditLog");
    expect(statements[2].sql).toContain("EventOutbox");
  });

  it("includes the loan identity in the committed approval event for workflow dispatch", async () => {
    const loan = {
      id: "loan-42",
      userId: "user-1",
      currency: "USDT",
      amountDecimal: "5",
      durationDays: 30,
      status: "PENDING",
      collateral: "BTC held by custodian",
      collateralImg: "reviewed-document-ref-42",
    };
    let committed: SqliteBridgeBatchStatement[] = [];
    const bridge = createBridge({
      select: jest.fn(async (sql: string) => {
        if (sql.includes('FROM "LedgerPosting"')) {
          return { results: [{
            id: String(committed[3].params![0]),
            amount: "5",
            metadata: JSON.stringify({ reason: "Approved after review" }),
          }] };
        }
        if (sql.includes('FROM "AdminAuditLog"')) {
          return { results: [{
            id: String(committed.find(statement => statement.sql.includes('INSERT INTO "AdminAuditLog"'))!.params![0]),
            adminId: "admin-1", action: "LOAN_APPLICATION_APPROVED", target: "loan-42",
            details: JSON.stringify({ reason: "Approved after review", idempotencyKey: "approve-42" }),
          }] };
        }
        return { results: [] };
      }),
      batch: jest
        .fn()
        .mockImplementation(async (statements: SqliteBridgeBatchStatement[]) => {
          committed = statements.filter(statement => !isProjectionGuard(statement));
          return logicalBatchResults(statements, index => [0, 1, 3, 4, 5, 6, 7, 9, 10].includes(index) ? 1 : 0);
        }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    jest
      .spyOn(gateway, "getLoanApplication")
      .mockResolvedValueOnce(loan)
      .mockResolvedValueOnce({
        ...loan,
        status: "ACTIVE",
        dueDate: "2026-11-07T00:00:00.000Z",
      });
    jest.spyOn(gateway as any, "getAccountForUser").mockResolvedValue(account);
    jest.spyOn(gateway as any, "findAccount").mockResolvedValue(account);

    await gateway.approveLoan({
      loanId: loan.id,
      idempotencyKey: "approve-42",
      adminId: "admin-1",
      reason: "Approved after review",
    });

    const physical = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(physical.some(isProjectionGuard)).toBe(true);
    const approvalEvent = statements.at(-1)!;
    expect(approvalEvent.sql).toContain('INSERT OR IGNORE INTO "EventOutbox"');
    expect(approvalEvent.params).toContain(
      JSON.stringify({
        loanId: loan.id,
        userId: loan.userId,
        adminId: "admin-1",
        reason: "Approved after review",
      }),
    );
  });

  it("binds every KYC decision batch statement and timestamps governance commands in D1", async () => {
    const bridge = createBridge({
      select: jest.fn().mockResolvedValueOnce({ results: [] }).mockResolvedValueOnce({
        results: [{ id: "kyc-1", userId: "user-1", status: "PENDING", version: 0 }],
      }),
      batchGuardedByFirstRow: jest.fn().mockResolvedValue({ results: [
        { success: true, results: [{ id: "kyc-1" }], meta: { changes: 1 } },
        ...Array.from({ length: 5 }, () => ({ success: true, results: [], meta: { changes: 1 } })),
      ] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await gateway.decideKyc({
      id: "kyc-1",
      decision: "APPROVED",
      reason: "Controlled test review",
      adminId: "admin-1",
      idempotencyKey: "kyc-decision-1",
    });

    const statements = (bridge.batchGuardedByFirstRow as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    for (const statement of statements) {
      expect(statement.params).toHaveLength(
        (statement.sql.match(/\?/g) ?? []).length,
      );
    }
    expect(statements.some((statement) => statement.sql.includes('"AdminGovernanceCommand"')
      && statement.sql.includes("'EXECUTED',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP"))).toBe(true);
  });

  it("binds exact KYC decision replay to the original actor, target, reason and audit", async () => {
    const prior = {
      commandType: "KYC_DECISION", target: "kyc-1", requestedBy: "admin-1", reason: "Checked",
      status: "EXECUTED", payload: JSON.stringify({ decision: "APPROVED", userId: "user-1" }),
    };
    const bridge = createBridge({
      select: jest.fn()
        .mockResolvedValueOnce({ results: [prior] })
        .mockResolvedValueOnce({ results: [{ id: "audit-1" }] })
        .mockResolvedValueOnce({ results: [{ id: "event-1", decision: "APPROVED", reason: "Checked" }] })
        .mockResolvedValueOnce({ results: [{ eventType: "KYC_DECISION", payload: JSON.stringify({ userId: "user-1", attemptId: "kyc-1", adminId: "admin-1", decision: "APPROVED", reason: "Checked", auditId: "audit-1" }) }] })
        .mockResolvedValueOnce({ results: [{ id: "kyc-1", userId: "user-1", status: "APPROVED", decidedBy: "admin-1", decisionReason: "Checked" }] })
        .mockResolvedValueOnce({ results: [prior] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const command = { id: "kyc-1", decision: "APPROVED" as const, reason: "Checked", adminId: "admin-1", idempotencyKey: "key" };
    await expect(gateway.decideKyc(command)).resolves.toEqual({ ok: true, auditId: "audit-1", replayed: true, status: "APPROVED" });
    await expect(gateway.decideKyc({ ...command, decision: "REJECTED" })).rejects.toThrow("different original request");
    expect(bridge.batchGuardedByFirstRow).not.toHaveBeenCalled();
  });

  it("retains accepted Binary stake, original keys, versioned payout and active expiry as financial guards", async () => {
    const source = readFileSync(
      new URL('../../../backend/src/sqlite/sqlite-financial-command.gateway.ts', import.meta.url), 'utf8',
    );
    expect(source).toContain('Binary settlement differs from accepted position terms');
    expect(source).toContain('Binary settlement payout differs from accepted configuration');
    expect(source).toContain('Accepted Binary configuration version is unavailable');
    expect(source).toContain('Binary settlement expiry evidence does not match durable market history');
    expect(source).toContain('Binary settlement outcome differs from authentic expiry price');
    expect(source).toContain('acceptedExpiry > Date.now()');
    expect(source).toContain('AND "stake"=? AND "idempotencyKey"=? AND "correlationId"=? AND "configurationVersion"=?');
  });

  it("requires a posted Ledger and Activity receipt before treating a Mining accrual watermark as complete", async () => {
    const bridge = createBridge({
      select: jest.fn().mockResolvedValue({ results: [{ rewardCount: 1, alreadyRewarded: 0 }] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(gateway.getMiningAccrualCheckpoint("subscription-1"))
      .resolves.toMatchObject({ rewardCount: 1, alreadyRewarded: false });
    const [sql, params] = (bridge.select as jest.Mock).mock.calls.at(-1);
    expect(sql).toContain('JOIN "LedgerPosting" AS posting');
    expect(sql).toContain('JOIN "Activity" AS activity');
    expect(sql).toContain('account."userId"=reward."userId"');
    await gateway.listMiningRewards("user-1");
    await gateway.getMiningSummary("user-1");
    for (const [readSql] of (bridge.select as jest.Mock).mock.calls.filter(([text]) => text.includes('FROM "MiningRewardAccrual"'))) {
      expect(readSql).toContain('JOIN "LedgerPosting" AS posting');
      expect(readSql).toContain('activity."ledgerPostingId"=posting."id"');
    }
    expect(sql).toContain('activity."ledgerPostingId"=posting."id"');
    expect(params[1]).toBe("subscription-1");
  });

  it("returns a concurrent duplicate loan application as replayed without creating a new request", async () => {
    const bridge = createBridge({
      batch: jest.fn().mockResolvedValue({ results: [
        { meta: { changes: 0 } }, { meta: { changes: 0 } },
      ] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const command = {
      id: "loan-1", userId: "user-1", amount: "10", currency: "USDT",
      term: 30, durationDays: 30, interestRate: "0.01", totalRepayment: "10.1",
      collateral: "asset", collateralImg: "doc",
      productSnapshot: { planId: "plan-1" },
    };
    jest.spyOn(gateway, "getLoanApplication").mockResolvedValue({
      ...command, amountDecimal: "10", interestRateDecimal: "0.01",
      totalRepaymentDecimal: "10.1", productSnapshot: JSON.stringify(command.productSnapshot),
    });
    await expect(gateway.applyLoan(command)).resolves.toMatchObject({
      id: "loan-1", replayed: true,
    });
    expect(bridge.batch).toHaveBeenCalledTimes(1);
  });

  it("uses a deterministic UTC-day mining reward idempotency key", async () => {
    const bridge = createBridge();
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const today = new Date().toISOString().slice(0, 10);
    const subscription = {
      id: "subscription-1",
      userId: "user-1",
      status: "ACTIVE",
      planCurrency: "USDT",
      amountDecimal: "10",
      planDailyYieldDecimal: "0.01",
      totalRewards: "0",
      totalRewardsDecimal: "0",
      lastRewardPaid: null,
    };
    jest
      .spyOn(gateway, "getMiningSubscription")
      .mockResolvedValueOnce(subscription)
      .mockResolvedValueOnce({ ...subscription, lastRewardPaid: today });
    jest.spyOn(gateway as any, "getAccountForUser").mockResolvedValue(account);
    jest.spyOn(gateway as any, "findAccount").mockResolvedValue(account);

    await gateway.accrueMiningReward("subscription-1");
    const statements = (bridge.batch as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[0].params).toContain(
      `mining-reward:subscription-1:${today}`,
    );
    expect(bridge.batch).toHaveBeenCalledTimes(1);
  });

  it("enforces F7 deposit amount limits with exact decimals", () => {
    const gateway = new SqliteFinancialCommandGateway(createBridge());
    expect(() =>
      (gateway as any).validateDepositClaimAmount("10", "10", "100"),
    ).not.toThrow();
    expect(() =>
      (gateway as any).validateDepositClaimAmount("9.999", "10", "100"),
    ).toThrow("outside configured limits");
    expect(() =>
      (gateway as any).validateDepositClaimAmount("not-a-number", "10", "100"),
    ).toThrow("Deposit amount is invalid");
  });

  it("guards KYC resubmission atomically and only emits after the row changes", async () => {
    const bridge = createBridge({
      batchGuardedByFirstRow: jest.fn().mockRejectedValue(new Error("conditional write not applied")),
      select: jest.fn().mockResolvedValue({ results: [] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.submitKyc({
        userId: "user-1",
        firstName: "Ada",
        lastName: "Lovelace",
        dob: "1815-12-10",
        country: "GB",
        documentType: "PASSPORT",
        documentUrl: "",
        idFront: "kyc-evidence/user-1/front",
        idBack: null,
        idempotencyKey: "submission-key-0001",
      }),
    ).rejects.toThrow("conditional write not applied");

    const statements = (bridge.batchGuardedByFirstRow as jest.Mock).mock
      .calls[0][0] as SqliteBridgeBatchStatement[];
    expect(statements[0].sql).toContain('INSERT INTO "KYC"');
    expect(statements[1].sql).toContain('INSERT INTO "KycReviewAttempt"');
    expect(statements[2].sql).toContain('INSERT INTO "KycReviewEvent"');
    expect(statements[3].sql).toContain('EventOutbox');
  });

  it("keeps private KYC object keys and legacy document URLs out of Admin list responses", async () => {
    const bridge = createBridge();
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await gateway.listKycReviews();
    const [sql] = (bridge.select as jest.Mock).mock.calls.at(-1) as [
      string,
      unknown[],
    ];
    expect(sql).toContain('FROM "KycReviewAttempt"');
    expect(sql).toContain('"requestedInformation"');
    expect(sql).not.toContain('"documentUrl"');
    expect(sql).not.toContain('"idFront"');
    expect(sql).not.toContain('"idBack"');
    expect(sql).not.toContain('"email"');
  });

  it("selects the earliest approved expiry quote rather than stopping at an unapproved feed", async () => {
    const bridge = createBridge({
      select: jest.fn().mockResolvedValue({ results: [
        { id: "unapproved", pairId: "pair-1", symbol: "BTCUSDT", provider: "unapproved", source: "feed",
          sequence: "3", price: "120", observedAt: "2026-12-03T10:00:00.001Z", receivedAt: "2026-12-03T10:00:00.010Z" },
        { id: "approved", pairId: "pair-1", symbol: "BTCUSDT", provider: "binance-spot", source: "feed",
          sequence: "4", price: "121", observedAt: "2026-12-03T10:00:00.002Z", receivedAt: "2026-12-03T10:00:00.010Z" },
      ] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    const onlyApproved = (provider: string) => provider === "binance-spot";
    await expect(gateway.getBinaryExpiryQuote("pair-1", "2026-12-03T10:00:00.000Z", "2", onlyApproved))
      .resolves.toMatchObject({ id: "approved", provider: "binance-spot" });
  });

  it("pins natural binary expiry evidence to bounded historical snapshots, not current price", async () => {
    const expiry = "2026-12-03T10:00:00.000Z";
    const bridge = createBridge({
      select: jest.fn().mockResolvedValue({ results: [{
        id: "expiry-snapshot-1", pairId: "pair-1", symbol: "BTCUSDT",
        provider: "deterministic-test", source: "market-snapshot", sequence: "15",
        price: "100.15", observedAt: "2026-12-03T10:00:00.500Z",
        receivedAt: "2026-12-03T10:00:01.000Z",
      }] }),
    });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(gateway.getBinaryExpiryQuote("pair-1", expiry, "14")).resolves.toMatchObject({
      id: "expiry-snapshot-1", price: "100.15", sequence: "15",
    });
    const [sql, params] = (bridge.select as jest.Mock).mock.calls.at(-1);
    expect(sql).toContain('FROM "MarketQuoteSnapshot"');
    expect(sql).toContain('ORDER BY julianday(q."observedAt") ASC');
    expect(sql).toContain('julianday(q."observedAt")>=julianday(?)');
    expect(sql).toContain('CAST(q."sequence" AS INTEGER)>CAST(? AS INTEGER)');
    expect(params[0]).toBe("pair-1");
    expect(params[1]).toBe(expiry.replace('Z', '+00:00'));
    expect(params[3]).toBe("14");
  });

  it("defers binary settlement when there is no observation in the expiry window", async () => {
    const bridge = createBridge({ select: jest.fn().mockResolvedValue({ results: [] }) });
    const gateway = new SqliteFinancialCommandGateway(bridge);
    await expect(gateway.getBinaryExpiryQuote("pair-1", "2026-12-03T10:00:00.000Z", "14")).resolves.toBeNull();
  });
});
