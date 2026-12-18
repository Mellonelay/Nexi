import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { resolveRuntimeConfig } from '../runtime/runtime.config';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private client?: Redis;
  private referencePublisher?: Redis;
  private clientReady = false;
  private readonly subscribers = new Set<Redis>();
  private readonly logger = new Logger(RedisService.name);

  onModuleInit(): void {
    this.client = this.createClient('producer');
    this.referencePublisher = this.createClient('reference');
    void this.referencePublisher.connect().catch(() => {
      this.logger.warn('Market reference publisher is waiting to reconnect.');
    });
    void this.client.connect().then(() => this.client?.ping()).then(() => {
      this.clientReady = true;
      this.logger.log('Connected to Redis');
    }).catch(() => {
      this.clientReady = false;
      this.logger.warn('Redis startup is pending; readiness remains false until the client reconnects.');
    });
  }

  async onModuleDestroy() {
    this.clientReady = false;
    await Promise.allSettled([
      ...[this.client, this.referencePublisher].filter((client): client is Redis => Boolean(client)).map((client) => this.closeClient(client)),
      ...[...this.subscribers].map((client) => this.closeClient(client)),
    ]);
    this.subscribers.clear();
  }

  getClient(): Redis {
    if (!this.client) {
      throw new Error('Redis client is not initialized');
    }
    return this.client;
  }

  async createSubscriber(): Promise<Redis> {
    const subscriber = this.createClient('subscriber');
    this.subscribers.add(subscriber);
    try {
      await subscriber.connect();
      return subscriber;
    } catch (error) {
      this.subscribers.delete(subscriber);
      subscriber.disconnect();
      throw error;
    }
  }

  async releaseSubscriber(subscriber: Redis): Promise<void> {
    this.subscribers.delete(subscriber);
    await this.closeClient(subscriber);
  }

  isAvailable(): boolean {
    return this.clientReady && this.client?.status === 'ready';
  }

  async publish(channel: string, message: string | Buffer) {
    return this.getClient().publish(channel, message as any);
  }

  async publishReferenceWindow(channel: string, frames: readonly string[]): Promise<boolean[]> {
    const client = this.referencePublisher;
    if (!client || client.status !== 'ready') throw new Error('Market reference publisher unavailable');
    // Send all frames in order on one connection without awaiting each ACK.
    // Observe every returned command promise: ioredis's explicit Pipeline.exec
    // bypasses those returned promises, so instrumented rejections can escape
    // when a publish times out or the reference connection closes.
    const results = await Promise.allSettled(frames.map(async (frame) => client.publish(channel, frame)));
    if (results.some((result) => result.status === 'rejected')) client.disconnect(true);
    return results.map((result) => result.status === 'fulfilled' && result.value > 0);
  }

  async get(key: string) {
    return this.getClient().get(key);
  }

  async set(key: string, value: string, ttl?: number) {
    if (ttl) {
      return this.getClient().set(key, value, 'EX', ttl);
    }
    return this.getClient().set(key, value);
  }

  async tryAcquireLock(key: string, owner: string, ttlSeconds: number): Promise<boolean> {
    if (!this.isAvailable() || !key || !owner || !Number.isInteger(ttlSeconds) || ttlSeconds <= 0) return false;
    return (await this.getClient().set(key, owner, 'EX', ttlSeconds, 'NX')) === 'OK';
  }

  async renewLock(key: string, owner: string, ttlSeconds: number): Promise<boolean> {
    if (!this.isAvailable() || !key || !owner || !Number.isInteger(ttlSeconds) || ttlSeconds <= 0) return false;
    const renewed = await this.getClient().eval(
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('EXPIRE', KEYS[1], ARGV[2]) else return 0 end",
      1,
      key,
      owner,
      ttlSeconds,
    );
    return renewed === 1;
  }

  async releaseLock(key: string, owner: string): Promise<void> {
    if (!this.isAvailable() || !key || !owner) return;
    await this.getClient().eval(
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
      1,
      key,
      owner,
    );
  }

  async incrementWithTtl(key: string, ttlSeconds: number): Promise<number> {
    if (!key || !Number.isInteger(ttlSeconds) || ttlSeconds <= 0) {
      throw new Error('Redis rate-limit key and TTL are invalid');
    }

    const result = await this.getClient().eval(
      `local current = redis.call('INCR', KEYS[1])
       if current == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
       return current`,
      1,
      key,
      ttlSeconds,
    );
    const count = Number(result);
    if (!Number.isSafeInteger(count) || count < 1) {
      throw new Error('Redis rate-limit counter response is invalid');
    }
    return count;
  }

  async isReady(): Promise<boolean> {
    const client = this.client;
    if (!this.isAvailable() || !client) {
      return false;
    }

    try {
      return (await client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  private createClient(role: 'producer' | 'subscriber' | 'reference'): Redis {
    const { redisUrl } = resolveRuntimeConfig();
    const client = new Redis(redisUrl, {
      lazyConnect: true,
      connectTimeout: 15_000,
      // Producers must fail individual requests promptly during Valkey loss;
      // the bounded market queue / durable SQLite job journal owns recovery.
      // Subscribers, in contrast, retain their long-lived reconnect behavior.
      maxRetriesPerRequest: role === 'subscriber' ? null : role === 'reference' ? 0 : 1,
      ...(role === 'reference' ? { autoResendUnfulfilledCommands: false, commandTimeout: 1_500 } : {}),
      enableOfflineQueue: role === 'subscriber',
      retryStrategy: (attempt) => Math.min(attempt * 100, 2_000),
    });
    client.on('ready', () => {
      if (client === this.client) {
        this.clientReady = true;
      }
    });
    client.on('end', () => {
      if (client === this.client) {
        this.clientReady = false;
      }
    });
    client.on('error', () => {
      if (client === this.client) {
        this.clientReady = false;
      }
      this.logger.error('Redis client error');
    });
    return client;
  }

  private async closeClient(client: Redis): Promise<void> {
    if (client.status === 'end') {
      return;
    }
    try {
      await Promise.race([
        client.quit(),
        new Promise<void>((resolve) => setTimeout(resolve, 2_000)),
      ]);
    } catch {
      // The hard disconnect below is still required for TLS sockets that do
      // not complete a graceful QUIT handshake during container shutdown.
    }
    client.disconnect();
  }
}
