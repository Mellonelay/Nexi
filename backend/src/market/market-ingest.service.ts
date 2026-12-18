import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MarketAuthorityService, NormalizedMarketQuoteInput } from './market-authority.service';
import { MarketKlineService } from './market-kline.service';
import { MarketProviderEvent, ProviderDepthEvent, ProviderTradeEvent } from './market-provider.adapter';
import { MarketProviderRouterService } from './market-provider-router.service';
import { MarketSeederService } from './market-seeder.service';
import { RedisService } from '../redis/redis.service';
import { MARKET_KLINES_CHANNEL, MARKET_REFERENCE_CHANNEL, MarketKlineRealtimeEvent } from './market.types';

@Injectable()
export class MarketIngestService implements OnModuleInit, OnModuleDestroy {
  private static readonly MAX_CONCURRENT_EVENT_WORKERS = 8;
  // One ordered drain owns reference publication. Bounded pipelines reduce
  // Valkey round trips without allowing concurrent batches to reorder events.
  private static readonly MAX_CONCURRENT_REFERENCE_WORKERS = 1;
  private static readonly MAX_REFERENCE_QUEUE_LENGTH = 2_048;
  private static readonly MAX_REFERENCE_EVENT_BYTES = 4_096;
  private static readonly MAX_REFERENCE_WINDOW_FRAMES = 8;
  private static readonly MAX_REFERENCE_QUEUE_AGE_MS = 2_000;
  private static readonly MAX_REFERENCE_BATCH_SIZE = 32;
  private static readonly MAX_DURABLE_QUEUE_LENGTH = 1024;
  private readonly logger = new Logger(MarketIngestService.name);
  private readonly eventQueue: MarketProviderEvent[] = [];
  private readonly referenceQueue: Array<ProviderDepthEvent | ProviderTradeEvent> = [];
  private readonly latestDepthUpdateIdBySource = new Map<string, number>();
  private readonly activeDrains = new Set<Promise<void>>();
  private readonly activeReferenceDrains = new Set<Promise<void>>();
  // Closed Binance 1m history is recoverable from its authoritative provider.
  // A single bounded background worker repairs observable persisted gaps;
  // reference events and financial commands never depend on this worker.
  private readonly pendingKlineRecovery = new Set<string>();
  private readonly forcedKlineRecovery = new Set<string>();
  // Exact finalized minutes lost by the in-memory queue/persist path. The
  // symbol-only repair marker cannot prove that a missing tail was restored.
  private readonly missingClosedMinutes = new Map<string, Set<number>>();
  private readonly lastKlineRecoveryAt = new Map<string, number>();
  private readonly klineRecoveryFailures = new Map<string, number>();
  private klineRecoveryRetryTimer?: NodeJS.Timeout;
  private klineRecoveryActive = false;
  private activeWorkers = 0;
  private activeReferenceWorkers = 0;
  private referenceDrainScheduled = false;
  private coalescedReferenceDepth = 0;
  private expiredReferenceEvents = 0;
  private readonly referenceWire = new WeakMap<ProviderDepthEvent | ProviderTradeEvent, string>();
  private lastSaturationLogAt = 0;
  private lastReferenceSaturationLogAt = 0;
  private droppedDurableTickers = 0;
  private droppedDurableOpenKlines = 0;
  private droppedDurableClosedKlines = 0;
  private droppedReferenceTrades = 0;
  private droppedReferenceDepth = 0;
  private failedReferencePublications = 0;
  private lastReferenceFailureLogAt = 0;
  private lastReferenceBatchDurationMs = 0;
  private maxObservedReferenceQueueLength = 0;
  private readonly referenceEnqueuedAt = new WeakMap<ProviderDepthEvent | ProviderTradeEvent, number>();
  private referenceIngressTrades = 0;
  private referenceIngressDepth = 0;
  private referencePublished = 0;
  private maxReferenceQueueWaitMs = 0;
  private providerStartRetryTimer?: NodeJS.Timeout;
  private providerStartAttempt = 0;
  private destroyed = false;
  private stopping = false;
  constructor(
    private readonly marketAuthority: MarketAuthorityService,
    private readonly marketKlines: MarketKlineService,
    private readonly marketSeeder: MarketSeederService,
    private readonly providers: MarketProviderRouterService,
    private readonly redis: RedisService,
  ) {}

