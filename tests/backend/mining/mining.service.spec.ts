import { Prisma } from "../../../backend/src/prisma/sqlite-client";
import { MiningService } from "../../../backend/src/mining/mining.service";

describe('MiningService', () => {
  it('routes exact Decimal principal and idempotency through D1', async () => {
    const plan = { id: 'plan-1', isActive: true, currency: 'USDT', minDepositDecimal: new Prisma.Decimal('1'), maxDepositDecimal: new Prisma.Decimal('100'), lockupPeriod: 30, dailyYieldDecimal: new Prisma.Decimal('0.01') };
    const d1: any = {
      getMiningPlan: jest.fn().mockResolvedValue(plan),
      getMiningSubscriptionForIntent: jest.fn().mockResolvedValue(null),
      subscribeMining: jest.fn(async (command: any) => ({ ...command, amount: command.amount })),
    };
    const service = new MiningService({ isAvailable: () => false } as any, d1);
    const first = await service.subscribe('user-1', 'plan-1', '12.345678901234567890', 'key-1');
    const replay = await service.subscribe('user-1', 'plan-1', '12.345678901234567890', 'key-1');
    expect(first.amount).toBe('12.34567890123456789');
    expect(replay.amount).toBe(first.amount);
    expect(d1.subscribeMining).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-1', planId: 'plan-1', amount: '12.34567890123456789', idempotencyKey: 'key-1' }));
  });

  it('replays an accepted mining subscription after Admin changes its plan without quoting new terms', async () => {
    const originalReceipt = {
      id: 'subscription-1',
      userId: 'user-1',
      planId: 'plan-1',
      amountDecimal: '12.5',
      planSnapshot: JSON.stringify({ dailyYield: '0.01', minDeposit: '1', maxDeposit: '100' }),
    };
    const d1: any = {
      getMiningSubscriptionForIntent: jest.fn().mockResolvedValue(originalReceipt),
      getMiningPlan: jest.fn().mockResolvedValue({ id: 'plan-1', dailyYieldDecimal: '0.02' }),
      subscribeMining: jest.fn(),
    };
    const service = new MiningService({ isAvailable: () => false } as any, d1);

    await expect(service.subscribe('user-1', 'plan-1', '12.5', 'original-key'))
      .resolves.toMatchObject({ ...originalReceipt, replayed: true });
    expect(d1.getMiningPlan).not.toHaveBeenCalled();
    expect(d1.subscribeMining).not.toHaveBeenCalled();
  });

  it.each([
    ['subscribe', (service: MiningService) => service.subscribe('user-1', 'plan-1', '1', 'key-1'), 'getMiningPlan'],
    ['accrue', (service: MiningService) => service.accrue('subscription-1'), 'getMiningSubscription'],
    ['redeem', (service: MiningService) => service.redeem('subscription-1'), 'getMiningSubscription'],
  ])('propagates D1 unavailability for %s without legacy storage', async (_name, operation, method) => {
    const d1: any = {
      getMiningSubscriptionForIntent: jest.fn().mockResolvedValue(null),
      getMiningPlan: jest.fn().mockRejectedValue(new Error('D1 financial authority is unavailable')),
      getMiningSubscription: jest.fn().mockRejectedValue(new Error('D1 financial authority is unavailable')),
      releaseMiningSubscription: jest.fn().mockRejectedValue(new Error('D1 financial authority is unavailable')),
    };
    await expect(operation(new MiningService({ isAvailable: jest.fn().mockReturnValue(false) } as any, d1))).rejects.toThrow('D1 financial authority is unavailable');
    expect(d1[method]).toHaveBeenCalled();
  });

  it('rejects customer redemption before maturity without releasing locked principal', async () => {
    const d1: any = {
      getMiningSubscription: jest.fn().mockResolvedValue({ userId: 'user-1', endDate: new Date(Date.now() + 86400000).toISOString() }),
      releaseMiningSubscription: jest.fn(),
    };
    const service = new MiningService({ isAvailable: () => false } as any, d1);
    await expect(service.redeemForUser('user-1', 'subscription-1', 'redeem-key-1'))
      .rejects.toThrow('Mining subscription has not matured');
    expect(d1.releaseMiningSubscription).not.toHaveBeenCalled();
  });

  it('returns a committed mining accrual when optional Redis notification fails', async () => {
    const committed = { id: 'subscription-1', accrualId: 'reward-1', replayed: false };
    const redis: any = { isAvailable: jest.fn().mockReturnValue(true), publish: jest.fn().mockRejectedValue(new Error('redis down')) };
    const d1: any = {
      getMiningSubscription: jest.fn().mockResolvedValue({ id: 'subscription-1', userId: 'user-1', status: 'ACTIVE', endDate: null, lastRewardPaid: null }),
      accrueMiningReward: jest.fn().mockResolvedValue(committed),
    };
    const service = new MiningService(redis, d1);
    await expect(service.accrue('subscription-1')).resolves.toEqual(committed);
    expect(d1.accrueMiningReward).toHaveBeenCalledTimes(1);
    expect(redis.publish).toHaveBeenCalledTimes(1);
  });

  it('returns an already committed mining reward without waiting for optional Redis delivery', async () => {
    const committed = { id: 'subscription-1', accrualId: 'reward-1', replayed: false };
    const redis: any = {
      isAvailable: jest.fn().mockReturnValue(true),
      publish: jest.fn().mockImplementation(() => new Promise(() => undefined)),
    };
    const d1: any = {
      getMiningSubscription: jest.fn().mockResolvedValue({
        id: 'subscription-1', userId: 'user-1', status: 'ACTIVE',
        endDate: '2099-01-01T00:00:00.000Z', lastRewardPaid: null,
      }),
      accrueMiningReward: jest.fn().mockResolvedValue(committed),
    };
    const service = new MiningService(redis, d1);
    await expect(service.accrue('subscription-1')).resolves.toEqual(committed);
    expect(redis.publish).toHaveBeenCalledTimes(1);
  });

  it('does not republish a replayed mining reward', async () => {
    const redis: any = { publish: jest.fn() };
    const d1: any = {
      getMiningSubscription: jest.fn().mockResolvedValue({ id: 'subscription-1', userId: 'user-1', status: 'ACTIVE', endDate: null, lastRewardPaid: new Date().toISOString() }),
      accrueMiningReward: jest.fn(),
      getMiningAccrualCheckpoint: jest.fn().mockResolvedValue({
        subscriptionId: 'subscription-1', day: new Date().toISOString().slice(0, 10),
        rewardCount: 1, alreadyRewarded: true,
      }),
    };
    const service = new MiningService(redis, d1);
    await expect(service.accrue('subscription-1')).resolves.toMatchObject({ id: 'subscription-1', replayed: true });
    expect(d1.getMiningAccrualCheckpoint).toHaveBeenCalledWith('subscription-1');
    expect(d1.accrueMiningReward).not.toHaveBeenCalled();
    expect(redis.publish).not.toHaveBeenCalled();
  });

  it('rejects an unbacked mining reward watermark rather than reporting a false replay', async () => {
    const d1: any = {
      getMiningSubscription: jest.fn().mockResolvedValue({
        id: 'subscription-1', userId: 'user-1', status: 'ACTIVE',
        endDate: null, lastRewardPaid: new Date().toISOString(),
      }),
      getMiningAccrualCheckpoint: jest.fn().mockResolvedValue({
        subscriptionId: 'subscription-1', rewardCount: 0,
        day: new Date().toISOString().slice(0, 10), alreadyRewarded: false,
      }),
      accrueMiningReward: jest.fn(),
    };
    const service = new MiningService({ isAvailable: () => false } as any, d1);
    await expect(service.accrue('subscription-1')).rejects.toThrow(
      'Mining reward watermark has no durable daily accrual receipt',
    );
    expect(d1.accrueMiningReward).not.toHaveBeenCalled();
  });

  it('uses the D1 scheduler query and D1 admin listing', async () => {
    const previousB7 = process.env.NEXI_B7_ENABLED;
    const previousScheduler = process.env.NEXI_SCHEDULER_ENABLED;
    delete process.env.NEXI_B7_ENABLED;
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    const d1: any = {
      getMiningSubscription: jest.fn().mockResolvedValue({ id: 'subscription-1', userId: 'user-1', status: 'ACTIVE', endDate: null }),
      listMiningSubscriptionsForScheduler: jest.fn().mockResolvedValue([{ id: 'subscription-1' }]),
      accrueMiningReward: jest.fn().mockResolvedValue({ id: 'subscription-1' }),
      listAllMiningSubscriptions: jest.fn().mockResolvedValue([{ id: 'subscription-2' }]),
    };
    const redis: any = { isAvailable: jest.fn().mockReturnValue(true), tryAcquireLock: jest.fn().mockResolvedValue(true), releaseLock: jest.fn().mockResolvedValue(undefined), publish: jest.fn() };
    const service = new MiningService(redis, d1);
    try {
      await expect(service.distributeRewards()).resolves.toEqual({ processed: 1 });
      await expect(service.getAllSubscriptions()).resolves.toEqual([{ id: 'subscription-2' }]);
      expect(d1.listMiningSubscriptionsForScheduler).toHaveBeenCalledTimes(1);
      expect(d1.accrueMiningReward).toHaveBeenCalledWith('subscription-1');
    } finally {
      if (previousB7 === undefined) delete process.env.NEXI_B7_ENABLED; else process.env.NEXI_B7_ENABLED = previousB7;
      if (previousScheduler === undefined) delete process.env.NEXI_SCHEDULER_ENABLED; else process.env.NEXI_SCHEDULER_ENABLED = previousScheduler;
    }
  });
});
