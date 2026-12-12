import test from "node:test";
import assert from "node:assert/strict";
import {
  applyMarketTick,
  hasMarketTradeGap,
  isMarketTradeGapRecovered,
  marketTradeSequence,
  applyMarketKline,
  appendRecoveryEvent,
  sortRecoveryEvents,
  marketCandleLineageLabel,
  historicalChartRead,
  EMPTY_STREAM_SNAPSHOT,
  normalizeMarketKline,
  normalizeMarketTick,
  marketSnapshotForSymbol,
  reconnectRecoveryStatus,
  shouldApplyRecovery,
  streamStatusAt,
  timeframeToSeconds,
} from "../../../frontend/app/lib/market-stream.ts";

test("normalizes only valid backend ticks for the selected symbol", () => {
  assert.equal(
    normalizeMarketTick(
      { symbol: "ETHUSDT", price: 2, timestamp: 10 },
      "BTCUSDT",
    ),
    null,
  );
  assert.equal(
    normalizeMarketTick(
      { symbol: "BTCUSDT", price: 0, timestamp: 10 },
      "BTCUSDT",
    ),
    null,
  );
  assert.deepEqual(
    normalizeMarketTick(
      { symbol: "BTC/USDT", price: 42, timestamp: 1000, sequence: 1 },
      "BTCUSDT",
    ),
    {
      symbol: "BTCUSDT",
      price: 42,
      timestamp: 1000,
      sequence: 1,
      volume: undefined,
    },
  );
  assert.deepEqual(
    normalizeMarketTick(
      {
        symbol: "BTCUSDT",
        price: 42,
        timestamp: "2026-08-10T00:00:01.000Z",
        sequence: 2,
      },
      "BTCUSDT",
    ),
    {
      symbol: "BTCUSDT",
      price: 42,
      timestamp: 1_786_320_001_000,
      sequence: 2,
      volume: undefined,
    },
  );
});

test("deduplicates ticks without altering authoritative candles", () => {
  const candle = { time: 60, open: 10, high: 11, low: 9, close: 10, volume: 3 };
  const initial = { ...EMPTY_STREAM_SNAPSHOT, candles: [candle] };
  const first = applyMarketTick(
    initial,
    { symbol: "BTCUSDT", price: 12, timestamp: 60_000, sequence: 1 },
    60,
  );
  const duplicate = applyMarketTick(
    first,
    { symbol: "BTCUSDT", price: 20, timestamp: 61_000, sequence: 1 },
    60,
  );
  assert.equal(duplicate, first);
  assert.equal(first.price, 12);
  assert.deepEqual(first.candles, [candle]);
  const next = applyMarketTick(
    first,
    { symbol: "BTCUSDT", price: 13, timestamp: 120_000, sequence: 2 },
    60,
  );
  assert.deepEqual(next.candles, [candle]);
});

test("detects numeric provider trade gaps without Number precision loss", () => {
  const previous = marketTradeSequence("binance:BTCUSDT:9007199254740992");
  const next = marketTradeSequence("binance:BTCUSDT:9007199254740994");
  assert.equal(previous, 9007199254740992n);
  assert.equal(next, 9007199254740994n);
  assert.equal(hasMarketTradeGap(previous, next), true);
  assert.equal(hasMarketTradeGap(previous, previous + 1n), false);
  assert.equal(marketTradeSequence("database-trade-id"), null);
});

test("keeps an unresolved trade gap stale until every missing ID is present", () => {
  const observed = new Set(["binance:BTCUSDT:100", "binance:BTCUSDT:102", "binance:BTCUSDT:103"]);
  assert.equal(isMarketTradeGapRecovered(101n, 101n, observed), false);
  observed.add("binance:BTCUSDT:101");
  assert.equal(isMarketTradeGapRecovered(101n, 101n, observed), true);
  assert.equal(isMarketTradeGapRecovered(101n, 5000n, observed), false);
});

test("marks quiet live streams stale and parses intervals", () => {
  const snapshot = {
    ...EMPTY_STREAM_SNAPSHOT,
    status: "LIVE",
    lastTimestamp: 1_000,
  };
  assert.equal(streamStatusAt(snapshot, 20_000, 15_000), "STALE");
  assert.equal(timeframeToSeconds("4h"), 14_400);
  assert.equal(timeframeToSeconds("1M"), 2_592_000);
});

