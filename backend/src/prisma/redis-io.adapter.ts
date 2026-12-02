import { IoAdapter } from '@nestjs/platform-socket.io';
import { Server, ServerOptions } from 'socket.io';
import { createAdapter } from '@socket.io/redis-streams-adapter';
import { Redis } from 'ioredis';
import { resolveRuntimeConfig } from '../runtime/runtime.config';

export class RedisIoAdapter extends IoAdapter {
  private adapterConstructor?: ReturnType<typeof createAdapter>;
  private redisClient?: Redis;

  connectToRedis(): void {
    const { redisUrl } = resolveRuntimeConfig();
    const options = {
      lazyConnect: true,
      connectTimeout: 15_000,
      maxRetriesPerRequest: null,
      retryStrategy: (attempt: number) => Math.min(attempt * 100, 2_000),
    };
    const redisClient = new Redis(redisUrl, options);
    redisClient.on('error', () => undefined);

    this.adapterConstructor = createAdapter(redisClient, {
      streamName: 'nexi:socket.io',
      channelPrefix: 'nexi:socket.io',
      maxLen: 10_000,
      readCount: 100,
      blockTimeInMs: 5_000,
      sessionKeyPrefix: 'nexi:socket.io:session:',
      onlyPlaintext: true,
    });
    this.redisClient = redisClient;
  }

  createIOServer(port: number, options?: ServerOptions): any {
    const server = super.createIOServer(port, {
      ...options,
      // Private rooms carry account and operator data. Socket.IO restores
      // missed packets before application connection handlers can revalidate
      // session revocation or changed permissions. Disable buffered replay;
      // clients reauthenticate and resnapshot from the authoritative REST API.
      connectionStateRecovery: undefined,
    });
    if (!this.adapterConstructor) {
      throw new Error('Socket.IO Redis adapter is not connected');
    }
    server.adapter(this.adapterConstructor);
    return server;
  }

  async close(server?: Server): Promise<void> {
    if (server) {
      return super.close(server);
    }
    return this.dispose();
  }

  async dispose(): Promise<void> {
    await this.closeRedisClient(this.redisClient);
    this.redisClient = undefined;
  }

  private async closeRedisClient(client?: Redis): Promise<void> {
    if (!client || client.status === 'end') {
      return;
    }
    let timeout: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        client.quit(),
        new Promise<void>((resolve) => {
          timeout = setTimeout(resolve, 2_000);
          timeout.unref?.();
        }),
      ]);
    } catch {
      // Force-disconnect below handles incomplete TLS shutdowns.
    } finally {
      if (timeout) clearTimeout(timeout);
    }
    client.disconnect();
  }
}