  onModuleInit(): void {
    this.destroyed = false;
    this.stopping = false;
    // Catalog/provider reconciliation is intentionally asynchronous so HTTP can
    // become live quickly, but provider routing must never read D1 before that
    // reconciliation finishes. Start ingestion only from the shared promise.
    void this.startProvidersAfterReconciliation();
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    this.pendingKlineRecovery.clear();
    this.forcedKlineRecovery.clear();
    this.missingClosedMinutes.clear();
    this.klineRecoveryFailures.clear();
    if (this.klineRecoveryRetryTimer) clearTimeout(this.klineRecoveryRetryTimer);
    this.klineRecoveryRetryTimer = undefined;
    if (this.providerStartRetryTimer) clearTimeout(this.providerStartRetryTimer);
    this.providerStartRetryTimer = undefined;
    this.logger.log('Market shutdown: stopping providers and draining queued events.');
    try {
      await this.providers.stop();
    } finally {
      // Stop new ingestion, but allow already accepted closed candles to persist.
      if (this.eventQueue.length) this.drainQueue();
      if (this.referenceQueue.length) this.drainReferenceQueue();
      let timeout: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          Promise.allSettled([...this.activeDrains, ...this.activeReferenceDrains]),
          new Promise<void>((resolve) => { timeout = setTimeout(resolve, 5_000); }),
        ]);
      } finally {
        if (timeout) clearTimeout(timeout);
        this.destroyed = true;
        const closed = this.eventQueue.filter((event) => event.kind === 'kline' && event.closed).length;
        if (closed) this.droppedDurableClosedKlines += closed;
        if (this.eventQueue.length || this.referenceQueue.length) {
          this.logger.warn(`Market shutdown exceeded drain grace; discarded ${this.eventQueue.length} durable and ${this.referenceQueue.length} reference events (${closed} closed Klines).`);
        }
        this.eventQueue.length = 0;
        this.referenceQueue.length = 0;
      }
    }
    this.logger.log('Market shutdown complete.');
  }

  private async startProvidersAfterReconciliation(): Promise<void> {
    try {
      await this.marketSeeder.ensureReconciled();
      if (this.destroyed || this.stopping) return;
      const started = await this.providers.start((event) => {
        if (!this.destroyed && !this.stopping) this.enqueue(event);
      });
      this.providerStartAttempt = 0;
      if (!started) {
        this.logger.log('Market provider disabled or not configured; serving persisted catalog and explicit unavailable states.');
      }
    } catch (error) {
      try {
        await this.providers.stop();
      } catch (stopError) {
        this.logger.error(`Market provider cleanup failed: ${stopError instanceof Error ? stopError.message : 'unknown error'}`);
      }
      if (this.destroyed || this.stopping) return;
      const delay = Math.min(5_000 * (2 ** this.providerStartAttempt), 30_000);
      this.providerStartAttempt += 1;
      this.logger.warn(`Market provider startup waiting for catalog reconciliation; retrying in ${delay}ms: ${error instanceof Error ? error.message : 'unknown error'}`);
      this.providerStartRetryTimer = setTimeout(() => {
        this.providerStartRetryTimer = undefined;
        void this.startProvidersAfterReconciliation();
      }, delay);
      this.providerStartRetryTimer.unref?.();
    }
  }

  private enqueue(event: MarketProviderEvent): void {
    if (this.destroyed || this.stopping) return;
    if (event.kind === 'trade' || event.kind === 'depth') {
      this.enqueueReferenceEvent(event);
      return;
    }
    // Provider callbacks may arrive faster than SQLite can durably persist.
    // Coalesce latest ticker state and bound this durable-work queue.
    if (event.kind === 'ticker') {
      const existing = this.eventQueue.findIndex((queued) => queued.kind === event.kind
        && queued.symbol === event.symbol
        && queued.provider === event.provider);
      if (existing >= 0) {
        this.eventQueue[existing] = event;
        return;
      }
    }
    if (this.eventQueue.length >= 256) {
      const replaceableIndex = this.eventQueue.findIndex((queued) => queued.kind === 'ticker'
        || (queued.kind === 'kline' && !queued.closed));
      if (replaceableIndex >= 0) {
        const [discarded] = this.eventQueue.splice(replaceableIndex, 1);
        if (discarded?.kind === 'ticker') this.droppedDurableTickers += 1;
        else if (discarded?.kind === 'kline') this.droppedDurableOpenKlines += 1;
      } else if (event.kind === 'kline' && event.closed
        && this.eventQueue.length < MarketIngestService.MAX_DURABLE_QUEUE_LENGTH) {
        // Keep closed provider candles through a bounded overload reserve.
      } else {
        if (event.kind === 'ticker') this.droppedDurableTickers += 1;
        else if (event.kind === 'kline' && event.closed) {
          this.droppedDurableClosedKlines += 1;
          if (event.provider === 'binance-spot' && event.interval === '1m') {
            this.scheduleClosedKlineRecovery(event.symbol, true, event.openTime);
          }
        }
        else if (event.kind === 'kline') this.droppedDurableOpenKlines += 1;
        this.logDurableQueueSaturation();
        return;
      }
      this.logDurableQueueSaturation();
    }
    this.eventQueue.push(event);
    this.drainQueue();
  }

  private logDurableQueueSaturation(): void {
    if (Date.now() - this.lastSaturationLogAt <= 60_000) return;
    this.lastSaturationLogAt = Date.now();
    this.logger.warn(
      `Market durable queue saturated; dropped ${this.droppedDurableTickers} tickers, ${this.droppedDurableOpenKlines} open Klines, and ${this.droppedDurableClosedKlines} closed Klines.`,
    );
  }

  private enqueueReferenceEvent(event: ProviderDepthEvent | ProviderTradeEvent): void {
    const wire = this.serializeReference(event);
    if (Buffer.byteLength(wire) > MarketIngestService.MAX_REFERENCE_EVENT_BYTES) {
      this.recordReferencePublicationFailure('oversize reference event');
      return;
    }
    this.referenceWire.set(event, wire);
    if (event.kind === 'depth') {
      if (!Number.isSafeInteger(event.updateId) || event.updateId < 0) return;
      const sourceKey = `${event.provider}:${event.symbol}`;
      const latestUpdateId = this.latestDepthUpdateIdBySource.get(sourceKey);
      if (latestUpdateId !== undefined && event.updateId <= latestUpdateId) return;
      this.latestDepthUpdateIdBySource.set(sourceKey, event.updateId);

      const existing = this.referenceQueue.findIndex((queued) => queued.kind === 'depth'
        && queued.symbol === event.symbol
        && queued.provider === event.provider);
      if (existing >= 0) {
        // Replace the pending snapshot and move it to its true FIFO position.
        // This keeps newer depth from being emitted ahead of intervening trades.
        this.referenceQueue.splice(existing, 1);
        this.coalescedReferenceDepth += 1;
      }
    }
    if (event.kind === 'trade') this.referenceIngressTrades += 1;
    else this.referenceIngressDepth += 1;
    if (this.referenceQueue.length >= MarketIngestService.MAX_REFERENCE_QUEUE_LENGTH) {
      const depthIndex = this.referenceQueue.findIndex((queued) => queued.kind === 'depth');
      if (event.kind === 'trade') {
        const [discarded] = this.referenceQueue.splice(depthIndex >= 0 ? depthIndex : 0, 1);
        if (discarded?.kind === 'trade') this.droppedReferenceTrades += 1;
        else if (discarded?.kind === 'depth') this.droppedReferenceDepth += 1;
      } else if (depthIndex >= 0) {
        this.referenceQueue.splice(depthIndex, 1);
        this.droppedReferenceDepth += 1;
      } else {
        this.droppedReferenceDepth += 1;
        this.logReferenceQueueSaturation();
        return;
      }
      this.logReferenceQueueSaturation();
    }
    this.referenceEnqueuedAt.set(event, performance.now());
    this.referenceQueue.push(event);
    this.maxObservedReferenceQueueLength = Math.max(this.maxObservedReferenceQueueLength, this.referenceQueue.length);
    if (!this.referenceDrainScheduled && !this.activeReferenceWorkers) {
      this.referenceDrainScheduled = true;
      setImmediate(() => {
        this.referenceDrainScheduled = false;
        this.drainReferenceQueue();
      });
    }
  }

  private logReferenceQueueSaturation(): void {
    if (Date.now() - this.lastReferenceSaturationLogAt <= 60_000) return;
    this.lastReferenceSaturationLogAt = Date.now();
    this.logger.warn(
      `Market reference queue saturated; ingress trades=${this.referenceIngressTrades}, depth=${this.referenceIngressDepth}, published=${this.referencePublished}, dropped trades=${this.droppedReferenceTrades}, depth=${this.droppedReferenceDepth}; current depth ${this.referenceQueue.length}/${MarketIngestService.MAX_REFERENCE_QUEUE_LENGTH}, peak ${this.maxObservedReferenceQueueLength}, max queue wait ${Math.round(this.maxReferenceQueueWaitMs)}ms, last Valkey batch ${this.lastReferenceBatchDurationMs}ms; coalesced depth=${this.coalescedReferenceDepth}, expired=${this.expiredReferenceEvents}, unconfirmed=${this.failedReferencePublications}.`,
    );
  }

  private drainReferenceQueue(): void {
    if (this.destroyed || this.activeReferenceWorkers >= MarketIngestService.MAX_CONCURRENT_REFERENCE_WORKERS) return;
    this.activeReferenceWorkers += 1;
    let drain: Promise<void>;
    drain = this.drainReferenceEvents().finally(() => {
      this.activeReferenceWorkers -= 1;
      this.activeReferenceDrains.delete(drain);
      if (this.destroyed || this.referenceQueue.length === 0) return;
      if (this.activeReferenceWorkers < MarketIngestService.MAX_CONCURRENT_REFERENCE_WORKERS) {
        this.drainReferenceQueue();
      }
    });
    this.activeReferenceDrains.add(drain);
  }

  private async drainReferenceEvents(): Promise<void> {
    while (!this.destroyed && this.referenceQueue.length > 0) {
      const frames: string[] = [];
      const counts: number[] = [];
      const queued = this.referenceQueue.splice(0,
        MarketIngestService.MAX_REFERENCE_BATCH_SIZE * MarketIngestService.MAX_REFERENCE_WINDOW_FRAMES);
      const now = performance.now();
      const fresh = queued.filter(event => {
        const wait = now - (this.referenceEnqueuedAt.get(event) ?? now);
        this.maxReferenceQueueWaitMs = Math.max(this.maxReferenceQueueWaitMs, wait);
        if (wait <= MarketIngestService.MAX_REFERENCE_QUEUE_AGE_MS) return true;
        this.expiredReferenceEvents += 1;
        return false;
      });
      if (fresh.length !== queued.length) this.logReferenceQueueSaturation();
      for (let offset = 0; offset < fresh.length; offset += MarketIngestService.MAX_REFERENCE_BATCH_SIZE) {
        const batch = fresh.slice(offset, offset + MarketIngestService.MAX_REFERENCE_BATCH_SIZE);
        frames.push(this.referenceFrame(batch));
        counts.push(batch.length);
      }
      if (frames.length) await this.publishReferenceFrames(frames, counts);
    }
  }

  private recordReferencePublicationFailure(reason: string, count = 1): void {
    this.failedReferencePublications += count;
    if (Date.now() - this.lastReferenceFailureLogAt <= 60_000) return;
    this.lastReferenceFailureLogAt = Date.now();
    this.logger.warn(
      `Market reference delivery failed; discarded ${this.failedReferencePublications} events since process start. Latest cause: ${reason}.`,
    );
  }

  private drainQueue(): void {
    if (this.destroyed
      || this.activeWorkers >= MarketIngestService.MAX_CONCURRENT_EVENT_WORKERS) return;
    this.activeWorkers += 1;
    let drain: Promise<void>;
    drain = this.drainEvents().finally(() => {
      this.activeWorkers -= 1;
      this.activeDrains.delete(drain);
      if (this.destroyed) return;
      if (this.eventQueue.length > 0) {
        if (this.activeWorkers < MarketIngestService.MAX_CONCURRENT_EVENT_WORKERS) this.drainQueue();
      }
    });
    this.activeDrains.add(drain);
  }

  private async drainEvents(): Promise<void> {
    while (!this.destroyed && this.eventQueue.length > 0) {
      const event = this.dequeueNextEvent();
      if (event) await this.handleProviderEvent(event);
    }
  }

  private dequeueNextEvent(): MarketProviderEvent | undefined {
    const durableIndex = this.eventQueue.findIndex((event) => event.kind === 'ticker' || event.kind === 'kline');
    if (durableIndex >= 0) return this.eventQueue.splice(durableIndex, 1)[0];
    return this.eventQueue.shift();
  }

  async ingestNormalizedQuote(input: NormalizedMarketQuoteInput): Promise<{ accepted: boolean; reason?: string }> {
    return this.marketAuthority.ingestQuote(input);
  }

  private async handleProviderEvent(event: MarketProviderEvent): Promise<void> {
    try {
      if (event.kind === 'ticker') {
        const quote = await this.marketAuthority.ingestQuote({
          symbol: event.symbol,
          provider: event.provider,
          source: event.source,
          providerInstrument: event.providerInstrument,
          priceType: event.priceType,
          price: event.price, change24h: event.change24h, volume24h: event.volume24h,
          high24h: event.high24h, low24h: event.low24h, bid: event.bid, ask: event.ask, spread: event.spread,
          observedAt: new Date(event.eventTime),
          sessionState: event.sessionState,
        });
        if (quote.accepted && event.price && event.provider !== 'binance-spot') {
          const candle = await this.marketKlines.accumulateQuote({
            symbol: event.symbol, price: event.price, provider: event.provider,
            source: event.source,
            observedAt: new Date(event.eventTime),
          });
          await this.publishMarketKlineEvent(candle);
        }
      } else if (event.kind === 'kline') {
        const persisted = await this.marketKlines.persist({
          symbol: event.symbol, interval: event.interval, openTime: new Date(event.openTime),
          // Scheduled provider closeTime is not a finality receipt until x=true.
          closeTime: event.closed ? new Date(event.closeTime) : undefined,
          open: event.open, high: event.high, low: event.low, close: event.close, volume: event.volume,
           provider: event.provider, source: event.source, observedAt: new Date(event.eventTime),
        });
        await this.publishMarketKlineEvent(persisted);
        if (event.interval === '1m' && event.closed) {
          const derived = await this.marketKlines.aggregateFromOneMinute(event.symbol, new Date(event.openTime));
          for (const candle of derived) await this.publishMarketKlineEvent(candle);
          if (event.provider === 'binance-spot') this.scheduleClosedKlineRecovery(event.symbol);
        }
      } else if (event.kind === 'depth' || event.kind === 'trade') {
        // Reference depth/trade events are realtime-only. D1 remains the durable
        // authority for quotes/Klines; retired archive infrastructure must not
        // sit on the hot provider -> Valkey -> Socket.IO path.
        await this.publishReferenceMarketEvent(event);
      }
    } catch (error) {
      if (event.kind === 'kline' && event.closed && event.interval === '1m'
        && event.provider === 'binance-spot') {
        this.scheduleClosedKlineRecovery(event.symbol, true, event.openTime);
      }
      this.logger.warn(`Market provider payload rejected: ${error instanceof Error ? error.message : 'invalid payload'}`);
    }
  }

  /** Known lost finalized bars also fence REST reads until persisted repair. */
  hasUnresolvedClosedMinute(
    symbol: string,
    candles: ReadonlyArray<{ time?: number; provider?: string; isFinal?: boolean }>,
    limit: number,
  ): boolean {
    const missing = this.missingClosedMinutes.get(symbol);
    if (!missing?.size) return false;
    for (const candle of candles) {
      if (candle.provider === 'binance-spot' && candle.isFinal === true &&
          typeof candle.time === 'number') missing.delete(candle.time);
    }
    if (!missing.size) {
      this.missingClosedMinutes.delete(symbol);
      return false;
    }
    const expectedStart = Math.floor(Date.now() / 60_000) * 60 - Math.max(1, limit) * 60;
    const oldest = candles[0]?.time;
    const windowStart = typeof oldest === 'number' ? Math.min(oldest, expectedStart) : expectedStart;
    return [...missing].some((minute) => minute >= windowStart);
  }

  private scheduleClosedKlineRecovery(symbol: string, forced = false, missingOpenTime?: number): void {
    if (this.destroyed || this.stopping) return;
    // A known lost or rejected finalized candle needs history even if the
    // current persisted window has not yet exposed an interior gap.
    if (forced) this.forcedKlineRecovery.add(symbol);
    if (forced && missingOpenTime !== undefined && Number.isSafeInteger(missingOpenTime) && missingOpenTime > 0) {
      const expectedMinute = Math.floor(missingOpenTime / 60_000) * 60;
      let expected = this.missingClosedMinutes.get(symbol);
      if (!expected) {
        expected = new Set<number>();
        this.missingClosedMinutes.set(symbol, expected);
      }
      expected.add(expectedMinute);
      // Keep the latest known gaps in the existing bounded recovery window.
      if (expected.size > 120) expected.delete(Math.min(...expected));
    }
    const lastAttempt = this.lastKlineRecoveryAt.get(symbol) ?? 0;
    const cooldownMs = Math.max(0, 60_000 - (Date.now() - lastAttempt));
    if (this.pendingKlineRecovery.has(symbol)) return;
    if (cooldownMs > 0) {
      // A dropped closed candle must not require a new WebSocket event to
      // retry once the per-symbol history cooldown has elapsed.
      if (forced) this.scheduleKlineRecoveryRetry(cooldownMs);
      return;
    }
    // Bound deferred work during a large market reconnect.
    if (this.pendingKlineRecovery.size >= 128) {
      if (forced) this.scheduleKlineRecoveryRetry(10_000);
      this.logger.warn('Closed Kline recovery queue at capacity; REST history remains authoritative on demand.');
      return;
    }
    this.pendingKlineRecovery.add(symbol);
    const task = this.drainClosedKlineRecovery();
    this.activeDrains.add(task);
    void task.finally(() => { this.activeDrains.delete(task); });
  }

  private scheduleKlineRecoveryRetry(delayMs: number): void {
    if (this.klineRecoveryRetryTimer || this.stopping || this.destroyed) return;
    this.klineRecoveryRetryTimer = setTimeout(() => {
      this.klineRecoveryRetryTimer = undefined;
      for (const symbol of [...this.forcedKlineRecovery]) {
        this.scheduleClosedKlineRecovery(symbol, true);
      }
    }, Math.max(1_000, delayMs));
    this.klineRecoveryRetryTimer.unref?.();
  }

  private async drainClosedKlineRecovery(): Promise<void> {
    if (this.klineRecoveryActive || this.stopping || this.destroyed) return;
    this.klineRecoveryActive = true;
    try {
      while (!this.stopping && !this.destroyed && this.pendingKlineRecovery.size > 0) {
        const symbol = this.pendingKlineRecovery.values().next().value as string;
        this.pendingKlineRecovery.delete(symbol);
        const forced = this.forcedKlineRecovery.delete(symbol);
        this.lastKlineRecoveryAt.set(symbol, Date.now());
        try {
          const candles = await this.marketKlines.list(symbol, '1m', 120);
          const adjacentGap = candles.some((candle, index) => index > 0
            && candles[index - 1].provider === 'binance-spot'
            && candle.provider === 'binance-spot'
            && candle.isFinal !== false && candles[index - 1].isFinal !== false
            && candle.time - candles[index - 1].time > 60);
          if (!forced && !adjacentGap) continue;
          const history = await this.providers.fetchHistory(symbol, '1m', 120);
          for (const candle of history) {
            if (this.stopping || this.destroyed) break;
            // Do not substitute another exchange's candles for Binance's
            // persisted primary-price lineage during historical recovery.
            if (candle.provider !== 'binance-spot' || candle.interval !== '1m') continue;
            // Binance REST includes the still-open current minute. Only closed
            // minutes are authoritative for recovery; a partial bar must not
            // replace the live provider candle or be treated as finalized.
            if (!candle.closeTime || candle.closeTime.getTime() >= Date.now()) continue;
            await this.marketKlines.persist(candle);
          }
          const refreshed = await this.marketKlines.list(symbol, '1m', 120);
          const before = new Map(candles.map((candle) => [candle.time, JSON.stringify([
            candle.open, candle.high, candle.low, candle.close, candle.volume, candle.provider, candle.source,
          ])]));
          const changedMinutes = refreshed.filter((candle) => candle.isFinal &&
            before.get(candle.time) !== JSON.stringify([
              candle.open, candle.high, candle.low, candle.close, candle.volume, candle.provider, candle.source,
            ]));
          if (changedMinutes.length > 0) {
            await this.marketKlines.reconcileRecoveredOneMinuteBuckets(
              symbol, refreshed.filter((candle) => candle.isFinal &&
                changedMinutes.some((changed) => Math.floor(changed.time / 300) === Math.floor(candle.time / 300)))
                .map((candle) => new Date(candle.time * 1_000)),
            );
          }
          const missing = this.missingClosedMinutes.get(symbol);
          if (missing) {
            const restored = new Set(refreshed.filter((candle) =>
              candle.provider === 'binance-spot' && candle.isFinal === true,
            ).map((candle) => candle.time));
            for (const minute of missing) {
              if (restored.has(minute)) missing.delete(minute);
            }
            if (!missing.size) this.missingClosedMinutes.delete(symbol);
          }
          const unresolvedGap = refreshed.some((candle, index) => index > 0
            && refreshed[index - 1].provider === 'binance-spot'
            && candle.provider === 'binance-spot'
            && candle.isFinal !== false && refreshed[index - 1].isFinal !== false
            && candle.time - refreshed[index - 1].time > 60);
          if (unresolvedGap || (this.missingClosedMinutes.get(symbol)?.size ?? 0) > 0) {
            // A REST request that completes but returns an incomplete history
            // is not proof that the gap was repaired. Retry at most three times
            // without waiting for another market stream message.
            const attempts = (this.klineRecoveryFailures.get(symbol) ?? 0) + 1;
            this.klineRecoveryFailures.set(symbol, attempts);
            if (attempts <= 3) {
              this.forcedKlineRecovery.add(symbol);
              this.scheduleKlineRecoveryRetry(60_000);
            }
            this.logger.warn(`Closed Binance 1m gap still unresolved for ${symbol}; REST history must remain STALE.`);
          } else {
            this.klineRecoveryFailures.delete(symbol);
          }
        } catch (error) {
          this.logger.warn(`Closed Kline recovery failed for ${symbol}: ${error instanceof Error ? error.message : 'unknown error'}`);
          if (forced && !this.stopping && !this.destroyed) {
            // Retry a bounded number of failures; do not silently forget a
            // dropped candle or create an unbounded upstream request loop.
            const failures = (this.klineRecoveryFailures.get(symbol) ?? 0) + 1;
            this.klineRecoveryFailures.set(symbol, failures);
            if (failures <= 3) {
              this.forcedKlineRecovery.add(symbol);
              this.scheduleKlineRecoveryRetry(60_000);
            } else {
              this.logger.warn(`Closed Kline automatic recovery exhausted for ${symbol}; history must remain STALE until repaired.`);
            }
          }
        }
      }
    } finally {
      this.klineRecoveryActive = false;
    }
  }

  private async publishReferenceMarketEvent(event: ProviderDepthEvent | ProviderTradeEvent): Promise<void> {
    await this.publishReferenceMarketEvents([event]);
  }

  private serializeReference(event: ProviderDepthEvent | ProviderTradeEvent): string {
    return JSON.stringify({ ...event, version: 'v1',
      event: event.kind === 'depth' ? 'market.reference.depth' : 'market.reference.trade' });
  }

  private referenceFrame(events: readonly (ProviderDepthEvent | ProviderTradeEvent)[]): string {
    const wire = events.map(event => this.referenceWire.get(event) ?? this.serializeReference(event));
    return wire.length === 1 ? wire[0] : `{"version":"v1","event":"market.reference.batch","events":[${wire.join(',')}]}`;
  }

  private async publishReferenceMarketEvents(events: readonly (ProviderDepthEvent | ProviderTradeEvent)[]): Promise<void> {
    if (events.length) await this.publishReferenceFrames([this.referenceFrame(events)], [events.length]);
  }

  private async publishReferenceFrames(frames: string[], counts: number[]): Promise<void> {
    const started = performance.now();
    try {
      const delivered = await this.redis.publishReferenceWindow(MARKET_REFERENCE_CHANNEL, frames);
      let unconfirmed = 0;
      for (let i = 0; i < counts.length; i += 1) {
        if (delivered[i]) this.referencePublished += counts[i];
        else unconfirmed += counts[i];
      }
      if (unconfirmed) this.recordReferencePublicationFailure('publish error or no gateway subscriber', unconfirmed);
    } catch {
      // This is an advisory feed; do not blindly retry ambiguous deliveries.
      this.recordReferencePublicationFailure('Valkey window outcome unconfirmed', counts.reduce((n, count) => n + count, 0));
    } finally {
      this.lastReferenceBatchDurationMs = Math.round(performance.now() - started);
    }
  }

  private async publishMarketKlineEvent(candle: {
    symbol: string; interval: string; time: number; closeTime: string | null;
    open: string; high: string; low: string; close: string; volume: string | null;
    provider: string; source: string; observedAt: string; receivedAt: string; sequence?: number; isFinal: boolean;
  }): Promise<void> {
    if (!this.redis.isAvailable()) return;
    const payload: MarketKlineRealtimeEvent = {
      version: 'v1', event: 'market_kline', symbol: candle.symbol, interval: candle.interval,
      openTime: candle.time * 1000, closeTime: candle.closeTime ? Date.parse(candle.closeTime) : null,
      open: candle.open, high: candle.high, low: candle.low, close: candle.close, volume: candle.volume,
      provider: candle.provider, source: candle.source, observedAt: candle.observedAt,
      receivedAt: candle.receivedAt, sequence: candle.sequence ?? Date.parse(candle.receivedAt), isFinal: candle.isFinal,
    };
    await this.redis.publish(MARKET_KLINES_CHANNEL, JSON.stringify(payload));
  }
}
