import { RedisService } from "../../../backend/src/redis/redis.service";

describe('Redis distributed lock owner renewal', () => {
  it('renews only an existing owner and preserves a failed lease as failed', async () => {
    const redis = new RedisService();
    const evalCommand = jest.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    (redis as any).client = { status: 'ready', eval: evalCommand };
    (redis as any).clientReady = true;

    await expect(redis.renewLock('nexi:lease', 'owner-1', 9)).resolves.toBe(true);
    await expect(redis.renewLock('nexi:lease', 'owner-1', 9)).resolves.toBe(false);
    expect(evalCommand).toHaveBeenCalledWith(
      expect.stringContaining("redis.call('GET', KEYS[1]) == ARGV[1]"),
      1, 'nexi:lease', 'owner-1', 9,
    );
  });

  it('does not try to renew when redis is unavailable or input is invalid', async () => {
    const redis = new RedisService();
    await expect(redis.renewLock('nexi:lease', 'owner-1', 9)).resolves.toBe(false);
    const evalCommand = jest.fn();
    (redis as any).client = { status: 'ready', eval: evalCommand };
    (redis as any).clientReady = true;
    await expect(redis.renewLock('nexi:lease', 'owner-1', 0)).resolves.toBe(false);
    expect(evalCommand).not.toHaveBeenCalled();
  });
});
