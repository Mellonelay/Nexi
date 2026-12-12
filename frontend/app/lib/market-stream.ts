import { normalizeCandle, type Candle, type MarketDataStatus, type ReferencePriceFormat } from "./market-data.ts";

export type StreamState = MarketDataStatus | "CONNECTING" | "RECONNECTING";

export interface MarketTickEvent {
  symbol: string;
  price: number;
  timestamp: number;
  sequence?: number;
  volume?: number;
}

export interface MarketKlineEvent {
  symbol: string;
  interval: string;
  candle: Candle;
  observedAt: number;
  sequence?: number;
  provider?: string;
  source?: string;
  closeTime?: number | null;
  isFinal?: boolean;
}

export function marketTradeSequence(id: string): bigint | null {
  const match = new RegExp("(?:^|:)([0-9]+)$").exec(id);
  return match ? BigInt(match[1]) : null;
}

export function hasMarketTradeGap(previous: bigint | null, next: bigint): boolean {
  return previous !== null && next > previous + BigInt(1);
}

// Recent-trades REST is bounded; never claim a large or missing interval recovered.
export function isMarketTradeGapRecovered(from: bigint, to: bigint, ids: Set<string>): boolean {
  if (from > to || to - from >= BigInt(2_000)) return false;
  const observed = new Set<bigint>();
  for (const id of ids) {
    const sequence = marketTradeSequence(id);
    if (sequence !== null && sequence >= from && sequence <= to) observed.add(sequence);
  }
  return BigInt(observed.size) === to - from + BigInt(1);
}

export interface CandleRevision {
  observedAt: number;
  sequence: number | null;
  provider: string | null;
  source: string | null;
  isFinal: boolean;
}

export type MarketRecoveryEvent =
  | { type: "TICK"; tick: MarketTickEvent }
  | { type: "KLINE"; kline: MarketKlineEvent };

const MAX_RECOVERY_BUFFER = 500;

export function appendRecoveryEvent<T>(
  buffer: T[],
  event: T,
  max = MAX_RECOVERY_BUFFER,
): T[] | null {
  return buffer.length >= max ? null : [...buffer, event];
}

export function sortRecoveryEvents<T extends MarketRecoveryEvent>(
  events: T[],
): T[] {
  return [...events].sort((left, right) => {
    const leftTime =
      left.type === "TICK" ? left.tick.timestamp : left.kline.observedAt;
    const rightTime =
      right.type === "TICK" ? right.tick.timestamp : right.kline.observedAt;
    if (leftTime !== rightTime) return leftTime - rightTime;
    const leftSequence =
      left.type === "TICK"
        ? (left.tick.sequence ?? 0)
        : (left.kline.sequence ?? 0);
    const rightSequence =
      right.type === "TICK"
        ? (right.tick.sequence ?? 0)
        : (right.kline.sequence ?? 0);
    if (leftSequence !== rightSequence) return leftSequence - rightSequence;
    return left.type.localeCompare(right.type);
  });
}

export interface MarketStreamSnapshot {
  status: StreamState;
  lastSequence: number | null;
  lastTimestamp: number | null;
  lastQuoteTimestamp: number | null;
  lastKlineTimestamp: number | null;
  lastKlineProvider: string | null;
  referencePriceFormat?: ReferencePriceFormat;
  lastKlineSource: string | null;
  lastKlineFinal: boolean | null;
  candleRevisions: Record<string, CandleRevision>;
  price: number | null;
  candles: Candle[];
}

export const EMPTY_STREAM_SNAPSHOT: MarketStreamSnapshot = {
  status: "UNAVAILABLE",
  lastSequence: null,
  lastTimestamp: null,
  lastQuoteTimestamp: null,
  lastKlineTimestamp: null,
  lastKlineProvider: null,
  lastKlineSource: null,
  lastKlineFinal: null,
  candleRevisions: {},
  price: null,
  candles: [],
};

