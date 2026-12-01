import { Injectable, Logger } from '@nestjs/common';
import { MarketKlineQueryDto } from './market-kline.dto';
import { MarketKlineService } from './market-kline.service';
import { MarketProviderRouterService } from './market-provider-router.service';

@Injectable()
export class MarketKlineQueryService {
  private readonly logger = new Logger(MarketKlineQueryService.name);
  // Bound provider history probes when stale data is repeatedly requested.
  private readonly lastHistoryAttemptAt = new Map<string, number>();

  constructor(
    private readonly klines: MarketKlineService,
    private readonly providers: MarketProviderRouterService,
  ) {}

  // Binance spot publishes each 1m bucket, including empty-trade minutes.
  // Detect missing *interior* finalized bars, not ordinary market-session
  // closures in FX, metals or equities supplied by other providers.
  private hasRecentBinanceOneMinuteGap(candles: Array<{
    time?: number; provider?: string; isFinal?: boolean;
  }>): boolean {
    const tail = candles.slice(-120);
    for (let index = 1; index < tail.length; index++) {
      const previous = tail[index - 1];
      const next = tail[index];
      if (previous?.provider !== 'binance-spot' || next?.provider !== 'binance-spot') continue;
      if (previous.isFinal === false || next.isFinal === false) continue;
      if (!Number.isSafeInteger(previous.time) || !Number.isSafeInteger(next.time)) continue;
      if ((next.time as number) - (previous.time as number) > 60) return true;
    }
    return false;
  }

  async list(query: MarketKlineQueryDto) {
    const symbol = query.symbol.replaceAll('/', '').toUpperCase();
    let candles = await this.klines.list(
      symbol,
      query.interval,
      query.limit,
      query.from ? new Date(query.from) : undefined,
      query.to ? new Date(query.to) : undefined,
    );

    const newest = candles.at(-1)?.observedAt
      ? new Date(candles.at(-1)!.observedAt).getTime()
      : 0;
    const configuredStaleAfterMs = Number(
      process.env.MARKET_QUOTE_STALE_AFTER_MS ?? '30000',
    );
    // An aggregated candle is not stale merely because its interval has not ended.
    // Allow its full cadence and a bounded provider/aggregation delay.
    const intervalMinutes: Record<string, number> = {
      '3m': 3, '5m': 5, '15m': 15, '30m': 30,
      '1h': 60, '2h': 120, '4h': 240, '6h': 360, '8h': 480, '12h': 720,
      '1d': 1440, '3d': 4320, '1w': 10080, '1M': 44640,
    };
    const staleAfterMs = query.interval === '1m'
      ? configuredStaleAfterMs
      : Math.max(configuredStaleAfterMs, (intervalMinutes[query.interval] ?? 1) * 60_000 + 90_000);

    // Recover both missing and stale nonempty windows. A bounded retry cadence
    // prevents a disconnected provider from being hammered by chart refreshes.
    // Historical/fixed-range queries remain read-only database projections.
    const recoveryKey = `${symbol}:${query.interval}`;
    const now = Date.now();
    const gapDetected = !query.from && !query.to && query.interval === '1m' && this.hasRecentBinanceOneMinuteGap(candles);
    const needsRecovery = candles.length === 0 || gapDetected ||
      (newest > 0 && now - newest > staleAfterMs);
    const lastAttempt = this.lastHistoryAttemptAt.get(recoveryKey) ?? -Infinity;
    if (!query.from && !query.to && needsRecovery && now - lastAttempt >= 60_000) {
      this.lastHistoryAttemptAt.set(recoveryKey, now);
      try {
        const history = await this.providers.fetchHistory(symbol, query.interval, query.limit);
        for (const candle of history) await this.klines.persist(candle);
        if (history.length > 0) {
          candles = await this.klines.list(symbol, query.interval, query.limit);
        }
      } catch (error) {
        this.logger.warn(
          `Market history hydration failed for ${symbol} ${query.interval}: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }

    const refreshedNewest = candles.at(-1)?.observedAt
      ? new Date(candles.at(-1)!.observedAt).getTime()
      : 0;
    const unresolvedGap = !query.from && !query.to && query.interval === '1m' && this.hasRecentBinanceOneMinuteGap(candles);
    const dataState =
      candles.length === 0
        ? 'UNAVAILABLE'
        : !unresolvedGap && Date.now() - refreshedNewest <= staleAfterMs
          ? 'LIVE'
          : 'STALE';

    return {
      dataState,
      symbol,
      interval: query.interval,
      candles,
      observedAt: candles.at(-1)?.observedAt ?? null,
      message:
        candles.length > 0
          ? undefined
          : 'Authoritative market candles are unavailable.',
    };
  }
}
