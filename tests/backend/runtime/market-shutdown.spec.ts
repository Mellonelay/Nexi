import { MarketSubscriberService } from "../../../backend/src/market/market-subscriber.service";

describe('MarketSubscriberService shutdown', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('suppresses Socket.IO heartbeat broadcasts while Redis is unavailable', async () => {
    jest.useFakeTimers();
    const subscriber = {
      subscribe: jest.fn().mockResolvedValue(1),
      on: jest.fn(),
    } as any;
    const emit = jest.fn();
    const isAvailable = jest.fn().mockReturnValue(false);
    const releaseSubscriber = jest.fn().mockResolvedValue(undefined);
    const service = new MarketSubscriberService(
      { createSubscriber: jest.fn().mockResolvedValue(subscriber), releaseSubscriber, isAvailable } as any,
      { server: { emit } } as any,
    );

    await service.onModuleInit();
    jest.advanceTimersByTime(1000);
    expect(emit).not.toHaveBeenCalled();

    isAvailable.mockReturnValue(true);
    jest.advanceTimersByTime(1000);
    expect(emit).toHaveBeenCalledWith('nexi_heartbeat', expect.objectContaining({ status: 'ALIVE' }));

    await service.onModuleDestroy();
  });

  it('retries a failed initial Redis subscription and forwards ticks after recovery', async () => {
    jest.useFakeTimers();
    const tickListeners: Array<(channel: Buffer, message: Buffer) => void> = [];
    const subscriber = {
      subscribe: jest.fn().mockResolvedValue(1),
      on: jest.fn((name: string, callback: (channel: Buffer, message: Buffer) => void) => {
        if (name === 'messageBuffer') tickListeners.push(callback);
      }),
    } as any;
    const emit = jest.fn();
    const createSubscriber = jest.fn()
      .mockRejectedValueOnce(new Error('Redis startup unavailable'))
      .mockResolvedValue(subscriber);
    const releaseSubscriber = jest.fn().mockResolvedValue(undefined);
    const service = new MarketSubscriberService(
      { createSubscriber, releaseSubscriber, isAvailable: jest.fn().mockReturnValue(true) } as any,
      { server: { emit } } as any,
    );

    await service.onModuleInit();
    expect(createSubscriber).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(createSubscriber).toHaveBeenCalledTimes(2);
    expect(subscriber.subscribe).toHaveBeenCalledWith('market:ticks');
    expect(tickListeners).toHaveLength(1);
    const message = Buffer.from([1, 2, 3]);
    tickListeners[0](Buffer.from('market:ticks'), message);
    expect(emit).toHaveBeenCalledWith('market_tick_binary', message);
    await service.onModuleDestroy();
    expect(releaseSubscriber).toHaveBeenCalledWith(subscriber);
  });

  it('recovers a terminal subscriber end without duplicating a previous stream', async () => {
    jest.useFakeTimers();
    const first = { subscribe: jest.fn().mockResolvedValue(1), on: jest.fn() };
    const replacement = { subscribe: jest.fn().mockResolvedValue(1), on: jest.fn() };
    const createSubscriber = jest.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(replacement);
    const releaseSubscriber = jest.fn().mockResolvedValue(undefined);
    const service = new MarketSubscriberService(
      { createSubscriber, releaseSubscriber, isAvailable: jest.fn().mockReturnValue(true) } as any,
      { server: { emit: jest.fn() } } as any,
    );
    await service.onModuleInit();
    const end = first.on.mock.calls.find(([name]) => name === 'end')?.[1];
    expect(end).toEqual(expect.any(Function));
    end();
    expect(releaseSubscriber).toHaveBeenCalledWith(first);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(createSubscriber).toHaveBeenCalledTimes(2);
    expect(replacement.subscribe).toHaveBeenCalledWith('market:ticks');
    end(); // Stale end from the old subscriber must not schedule more work.
    await jest.advanceTimersByTimeAsync(35_000);
    expect(createSubscriber).toHaveBeenCalledTimes(2);
    await service.onModuleDestroy();
    expect(releaseSubscriber).toHaveBeenCalledWith(replacement);
  });

  it('does not reopen Redis after shutdown while a retry is pending', async () => {
    jest.useFakeTimers();
    const createSubscriber = jest.fn().mockRejectedValue(new Error('down'));
    const service = new MarketSubscriberService(
      { createSubscriber, releaseSubscriber: jest.fn() } as any,
      { server: { emit: jest.fn() } } as any,
    );
    await service.onModuleInit();
    await service.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(90_000);
    expect(createSubscriber).toHaveBeenCalledTimes(1);
  });

  it('releases the Redis subscriber and clears the heartbeat timer', async () => {
    const subscriber = {} as any;
    const releaseSubscriber = jest.fn().mockResolvedValue(undefined);
    const service = new MarketSubscriberService(
      { createSubscriber: jest.fn(), releaseSubscriber } as any,
      { server: { emit: jest.fn() } } as any,
    );
    (service as any).subscriber = subscriber;
    (service as any).heartbeatTimer = setInterval(() => undefined, 60_000);

    await service.onModuleDestroy();

    expect(releaseSubscriber).toHaveBeenCalledWith(subscriber);
    expect((service as any).heartbeatTimer).toBeUndefined();
  });
});
