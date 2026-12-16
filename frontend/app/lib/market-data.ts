// Compare canonical decimal market prices without collapsing distinct values
// through IEEE-754 Number conversion. Scientific notation remains a fallback
// for legacy reference feeds until normalized at their provider boundary.
export function compareMarketPrices(left: string, right: string): number {
  const parse = (value: string): [string, string] | null => {
    const parts = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
    return parts ? [parts[1].replace(/^0+(?=\d)/, ''), (parts[2] ?? '').replace(/0+$/, '')] : null;
  };
  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return Math.sign(Number(left) - Number(right));
  if (a[0].length !== b[0].length) return a[0].length < b[0].length ? -1 : 1;
  if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
  const scale = Math.max(a[1].length, b[1].length);
  const af = a[1].padEnd(scale, '0');
  const bf = b[1].padEnd(scale, '0');
  return af === bf ? 0 : af < bf ? -1 : 1;
}

export type MarketDataStatus = 'LIVE' | 'STALE' | 'UNAVAILABLE' | 'DISABLED' | 'LOADING' | 'ERROR' | 'CONNECTION_LOST' | 'CLOSED';
export type MarketDisplayStatus = 'Live' | 'Error' | 'Closed';

export function marketChartDisplayStatus(status: MarketDataStatus): 'LIVE' | 'STALE' | 'CONNECTION_LOST' | 'LOADING' | 'ERROR' | 'CLOSED' {
  if (status === 'LIVE' || status === 'STALE' || status === 'CONNECTION_LOST' || status === 'LOADING' || status === 'CLOSED') return status;
  return 'ERROR';
}

export function marketDisplayStatus(dataState: string | undefined, sessionState?: string): MarketDisplayStatus {
  if (sessionState?.toUpperCase() === 'CLOSED') return 'Closed';
  return dataState === 'LIVE' ? 'Live' : 'Error';
}

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
};

export type UnknownCandle = {
  time?: unknown;
  open?: unknown;
  high?: unknown;
  low?: unknown;
  close?: unknown;
  volume?: unknown;
};

export const finiteMarketNumber = (value: unknown) => {
  if ((typeof value !== 'number' && typeof value !== 'string') || (typeof value === 'string' && !value.trim())) return null;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
};

export function normalizeCandle(value: UnknownCandle): Candle | null {
  const time = finiteMarketNumber(value.time);
  const open = finiteMarketNumber(value.open);
  const high = finiteMarketNumber(value.high);
  const low = finiteMarketNumber(value.low);
  const close = finiteMarketNumber(value.close);
  const volume = value.volume == null ? undefined : finiteMarketNumber(value.volume);
  if (time === null || open === null || high === null || low === null || close === null) return null;
  if (time <= 0 || open <= 0 || high <= 0 || low <= 0 || close <= 0) return null;
  if (high < Math.max(open, close) || low > Math.min(open, close) || high < low) return null;
  const normalizedVolume = volume != null && volume >= 0 ? volume : undefined;
  return { time, open, high, low, close, ...(normalizedVolume === undefined ? {} : { volume: normalizedVolume }) };
}

export function marketDataStatusLabel(status: MarketDataStatus) {
  return status === 'CLOSED' ? 'Closed' : status === 'LOADING' ? 'Loading market data' : 'Market data';
}

/** A provider-bound reference increment. Registry precision remains display-only fallback. */
export type ReferencePriceFormat = {
  symbol: string; provider: string; source: 'exchangeInfo:PRICE_FILTER';
  tickSize: string; observedAt: string; expiresAt: string;
  precision: number; minMove: number;
};

type ReferencePriceFormatWire = Pick<ReferencePriceFormat, 'symbol' | 'provider' | 'source' | 'tickSize' | 'observedAt' | 'expiresAt'>;

function isReferencePriceFormatWire(raw: unknown): raw is ReferencePriceFormatWire {
  if (!raw || typeof raw !== 'object') return false;
  const row = raw as Record<string, unknown>;
  return typeof row.symbol === 'string' && typeof row.provider === 'string' &&
    row.source === 'exchangeInfo:PRICE_FILTER' && typeof row.tickSize === 'string' &&
    /^\d{1,20}(?:\.\d{1,20})?$/.test(row.tickSize) &&
    typeof row.observedAt === 'string' && typeof row.expiresAt === 'string';
}

function isReferencePriceFormatCurrent(observed: number, expires: number, now: number): boolean {
  return !( !Number.isFinite(observed) || !Number.isFinite(expires) ||
    observed <= 0 || observed > now + 5_000 || expires <= now ||
    expires <= observed || expires - observed > 86_400_000 );
}

export function readReferencePriceFormat(raw: unknown, symbol: string, provider: string | null | undefined, now = Date.now()): ReferencePriceFormat | undefined {
  if (!provider || !isReferencePriceFormatWire(raw)) return undefined;
  if (raw.symbol !== symbol.replaceAll('/', '').toUpperCase() || raw.provider !== provider) return undefined;
  const minMove = Number(raw.tickSize);
  const precision = (raw.tickSize.split('.')[1] ?? '').replace(/0+$/, '').length;
  if (!Number.isFinite(minMove) || minMove <= 0 || precision > 12) return undefined;
  if (!isReferencePriceFormatCurrent(Date.parse(raw.observedAt), Date.parse(raw.expiresAt), now)) return undefined;
  return { symbol: raw.symbol, provider, source: raw.source, tickSize: raw.tickSize,
    observedAt: raw.observedAt, expiresAt: raw.expiresAt, precision, minMove };
}
