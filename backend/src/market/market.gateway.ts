import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { OnGatewayConnection, OnGatewayDisconnect, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Redis } from 'ioredis';
import { RedisService } from '../redis/redis.service';
import { isCorsOriginAllowed } from '../runtime/runtime.config';
import { MarketAuthorityService, MarketQuoteEvent } from './market-authority.service';
import { MARKET_KLINES_CHANNEL, MARKET_QUOTES_CHANNEL, MARKET_REFERENCE_CHANNEL, MarketKlineRealtimeEvent, MarketReferenceEvent } from './market.types';
import { MARKET_REALTIME_CONTRACT } from './market-realtime.contract';

@Injectable()
@WebSocketGateway({
  namespace: '/market',
  cors: {
    origin: (origin, callback) => callback(null, isCorsOriginAllowed(origin)),
  },
})
export class MarketGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(MarketGateway.name);
  private subscriber?: Redis;
  private subscriberRetryTimer?: NodeJS.Timeout;
  private subscriberRetryAttempt = 0;
  private destroyed = false;
  private connecting = false;
  private readonly lastSequenceBySymbol = new Map<string, bigint>();
  private readonly lastKlineSequenceByKey = new Map<string, number>();

  constructor(
    private readonly redisService: RedisService,
    private readonly marketAuthority: MarketAuthorityService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.destroyed = false;
    await this.connectSubscriber();
  }

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    if (this.subscriberRetryTimer) clearTimeout(this.subscriberRetryTimer);
    this.subscriberRetryTimer = undefined;
    if (this.subscriber) {
      await this.redisService.releaseSubscriber(this.subscriber);
      this.subscriber = undefined;
    }
    this.lastSequenceBySymbol.clear();
    this.lastKlineSequenceByKey.clear();
  }

  private async connectSubscriber(): Promise<void> {
    if (this.destroyed || this.subscriber || this.connecting) return;
    this.connecting = true;
    let subscriber: Redis | undefined;
    try {
      subscriber = await this.redisService.createSubscriber();
      await subscriber.subscribe(MARKET_QUOTES_CHANNEL, MARKET_KLINES_CHANNEL, MARKET_REFERENCE_CHANNEL);
      if (this.destroyed) {
        await this.redisService.releaseSubscriber(subscriber).catch(() => undefined);
        return;
      }
      this.subscriber = subscriber;
      this.subscriberRetryAttempt = 0;
      subscriber.on('message', (channel, message) => {
        if (this.destroyed || this.subscriber !== subscriber) return;
        try {
          if (channel === MARKET_QUOTES_CHANNEL) {
            this.broadcastMarketQuote(JSON.parse(message) as MarketQuoteEvent);
          } else if (channel === MARKET_KLINES_CHANNEL) {
            this.broadcastMarketKline(JSON.parse(message) as MarketKlineRealtimeEvent);
          } else if (channel === MARKET_REFERENCE_CHANNEL) {
            this.forwardMarketReference(JSON.parse(message) as unknown);
          }
        } catch (error) {
          this.logger.warn(`Ignoring malformed market event: ${error instanceof Error ? error.message : 'invalid JSON'}`);
        }
      });
      subscriber.on('end', () => {
        if (this.destroyed || this.subscriber !== subscriber) return;
        this.subscriber = undefined;
        void this.redisService.releaseSubscriber(subscriber).catch(() => undefined);
        this.logger.warn('Market Redis subscriber ended; retry scheduled.');
        this.scheduleSubscriberRetry();
      });
    } catch {
      if (subscriber) await this.redisService.releaseSubscriber(subscriber).catch(() => undefined);
      this.subscriber = undefined;
      if (!this.destroyed) {
        this.logger.warn('Market Redis subscription unavailable; retry scheduled while readiness remains false.');
        this.scheduleSubscriberRetry();
      }
    } finally {
      this.connecting = false;
    }
  }

  private scheduleSubscriberRetry(): void {
    if (this.destroyed || this.subscriberRetryTimer) return;
    const delay = Math.min(1_000 * (2 ** this.subscriberRetryAttempt), 30_000);
    this.subscriberRetryAttempt += 1;
    this.subscriberRetryTimer = setTimeout(() => {
      this.subscriberRetryTimer = undefined;
      void this.connectSubscriber();
    }, delay);
    this.subscriberRetryTimer.unref?.();
  }

  handleConnection(client: Socket): void {
    setTimeout(() => { void this.sendSnapshot(client); }, 50);
  }

  handleDisconnect(_client: Socket): void {
    // Socket.IO owns client cleanup. No per-client market subscription state is retained.
  }

  private async sendSnapshot(client: Socket): Promise<void> {
    try {
      const prices = await this.marketAuthority.getPrices();
      client.emit('market_snapshot', {
        version: MARKET_REALTIME_CONTRACT.version,
        recovery: MARKET_REALTIME_CONTRACT.recovery,
        cursor: null,
        state: this.snapshotState(prices),
        data: prices,
      });
    } catch (error) {
      client.emit('market_snapshot', { version: MARKET_REALTIME_CONTRACT.version, recovery: MARKET_REALTIME_CONTRACT.recovery, cursor: null, state: 'UNAVAILABLE', data: [] });
      this.logger.warn(`Market snapshot unavailable: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  private snapshotState(prices: Array<Record<string, unknown>>): 'LIVE' | 'STALE' | 'ERROR' | 'UNAVAILABLE' {
    const states = prices.map((price) => price.state);
    if (states.includes('LIVE')) return 'LIVE';
    if (states.includes('STALE')) return 'STALE';
    if (states.includes('ERROR')) return 'ERROR';
    return 'UNAVAILABLE';
  }

  private broadcastMarketQuote(event: MarketQuoteEvent): void {
    const symbol = event.quote.symbol;
    const sequence = BigInt(event.sequence);
    const previous = this.lastSequenceBySymbol.get(symbol);
    if (previous !== undefined && sequence <= previous) return;
    this.lastSequenceBySymbol.set(symbol, sequence);
    if (!this.redisService.isAvailable() || !this.server) return;

    this.emitMarketEvent('market_quote', event);
    // Preserve the established frontend event vocabulary with the normalized quote payload.
    this.emitMarketEvent('market_tick', {
      symbol,
      price: event.quote.price,
      change: event.quote.change24h,
      vol: event.quote.volume24h,
      timestamp: event.quote.observedAt,
      freshUntil: event.quote.freshUntil,
      sequence: event.sequence,
      state: event.quote.state,
      provider: event.quote.provider,
      source: event.quote.source,
      providerInstrument: event.quote.providerInstrument,
      priceType: event.quote.priceType,
      canonicalAssetId: event.quote.canonicalAssetId,
      assetClass: event.quote.assetClass,
      sessionState: event.quote.sessionState,
      reason: event.quote.reason,
    });
  }

  private forwardMarketReference(value: unknown): void {
    if (!value || typeof value !== 'object') return;
    const payload = value as Record<string, unknown>;
    if (payload.event === 'market.reference.batch') {
      // The producer's bounded batch limit is 32. Do not expand arbitrary
      // envelopes from the transport into unbounded Socket.IO work.
      if (payload.version !== 'v1' || !Array.isArray(payload.events)
        || payload.events.length === 0 || payload.events.length > 32) return;
      for (const event of payload.events) this.forwardSingleReference(event);
    } else {
      this.forwardSingleReference(payload);
    }
  }

  private forwardSingleReference(value: unknown): void {
    if (!value || typeof value !== 'object') return;
    const event = value as Record<string, unknown>;
    if (event.version !== 'v1') return;
    if (event.event === 'market.reference.trade' && event.kind !== 'trade') return;
    if (event.event === 'market.reference.depth' && event.kind !== 'depth') return;
    if (event.event !== 'market.reference.trade' && event.event !== 'market.reference.depth') return;
    this.broadcastMarketReference(event as MarketReferenceEvent);
  }

  private broadcastMarketReference(event: MarketReferenceEvent): void {
    if (!this.server) return;
    // Every gateway already receives this channel. Re-broadcasting through
    // the cluster adapter adds one Streams write per event (and duplicates
    // across gateways). Keep quote, candle and private namespaces unchanged.
    try {
      this.server.local.emit(event.event, event);
    } catch (error) {
      this.logger.warn(`Market reference fan-out skipped: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  private broadcastMarketKline(event: MarketKlineRealtimeEvent): void {
    const key = `${event.symbol}:${event.interval}`;
    const sequence = Number(event.sequence);
    if (!Number.isFinite(sequence)) return;
    const previous = this.lastKlineSequenceByKey.get(key);
    if (previous !== undefined && sequence <= previous) return;
    this.lastKlineSequenceByKey.set(key, sequence);
    if (!this.redisService.isAvailable() || !this.server) return;
    this.emitMarketEvent('market_kline', event);
  }

  /**
   * Redis adapter publication can reject while its ioredis client is reconnecting.
   * Market data is reference-only, so a transient publication failure must not
   * terminate the Nest process. Clients recover from the next snapshot/reconnect.
   */
  private emitMarketEvent(event: string, payload: unknown): void {
    try {
      this.server.emit(event, payload);
    } catch (error) {
      this.logger.warn(`Market realtime publication skipped: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }
}
