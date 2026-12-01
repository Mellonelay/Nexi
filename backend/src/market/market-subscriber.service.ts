import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import { BinaryGateway } from '../binary/binary.gateway';
import { MARKET_TICKS_CHANNEL } from './market.types';
import { Redis } from 'ioredis';

@Injectable()
export class MarketSubscriberService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MarketSubscriberService.name);
  private subscriber?: Redis;
  private subscriberRetryTimer?: NodeJS.Timeout;
  private subscriberRetryAttempt = 0;
  private heartbeatTimer?: NodeJS.Timeout;
  private connecting = false;
  private destroyed = false;

  constructor(
    private readonly redisService: RedisService,
    private readonly binaryGateway: BinaryGateway,
  ) {}

  async onModuleInit(): Promise<void> {
    this.destroyed = false;
    await this.connectSubscriber();
  }

  private async connectSubscriber(): Promise<void> {
    if (this.destroyed || this.subscriber || this.connecting) return;
    this.connecting = true;
    let subscriber: Redis | undefined;

    try {
      subscriber = await this.redisService.createSubscriber();
      const count = await subscriber.subscribe(MARKET_TICKS_CHANNEL);
      if (this.destroyed) {
        await this.redisService.releaseSubscriber(subscriber);
        return;
      }

      this.subscriber = subscriber;
      this.subscriberRetryAttempt = 0;
      subscriber.on('messageBuffer', (channel: Buffer, message: Buffer) => {
        if (channel.toString() === MARKET_TICKS_CHANNEL) {
          this.binaryGateway.server?.emit('market_tick_binary', message);
        }
      });
      // Normal ioredis reconnects are automatic; a terminal end is not.
      subscriber.on('end', () => {
        if (this.destroyed || this.subscriber !== subscriber) return;
        this.subscriber = undefined;
        void this.redisService.releaseSubscriber(subscriber).catch(() => undefined);
        this.logger.warn('Market tick subscriber ended; retry scheduled.');
        this.scheduleSubscriberRetry();
      });
      this.logger.log(`Subscribed to ${MARKET_TICKS_CHANNEL}. Count: ${count}`);
      if (!this.heartbeatTimer) {
        this.heartbeatTimer = setInterval(() => {
          if (this.redisService.isAvailable()) {
            this.binaryGateway.server?.emit('nexi_heartbeat', {
              status: 'ALIVE',
              time: Date.now(),
            });
          }
        }, 1000);
      }
    } catch (error) {
      if (subscriber) {
        await this.redisService.releaseSubscriber(subscriber).catch(() => undefined);
      }
      if (!this.destroyed) {
        this.logger.warn(
          `Market tick subscription unavailable; retry scheduled: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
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

  async onModuleDestroy(): Promise<void> {
    this.destroyed = true;
    if (this.subscriberRetryTimer) clearTimeout(this.subscriberRetryTimer);
    this.subscriberRetryTimer = undefined;
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = undefined;
    if (this.subscriber) {
      const subscriber = this.subscriber;
      this.subscriber = undefined;
      await this.redisService.releaseSubscriber(subscriber);
    }
  }
}
