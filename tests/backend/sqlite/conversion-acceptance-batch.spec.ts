import { SqliteFinancialCommandGateway } from "../../../backend/src/sqlite/sqlite-financial-command.gateway";
import {
  SqliteBridgeBatchStatement,
  SqliteBridgeService,
} from "../../../backend/src/sqlite/sqlite-bridge.service";

const quote: { id: string; userId: string; fromAsset: string; toAsset: string; state: string; accountScope: "MAIN" } = {
  id: "quote-1",
  userId: "user-1",
  fromAsset: "USDT",
  toAsset: "BTC",
  state: "OPEN",
  accountScope: "MAIN",
};

const accounts = {
  USDT: {
    id: "account-usdt",
    userId: "user-1",
    asset: "USDT",
    scope: "MAIN",
    status: "ACTIVE",
    available: "10",
    locked: "0",
  },
  BTC: {
    id: "account-btc",
    userId: "user-1",
    asset: "BTC",
    scope: "MAIN",
    status: "ACTIVE",
    available: "0",
    locked: "0",
  },
};

function accountForQuery(sql: string, params: unknown[]) {
  const asset = sql.includes('WHERE "userId"')
    ? params[1]
    : Object.values(accounts).find((account) => account.id === params[0])
        ?.asset;
  return accounts[String(asset) as keyof typeof accounts];
}

function isProjectionGuard(statement: SqliteBridgeBatchStatement) {
  return statement.sql.includes('SELECT NULL, ?, ? WHERE changes()') &&
    String(statement.params?.[1] ?? "").startsWith("REQUIRED_PROJECTION_");
}

function createBridgeFixture() {
  quote.state = "OPEN";
  const statements: SqliteBridgeBatchStatement[] = [];
  const bridge = {
    isEnabled: jest.fn().mockReturnValue(true),
    select: jest.fn().mockImplementation(async (sql: string, params: unknown[]) => {
      if (sql.includes('"Gate2ConversionQuote"'))
        return { results: [quote] };
      if (sql.includes('"LedgerAccount"')) {
        const account = accountForQuery(sql, params);
        return { results: account ? [account] : [] };
      }
      return { results: [] };
    }),
    batch: jest.fn().mockImplementation(async (batch: SqliteBridgeBatchStatement[]) => {
      statements.push(...batch);
      quote.state = "ACCEPTED";
      let logicalIndex = 0;
      return {
        results: batch.map(statement => ({
          success: true,
          meta: { changes: isProjectionGuard(statement) ? 0 : [0, 1, 2, 4, 6, 7, 8, 9, 10, 11, 12, 13, 15].includes(logicalIndex++) ? 1 : 0 },
        })),
      };
    }),
  } as unknown as SqliteBridgeService;
  return { bridge, statements };
}

describe("conversion acceptance D1 batch", () => {
  beforeEach(() => {
    process.env.D1_RUNTIME_ENABLED = "true";
  });

  afterEach(() => {
    delete process.env.D1_RUNTIME_ENABLED;
  });

  it("keeps logical audit and outbox writes in one guarded batch", async () => {
    const { bridge, statements: physical } = createBridgeFixture();
    const gateway = new SqliteFinancialCommandGateway(bridge);

    await expect(
      gateway.acceptConversion({
        quoteId: "quote-1",
        userId: "user-1",
        acceptanceKey: "acceptance-1",
        accountScope: "MAIN",
        fromAsset: "USDT",
        toAsset: "BTC",
        inputAmount: "1",
        outputAmount: "0.00001",
      }),
    ).resolves.toMatchObject({ state: "ACCEPTED" });

    const statements = physical.filter(statement => !isProjectionGuard(statement));
    expect(statements).toHaveLength(16);
    expect(physical.filter(isProjectionGuard)).toHaveLength(8);
    // Conversion charges zero fees: debit only the input amount and credit
    // only the quoted output amount, with no third fee posting.
    expect(statements[2].params?.[0]).toBe("9");
    expect(statements[4].params?.[0]).toBe("0.00001");
    expect(statements.find((statement) => statement.sql.includes('UPDATE "Gate2ConversionQuote"'))?.sql).toContain('julianday("expiresAt")>julianday(\'now\')');
    const conversionPostings = statements.filter((statement) =>
      statement.sql.includes('INSERT INTO "LedgerPosting"'),
    );
    expect(conversionPostings).toHaveLength(2);
    expect(conversionPostings.map((statement) => statement.sql)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("'GATE2_CONVERSION_DEBIT'"),
        expect.stringContaining("'GATE2_CONVERSION_CREDIT'"),
      ]),
    );
    for (const statement of physical) {
      expect(statement.params ?? []).toHaveLength(statement.sql.match(/\?/g)?.length ?? 0);
    }
    const audit = statements.find((statement) =>
      statement.sql.includes('INSERT INTO "LedgerAuditEvent"'),
    );
    expect(audit?.sql).toContain("UNION ALL");
    expect(audit?.sql).toContain("CONVERSION_DEBIT_POSTED");
    expect(audit?.sql).toContain("CONVERSION_CREDIT_POSTED");
    expect(
      statements.some((statement) => statement.sql.includes('"EventOutbox"')),
    ).toBe(true);
  });
});