test("normalizes and applies a backend Kline event to the selected chart", () => {
  const kline = normalizeMarketKline(
    {
      symbol: "BTC/USDT",
      interval: "1m",
      openTime: 60_000,
      closeTime: 120_000,
      open: "10",
      high: "12",
      low: "9",
      close: "11",
      volume: "3",
      observedAt: "1970-01-01T00:02:00.000Z",
      sequence: 2,
    },
    "BTCUSDT",
    "1m",
  );
  assert.ok(kline);
  const updated = applyMarketKline(EMPTY_STREAM_SNAPSHOT, kline);
  assert.deepEqual(updated.candles, [
    { time: 60, open: 10, high: 12, low: 9, close: 11, volume: 3 },
  ]);
  assert.equal(updated.price, 11);
  assert.equal(
    normalizeMarketKline(
      {
        symbol: "ETHUSDT",
        interval: "1m",
        openTime: 60_000,
        open: 1,
        high: 1,
        low: 1,
        close: 1,
      },
      "BTCUSDT",
      "1m",
    ),
    null,
  );
});

test("anchors a snapshot to the selected row state and sequence instead of aggregate state", () => {
  const current = marketSnapshotForSymbol(
    {
      state: "LIVE",
      data: [
        {
          symbol: "BTCUSDT",
          state: "LIVE",
          price: "100",
          sequence: "9",
          observedAt: "2026-09-19T23:30:00.000Z",
        },
        {
          symbol: "SUNUSDT",
          state: "STALE",
          price: "0.02",
          sequence: "4",
          observedAt: "2026-09-19T23:28:00.000Z",
        },
      ],
    },
    "SUNUSDT",
  );
  assert.deepEqual(current, {
    status: "STALE",
    price: 0.02,
    lastSequence: 4,
    lastTimestamp: Date.parse("2026-09-19T23:28:00.000Z"),
  });
});

test("models reconnect read-back failure and stale recovery generations deterministically", () => {
  assert.equal(reconnectRecoveryStatus(EMPTY_STREAM_SNAPSHOT), "UNAVAILABLE");
  assert.equal(
    reconnectRecoveryStatus({
      ...EMPTY_STREAM_SNAPSHOT,
      candles: [{ time: 60, open: 1, high: 1, low: 1, close: 1 }],
    }),
    "STALE",
  );
  assert.equal(shouldApplyRecovery(2, 2, false), true);
  assert.equal(shouldApplyRecovery(1, 2, false), false);
  assert.equal(shouldApplyRecovery(2, 2, true), false);
});

test("quote freshness cannot keep stale Kline status live", () => {
  const withCandle = applyMarketKline(EMPTY_STREAM_SNAPSHOT, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 10, high: 11, low: 9, close: 10 },
    observedAt: 60_000,
    sequence: 1,
    provider: "binance-spot",
    source: "websocket:kline",
    isFinal: true,
  });
  const quote = applyMarketTick(
    withCandle,
    { symbol: "BTCUSDT", price: 12, timestamp: 120_000, sequence: 2 },
    60,
  );
  assert.equal(quote.lastQuoteTimestamp, 120_000);
  assert.equal(quote.lastKlineTimestamp, 60_000);
  assert.equal(quote.status, "LIVE");
  assert.equal(streamStatusAt(quote, 80_000, 15_000), "STALE");
  assert.deepEqual(quote.candles, withCandle.candles);
});

test("per-candle revision rejects stale REST replay and provider lineage outranks quote aggregation", () => {
  const current = applyMarketKline(EMPTY_STREAM_SNAPSHOT, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 10, high: 12, low: 9, close: 12 },
    observedAt: 90_000,
    sequence: 90_000,
    provider: "provider-a",
    source: "websocket:kline",
    isFinal: true,
  });
  const stale = applyMarketKline(current, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 10, high: 10, low: 10, close: 10 },
    observedAt: 70_000,
    sequence: 70_000,
    provider: "provider-a",
    source: "rest:history",
    isFinal: false,
  });
  const quoteDerived = applyMarketKline(current, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 10, high: 13, low: 9, close: 13 },
    observedAt: 100_000,
    sequence: 100_000,
    provider: "provider-a",
    source: "ticker:quote-aggregation",
    isFinal: false,
  });
  assert.equal(stale, current);
  assert.equal(quoteDerived, current);
  assert.equal(current.candles[0].close, 12);
});

test("accepts a newer persisted revision when provider timestamps are equal", () => {
  const current = applyMarketKline(EMPTY_STREAM_SNAPSHOT, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 10, high: 10, low: 9, close: 10 },
    observedAt: 90_000,
    sequence: 1_800_000_000_000,
    provider: "binance-spot",
    source: "websocket:kline",
    isFinal: false,
  });
  const revised = applyMarketKline(current, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 10, high: 12, low: 9, close: 12 },
    observedAt: 90_000,
    sequence: 1_800_000_000_001,
    provider: "binance-spot",
    source: "websocket:kline",
    isFinal: false,
  });
  const duplicate = applyMarketKline(revised, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 10, high: 12, low: 9, close: 12 },
    observedAt: 90_000,
    sequence: 1_800_000_000_001,
    provider: "binance-spot",
    source: "websocket:kline",
    isFinal: false,
  });

  assert.notEqual(revised, current);
  assert.equal(revised.candles[0].close, 12);
  assert.equal(revised.candleRevisions["60"].sequence, 1_800_000_000_001);
  assert.equal(duplicate, revised);
});