// Only a finalized provider observation may be reused as non-live history.
export function historicalChartRead(snapshot: MarketStreamSnapshot, status: MarketDataStatus, now = Date.now()) {
  if (status !== "STALE" && status !== "CONNECTION_LOST" && status !== "CLOSED" && status !== "ERROR") return null;
  const candles = snapshot.candles.filter((candle) => {
    const revision = snapshot.candleRevisions[String(candle.time)];
    return revision?.isFinal === true && Boolean(revision.provider?.trim()) && Boolean(revision.source?.trim())
      && !revision.source?.endsWith(":quote-aggregation")
      && Number.isFinite(revision.observedAt) && revision.observedAt > 0 && revision.observedAt <= now;
  });
  const latest = candles.at(-1);
  if (!latest) return null;
  return { candles, observedAt: snapshot.candleRevisions[String(latest.time)].observedAt };
}

export function normalizeMarketTick(
  value: unknown,
  expectedSymbol: string,
): MarketTickEvent | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const symbol = String(row.symbol ?? "")
    .replaceAll("/", "")
    .toUpperCase();
  if (row.state !== undefined && row.state !== "LIVE") return null;
  const price = Number(row.price ?? row.lastPrice);
  // A missing provider timestamp cannot establish a fresh quote.
  const rawTimestamp = row.timestamp ?? row.time;
  const numericTimestamp = Number(rawTimestamp);
  // MarketQuoteEvent preserves provider timestamps as ISO strings; market_tick
  // consumers require epoch milliseconds for ordering and candle bucketing.
  const timestamp = Number.isFinite(numericTimestamp)
    ? numericTimestamp
    : typeof rawTimestamp === "string"
      ? Date.parse(rawTimestamp)
      : Number.NaN;
  const sequence =
    row.sequence == null ? undefined : Number(row.sequence);
  const volume = row.volume == null ? undefined : Number(row.volume);

  if (symbol !== expectedSymbol.replaceAll("/", "").toUpperCase()) return null;
  if (
    !Number.isFinite(price) ||
    price <= 0 ||
    !Number.isFinite(timestamp) ||
    timestamp <= 0
  )
    return null;
  if (sequence !== undefined && !Number.isFinite(sequence)) return null;

  return {
    symbol,
    price,
    timestamp,
    sequence,
    volume: Number.isFinite(volume) && (volume ?? 0) >= 0 ? volume : undefined,
  };
}

export function normalizeMarketKline(
  value: unknown,
  expectedSymbol: string,
  expectedInterval: string,
): MarketKlineEvent | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const symbol = String(row.symbol ?? "")
    .replaceAll("/", "")
    .toUpperCase();
  const interval = String(row.interval ?? "");
  if (
    symbol !== expectedSymbol.replaceAll("/", "").toUpperCase() ||
    interval !== expectedInterval
  )
    return null;
  const openTime = Number(row.openTime ?? row.time);
  // The backend market_kline contract uses epoch milliseconds for openTime.
  const numericOpenTime = Number.isFinite(openTime) ? openTime : Number.NaN;
  // The canonical event supplies its provider observation explicitly. Bucket
  // boundaries and receipt times cannot replace the observation.
  const rawObservedAt = row.observedAt;
  const observedAt =
    typeof rawObservedAt === "string"
      ? Date.parse(rawObservedAt)
      : Number(rawObservedAt);
  const rawVolume = row.volume;
  const candle = normalizeCandle({
    time: Math.floor(numericOpenTime / 1000),
    open: row.open,
    high: row.high,
    low: row.low,
    close: row.close,
    ...(rawVolume === undefined || rawVolume === null
      ? {}
      : { volume: rawVolume }),
  });
  const sequence =
    row.sequence == null ? undefined : Number(row.sequence);
  if (
    !candle ||
    !Number.isFinite(observedAt) ||
    observedAt <= 0 ||
    (sequence !== undefined && !Number.isFinite(sequence))
  )
    return null;
  const rawCloseTime = row.closeTime;
  const closeTime =
    rawCloseTime == null
      ? null
      : typeof rawCloseTime === "string"
        ? Date.parse(rawCloseTime)
        : Number(rawCloseTime);
  return {
    symbol,
    interval,
    candle,
    observedAt,
    sequence,
    provider: typeof row.provider === "string" ? row.provider : undefined,
    source: typeof row.source === "string" ? row.source : undefined,
    closeTime: Number.isFinite(closeTime) ? closeTime : null,
    isFinal: typeof row.isFinal === "boolean" ? row.isFinal : undefined,
  };
}

