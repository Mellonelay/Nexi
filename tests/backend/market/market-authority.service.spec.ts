import { jest } from "@jest/globals";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
// The D1 service imports the remote adapter, which is outside this unit's
// boundary and ships as ESM. Its behavior is represented by the local fixture
// below instead.
jest.unstable_mockModule("../../../backend/src/sqlite/sqlite-prisma.service", () => ({
  SqlitePrismaService: class SqlitePrismaService {},
}));

const { MarketAuthorityService } = await import("../../../backend/src/market/market-authority.service");
import {
  CANONICAL_MARKET_CATALOG,
  CANONICAL_MARKET_CATALOG_COUNT,
} from "../../../backend/src/market/market-catalog";

describe("MarketAuthorityService", () => {
  const createService = () => {
    const latest = new Map<string, any>();
    const snapshotMax = new Map<string, bigint>();
    const pairs = [
      ...CANONICAL_MARKET_CATALOG.map(({ symbol }) => ({
        symbol,
        latest: latest.get(`pair-${symbol}`) ?? null,
        status: "ACTIVE",
      })),
      {
        symbol: "G2MSHOK9CJ0H0BG2MSHOK9CJ0H0U",
        latest: null,
        status: "ACTIVE",
      },
    ];
    const prisma: any = {
      $transaction: async (callback: any) => callback(prisma),
      marketAsset: {
        upsert: jest.fn(async ({ where }: any) => ({
          id: `asset-${where.symbol}`,
          symbol: where.symbol,
        })),
      },
      marketAssetCapability: {
        upsert: jest.fn(async ({ create }: any) => create),
      },
      marketPair: {
        upsert: jest.fn(async ({ where }: any) => ({
          id: `pair-${where.symbol}`,
          symbol: where.symbol,
        })),
        findUnique: jest.fn(async ({ where }: any) => ({
          id: `pair-${where.symbol}`,
          symbol: where.symbol,
        })),
        findMany: jest.fn(async ({ where }: any) =>
          pairs.filter((pair) => where.symbol.in.includes(pair.symbol) && pair.status === where.status),
        ),
      },
      marketQuoteLatest: {
        findUnique: jest.fn(
          async ({ where }: any) => latest.get(where.pairId) ?? null,
        ),
        findFirst: jest.fn(async () => latest.get("pair-BTCUSDT") ?? null),
        upsert: jest.fn(async ({ where, create, update }: any) => {
          const value = { ...create, ...update };
          latest.set(where.pairId, value);
          return value;
        }),
      },
      marketQuoteSnapshot: { create: jest.fn(async ({ data }: any) => data) },
      marketProviderConfig: {
        upsert: jest.fn(async ({ create, update }: any) => ({
          ...create,
          ...update,
        })),
      },
      marketProviderSymbol: {
        upsert: jest.fn(async ({ create, update }: any) => ({
          ...create,
          ...update,
        })),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    // The production authority chooses D1 before the legacy Prisma adapter.
    // Keep this fixture on that path so its persistence assertions exercise the
    // D1 serialization boundary (decimal/sequence strings and JSON raw data).
    const d1: any = {
      ...prisma,
      isEnabled: jest.fn().mockReturnValue(true),
      marketKline: { findMany: jest.fn().mockResolvedValue([]) },
    };
    d1.atomicBatch = jest.fn(async (statements: any[]) => {
      const latestParams = statements[0]?.params ?? [];
      const pairId = latestParams[1];
      const observedAt = new Date(latestParams[11]);
      const current = latest.get(pairId);
      const primaryProvider = latestParams[16];
      const primaryFreshAfter = latestParams[18] ? new Date(latestParams[18]) : null;
      const healthyPrimaryOwnsQuote = Boolean(
        primaryProvider
        && current?.provider === primaryProvider
        && latestParams[3] !== primaryProvider
        && primaryFreshAfter
        && new Date(current.observedAt).getTime() > primaryFreshAfter.getTime(),
      );
      if (healthyPrimaryOwnsQuote || (current?.observedAt && observedAt.getTime() < new Date(current.observedAt).getTime())) {
        return [
          { success: true, results: [], meta: { changes: 0 } },
          { success: true, results: [], meta: { changes: 0 } },
        ];
      }
      const currentSequence = BigInt(current?.sequence ?? 0);
      const historicalSnapshotMax = snapshotMax.get(pairId) ?? 0n;
      const sequence = (currentSequence > historicalSnapshotMax ? currentSequence : historicalSnapshotMax) + 1n;
      const sequenceText = sequence.toString();
      const value = {
        id: latestParams[0],
        pairId,
        symbol: latestParams[2],
        provider: latestParams[3],
        source: latestParams[4],
        sequence: sequenceText,
        price: latestParams[6],
        change24h: latestParams[7],
        volume24h: latestParams[8],
        high24h: latestParams[9],
        low24h: latestParams[10],
        observedAt,
        receivedAt: new Date(latestParams[12]),
        bid: latestParams[13],
        ask: latestParams[14],
        spread: latestParams[15],
        state: "LIVE",
      };
      // Update the canonical latest row before the awaited snapshot mock so a
      // concurrent test invocation observes the serialized D1 sequence.
      latest.set(pairId, value);
      snapshotMax.set(pairId, sequence);
      const snapshotParams = statements[1]?.params ?? [];
      await prisma.marketQuoteSnapshot.create({
        data: {
          id: snapshotParams[0],
          ...value,
          rawData: snapshotParams[1],
        },
      });
      return [
        { success: true, results: [{ sequence: sequenceText }], meta: { changes: 1 } },
        { success: true, results: [], meta: { changes: 1 } },
      ];
    });
    const providerRouter = {
      isProviderEnabled: jest.fn().mockReturnValue(true),
    };
    const redis = {
      isAvailable: jest.fn().mockReturnValue(true),
      publish: jest.fn().mockResolvedValue(1),
    };
    return {
      service: new MarketAuthorityService(
        redis as any,
        d1,
        providerRouter as any,
      ),
      prisma,
      d1,
      providerRouter,
      redis,
      latest,
      snapshotMax,
    };
  };

  it("looks up snapshot lineage by the exact canonical sequence, not TEXT sorting", async () => {
    const { service, d1, latest } = createService();
    latest.set("pair-BTCUSDT", {
      pairId: "pair-BTCUSDT",
      symbol: "BTCUSDT",
      sequence: "10",
      provider: "binance-spot",
      source: "websocket",
      price: "100",
      state: "LIVE",
      receivedAt: new Date("2026-11-15T00:00:00Z"),
    });
    d1.marketQuoteSnapshot.findUnique = jest.fn().mockResolvedValue({
      rawData: JSON.stringify({ _nexi: { providerInstrument: "BTCUSDT", priceType: "LAST" } }),
    });
    await expect(service.getSnapshot("BTCUSDT")).resolves.not.toBeNull();
    expect(d1.marketQuoteSnapshot.findUnique).toHaveBeenCalledWith({
      where: { pairId_sequence: { pairId: "pair-BTCUSDT", sequence: "10" } },
    });
  });

  it("resolves a canonical base ticker to its canonical market pair", async () => {
    const { service } = createService();
    jest.spyOn(service, "getAssets").mockResolvedValue([
      { symbol: "BTCUSDT", category: "crypto", canonicalAssetId: "crypto:btc" },
    ]);

    await expect(service.getAsset("BTC")).resolves.toMatchObject({
      symbol: "BTCUSDT",
      canonicalAssetId: "crypto:btc",
    });
    expect(service.getAssets).toHaveBeenCalledTimes(1);
  });

  it("projects Spot and Margin availability from executable asset capability rows", async () => {
    const { service, d1 } = createService();
    const fixturePairs = [
      { id: "pair-BTCUSDT", symbol: "BTCUSDT", category: "crypto", status: "ACTIVE", baseAsset: { symbol: "BTC", displayName: "Bitcoin", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] }, quoteAsset: { symbol: "USDT", displayName: "Tether", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] } },
      { id: "pair-TSLAUSDT", symbol: "TSLAUSDT", category: "stock", status: "ACTIVE", baseAsset: { symbol: "TSLA", displayName: "Tesla", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] }, quoteAsset: { symbol: "USDT", displayName: "Tether", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] } },
      { id: "pair-ADAUSDT", symbol: "ADAUSDT", category: "crypto", status: "ACTIVE", baseAsset: { symbol: "ADA", displayName: "Cardano", status: "ACTIVE", capabilities: [{ status: "DISABLED", tradingEnabled: false }] }, quoteAsset: { symbol: "USDT", displayName: "Tether", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] } },
      { id: "pair-ETHUSDT", symbol: "ETHUSDT", category: "crypto", status: "ACTIVE", baseAsset: { symbol: "ETH", displayName: "Ethereum", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }, { status: "ACTIVE", tradingEnabled: true }] }, quoteAsset: { symbol: "USDT", displayName: "Tether", status: "ACTIVE", capabilities: [] } },
      { id: "pair-LTCUSDT", symbol: "LTCUSDT", category: "crypto", status: "ACTIVE", baseAsset: { symbol: "LTC", displayName: "Litecoin", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] }, quoteAsset: { symbol: "USDT", displayName: "Tether", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: false }] } },
      { id: "pair-XRPUSDT", symbol: "XRPUSDT", category: "crypto", status: "INACTIVE", baseAsset: { symbol: "XRP", displayName: "XRP", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] }, quoteAsset: { symbol: "USDT", displayName: "Tether", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] } },
      { id: "pair-DOGEUSDT", symbol: "DOGEUSDT", category: "crypto", status: "ACTIVE", baseAsset: { symbol: "DOGE", displayName: "Dogecoin", status: "DISABLED", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] }, quoteAsset: { symbol: "USDT", displayName: "Tether", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] } },
      { id: "pair-SOLUSDT", symbol: "SOLUSDT", category: "crypto", status: "ACTIVE", baseAsset: { symbol: "SOL", displayName: "Solana", status: "ACTIVE", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] }, quoteAsset: { symbol: "USDT", displayName: "Tether", status: "DISABLED", capabilities: [{ status: "ACTIVE", tradingEnabled: true }] } },
    ];
    d1.marketPair.findMany.mockImplementation(async ({ where }: any) =>
      fixturePairs.filter((pair) => pair.status === where.status),
    );
    const rows = await service.getAssets();
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ symbol: "BTCUSDT", spotAvailable: true, marginAvailable: true }),
      expect.objectContaining({ symbol: "TSLAUSDT", spotAvailable: true, marginAvailable: true }),
      expect.objectContaining({ symbol: "ADAUSDT", spotAvailable: false, marginAvailable: false }),
      expect.objectContaining({ symbol: "ETHUSDT", spotAvailable: false, marginAvailable: false }),
      expect.objectContaining({ symbol: "LTCUSDT", spotAvailable: false, marginAvailable: false }),
      expect.objectContaining({ symbol: "DOGEUSDT", spotAvailable: false, marginAvailable: false }),
      expect.objectContaining({ symbol: "SOLUSDT", spotAvailable: false, marginAvailable: false }),
    ]));
    expect(rows.some((row: any) => row.symbol === "XRPUSDT")).toBe(false);
  });

  it("caches reconciled D1 pair identity across repeated live quotes", async () => {
    const { service, d1 } = createService();
    for (const [index, price] of ['10', '11'].entries()) {
      await service.ingestQuote({
        symbol: 'BTCUSDT',
        provider: 'binance-spot',
        source: 'websocket',
        providerInstrument: 'BTCUSDT',
        priceType: 'LAST',
        price,
        observedAt: new Date(1_000 + index * 1_000),
      });
    }

    expect(d1.marketPair.findUnique).toHaveBeenCalledTimes(1);
    expect(d1.marketAsset.upsert).not.toHaveBeenCalled();
    expect(d1.atomicBatch).toHaveBeenCalledTimes(2);
  });

  it("persists exact normalized quote data and publishes one ordered event", async () => {
    const { service, d1, redis } = createService();
    const result = await service.ingestQuote({
      symbol: "BTC/USDT",
      provider: "deterministic-test",
      source: "fixture",
      price: "12345.670000000000000001",
      change24h: "-1.25",
      volume24h: "10.5",
      bid: "12345.5",
      ask: "12345.8",
      spread: "0.3",
      sequence: 7,
      observedAt: new Date("2026-08-02T00:00:00.000Z"),
    });
    expect(result.accepted).toBe(true);
    const snapshotData = d1.marketQuoteSnapshot.create.mock.calls[0][0].data;
    expect(snapshotData.sequence).toBe("7");
    expect(snapshotData.price).toBe("12345.670000000000000001");
    expect(snapshotData.bid.toString()).toBe("12345.5");
    expect(snapshotData.ask.toString()).toBe("12345.8");
    expect(snapshotData.spread.toString()).toBe("0.3");
    expect(JSON.parse(snapshotData.rawData)._nexi).toMatchObject({
      providerInstrument: "BTCUSDT",
      priceType: "LAST",
      canonicalAssetId: "crypto:btc",
    });
    expect(redis.publish).toHaveBeenCalledTimes(1);
    expect(JSON.parse(redis.publish.mock.calls[0][1]).sequence).toBe("7");
    expect(JSON.parse(redis.publish.mock.calls[0][1]).quote).toMatchObject({
      providerInstrument: "BTCUSDT",
      priceType: "LAST",
      canonicalAssetId: "crypto:btc",
      bid: "12345.5",
      ask: "12345.8",
      spread: "0.3",
    });
  });

  it("serializes concurrent production quote writes per canonical symbol", async () => {
    const { service, d1 } = createService();
    const seen = new Set<string>();
    d1.marketQuoteSnapshot.create.mockImplementation(async ({ data }: any) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      const key = `${data.pairId}:${data.sequence}`;
      if (seen.has(key)) throw new Error("UNIQUE constraint failed: MarketQuoteSnapshot.pairId, MarketQuoteSnapshot.sequence");
      seen.add(key);
      return data;
    });

    const observedAt = new Date("2026-09-13T01:33:29.000Z");
    const [first, second] = await Promise.all([
      service.ingestQuote({ symbol: "BTCUSDT", provider: "binance-spot", source: "websocket", price: "100", observedAt }),
      service.ingestQuote({ symbol: "BTCUSDT", provider: "binance-spot", source: "websocket", price: "101", observedAt }),
    ]);

    expect(first.accepted).toBe(true);
    expect(second.accepted).toBe(true);
    expect(d1.marketQuoteSnapshot.create.mock.calls.map(([args]: any[]) => args.data.sequence)).toEqual(["1", "2"]);
  });

  it("seeds a missing latest row after its existing snapshot sequence", async () => {
    const { service, d1, snapshotMax } = createService();
    snapshotMax.set("pair-BTCUSDT", 432889n);

    const result = await service.ingestQuote({
      symbol: "BTCUSDT",
      provider: "binance-spot",
      source: "websocket",
      price: "100",
      observedAt: new Date("2026-09-14T00:00:00.000Z"),
    });

    expect(result.accepted).toBe(true);
    const [latestInsert] = d1.atomicBatch.mock.calls[0][0];
    expect(latestInsert.sql.split('ON CONFLICT')[0]).toContain('SELECT MAX(CAST("MarketQuoteSnapshot"."sequence" AS INTEGER))');
    expect(latestInsert.params[5]).toBe("pair-BTCUSDT");
    expect(d1.marketQuoteSnapshot.create.mock.calls[0][0].data.sequence).toBe("432890");
  });

  it("persists the next quote after historical snapshots when the latest projection is absent", async () => {
    const root = mkdtempSync(join(tmpdir(), "nexi-market-sqlite-"));
    const db = new Database(join(root, "market.sqlite"));
    try {
      db.exec(`
        CREATE TABLE MarketQuoteLatest (
          id TEXT PRIMARY KEY, pairId TEXT UNIQUE, symbol TEXT, provider TEXT, source TEXT,
          sequence TEXT, price TEXT, change24h TEXT, volume24h TEXT, high24h TEXT, low24h TEXT,
          state TEXT, observedAt TEXT, receivedAt TEXT, bid TEXT, ask TEXT, spread TEXT
        );
        CREATE TABLE MarketQuoteSnapshot (
          id TEXT PRIMARY KEY, pairId TEXT, symbol TEXT, provider TEXT, source TEXT, sequence TEXT,
          price TEXT, change24h TEXT, volume24h TEXT, high24h TEXT, low24h TEXT,
          observedAt TEXT, receivedAt TEXT, rawData TEXT, bid TEXT, ask TEXT, spread TEXT,
          UNIQUE(pairId, sequence)
        );
        CREATE INDEX MarketQuoteSnapshot_pairId_numericSequence_idx
          ON MarketQuoteSnapshot(pairId, CAST(sequence AS INTEGER));
        INSERT INTO MarketQuoteSnapshot (
          id,pairId,symbol,provider,source,sequence,price,observedAt,receivedAt,rawData
        ) VALUES ('old-snapshot','pair-BTCUSDT','BTCUSDT','binance-spot','websocket','432889','99','2026-09-13T00:00:00.000Z','2026-09-13T00:00:01.000Z','{}');
      `);
      const d1: any = {
        isEnabled: () => true,
        marketPair: { findUnique: async () => ({ id: "pair-BTCUSDT", symbol: "BTCUSDT" }) },
        atomicBatch: async (statements: any[]) => db.transaction(() => statements.map((entry) => {
          const statement = db.prepare(entry.sql);
          if (statement.reader) {
            const results = statement.all(...entry.params);
            return { success: true, results, meta: { changes: results.length } };
          }
          const result = statement.run(...entry.params);
          return { success: true, results: [], meta: { changes: result.changes } };
        })).immediate(),
      };
      const redis: any = { isAvailable: () => true, publish: async () => 1 };
      const router: any = { isProviderEnabled: () => true };
      const service = new MarketAuthorityService(redis, d1, router);

      const result = await service.ingestQuote({
        symbol: "BTCUSDT",
        provider: "binance-spot",
        source: "websocket",
        price: "100",
        observedAt: new Date("2026-09-14T00:00:00.000Z"),
      });

      expect(result.accepted).toBe(true);
      expect(db.prepare('SELECT sequence FROM MarketQuoteLatest WHERE pairId=?').get("pair-BTCUSDT")).toEqual({ sequence: "432890" });
      expect(db.prepare('SELECT sequence FROM MarketQuoteSnapshot WHERE pairId=? ORDER BY CAST(sequence AS INTEGER) DESC LIMIT 1').get("pair-BTCUSDT")).toEqual({ sequence: "432890" });
    } finally {
      db.close();
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("repairs historical latest/snapshot sequence drift before the next production quote", async () => {
    const { service, d1, latest, snapshotMax } = createService();
    latest.set("pair-BTCUSDT", {
      pairId: "pair-BTCUSDT",
      symbol: "BTCUSDT",
      provider: "binance-spot",
      source: "websocket",
      sequence: "5",
      price: "99",
      state: "LIVE",
      observedAt: new Date("2026-09-13T00:00:00.000Z"),
      receivedAt: new Date("2026-09-13T00:00:01.000Z"),
    });
    snapshotMax.set("pair-BTCUSDT", 6n);

    const result = await service.ingestQuote({
      symbol: "BTCUSDT",
      provider: "binance-spot",
      source: "websocket",
      price: "101",
      observedAt: new Date("2026-09-14T00:00:00.000Z"),
    });

    expect(result.accepted).toBe(true);
    expect(latest.get("pair-BTCUSDT").sequence).toBe("7");
    expect(snapshotMax.get("pair-BTCUSDT")).toBe(7n);
    const allocationSql = d1.atomicBatch.mock.calls[0][0][0].sql as string;
    expect(allocationSql).toContain('SELECT MAX(CAST("MarketQuoteSnapshot"."sequence" AS INTEGER))');
  });

  it("rejects duplicate or out-of-order provider sequences without a second snapshot", async () => {
    const { service, d1 } = createService();
    await service.ingestQuote({
      symbol: "BTCUSDT",
      provider: "test",
      source: "fixture",
      price: "10",
      sequence: 2,
      observedAt: new Date(),
    });
    const duplicate = await service.ingestQuote({
      symbol: "BTCUSDT",
      provider: "test",
      source: "fixture",
      price: "11",
      sequence: 2,
      observedAt: new Date(),
    });
    expect(duplicate).toEqual({
      accepted: false,
      reason: "DUPLICATE_OR_STALE",
    });
    expect(d1.marketQuoteSnapshot.create).toHaveBeenCalledTimes(1);
  });

  it("splits catalog forex pairs using their canonical provider symbol", async () => {
    const { service, d1 } = createService();
    await expect(service.ensureCatalog(["USDCNH"])).resolves.toBeUndefined();
    expect(d1.marketPair.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { symbol: "USDCNH" },
        create: expect.objectContaining({
          baseAssetId: "asset-USD",
          quoteAssetId: "asset-CNH",
        }),
      }),
    );
  });

  it("keeps GET prices read-only, canonical-only, and limited to 53 pairs", async () => {
    const { service, d1 } = createService();

    const result = await service.getPrices();

    expect(CANONICAL_MARKET_CATALOG_COUNT).toBe(53);
    expect(result).toHaveLength(53);
    expect(result.some((row) => String(row.symbol).startsWith("G2MSHO"))).toBe(
      false,
    );
    expect(d1.marketAsset.upsert).not.toHaveBeenCalled();
    expect(d1.marketAssetCapability.upsert).not.toHaveBeenCalled();
    expect(d1.marketPair.upsert).not.toHaveBeenCalled();
    expect(d1.marketPair.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: "ACTIVE",
          symbol: { in: CANONICAL_MARKET_CATALOG.map(({ symbol }) => symbol) },
        },
      }),
    );
  });

  it("reconciles D1 provider mappings for every canonical pair", async () => {
    const { service, d1 } = createService();

    await service.ensureCatalog();

    expect(d1.marketProviderConfig.upsert).toHaveBeenCalledTimes(5);
    const mappingCalls = d1.marketProviderSymbol.upsert.mock.calls.map(
      ([args]: any[]) => args,
    );
    const mappingKeys = new Set(
      mappingCalls.map(
        (args: any) => `${args.create.providerId}:${args.create.pairId}`,
      ),
    );
    expect(mappingKeys.size).toBe(mappingCalls.length);
    expect(
      mappingCalls.filter(
        (args: any) => args.create.providerId === "provider-binance-spot",
      ),
    ).toHaveLength(17);
    expect(
      mappingCalls.some(
        (args: any) =>
          args.create.providerId === "provider-gate" &&
          args.create.pairId === "pair-AXPUSDT" &&
          JSON.parse(args.create.capabilityPolicy).kline === true,
      ),
    ).toBe(true);
    expect(
      mappingCalls.some(
        (args: any) =>
          args.create.providerId === "provider-yahoo" &&
          args.create.pairId === "pair-DISUSDT" &&
          JSON.parse(args.create.capabilityPolicy).kline === true,
      ),
    ).toBe(true);
    expect(
      mappingCalls.some(
        (args: any) =>
          args.create.providerId === "provider-yahoo" &&
          args.create.pairId === "pair-UBERUSDT" &&
          JSON.parse(args.create.capabilityPolicy).kline === true,
      ),
    ).toBe(true);
    expect(
      mappingCalls.some(
        (args: any) =>
          args.create.providerId === "provider-yahoo" &&
          args.create.pairId === "pair-SONYUSDT" &&
          JSON.parse(args.create.capabilityPolicy).kline === true,
      ),
    ).toBe(true);
    expect(
      mappingCalls.some(
        (args: any) =>
          args.create.providerId === "provider-moex" &&
          args.create.pairId === "pair-USDRUB" &&
          JSON.parse(args.create.capabilityPolicy).kline === true,
      ),
    ).toBe(true);
    expect(
      mappingCalls.find(
        (args: any) =>
          args.create.providerId === "provider-moex" &&
          args.create.pairId === "pair-USDRUB",
      )?.create.priority,
    ).toBe(1);
    expect(
      mappingCalls.find(
        (args: any) =>
          args.create.providerId === "provider-yahoo" &&
          args.create.pairId === "pair-USDRUB",
      )?.create.priority,
    ).toBe(5);
    expect(d1.marketProviderSymbol.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { providerId: "provider-biquote", pairId: "pair-USDRUB" },
        data: expect.objectContaining({ enabled: false }),
      }),
    );
  });

  it("stores asset-level provider symbols without pair-specific USD overwrites", async () => {
    const { service, d1 } = createService();

    await service.ensureCatalog(["EURUSD", "USDCNH", "USDRUB"]);

    const usdUpserts = d1.marketAsset.upsert.mock.calls
      .filter(([args]: any[]) => args.where.symbol === "USD")
      .map(([args]: any[]) => args);
    expect(usdUpserts.length).toBeGreaterThan(0);
    expect(
      usdUpserts.every((args: any) => args.update.providerSymbol === "USD"),
    ).toBe(true);
    expect(
      usdUpserts.some((args: any) =>
        String(args.update.providerSymbol).includes("/"),
      ),
    ).toBe(false);
  });

  it("does not let a fallback overwrite a still-fresh primary provider quote", async () => {
    const { service, latest } = createService();
    const now = new Date();
    latest.set("pair-AAPLUSDT", {
      pairId: "pair-AAPLUSDT",
      symbol: "AAPLUSDT",
      provider: "biquote",
      source: "biquote:signalr",
      sequence: "8",
      price: "100",
      state: "LIVE",
      observedAt: new Date(now.getTime() - 1_000),
      receivedAt: now,
    });

    const result = await service.ingestQuote({
      symbol: "AAPLUSDT",
      provider: "gate",
      source: "gate:tradfi-reference",
      price: "101",
      observedAt: now,
    });

    expect(result).toMatchObject({ accepted: false, reason: "PRIMARY_PROVIDER_HEALTHY" });
    expect(latest.get("pair-AAPLUSDT").provider).toBe("biquote");
  });

  it("normalizes stock display symbols to the canonical backend pair", async () => {
    const { service, d1 } = createService();
    await service.ingestQuote({
      symbol: "AAPL.US/USDT",
      provider: "biquote",
      source: "websocket",
      price: "100",
      observedAt: new Date(),
    });
    expect(d1.marketPair.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { symbol: "AAPLUSDT" } }),
    );
  });
});
