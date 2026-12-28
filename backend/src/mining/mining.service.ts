import { BadRequestException, Injectable, Logger, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '../prisma/sqlite-client';
import { miningPlanPlainTerm, miningPlanReviewFingerprint } from './mining-plan-terms';
import { createHash, randomUUID } from 'crypto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RedisService } from '../redis/redis.service';
import { SqliteFinancialCommandGateway } from '../sqlite/sqlite-financial-command.gateway';
import { SentryCron } from '@sentry/nestjs';
import * as Sentry from '@sentry/nestjs';

@Injectable()
export class MiningService {
  private readonly logger = new Logger(MiningService.name);
  constructor(
    private readonly redis: RedisService,
    private readonly d1: SqliteFinancialCommandGateway,
    @Optional() private readonly config: ConfigService = new ConfigService(),
  ) {}

  private async publish(type: string, referenceId: string, payload: Record<string, unknown>): Promise<void> {
    // The SQLite financial gateway has already committed the event to its
    // durable Outbox. This legacy best-effort notification cannot reverse
    // a completed mining accrual, redemption, or cancellation.
    // Callers intentionally do not await Pub/Sub after the economic commit:
    // a delayed Valkey response must not delay the authoritative result.
    if (!this.redis?.isAvailable()) return;
    try {
      await this.redis.publish('nexi:b7:mining', JSON.stringify({ type, referenceId, occurredAt: new Date().toISOString(), payload }));
    } catch (error) {
      this.logger.warn(`Mining notification delivery failed after durable commit (${type}); Outbox remains authoritative: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  private decimal(value: string, label: string): Prisma.Decimal {
    let amount: Prisma.Decimal;
    try { amount = new Prisma.Decimal(value); } catch { throw new BadRequestException(`${label} must be a decimal`); }
    if (!amount.isFinite() || amount.isNegative() || amount.isZero()) throw new BadRequestException(`${label} must be positive`);
    return amount;
  }

  private nonNegativeDecimal(value: string, label: string): Prisma.Decimal {
    let amount: Prisma.Decimal;
    try { amount = new Prisma.Decimal(value); } catch { throw new BadRequestException(`${label} must be a decimal`); }
    if (!amount.isFinite() || amount.isNegative()) throw new BadRequestException(`${label} must be non-negative`);
    return amount;
  }

  private idempotentId(prefix: string, key: string): string {
    const hex = createHash('sha256').update(`${prefix}:${key}`).digest('hex').slice(0, 32);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${(parseInt(hex.slice(16, 18), 16) & 0x3f | 0x80).toString(16).padStart(2, '0')}${hex.slice(18, 20)}-${hex.slice(20)}`;
  }

  private requireSqliteFinancialAuthority(): SqliteFinancialCommandGateway {
    return this.d1;
  }

  async createPlan(input: {
    name: string;
    dailyYield: string;
    lockupPeriod: number;
    minDeposit: string;
    maxDeposit: string;
    currency: string;
    adminContext: { adminId: string; reason: string; idempotencyKey: string };
  }) {
    const yieldRate = this.nonNegativeDecimal(input.dailyYield, 'dailyYield');
    const min = this.nonNegativeDecimal(input.minDeposit, 'minDeposit');
    const max = this.nonNegativeDecimal(input.maxDeposit, 'maxDeposit');
    if ([max.lt(min), !Number.isInteger(input.lockupPeriod), input.lockupPeriod < 1].some(Boolean)) {
      throw new BadRequestException('Mining plan values are invalid');
    }
    if ([input.adminContext.adminId, input.adminContext.reason.trim(), input.adminContext.idempotencyKey.trim()].some((value) => !value)) {
      throw new BadRequestException('Mining plan audit context is required');
    }
    const d1 = this.requireSqliteFinancialAuthority();
    return d1.createMiningPlan({
      id: randomUUID(),
      name: input.name,
      currency: input.currency,
      lockupPeriod: input.lockupPeriod,
      dailyYield: yieldRate.toString(),
      minDeposit: min.toString(),
      maxDeposit: max.toString(),
      isActive: true,
      ...input.adminContext,
    });
  }

  async getPlans() { return this.d1.listMiningPlans(); }

  async getSubscriptionOutcome(userId:string, idempotencyKey:string) {
    return this.d1.getMiningSubscriptionOutcome(userId,idempotencyKey);
  }

  async subscribe(userId: string, planId: string, amountText: string, idempotencyKey: string, expectedTerms?: string) {
    if (!idempotencyKey?.trim()) throw new BadRequestException('Idempotency key is required');
    const d1 = this.requireSqliteFinancialAuthority();
    const amount = this.decimal(amountText, 'amount');
    const subscriptionId = this.idempotentId(`mining:${userId}:${planId}`, idempotencyKey);
    const intent = {subscriptionId,userId,planId,amount:amount.toString(),idempotencyKey,expectedTerms};
    const fixedTerm = (value: unknown) => {
      try { return miningPlanPlainTerm(value); }
      catch { throw new ServiceUnavailableException('Mining plan terms exceed supported exact representation'); }
    };
    const planSnapshot = (current: any) => ({
      name: current.name,
      currency: current.currency,
      lockupPeriod: current.lockupPeriod,
      dailyYield: fixedTerm(current.dailyYieldDecimal),
      accrualPolicy: "completed-term-days-v1",
      minDeposit: fixedTerm(current.minDepositDecimal),
      maxDeposit: fixedTerm(current.maxDepositDecimal),
    });
    const prior = await d1.reconcileMiningSubscriptionIntent(intent);
    if (prior) return prior;
    const plan: any = await d1.getMiningPlan(planId);
    if (!plan || !plan.isActive)
      return d1.rejectMiningSubscription(intent,"MINING_PLAN_TERMS_CHANGED","Mining plan is no longer available; review current plans");
    let min: Prisma.Decimal;
    let max: Prisma.Decimal;
    let dailyYield: Prisma.Decimal;
    try {
      min = new Prisma.Decimal(String(plan.minDepositDecimal));
      max = new Prisma.Decimal(String(plan.maxDepositDecimal));
      dailyYield = new Prisma.Decimal(String(plan.dailyYieldDecimal));
    } catch {
      throw new ServiceUnavailableException('Mining plan financial terms are invalid');
    }
    const lockupPeriod = Number(plan.lockupPeriod);
    if (!min.isFinite() || min.isNegative() || !max.isFinite() || max.isNegative()
      || max.lt(min) || !dailyYield.isFinite() || dailyYield.isNegative()
      || !Number.isSafeInteger(lockupPeriod) || lockupPeriod < 1) {
      throw new ServiceUnavailableException('Mining plan financial terms are invalid');
    }
    const snapshot = planSnapshot(plan);
    if (expectedTerms === undefined || miningPlanReviewFingerprint(snapshot) !== expectedTerms)
      return d1.rejectMiningSubscription(intent,"MINING_PLAN_TERMS_CHANGED","Mining plan terms changed; review before subscribing");
    if (amount.lt(min) || amount.gt(max))
      return d1.rejectMiningSubscription(intent,"MINING_SUBSCRIPTION_REJECTED","Amount is outside plan limits");
    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + lockupPeriod * 86400000);
    if (!Number.isFinite(endDate.getTime())) {
      throw new ServiceUnavailableException('Mining plan lockup period is invalid');
    }
    return d1.subscribeMining({ subscriptionId, userId, planId, amount: amount.toString(), endDate: endDate.toISOString(), idempotencyKey, planSnapshot: snapshot, expectedTerms });
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT, { timeZone: "UTC" })
  @SentryCron('nexi-mining-daily-rewards', {
    schedule: { type: 'crontab', value: '0 0 * * *' },
    checkinMargin: 5,
    maxRuntime: 60,
    timezone: 'UTC',
  })
  async distributeRewards() {
    if (this.config.get<string>('NEXI_SCHEDULER_ENABLED') !== 'true') return { skipped: true };
    const d1 = this.requireSqliteFinancialAuthority();
    const owner = randomUUID();
    const lockKey = 'nexi:scheduler:mining-rewards:daily';
    if (!this.redis || !(await this.redis.tryAcquireLock(lockKey, owner, 23 * 60 * 60))) return { skipped: true, reason: 'scheduler-lock-unavailable' };
    try {
      const subscriptions = await d1.listMiningSubscriptionsForScheduler();
      let processed = 0;
      let failed = 0;
      for (const subscription of subscriptions) {
        try {
          await this.accrue(String(subscription.id));
          processed += 1;
        } catch (error) {
          // One failed financial command must not stop independent accounts.
          // The SQLite writer remains atomic and retries retain the daily key.
          failed += 1;
          this.logger.warn(
            `Mining reward deferred for ${String(subscription.id)}: ${error instanceof Error ? error.message : 'unknown error'}`,
          );
        }
      }
      Sentry.metrics.count('nexi.mining.rewards.processed', processed);
      if (failed) Sentry.metrics.count('nexi.mining.rewards.failed', failed);
      return failed ? { processed, failed } : { processed };
    } finally {
      await this.redis.releaseLock(lockKey, owner);
    }
  }

  private alreadyRewardedToday(lastRewardPaid: unknown): boolean {
    return String(lastRewardPaid ?? '').slice(0, 10) >= new Date().toISOString().slice(0, 10);
  }

  private async recoverEarnedDays(subscriptionId: string, throughAt?: string) {
    const initial = await this.d1.getMiningEarnedSchedule(subscriptionId, throughAt);
    if (!initial) return null;
    for (const day of initial.missing) {
      const result = await this.d1.accrueMiningReward(subscriptionId, day.day);
      if (!result.replayed) void this.publish('MINING_REWARD_POSTED', subscriptionId, { earnedDay: day.day });
    }
    return this.d1.getMiningEarnedSchedule(subscriptionId, throughAt);
  }

  async accrue(subscriptionId: string, throughAt?: string) {
    const d1 = this.requireSqliteFinancialAuthority();
    const subscription: any = await d1.getMiningSubscription(subscriptionId);
    if (!subscription || String(subscription.status) !== 'ACTIVE') throw new NotFoundException('Active mining subscription not found');
    if (subscription.planAccrualPolicy === 'completed-term-days-v1') {
      const schedule = await this.recoverEarnedDays(subscriptionId, throughAt);
      if (!schedule) throw new ServiceUnavailableException('Accepted mining schedule is unavailable');
      if (schedule.due === schedule.term && schedule.pending === 0) {
        return d1.releaseMiningSubscription(subscriptionId, String(subscription.userId), `mature:${subscriptionId}`, 'COMPLETED');
      }
      const current = await d1.getMiningSubscription(subscriptionId);
      return { ...current, nextRunAt: schedule.nextRunAt, remainingEarnedDays: schedule.pending };
    }
    if (subscription.endDate && new Date(String(subscription.endDate)) <= new Date()) return d1.releaseMiningSubscription(subscriptionId, String(subscription.userId), `mature:${subscriptionId}`, 'COMPLETED');
    if (this.alreadyRewardedToday(subscription.lastRewardPaid)) {
      // A mutable subscription watermark is not proof of the economic credit.
      // Only the immutable daily MiningRewardAccrual receipt can authorize a
      // replay response. An inconsistent projection must be investigated,
      // never silently represented as a successfully posted daily reward.
      const checkpoint = await d1.getMiningAccrualCheckpoint(subscriptionId);
      if (!checkpoint.alreadyRewarded)
        throw new ServiceUnavailableException(
          'Mining reward watermark has no durable daily accrual receipt',
        );
      return { ...subscription, replayed: true };
    }
    const result = await d1.accrueMiningReward(subscriptionId);
    if (!result.replayed) void this.publish('MINING_REWARD_POSTED', subscriptionId, {});
    return result;
  }

  async redeem(subscriptionId: string, matured = false, tx?: any, idempotencyKey?: string) {
    if (tx) throw new Error('D1 mining redemption cannot use a Prisma transaction');
    const d1 = this.requireSqliteFinancialAuthority();
    const subscription: any = await d1.getMiningSubscription(subscriptionId);
    if (!subscription) throw new NotFoundException('Mining subscription not found');
    if (!matured && subscription.endDate && new Date(String(subscription.endDate)) > new Date()) throw new BadRequestException('Mining subscription has not matured');
    if (String(subscription.status) === 'ACTIVE' && subscription.planAccrualPolicy === 'completed-term-days-v1') {
      const schedule = await this.recoverEarnedDays(subscriptionId);
      if (!schedule || schedule.pending > 0)
        throw new ServiceUnavailableException('Earned mining rewards are being reconciled; retry the original redemption later');
    }
    const result = await d1.releaseMiningSubscription(subscriptionId, String(subscription.userId), idempotencyKey?.trim() || `redeem:${subscriptionId}`, 'COMPLETED');
    if (!result.replayed) void this.publish('MINING_REDEEMED', subscriptionId, {});
    return result;
  }

  async getUserSubscriptions(userId: string) { return this.d1.listMiningSubscriptions(userId); }

  async getAllSubscriptions() {
    return this.d1.listAllMiningSubscriptions();
  }

  async redeemForUser(userId: string, subscriptionId: string, idempotencyKey: string) {
    if (!idempotencyKey?.trim()) throw new BadRequestException('Idempotency key is required');
    const d1 = this.requireSqliteFinancialAuthority();
    const subscription: any = await d1.getMiningSubscription(subscriptionId, userId);
    if (!subscription || subscription.userId !== userId) throw new NotFoundException('Mining subscription not found');
    return this.redeem(subscriptionId, false, undefined, idempotencyKey);
  }

  async getRewardHistory(userId: string) {
    return this.d1.listMiningRewards(userId);
  }

  async getSummary(userId: string) {
    return this.d1.getMiningSummary(userId);
  }
}