export function applyMarketKline(
  snapshot: MarketStreamSnapshot,
  event: MarketKlineEvent,
  maxCandles = 500,
): MarketStreamSnapshot {
  const key = String(event.candle.time);
  const previousRevision = snapshot.candleRevisions?.[key];
  const revision: CandleRevision = {
    observedAt: event.observedAt,
    sequence: event.sequence ?? null,
    provider: event.provider ?? null,
    source: event.source ?? null,
    isFinal: event.isFinal ?? false,
  };
  const rank = (value: CandleRevision) =>
    value.source?.endsWith(":quote-aggregation")
      ? 0
      : value.source?.startsWith("derived:")
        ? 1
        : 2;
  const staleRevision =
    previousRevision &&
    revision.observedAt <= previousRevision.observedAt &&
    (revision.observedAt < previousRevision.observedAt ||
      (revision.sequence ?? Number.NEGATIVE_INFINITY) <=
        (previousRevision.sequence ?? Number.NEGATIVE_INFINITY));
  if (
    previousRevision &&
    (rank(revision) < rank(previousRevision) ||
      (previousRevision.isFinal && !revision.isFinal) ||
      (rank(revision) === rank(previousRevision) && staleRevision))
  ) {
    return snapshot;
  }
  const latestCandleTime =
    snapshot.candles.at(-1)?.time ?? Number.NEGATIVE_INFINITY;
  const isNewestCandle = event.candle.time >= latestCandleTime;
  const candles = [...snapshot.candles];
  const index = candles.findIndex(
    (candle) => candle.time === event.candle.time,
  );
  if (index >= 0) candles[index] = event.candle;
  else candles.push(event.candle);
  candles.sort((left, right) => left.time - right.time);
  const boundedCandles = candles.slice(-Math.max(1, maxCandles));
  const retainedTimes = new Set(
    boundedCandles.map((candle) => String(candle.time)),
  );
  const candleRevisions = Object.fromEntries(
    Object.entries({
      ...(snapshot.candleRevisions ?? {}),
      [key]: revision,
    }).filter(([time]) => retainedTimes.has(time)),
  );
  return {
    status: isNewestCandle ? "LIVE" : snapshot.status,
    lastSequence: snapshot.lastSequence,
    lastTimestamp: isNewestCandle ? event.observedAt : snapshot.lastTimestamp,
    lastQuoteTimestamp: snapshot.lastQuoteTimestamp,
    lastKlineTimestamp: isNewestCandle ? event.observedAt : snapshot.lastKlineTimestamp,
    lastKlineProvider: isNewestCandle
      ? revision.provider
      : snapshot.lastKlineProvider,
    lastKlineSource: isNewestCandle
      ? revision.source
      : snapshot.lastKlineSource,
    lastKlineFinal: isNewestCandle ? revision.isFinal : snapshot.lastKlineFinal,
    referencePriceFormat: !isNewestCandle || revision.provider === snapshot.referencePriceFormat?.provider ? snapshot.referencePriceFormat : undefined,
    candleRevisions,
    price:
      isNewestCandle && event.observedAt >= (snapshot.lastQuoteTimestamp ?? 0)
        ? event.candle.close
        : snapshot.price,
    candles: boundedCandles,
  };
}

