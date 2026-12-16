import { NextRequest, NextResponse } from 'next/server';
import { normalizeCandle, readReferencePriceFormat, type Candle } from '../../../lib/market-data';

export const revalidate = 0;

const intervals = new Set(['1m', '3m', '5m', '15m', '30m', '1h', '2h', '4h', '6h', '8h', '12h', '1d', '3d', '1w', '1M']);
const symbolPattern = /^[A-Z0-9]{5,20}$/;

const unavailable = (message: string, status = 200) => NextResponse.json(
  { dataState: 'UNAVAILABLE', candles: [], message },
  { status, headers: { 'Cache-Control': 'no-store' } },
);

async function readConfiguredEndpoint(endpoint: string, symbol: string, interval: string, limit: number) {
  const url = new URL(endpoint);
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('interval', interval);
  url.searchParams.set('limit', String(limit));
  const response = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error(`Configured market endpoint returned ${response.status}.`);
  const payload = await response.json() as { candles?: unknown; dataState?: unknown; observedAt?: unknown; symbol?: unknown; interval?: unknown; referencePriceFormat?: unknown } | unknown[];
  if (!payload || typeof payload !== 'object') throw new Error('Invalid market history response.');
  const envelope = Array.isArray(payload) ? null : payload;
  if (envelope && ((envelope.symbol !== undefined && canonicalSymbol(envelope.symbol) !== symbol)
    || (envelope.interval !== undefined && envelope.interval !== interval))) {
    throw new Error('Market history response does not match the requested instrument and interval.');
  }
  const candles = Array.isArray(payload) ? payload : payload.candles;
  return {
    rows: Array.isArray(candles) ? candles : [],
    dataState: envelope?.dataState,
    referencePriceFormat: envelope?.referencePriceFormat,
    observedAt: observationTime(envelope?.observedAt),
    keyed: canonicalSymbol(envelope?.symbol) === symbol && envelope?.interval === interval,
  };
}

type ConfiguredCandle = Candle & {
  symbol: string;
  interval: string;
  provider?: string;
  source?: string;
  observedAt?: string;
  isFinal?: boolean;
};

function canonicalSymbol(value: unknown): string | null {
  return typeof value === 'string' ? value.trim().replaceAll('/', '').toUpperCase() : null;
}

function observationTime(value: unknown): string | undefined {
  const timestamp = typeof value === 'string' ? Date.parse(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(timestamp) && timestamp > 0 && timestamp <= 8.64e15
    ? new Date(timestamp).toISOString() : undefined;
}

function normalizeConfiguredRows(payload: unknown, symbol: string, interval: string, keyed: boolean): ConfiguredCandle[] {
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((row) => {
    if (!row || typeof row !== 'object') return [];
    const item = row as Record<string, unknown>;
    const rowSymbol = canonicalSymbol(item.symbol);
    if ((item.symbol !== undefined && rowSymbol !== symbol)
      || (item.interval !== undefined && item.interval !== interval)
      || (!keyed && (rowSymbol !== symbol || item.interval !== interval))) return [];
    const candle = normalizeCandle(item);
    if (!candle) return [];
    const normalizedTime = candle.time > 10_000_000_000
      ? Math.floor(candle.time / 1000)
      : Math.floor(candle.time);
    return [{
      ...candle, time: normalizedTime, symbol, interval,
      provider: typeof item.provider === 'string' && item.provider.trim() ? item.provider.trim() : undefined,
      source: typeof item.source === 'string' && item.source.trim() ? item.source.trim() : undefined,
      observedAt: observationTime(item.observedAt),
      isFinal: typeof item.isFinal === 'boolean' ? item.isFinal : undefined,
    }];
  });
}

function configuredMarketDataState(value: unknown): 'LIVE' | 'STALE' | 'ERROR' | 'CLOSED' | 'UNAVAILABLE' {
  switch (value) {
    case 'LIVE':
    case 'STALE':
    case 'ERROR':
    case 'CLOSED':
      return value;
    default:
      return 'UNAVAILABLE';
  }
}

export async function GET(request: NextRequest) {
  const symbol = (request.nextUrl.searchParams.get('symbol') ?? '').replaceAll('/', '').toUpperCase();
  const interval = request.nextUrl.searchParams.get('interval') ?? '1m';
  const requestedLimit = Number(request.nextUrl.searchParams.get('limit') ?? 240);
  const limit = Math.min(500, Math.max(40, Number.isFinite(requestedLimit) ? Math.floor(requestedLimit) : 240));

  if (!symbolPattern.test(symbol)) return unavailable('Invalid market symbol.', 400);
  if (!intervals.has(interval)) return unavailable('Unsupported market interval.', 400);

  try {
    const configuredEndpoint = process.env.NEXI_MARKET_KLINE_ENDPOINT;
    const backendUrl = (process.env.NEXI_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL)?.replace(/\/$/, '');
    const endpoint = configuredEndpoint || (backendUrl ? `${backendUrl}/market/klines` : undefined);
    if (!endpoint || !/^https?:\/\//i.test(endpoint)) {
      throw new Error('Authoritative market candles are not configured.');
    }
    const baseline = await readConfiguredEndpoint(endpoint, symbol, interval, limit);
    const candles = normalizeConfiguredRows(baseline.rows, symbol, interval, baseline.keyed).sort((a,b) => a.time - b.time);
    if (candles.length === 0) {
      return NextResponse.json(
        {
          dataState: baseline.dataState === 'ERROR' ? 'ERROR' : 'UNAVAILABLE',
          symbol,
          interval,
          candles: [],
          observedAt: null,
          message: 'No valid authoritative market candles were returned.',
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return NextResponse.json(
      {
        dataState: configuredMarketDataState(baseline.dataState),
        symbol,
        interval,
        candles,
        referencePriceFormat: readReferencePriceFormat(baseline.referencePriceFormat, symbol, candles.at(-1)?.provider),
        observedAt: typeof baseline.observedAt === 'string' ? baseline.observedAt : null,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      },
    );
  } catch (error) {
    return unavailable(error instanceof Error ? error.message : 'Market candles unavailable.');
  }
}
