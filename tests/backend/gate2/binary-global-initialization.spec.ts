import Database from "better-sqlite3";
import { SqliteFinancialCommandGateway } from "../../../backend/src/sqlite/sqlite-financial-command.gateway";

describe("Binary global policy initialization", () => {
  let db: Database.Database;
  let gateway: SqliteFinancialCommandGateway;
  let guardedBatchSizes: number[];
  const durations = [30, 60, 180, 280, 420];
  const payoutRates = [0.4, 0.55, 0.65, 0.75, 0.85];
  const pairs = Array.from({ length: 53 }, (_, index) => `ASSET${String(index + 1).padStart(3, "0")}USDT`);

  beforeEach(() => {
    db = new Database(":memory:");
    guardedBatchSizes = [];
    db.exec(`
      CREATE TABLE Gate2BinaryConfiguration (
        id TEXT PRIMARY KEY, pair TEXT NOT NULL, durationSeconds INTEGER NOT NULL,
        payoutRate TEXT NOT NULL, lossRate TEXT NOT NULL, minStake TEXT NOT NULL,
        maxStake TEXT NOT NULL, settlementDelaySeconds INTEGER NOT NULL,
        version INTEGER NOT NULL, enabled INTEGER NOT NULL, createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL, UNIQUE(pair, durationSeconds, version)
      );
      CREATE TABLE MarketPair (
        symbol TEXT PRIMARY KEY, status TEXT NOT NULL
      );
      CREATE TABLE SystemConfig (
        id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, value TEXT NOT NULL,
        description TEXT, updatedAt TEXT NOT NULL
      );
      CREATE TABLE AdminAuditLog (
        id TEXT PRIMARY KEY, adminId TEXT NOT NULL, action TEXT NOT NULL,
        target TEXT, details TEXT, createdAt TEXT NOT NULL
      );
      CREATE TABLE LedgerIdempotency (
        id TEXT NOT NULL PRIMARY KEY, idempotencyKey TEXT NOT NULL UNIQUE, operation TEXT NOT NULL
      );
      CREATE TABLE EventOutbox (
        id TEXT PRIMARY KEY, idempotencyKey TEXT NOT NULL UNIQUE,
        aggregateType TEXT NOT NULL, aggregateId TEXT NOT NULL, eventType TEXT NOT NULL,
        eventVersion INTEGER NOT NULL, correlationId TEXT, payload TEXT NOT NULL,
        state TEXT NOT NULL, availableAt TEXT NOT NULL, attempts INTEGER NOT NULL,
        createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
      );
    `);
    const insertMarketPair = db.prepare('INSERT INTO MarketPair VALUES (?, ?)');
    for (const pair of pairs) insertMarketPair.run(pair, "ACTIVE");
    const insert = db.prepare(`
      INSERT INTO Gate2BinaryConfiguration VALUES (?, ?, ?, ?, '0', ?, ?, 0, 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
    `);
    for (const pair of pairs) {
      for (const duration of durations) {
        insert.run(
          pair + duration,
          pair,
          duration,
          String(payoutRates[durations.indexOf(duration)]),
          pair === pairs[0] ? "1" : "2",
          "1000",
        );
      }
    }
    // Legacy configuration rows without a canonical MarketPair remain untouched.
    const orphanPairs = ["AVAXUSDT", "LINKUSDT", "MATICUSDT"];
    for (const pair of orphanPairs) {
      for (const duration of durations) {
        insert.run(pair + duration, pair, duration, "0.85", "1", "1000");
      }
    }
    const bridge = {
      isEnabled: () => true,
      select: async (sql: string, params: unknown[] = []) => ({
        results: db.prepare(sql).all(...params),
      }),
      batch: async (statements: Array<{ sql: string; params: unknown[] }>) =>
        db.transaction(() => ({
          results: statements.map((statement) => ({
            meta: { changes: db.prepare(statement.sql).run(...statement.params).changes },
          })),
        })).immediate(),
      batchGuardedByFirstRow: async (statements: Array<{ sql: string; params: unknown[] }>) => {
        if (statements.length > 28) throw new Error("Local SQLite batch limit is 28 statements");
        guardedBatchSizes.push(statements.length);
        return db.transaction(() => {
          const results: Array<{ success: boolean; results: unknown[]; meta: { changes: number } }> = [];
          for (const [index, statement] of statements.entries()) {
            const prepared = db.prepare(statement.sql);
            if (prepared.reader) {
              const rows = prepared.all(...statement.params);
              results.push({ success: true, results: rows, meta: { changes: rows.length } });
              if (index === 0 && rows.length !== 1) return { results: [results[0]] };
            } else {
              const effect = prepared.run(...statement.params);
              results.push({ success: true, results: [], meta: { changes: Number(effect.changes) } });
              if (index === 0) throw new Error('Guarded checkpoint requires a row-producing statement');
            }
          }
          return { results };
        }).immediate();
      },
    };
    gateway = new SqliteFinancialCommandGateway(bridge as any);
  });

  afterEach(() => {
    db.close();
    // Release Jest VM references before its environment is torn down; closing
    // a better-sqlite3 handle alone does not destroy the native wrapper.
    gateway = undefined as unknown as SqliteFinancialCommandGateway;
    db = undefined as unknown as Database.Database;
  });

  function command(key = "global-init-123") {
    return {
      expectedVersion: 0,
      durations: durations.map((durationSeconds, index) => ({
        durationSeconds,
        payoutRate: payoutRates[index],
        minStake: durationSeconds === 60 ? "1000" : "5.25",
        maxStake: durationSeconds === 60 ? "10000" : "500",
        enabled: durationSeconds !== 60,
      })),
      adminId: "admin-1",
      reason: "Set shared policy",
      idempotencyKey: key,
    };
  }

  it("rolls back global policy and its projections if one materialized row is ignored", async () => {
    db.exec("CREATE TRIGGER reject_one_term BEFORE INSERT ON Gate2BinaryConfiguration WHEN NEW.version=2 AND NEW.pair='ASSET001USDT' AND NEW.durationSeconds=60 BEGIN SELECT RAISE(IGNORE); END");
    const count = (table: string) => (db.prepare("SELECT COUNT(*) AS count FROM " + table).get() as { count: number }).count;
    const before = count("Gate2BinaryConfiguration");
    await expect(gateway.updateBinaryGlobalConfiguration(command("global-partial-rollback"))).rejects.toThrow();
    expect(count("Gate2BinaryConfiguration")).toBe(before);
    expect(count("SystemConfig")).toBe(0);
    expect(count("AdminAuditLog")).toBe(0);
    expect(count("EventOutbox")).toBe(0);
  });

  it("returns an empty operator draft despite conflicting legacy values", async () => {
    await expect(gateway.getBinaryGlobalConfiguration()).resolves.toEqual({
      version: 0,
      durations: durations.map((durationSeconds) => ({
        durationSeconds,
        payoutRate: 0,
        minStake: "",
        maxStake: "",
        enabled: false,
      })),
    });
    expect(db.prepare("SELECT COUNT(*) AS n FROM SystemConfig").get()).toEqual({
      n: 0,
    });
  });

  it("saves explicit terms once, retains historical snapshots and enforces global duration enablement", async () => {
    const input = command();
    const saved: any = await gateway.updateBinaryGlobalConfiguration(input);
    expect(saved).toEqual(
      expect.objectContaining({
        version: 1,
        durations: expect.arrayContaining([
          expect.objectContaining({ durationSeconds: 60, minStake: "1000", maxStake: "10000" }),
        ]),
      }),
    );
    expect(saved.auditId).toEqual(expect.any(String));
    expect(guardedBatchSizes[0]).toBe(7);
    await expect(
      gateway.updateBinaryGlobalConfiguration(input),
    ).resolves.toEqual({ ...saved, replayed: true });

    const updated: any = await gateway.updateBinaryGlobalConfiguration({
      ...input,
      expectedVersion: 1,
      idempotencyKey: "global-update-456",
    });
    expect(updated).toEqual(expect.objectContaining({ version: 2, replayed: false }));
    await expect(
      gateway.updateBinaryGlobalConfiguration({
        ...input,
        expectedVersion: 1,
        idempotencyKey: "global-update-456",
      }),
    ).resolves.toEqual({ ...updated, replayed: true });
    expect(
      db.prepare(`SELECT value FROM SystemConfig WHERE key='gate2.binary.globalPolicy'`).get(),
    ).toEqual({ value: expect.stringContaining('"version":2') });
    const competingUpdates = await Promise.allSettled([
      gateway.updateBinaryGlobalConfiguration({
        ...input,
        expectedVersion: 2,
        idempotencyKey: "global-competing-a",
      }),
      gateway.updateBinaryGlobalConfiguration({
        ...input,
        expectedVersion: 2,
        idempotencyKey: "global-competing-b",
      }),
    ]);
    expect(competingUpdates.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(competingUpdates.filter((result) => result.status === "rejected")).toHaveLength(1);
    await expect(
      gateway.updateBinaryGlobalConfiguration({
        ...input, durations: input.durations.map((term) =>
          term.durationSeconds === 30 ? { ...term, minStake: "6" } : term),
      }),
    ).rejects.toThrow();
    await expect(
      gateway.updateBinaryGlobalConfiguration({ ...input, expectedVersion: 1 }),
    ).rejects.toThrow("idempotency key was already used");
    await expect(
      gateway.updateBinaryGlobalConfiguration({
        ...input,
        idempotencyKey: "stale-policy-456",
        durations: input.durations.map((term) =>
          term.durationSeconds === 60 ? { ...term, minStake: "7" } : term),
      }),
    ).rejects.toThrow("Binary global configuration changed");

    const historical: any = await gateway.getBinaryConfiguration(
      pairs[0],
      60,
      1,
    );
    expect(historical).toEqual(
      expect.objectContaining({
        payoutRate: "0.55",
        minStake: "1",
        version: 1,
        enabled: 1,
      }),
    );
    const current: any = await gateway.getBinaryConfiguration(pairs[0], 60);
    expect(current).toEqual(
      expect.objectContaining({ version: 4, enabled: false, minStake: "1000", maxStake: "10000" }),
    );
    const rows: any[] = await gateway.listBinaryConfigurations();
    const activeRows = rows.filter((row) => pairs.includes(row.pair));
    expect(activeRows).toHaveLength(53 * durations.length);
    expect(
      activeRows
        .filter((row) => row.durationSeconds === 60)
        .every((row) => row.pairEnabled && !row.enabled),
    ).toBe(true);
    expect(
      activeRows.every((row) => row.durationSeconds === 60
        ? row.minStake === "1000" && row.maxStake === "10000"
        : row.minStake === "5.25" && row.maxStake === "500"),
    ).toBe(true);
    for (const [index, rate] of payoutRates.entries()) {
      expect(activeRows.filter((row) => row.durationSeconds === durations[index])
        .every((row) => row.payoutRate === rate)).toBe(true);
    }
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM Gate2BinaryConfiguration").get(),
    ).toEqual({ n: 53 * durations.length * 4 + 3 * durations.length });
    expect(
      db.prepare("SELECT COUNT(*) AS n, MAX(version) AS maxVersion FROM Gate2BinaryConfiguration WHERE pair IN ('AVAXUSDT','LINKUSDT','MATICUSDT')").get(),
    ).toEqual({ n: 3 * durations.length, maxVersion: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM EventOutbox").get()).toEqual({
      n: 3,
    });
  });

  it("atomically adds 480s at 300% to all active pairs and keeps historic terms", async () => {
    const original = command("six-duration-global");
    const terms = [...original.durations, {
      durationSeconds: 480, payoutRate: 3, minStake: "1", maxStake: "1000", enabled: true,
    }];
    const saved: any = await gateway.updateBinaryGlobalConfiguration({
      ...original, durations: terms,
    });
    expect(saved.version).toBe(1);
    expect(saved.durations).toHaveLength(6);
    expect(guardedBatchSizes).toEqual([7]);
    const newest: any = await gateway.getBinaryConfiguration(pairs[0], 480);
    expect(newest).toMatchObject({
      durationSeconds: 480, version: 1, enabled: true, payoutRate: 3,
      minStake: "1", maxStake: "1000",
    });
    expect(await gateway.getBinaryConfiguration(pairs[0], 420, 1))
      .toMatchObject({ version: 1, payoutRate: "0.85" });
    const rows = await gateway.listBinaryConfigurations();
    expect(rows.filter((row) => row.durationSeconds === 480)).toHaveLength(53);
    expect(rows.filter((row) => row.durationSeconds === 480)
      .every((row) => row.enabled && row.payoutRate === 3)).toBe(true);
    const second: any = await gateway.updateBinaryGlobalConfiguration({
      ...original, expectedVersion: 1, idempotencyKey: "six-duration-global-update",
      durations: terms.map((item) => item.durationSeconds === 480
        ? { ...item, payoutRate: 2.5 } : item),
    });
    expect(second.version).toBe(2);
    expect(await gateway.getBinaryConfiguration(pairs[0], 480, 1))
      .toMatchObject({ version: 1, payoutRate: "3" });
    expect(await gateway.getBinaryConfiguration(pairs[0], 480))
      .toMatchObject({ version: 2, payoutRate: 2.5 });
    const retired = await gateway.updateBinaryGlobalConfiguration({
      ...original, expectedVersion: 2, idempotencyKey: "drop-duration-attempt",
    });
    expect(retired.version).toBe(3);
    expect(await gateway.getBinaryConfiguration(pairs[0], 480)).toBeNull();
    expect(await gateway.getBinaryConfiguration(pairs[0], 480, 1))
      .toMatchObject({ payoutRate: "3", version: 1 });
    expect((await gateway.listBinaryConfigurations())
      .filter((row) => row.durationSeconds === 480)).toHaveLength(0);
  });

  it("rejects duplicate or invalid new durations before financial mutation", async () => {
    const input = command("invalid-duration");
    await expect(gateway.updateBinaryGlobalConfiguration({
      ...input, durations: [...input.durations, { durationSeconds: 480, payoutRate: 3, minStake: "1", maxStake: "1000", enabled: true },
        { durationSeconds: 480, payoutRate: 1, minStake: "1", maxStake: "1000", enabled: true }],
    })).rejects.toThrow();
    await expect(gateway.updateBinaryGlobalConfiguration({
      ...input, durations: [...input.durations, { durationSeconds: 86401, payoutRate: 3, minStake: "1", maxStake: "1000", enabled: true }],
    })).rejects.toThrow();
    expect(db.prepare("SELECT COUNT(*) AS n FROM SystemConfig").get()).toEqual({ n: 0 });
  });

  it("accepts a single arbitrary duration with independent stake limits", async () => {
    const input = command("single-duration-custom");
    const saved: any = await gateway.updateBinaryGlobalConfiguration({
      ...input,
      durations: [{ durationSeconds: 480, payoutRate: 3,
        minStake: "1000", maxStake: "10000", enabled: true }],
    });
    expect(saved.durations).toHaveLength(1);
    const rows = await gateway.listBinaryConfigurations();
    expect(rows).toHaveLength(53);
    expect(rows.every((row) => row.durationSeconds === 480 && row.payoutRate === 3 &&
      row.minStake === "1000" && row.maxStake === "10000")).toBe(true);
    expect(await gateway.getBinaryConfiguration(pairs[0], 30)).toBeNull();
    expect(await gateway.getBinaryConfiguration(pairs[0], 30, 1))
      .toMatchObject({ payoutRate: "0.4" });
  });

  it("rejects one duration with inverted stake limits without SQL mutations", async () => {
    const input = command("invalid-stake-range");
    await expect(gateway.updateBinaryGlobalConfiguration({
      ...input, durations: input.durations.map((term) =>
        term.durationSeconds === 60 ? { ...term, minStake: "10001" } : term),
    })).rejects.toThrow("stake limits");
    expect(db.prepare("SELECT COUNT(*) AS n FROM SystemConfig").get()).toEqual({ n: 0 });
  });

  it("rolls back the four-statement 53-pair batch on a late outbox failure", async () => {
    db.exec(`CREATE TRIGGER reject_binary_config_outbox BEFORE INSERT ON EventOutbox
      BEGIN SELECT RAISE(ABORT, 'injected outbox failure'); END;`);
    await expect(gateway.updateBinaryGlobalConfiguration(command("global-rollback-bulk"))).rejects.toThrow();
    expect(guardedBatchSizes).toEqual([7]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM Gate2BinaryConfiguration").get()).toEqual({ n: 53 * durations.length + 3 * durations.length });
    expect(db.prepare("SELECT COUNT(DISTINCT version) AS n FROM Gate2BinaryConfiguration").get()).toEqual({ n: 1 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM AdminAuditLog").get()).toEqual({ n: 0 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM EventOutbox").get()).toEqual({ n: 0 });
  });

  it("rejects missing durations and rolls back competing first writes", async () => {
    const input = command();
    await expect(
      gateway.updateBinaryGlobalConfiguration({
        ...input,
        durations: [],
      }),
    ).rejects.toThrow();
    const results = await Promise.allSettled([
      gateway.updateBinaryGlobalConfiguration(input),
      gateway.updateBinaryGlobalConfiguration({
        ...input,
        durations: input.durations.map((term) =>
          term.durationSeconds === 60 ? { ...term, minStake: "7" } : term),
        idempotencyKey: "global-init-456",
      }),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = results.filter((result) => result.status === "rejected");
    expect(rejected).toHaveLength(1);
    expect(String((rejected[0] as PromiseRejectedResult).reason?.message))
      .toContain("Binary global configuration changed");
    expect(
      db.prepare("SELECT COUNT(*) AS n FROM Gate2BinaryConfiguration").get(),
    ).toEqual({ n: 53 * durations.length * 2 + 3 * durations.length });
    expect(db.prepare("SELECT COUNT(*) AS n FROM AdminAuditLog").get()).toEqual(
      { n: 1 },
    );
    expect(db.prepare("SELECT COUNT(*) AS n FROM EventOutbox").get()).toEqual({
      n: 1,
    });
  });
});