export function applyMarketTick(
  snapshot: MarketStreamSnapshot,
  tick: MarketTickEvent,
  _intervalSeconds: number,
  _maxCandles = 500,
): MarketStreamSnapshot {
  if (
    tick.sequence !== undefined &&
    snapshot.lastSequence !== null &&
    tick.sequence <= snapshot.lastSequence
  ) {
    return snapshot;
  }
  if (
    snapshot.lastQuoteTimestamp !== null &&
    tick.timestamp < snapshot.lastQuoteTimestamp
  ) {
    return snapshot;
  }

  return {
    ...snapshot,
    lastSequence: tick.sequence ?? snapshot.lastSequence,
    lastQuoteTimestamp: tick.timestamp,
    price: tick.price,
  };
}

export function marketSnapshotForSymbol(
  value: unknown,
  expectedSymbol: string,
): Pick<
  MarketStreamSnapshot,
  "status" | "price" | "lastSequence" | "lastTimestamp"
> | null {
  if (!value || typeof value !== "object") return null;
  const payload = value as Record<string, unknown>;
  const rows = Array.isArray(payload.data) ? payload.data : [];
  const expected = expectedSymbol.replaceAll("/", "").toUpperCase();
  const current = rows.find((candidate) => {
    if (!candidate || typeof candidate !== "object") return false;
    return (
      String((candidate as Record<string, unknown>).symbol ?? "")
        .replaceAll("/", "")
        .toUpperCase() === expected
    );
  });
  if (!current || typeof current !== "object") return null;
  const row = current as Record<string, unknown>;
  const rawState = String(
    row.state ?? row.dataState ?? "UNAVAILABLE",
  ).toUpperCase();
  const status: MarketStreamSnapshot["status"] =
    rawState === "LIVE" ||
    rawState === "STALE" ||
    rawState === "ERROR" ||
    rawState === "UNAVAILABLE" ||
    rawState === "CLOSED"
      ? rawState
      : "UNAVAILABLE";
  const price = Number(row.price ?? row.lastPrice);
  const sequence = row.sequence == null ? NaN : Number(row.sequence);
  const rawTimestamp = row.observedAt;
  const timestamp =
    typeof rawTimestamp === "string"
      ? Date.parse(rawTimestamp)
      : Number(rawTimestamp);
  return {
    status,
    price: Number.isFinite(price) && price > 0 ? price : null,
    lastSequence: Number.isFinite(sequence) ? sequence : null,
    lastTimestamp:
      Number.isFinite(timestamp) && timestamp > 0 ? timestamp : null,
  };
}

export function reconnectRecoveryStatus(
  snapshot: MarketStreamSnapshot,
): StreamState {
  return snapshot.candles.length ? "STALE" : "UNAVAILABLE";
}

export function shouldApplyRecovery(
  generation: number,
  activeGeneration: number,
  disposed: boolean,
): boolean {
  return !disposed && generation === activeGeneration;
}

export function marketCandleLineageLabel(
  source: string | null,
  isFinal: boolean | null,
): string | null {
  if (!source || isFinal !== false) return null;
  if (source.endsWith(":quote-aggregation"))
    return "Estimated candle · updating";
  if (source.startsWith("derived:"))
    return "Aggregated price · updating";
  return "Current candle · updating";
}

export function streamStatusAt(
  snapshot: MarketStreamSnapshot,
  now: number,
  staleAfterMs = 15_000,
): StreamState {
  const lastKline = snapshot.lastKlineTimestamp ?? snapshot.lastTimestamp;
  if (snapshot.status !== "LIVE") return snapshot.status;
  if (lastKline === null || !Number.isFinite(lastKline) || lastKline <= 0 || lastKline > now + 5_000) return "UNAVAILABLE";
  return now - lastKline > staleAfterMs ? "STALE" : "LIVE";
}

export function timeframeToSeconds(interval: string) {
  const units: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400,
    w: 604800,
    M: 2592000,
  };
  const match = /^(\d+)([smhdwM])$/.exec(interval);
  return match ? Number(match[1]) * units[match[2]] : 60;
}
