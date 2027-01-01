import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import { SqliteFinancialCommandGateway } from '../sqlite/sqlite-financial-command.gateway';
import { MarginService } from './margin.service';
import { SpotService } from './spot.service';

@Injectable()
export class MarginRecoveryScheduler {
  private readonly logger = new Logger(MarginRecoveryScheduler.name);
  private readonly closeCursor = { filled: '', working: '' };
  private spotMarketCursor = '';
  private spotLimitPairCursor = '';
  private spotStopPairCursor = '';
  constructor(
    private readonly margin: MarginService,
    private readonly gateway: SqliteFinancialCommandGateway,
    private readonly redis: RedisService,
    private readonly spot: SpotService,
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
      // Settle completed orders first; also resume accepted live close orders.
      // Separate bounded keyset passes prevent an unmatched oldest order from
      // permanently starving later positions, without changing financial state.
      for (const phase of ['filled', 'working'] as const) {
        const pending = await this.gateway.listPendingMarginCloses(25, phase, this.closeCursor[phase]);
        if (!pending.length) { this.closeCursor[phase] = ''; continue; }
        for (const row of pending) {
        await renew();
        if (leaseLost) return { processed, failed, skipped: 'lease-lost' };
        try {
          const result = row.liquidation
            ? await this.margin.liquidatePosition(row.userId, row.positionId, row.idempotencyKey)
            : await this.margin.closePosition(row.userId, row.positionId, row.idempotencyKey);
          if (result.state === 'CLOSED' || result.state === 'LIQUIDATED') processed += 1;
        } catch (error) {
          failed += 1;
          this.logger.warn(`Margin close recovery deferred for ${row.positionId}: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
        this.closeCursor[phase] = row.positionId;
        }
        if (pending.length < 25) this.closeCursor[phase] = '';
      }
      return { processed, failed };
    } finally {
      clearInterval(heartbeat);
      if (renewal) await renewal;
      await this.redis.releaseLock(key, owner);
    }
  }

  // A committed MARKET reservation must close even if the originating client
  // disconnects. Match using its stored terms and release only its remainder.
  @Cron(CronExpression.EVERY_10_SECONDS, { waitForCompletion: true })
  async recoverSpotMarkets(): Promise<void> {
    if (this.config.get<string>('NEXI_SCHEDULER_ENABLED') !== 'true') return;
    const owner = randomUUID();
    const key = 'nexi:scheduler:spot-market-recovery';
    if (!await this.redis.tryAcquireLock(key, owner, 9)) return;
    let leaseLost = false;
    let renewal: Promise<void> | undefined;
    const renew = () => {
      if (leaseLost) return Promise.resolve();
      if (!renewal) {
        renewal = this.redis.renewLock(key, owner, 9)
          .then(owned => { if (!owned) leaseLost = true; })
          .catch(() => { leaseLost = true; })
          .finally(() => { renewal = undefined; });
      }
      return renewal;
    };
    const heartbeat = setInterval(() => { void renew(); }, 3000);
    heartbeat.unref?.();
    try {
      const rows = await this.gateway.listPendingSpotMarketOrders(this.spotMarketCursor);
      for (const row of rows) {
        await renew();
        if (leaseLost) return;
        try {
          await this.spot.recoverAcceptedMarketOrder(row.userId, row.idempotencyKey);
        } catch (error) {
          this.logger.warn(`Spot Market recovery deferred for ${row.id}: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
        this.spotMarketCursor = row.id;
      }
      if (rows.length < 25) this.spotMarketCursor = '';
      const stopPairs = await this.gateway.listPendingSpotStopPairs(this.spotStopPairCursor);
      for (const pair of stopPairs) {
        await renew();
        if (leaseLost) return;
        try { await this.spot.evaluateStopOrders(pair); }
        catch (error) {
          this.logger.warn(`Spot Stop recovery deferred for ${pair}: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
        this.spotStopPairCursor = pair;
      }
      if (stopPairs.length < 25) this.spotStopPairCursor = '';
      // LIMITs can remain crossed after the original reservation commits but
      // its immediate matching is interrupted. Reuse the same exact matcher.
      const pairs = await this.gateway.listPendingSpotLimitPairs(this.spotLimitPairCursor);
      for (const pair of pairs) {
        await renew();
        if (leaseLost) return;
        try { await this.spot.matchOrders(pair); }
        catch (error) {
          this.logger.warn(`Spot Limit recovery deferred for ${pair}: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
        this.spotLimitPairCursor = pair;
      }
      if (pairs.length < 25) this.spotLimitPairCursor = '';
    } finally {
      clearInterval(heartbeat);
      if (renewal) await renewal;
      await this.redis.releaseLock(key, owner);
    }
  }
}
