import { SqliteFinancialCommandGateway } from "../../../backend/src/sqlite/sqlite-financial-command.gateway";

describe('D1 Binary configuration reads', () => {
  function createGateway(row: Record<string, unknown>) {
    const gateway: any = Object.create(SqliteFinancialCommandGateway.prototype);
    gateway.isEnabled = jest.fn().mockReturnValue(true);
    gateway.bridge = { select: jest.fn().mockResolvedValue({ results: [row] }) };
    return gateway;
  }

  it("deduplicates exact-version keys and bounds batched query parameters", async () => {
    const gateway = createGateway({});
    gateway.bridge.select.mockImplementation(async () => ({ results: [] }));
    const keys = Array.from({ length: 101 }, (_, index) => ({
      pair: "PAIR" + index + "/USDT", durationSeconds: 60, version: 2,
    }));
    await gateway.getBinaryConfigurationsByVersions([...keys, keys[0]]);
    expect(gateway.bridge.select).toHaveBeenCalledTimes(2);
    expect(gateway.bridge.select.mock.calls[0][1]).toHaveLength(300);
    expect(gateway.bridge.select.mock.calls[1][1]).toHaveLength(3);
  });

  it('loads a position configuration version even after it is disabled', async () => {
    const row = { pair: 'BTCUSDT', durationSeconds: 60, version: 2, enabled: 0, payoutRate: '0.85' };
    const gateway = createGateway(row);

    await expect(gateway.getBinaryConfiguration('BTCUSDT', 60, 2)).resolves.toEqual(row);

    const [sql, params] = gateway.bridge.select.mock.calls[0];
    expect(sql).toContain('AND "version"=?');
    expect(sql).not.toContain('"enabled"=1');
    expect(params).toEqual(['BTCUSDT', 60, 2]);
  });

  it('loads the latest configuration for Admin even when disabled', async () => {
    const row = { pair: 'BTCUSDT', durationSeconds: 60, version: 2, enabled: 0 };
    const gateway = createGateway(row);

    await expect(gateway.getBinaryConfiguration('BTCUSDT', 60, undefined, true)).resolves.toEqual(row);

    const [sql, params] = gateway.bridge.select.mock.calls[0];
    expect(sql).toContain('ORDER BY "version" DESC');
    expect(sql).not.toContain('"enabled"=1');
    expect(params).toEqual(['BTCUSDT', 60]);
  });

  it('derives the Admin payout summary from canonical Binary configuration', async () => {
    const gateway = createGateway({ totalVolume: '0', activeUsers: 1, globalPayoutRate: '0.85' });

    await expect(gateway.getAdminStats()).resolves.toEqual({
      totalVolume: '0', activeUsers: 1, globalPayoutRate: '0.85',
    });

    const [sql] = gateway.bridge.select.mock.calls[0];
    expect(sql).toContain('AVG(CAST("payoutRate" AS REAL))');
    expect(sql).toContain('ROW_NUMBER() OVER (PARTITION BY c."pair",c."durationSeconds" ORDER BY c."version" DESC)');
    expect(sql).toContain('INNER JOIN "MarketPair"');
    expect(sql).toContain("p.\"status\"='ACTIVE'");
    expect(sql).toContain('"row_num"=1 AND "enabled"=1');
    expect(sql).not.toContain('"BinaryTimeframe"');
  });

  it('writes a new enabled version from a disabled latest row', async () => {
    const current = { id: 'config-2', pair: 'BTCUSDT', durationSeconds: 60, version: 2, enabled: 0, lossRate: '0', settlementDelaySeconds: 0 };
    const next = { ...current, id: 'config-3', version: 3, enabled: 1 };
    const gateway = createGateway(current);
    gateway.bridge.select
      .mockResolvedValueOnce({ results: [] })
      .mockResolvedValueOnce({ results: [current] })
      .mockResolvedValueOnce({ results: [next] });
    gateway.bridge.batch = jest.fn().mockImplementation(async (statements: Array<{ sql: string }>) => ({ results: statements.map(() => ({ meta: { changes: 1 } })) }));
    gateway.eventOutboxStatement = jest.fn().mockReturnValue({ sql: 'SELECT 1', params: [] });

    await expect(gateway.updateBinaryConfiguration({
      pair: 'BTCUSDT',
      sourceDurationSeconds: 60,
      durationSeconds: 60,
      payoutRate: 0.85,
      minStake: 1,
      maxStake: 1000,
      enabled: true,
      adminId: 'admin-1',
      reason: 'Re-enable duration',
      idempotencyKey: 'binary-enable-60',
    })).resolves.toEqual(next);

    const statements = gateway.bridge.batch.mock.calls[0][0];
    expect(statements[0].sql).toContain('WHERE "id"=?');
    expect(statements[0].params).toEqual(['config-2']);
    const inserted = statements.find((statement: { sql: string }) => statement.sql.includes('INSERT INTO "Gate2BinaryConfiguration"'));
    expect(inserted.params[9]).toBe(1);
  });

  it('returns the latest configuration version per pair and duration, including disabled rows', async () => {
    const row = { pair: 'BTCUSDT', durationSeconds: 60, version: 2, enabled: 0 };
    const gateway = createGateway(row);

    await expect(gateway.listBinaryConfigurations()).resolves.toEqual([row]);

    const [sql] = gateway.bridge.select.mock.calls[0];
    expect(sql).toContain('ROW_NUMBER() OVER (PARTITION BY c."pair",c."durationSeconds" ORDER BY c."version" DESC)');
    expect(sql).toContain('INNER JOIN "MarketPair"');
    expect(sql).toContain("p.\"status\"='ACTIVE'");
    expect(sql).not.toContain('WHERE "enabled"=1');
  });
});
