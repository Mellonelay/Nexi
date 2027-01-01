import { Injectable, Logger, Optional } from '@nestjs/common';
import { statSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SqlitePrismaService } from '../sqlite/sqlite-prisma.service';

/**
 * Non-financial, raw quote history retention. Preserves the snapshot matching
 * each pair's current MarketQuoteLatest sequence (used by getSnapshot lineage).
 *
 * The explicit feature flag prevents an existing deployment from beginning
 * destructive cleanup until the retention policy has been accepted for launch.
 */
@Injectable()
export class MarketQuoteRetentionScheduler {
  private readonly logger = new Logger(MarketQuoteRetentionScheduler.name);
  private static readonly RETENTION_MS = 72 * 60 * 60 * 1000;
  private static readonly BATCH_LIMIT = 50;
  private static readonly NORMAL_BATCHES = 50;
  private static readonly CATCHUP_BATCHES = 200;
  private static readonly NORMAL_BUDGET_MS = 45_000;
  private static readonly CATCHUP_BUDGET_MS = 45_000;
  private static readonly NORMAL_YIELD_MS = 500;
  private static readonly CATCHUP_YIELD_MS = 150;
  private inFlight = false;
  private lastDisabledWarningAt = 0;
  private static readonly MAX_SQLITE_BYTES = 20_000_000_000;

  constructor(
    private readonly d1: SqlitePrismaService,
    @Optional() private readonly config: ConfigService = new ConfigService(),
  ) {}