test("an older bucket cannot refresh a newer candle clock", () => {
  const recent = applyMarketKline(EMPTY_STREAM_SNAPSHOT, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 120, open: 2, high: 2, low: 2, close: 2 },
    observedAt: 180_000,
    sequence: 180_000,
  });
  const older = applyMarketKline(recent, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 1, high: 1, low: 1, close: 1 },
    observedAt: 120_000,
    sequence: 120_000,
  });
  assert.equal(older.status, "LIVE");
  assert.equal(older.lastKlineTimestamp, 180_000);
});

test("out-of-order Kline buckets remain sorted and duplicate revisions are ignored", () => {
  const newerBucket = applyMarketKline(EMPTY_STREAM_SNAPSHOT, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 120, open: 2, high: 2, low: 2, close: 2 },
    observedAt: 180_000,
    sequence: 180_000,
  });
  const olderBucket = applyMarketKline(newerBucket, {
    symbol: "BTCUSDT",
    interval: "1m",
    candle: { time: 60, open: 1, high: 1, low: 1, close: 1 },
    observedAt: 120_000,
    sequence: 120_000,
  });
  assert.deepEqual(
    olderBucket.candles.map((candle) => candle.time),
    [60, 120],
  );
});

test("estimated candles use customer-facing copy", () => {
  assert.equal(
    marketCandleLineageLabel("gate:ticker:quote-aggregation", false),
    "Estimated candle · updating",
  );
  assert.equal(
    marketCandleLineageLabel("derived:1m-aggregation", false),
    "Aggregated price · updating",
  );
  assert.equal(marketCandleLineageLabel("websocket:kline", true), null);
});

test("recovery buffers are bounded and replay order is deterministic", () => {
  const tick = { type: "TICK", tick: { timestamp: 20, sequence: 2 } };
  const kline = { type: "KLINE", kline: { observedAt: 10, sequence: 1 } };
  assert.deepEqual(sortRecoveryEvents([tick, kline]), [kline, tick]);
  assert.equal(appendRecoveryEvent([1, 2], 3, 2), null);
  assert.deepEqual(appendRecoveryEvent([1], 2, 2), [1, 2]);
});

test("worker rejects stale Kline revisions and provider candles outrank quote aggregation", async () => {
  const { readFile } = await import("node:fs/promises");
  const vm = await import("node:vm");
  const source = await readFile(
    new URL("../../../frontend/public/market-stream-worker.js", import.meta.url),
    "utf8",
  );
  const messages = [];
  const self = { postMessage: (value) => messages.push(value) };
  vm.runInNewContext(source, { self });
  const candle = { time: 60, open: 10, high: 12, low: 9, close: 12 };
  const snapshot = {
    ...EMPTY_STREAM_SNAPSHOT,
    candles: [candle],
    candleRevisions: {
      60: {
        observedAt: 90_000,
        sequence: 90_000,
        provider: "p",
        source: "websocket:kline",
        isFinal: true,
      },
    },
    lastKlineTimestamp: 90_000,
    lastTimestamp: 90_000,
    status: "LIVE",
  };
  self.onmessage({
    data: { type: "INIT", generation: 4, intervalSeconds: 60, snapshot },
  });
  self.onmessage({
    data: {
      type: "KLINE",
      generation: 3,
      kline: {
        observedAt: 100_000,
        sequence: 100_000,
        candle: { ...candle, close: 13 },
      },
    },
  });
  self.onmessage({
    data: {
      type: "KLINE",
      generation: 4,
      kline: {
        observedAt: 100_000,
        sequence: 100_000,
        provider: "p",
        source: "ticker:quote-aggregation",
        isFinal: false,
        candle: { ...candle, close: 13 },
      },
    },
  });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].generation, 4);
  assert.equal(messages[0].snapshot.status, "LIVE");
});

