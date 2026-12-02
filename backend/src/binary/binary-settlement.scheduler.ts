import { Injectable, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import { BinaryService } from './binary.service';
import * as Sentry from '@sentry/nestjs';

@Injectable()
export class BinarySettlementScheduler {
  constructor(
    private readonly binary: BinaryService,
    private readonly config: ConfigService,
    @Optional() private readonly redis?: RedisService,
  ) {}

  @Cron(CronExpression.EVERY_10_SECONDS, { waitForCompletion: true })
  async settleExpiredPositions() {
    if (this.config.get<string>('NEXI_SCHEDULER_ENABLED') !== 'true') {
      return { skipped: true, reason: 'scheduler-disabled' };
    }
    if (!this.redis) {
      Sentry.metrics.count('nexi.scheduler.skipped', 1, {
        attributes: { scheduler: 'binary-settlement', reason: 'redis-unavailable' },
      });
      return { skipped: true, reason: 'redis-unavailable' };
    }

    const owner = randomUUID();
    const lockKey = 'nexi:scheduler:binary-settlement:poll';
    if (!(await this.redis.tryAcquireLock(lockKey, owner, 9))) {
      return { skipped: true, reason: 'scheduler-lock-unavailable' };
    }
    let leaseLost = false;
    const renew = async () => {
      if (leaseLost || !(await this.redis!.renewLock(lockKey, owner, 9))) {
        leaseLost = true;
        throw new Error('Binary settlement distributed lease lost');
      }
    };
    // Heartbeat while a financial settlement batch is running; renew again
    // before admitting the next batch. Redis renews only the matching owner.
    let heartbeatRunning: Promise<void> | null = null;
    const heartbeat = setInterval(() => {
      if (heartbeatRunning) return;
      heartbeatRunning = renew().catch(() => { leaseLost = true; }).finally(() => { heartbeatRunning = null; });
    }, 3_000);
    heartbeat.unref?.();
    try {
      const startedAt = Date.now();
      const settled = await this.binary.checkExpiredPositions(renew);
      if (leaseLost) throw new Error('Binary settlement distributed lease lost');
      Sentry.metrics.count('nexi.binary.settlements.processed', settled.length);
      Sentry.metrics.distribution(
        'nexi.scheduler.duration',
        Date.now() - startedAt,
        {
          unit: 'millisecond',
          attributes: { scheduler: 'binary-settlement' },
        },
      );
      return { processed: settled.length };
    } finally {
      clearInterval(heartbeat);
      if (heartbeatRunning) await heartbeatRunning;
      await this.redis.releaseLock(lockKey, owner);
    }
  }
}