  // Monitor the combined persistent main database and WAL without ever
  // refusing financial writes. Alerts are advisory and do not scan tables.
  @Cron(CronExpression.EVERY_HOUR)
  checkSqliteCapacity(): void {
    const path = this.config.get<string>('NEXI_LOCAL_SQLITE_PATH');
    if (!path) return;
    try {
      const mainBytes = statSync(path).size;
      let walBytes = 0;
      try {
        walBytes = statSync(path + '-wal').size;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      const totalBytes = mainBytes + walBytes;
      const usedPercent = Math.round(totalBytes * 100 / MarketQuoteRetentionScheduler.MAX_SQLITE_BYTES);
      if (totalBytes >= 18_000_000_000) {
        this.logger.error('SQLite main+WAL critical: ' + usedPercent + '% of 20 GB. Preserve financial writes; reduce only eligible market history.');
      } else if (totalBytes >= 15_000_000_000) {
        this.logger.warn('SQLite main+WAL maintenance threshold: ' + usedPercent + '% of 20 GB.');
      } else if (totalBytes >= 12_000_000_000) {
        this.logger.warn('SQLite main+WAL warning: ' + usedPercent + '% of 20 GB.');
      }
    } catch (error) {
      this.logger.error('SQLite storage monitoring unavailable: ' + (error instanceof Error ? error.message : String(error)));
    }
  }

  // Binance closed 1m candles and their derived writes cluster at :00.
  @Cron('05 * * * * *')
  async removeExpiredQuoteSnapshots(): Promise<number> {
    if (this.config.get<string>('NEXI_SCHEDULER_ENABLED') !== 'true') return 0;
    if (this.config.get<string>('NEXI_MARKET_QUOTE_RETENTION_ENABLED') !== 'true') {
      if (Date.now() - this.lastDisabledWarningAt >= 60 * 60_000) {
        this.lastDisabledWarningAt = Date.now();
        this.logger.warn('72-hour market quote retention disabled; historical snapshots will accumulate.');
      }
      return 0;
    }
    if (!this.d1.isEnabled()) return 0;
    if (this.inFlight) return 0;

    this.inFlight = true;
    let removedTotal = 0;
    let maxBatchMs = 0;
    let batches = 0;
    const started = performance.now();
    try {
      const cutoff = new Date(Date.now() - MarketQuoteRetentionScheduler.RETENTION_MS).toISOString();
      // The expiry resolver uses durable snapshots even after a prolonged
      // settlement outage. Retention must not destroy any eligible evidence
      // while a position remains economically open or retryable.
      const expiryWindowMs = Number(process.env.NEXI_MARKET_STALE_AFTER_MS ?? 30_000);
      if (!Number.isFinite(expiryWindowMs) || expiryWindowMs < 0) {
        this.logger.warn('Market quote retention deferred: invalid binary expiry evidence window');
        return 0;
      }
      const catchup = this.config.get<string>('NEXI_MARKET_QUOTE_RETENTION_CATCHUP_ENABLED') === 'true';
      const maxBatches = catchup ? MarketQuoteRetentionScheduler.CATCHUP_BATCHES : MarketQuoteRetentionScheduler.NORMAL_BATCHES;
      const yieldMs = catchup ? MarketQuoteRetentionScheduler.CATCHUP_YIELD_MS : MarketQuoteRetentionScheduler.NORMAL_YIELD_MS;
      const budgetMs = catchup ? MarketQuoteRetentionScheduler.CATCHUP_BUDGET_MS : MarketQuoteRetentionScheduler.NORMAL_BUDGET_MS;
      for (let batch = 0; batch < maxBatches; batch++) {
        if (batch > 0) {
          if (performance.now() - started >= budgetMs) break;
          // The SQLite driver is synchronous. Give market sockets and other
          // I/O a turn between transactions, not just between JS microtasks.
          await new Promise<void>((resolve) => setTimeout(resolve, yieldMs));
          if (performance.now() - started >= budgetMs) break;
        }
        const batchStarted = performance.now();
        // One bounded statement/commit at a time via the existing Prisma writer.
        // Latest quote lineage remains excluded on every pass.
        const removed = await this.d1.$executeRaw`
          DELETE FROM "MarketQuoteSnapshot"
          WHERE rowid IN (
            SELECT snapshot.rowid
            FROM "MarketQuoteSnapshot" AS snapshot
            LEFT JOIN "MarketQuoteLatest" AS latest
              ON latest."pairId" = snapshot."pairId"
              AND latest."sequence" = snapshot."sequence"
            WHERE snapshot."receivedAt" < ${cutoff}
              AND latest."id" IS NULL
              AND NOT EXISTS (
                SELECT 1 FROM "Gate2BinaryPosition" AS pending
                WHERE pending."pair"=snapshot."symbol"
                  AND pending."state" IN ('ACTIVE','SETTLING','SETTLEMENT_DELAYED')
                  AND CAST(snapshot."sequence" AS INTEGER)>CAST(pending."entrySequence" AS INTEGER)
                  AND julianday(snapshot."observedAt")>=julianday(pending."expiresAt")
                  AND julianday(snapshot."observedAt")<=julianday(pending."expiresAt") + (${expiryWindowMs}/86400000.0)
              )
              AND NOT EXISTS (
                SELECT 1 FROM "Gate2SpotOrder" AS stop
                WHERE stop."pair"=snapshot."symbol" AND stop."type"='STOP' AND stop."reserveScope"='SPOT'
                  AND stop."status" IN ('OPEN','PARTIALLY_FILLED') AND stop."triggeredAt" IS NULL
                  AND CAST(snapshot."sequence" AS INTEGER)>CAST(stop."triggerScanSequence" AS INTEGER)
                  AND julianday(snapshot."observedAt")>julianday(stop."createdAt")
              )
            ORDER BY snapshot."receivedAt" ASC
            LIMIT ${MarketQuoteRetentionScheduler.BATCH_LIMIT}
          )
        `;
        batches += 1;
        maxBatchMs = Math.max(maxBatchMs, performance.now() - batchStarted);
        removedTotal += removed;
        if (removed < MarketQuoteRetentionScheduler.BATCH_LIMIT) break;
      }
      if (removedTotal > 0 || maxBatchMs >= 250) {
        this.logger.log(
          `Expired market quote snapshots removed: ${removedTotal}${catchup ? ' (catch-up)' : ''}; max batch ${Math.round(maxBatchMs)}ms; tick ${Math.round(performance.now() - started)}ms`,
        );
      }
      // Deleted pages remain available to SQLite for reuse. Physical
      // compaction is separately scheduled maintenance, never API hot-path I/O.
      return removedTotal;
    } catch (error) {
      this.logger.error(`Market quote snapshot retention failed after removing ${removedTotal} rows`, error);
      throw error;
    } finally {
      this.inFlight = false;
    }
  }
}
