import { BinarySettlementScheduler } from "../../../backend/src/binary/binary-settlement.scheduler";
import { ConfigService } from '@nestjs/config';

describe('BinarySettlementScheduler', () => {
  afterEach(() => {
    delete process.env.NEXI_SCHEDULER_ENABLED;
    delete process.env.NEXI_B7_ENABLED;
  });

  it('uses the distributed Redis lock before settling expired positions', async () => {
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    process.env.NEXI_B7_ENABLED = 'false';
    const binary = { checkExpiredPositions: jest.fn().mockResolvedValue([{}, {}]) };
    const redis = {
      tryAcquireLock: jest.fn().mockResolvedValue(true),
      releaseLock: jest.fn().mockResolvedValue(undefined),
    };
    const result = await new BinarySettlementScheduler(binary as never, new ConfigService(), redis as never).settleExpiredPositions();
    expect(result).toEqual({ processed: 2 });
    expect(redis.tryAcquireLock).toHaveBeenCalledWith(
      'nexi:scheduler:binary-settlement:poll',
      expect.any(String),
      9,
    );
    expect(redis.releaseLock).toHaveBeenCalled();
  });

  it('renews the matching lease before admitting a financial settlement batch', async () => {
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    const binary = { checkExpiredPositions: jest.fn(async (ensureLease: () => Promise<void>) => {
      await ensureLease();
      return [{}];
    }) };
    const redis = {
      tryAcquireLock: jest.fn().mockResolvedValue(true),
      renewLock: jest.fn().mockResolvedValue(true),
      releaseLock: jest.fn().mockResolvedValue(undefined),
    };
    const result = await new BinarySettlementScheduler(binary as never, new ConfigService(), redis as never).settleExpiredPositions();
    expect(result).toEqual({ processed: 1 });
    expect(redis.renewLock).toHaveBeenCalledWith('nexi:scheduler:binary-settlement:poll', expect.any(String), 9);
    expect(redis.releaseLock).toHaveBeenCalledTimes(1);
  });

  it('refuses a new settlement batch when its lease owner is lost', async () => {
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    const binary = { checkExpiredPositions: jest.fn(async (ensureLease: () => Promise<void>) => {
      await ensureLease();
      return [{}];
    }) };
    const redis = {
      tryAcquireLock: jest.fn().mockResolvedValue(true),
      renewLock: jest.fn().mockResolvedValue(false),
      releaseLock: jest.fn().mockResolvedValue(undefined),
    };
    await expect(new BinarySettlementScheduler(binary as never, new ConfigService(), redis as never).settleExpiredPositions())
      .rejects.toThrow('Binary settlement distributed lease lost');
    expect(redis.releaseLock).toHaveBeenCalledTimes(1);
  });

  it('fails closed when another runtime owns the lock', async () => {
    process.env.NEXI_SCHEDULER_ENABLED = 'true';
    process.env.NEXI_B7_ENABLED = 'false';
    const binary = { checkExpiredPositions: jest.fn() };
    const redis = {
      tryAcquireLock: jest.fn().mockResolvedValue(false),
      releaseLock: jest.fn(),
    };
    const result = await new BinarySettlementScheduler(binary as never, new ConfigService(), redis as never).settleExpiredPositions();
    expect(result).toEqual({ skipped: true, reason: 'scheduler-lock-unavailable' });
    expect(binary.checkExpiredPositions).not.toHaveBeenCalled();
  });
});