test("worker ticks preserve provider candles", async () => {
  const { readFile } = await import("node:fs/promises");
  const vm = await import("node:vm");
  const source = await readFile(
    new URL("../../../frontend/public/market-stream-worker.js", import.meta.url),
    "utf8",
  );
  const messages = [];
  const self = { postMessage: (value) => messages.push(value) };
  vm.runInNewContext(source, { self });
  const candle = { time: 60, open: 10, high: 11, low: 9, close: 10, volume: 3 };
  self.onmessage({
    data: {
      type: "INIT",
      generation: 1,
      intervalSeconds: 60,
      snapshot: { ...EMPTY_STREAM_SNAPSHOT, candles: [candle] },
    },
  });
  self.onmessage({
    data: {
      type: "TICK",
      generation: 1,
      tick: { price: 15, timestamp: 60_000, sequence: 1 },
    },
  });
  assert.equal(messages[1].snapshot.price, 15);
  assert.equal(messages[1].snapshot.status, "UNAVAILABLE");
  assert.deepEqual(JSON.parse(JSON.stringify(messages[1].snapshot.candles)), [
    candle,
  ]);
});

test("non-live chart history requires same-snapshot finalized, observed provider candles", () => {
  const bar = (time) => ({ time, open: 1, high: 2, low: 1, close: 2 });
  const observedAt = 180_000;
  const final = { provider: "binance-spot", source: "rest:klines", observedAt, isFinal: true, sequence: null };
  const snapshot = {
    ...EMPTY_STREAM_SNAPSHOT, candles: [bar(60), bar(120), bar(180), bar(240), bar(300), bar(360)],
    candleRevisions: {
      60: final, 120: { ...final, isFinal: false },
      180: { ...final, source: "gate:ticker:quote-aggregation" },
      240: { ...final, observedAt: 0 },
      300: { ...final, provider: null },
      360: { ...final, observedAt: 600_000 },
    },
  };
  for (const status of ["STALE", "ERROR", "CLOSED", "CONNECTION_LOST"]) {
    assert.deepEqual(historicalChartRead(snapshot, status, 500_000), { candles: [bar(60)], observedAt });
  }
  for (const status of ["LIVE", "LOADING", "UNAVAILABLE", "DISABLED"]) {
    assert.equal(historicalChartRead(snapshot, status, 500_000), null);
  }
  assert.equal(historicalChartRead({ ...snapshot, candleRevisions: {} }, "STALE", 500_000), null);
});

test("stream candles reject missing prices and do not invent zero volume for bad optional volume", () => {
  const event = { symbol: "BTCUSDT", interval: "1m", openTime: 60_000, observedAt: 120_000, open: "1", high: "2", low: "1", close: "2", volume: "bad" };
  assert.equal(normalizeMarketKline({ ...event, open: null }, "BTCUSDT", "1m"), null);
  const normalized = normalizeMarketKline(event, "BTCUSDT", "1m");
  assert.ok(normalized);
  assert.equal(normalized.candle.volume, undefined);
  assert.equal(normalizeMarketKline({ ...event, volume: "0" }, "BTCUSDT", "1m")?.candle.volume, 0);
});

test("missing observation cannot fabricate current provider freshness", () => {
  assert.equal(normalizeMarketTick({symbol:"BTCUSDT",price:"10"}, "BTCUSDT"), null);
  assert.equal(normalizeMarketKline({symbol:"BTCUSDT",interval:"1m",openTime:60_000,closeTime:120_000,
    open:"10",high:"10",low:"10",close:"10"}, "BTCUSDT","1m"), null);
  assert.equal(streamStatusAt({...EMPTY_STREAM_SNAPSHOT,status:"LIVE"},120_000), "UNAVAILABLE");
});

test("a historical backfill cannot advance the freshness of a stale latest candle", async () => {
  const { readFile } = await import("node:fs/promises");
  const vm = await import("node:vm");
  const source = await readFile(new URL("../../../frontend/public/market-stream-worker.js", import.meta.url), "utf8");
  const latest = { time: 120, open: 20, high: 20, low: 20, close: 20 };
  const old = { time: 60, open: 10, high: 10, low: 10, close: 10 };
  const initial = { ...EMPTY_STREAM_SNAPSHOT, status: "STALE", candles: [latest],
    lastTimestamp: 120_000, lastKlineTimestamp: 120_000, price: 20 };
  const event = { symbol: "BTCUSDT", interval: "1m", candle: old,
    observedAt: 300_000, provider: "binance-spot", source: "rest:klines", isFinal: true };
  const result = applyMarketKline(initial, event);
  assert.equal(result.status, "STALE");
  assert.equal(result.lastKlineTimestamp, 120_000);
  assert.equal(result.price, 20);
  const messages = [];
  const self = { postMessage(value) { messages.push(value); } };
  vm.runInNewContext(source, { self });
  self.onmessage({ data: { type: "INIT", generation: 1, snapshot: initial } });
  self.onmessage({ data: { type: "KLINE", generation: 1, kline: event } });
  const worker = messages.at(-1).snapshot;
  assert.equal(worker.status, result.status);
  assert.equal(worker.lastKlineTimestamp, result.lastKlineTimestamp);
  assert.deepEqual(JSON.parse(JSON.stringify(worker.candles)), result.candles);
});
