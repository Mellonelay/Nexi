import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import { SqliteFinancialCommandGateway } from '../sqlite/sqlite-financial-command.gateway';
import { MarginService } from './margin.service';

@Injectable()
export class MarginRecoveryScheduler {
  private readonly logger = new Logger(MarginRecoveryScheduler.name);
  constructor(
    private readonly margin: MarginService,
    private readonly gateway: SqliteFinancialCommandGateway,
    private readonly redis: RedisService,
    @Optional() private readonly config: ConfigService = new ConfigService(),
  ) {}

  @Cron(CronExpression.EVERY_10_SECONDS, { waitForCompletion: true })
  async recoverFilledCloses(): Promise<{ processed: number; failed: number; skipped?: string }> {
    if (this.config.get<string>('NEXI_SCHEDULER_ENABLED') !== 'true') {
      return { processed: 0, failed: 0, skipped: 'scheduler-disabled' };
    }
    const owner = randomUUID();
    const key = 'nexi:scheduler:margin-closing-recovery';
    if (!(await this.redis.tryAcquireLock(key, owner, 9))) {
      return { processed: 0, failed: 0, skipped: 'lock-unavailable' };
    }
    let leaseLost = false;
    let renewal: Promise<void> | undefined;
    const renew = () => {
      if (leaseLost) return Promise.resolve();
      if (!renewal) {
        renewal = this.redis.renewLock(key, owner, 9)
          .then((owned) => { if (!owned) leaseLost = true; })
          .catch(() => { leaseLost = true; })
          .finally(() => { renewal = undefined; });
      }
      return renewal;
    };
    const heartbeat = setInterval(() => { void renew(); }, 3_000);
    heartbeat.unref?.();
    let processed = 0;
    let failed = 0;
    try {
      const pending = await this.gateway.listPendingMarginCloses(25);
      for (const row of pending) {
        await renew();
        if (leaseLost) return { processed, failed, skipped: 'lease-lost' };
        try {
          if (row.liquidation) {
            await this.margin.liquidatePosition(row.userId, row.positionId, row.idempotencyKey);
          } else {
            await this.margin.closePosition(row.userId, row.positionId, row.idempotencyKey);
          }
          processed += 1;
        } catch (error) {
          failed += 1;
          this.logger.warn(`Margin close recovery deferred for ${row.positionId}: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
      }
      return { processed, failed };
    } finally {
      clearInterval(heartbeat);
      if (renewal) await renewal;
      await this.redis.releaseLock(key, owner);
    }
  }
}
