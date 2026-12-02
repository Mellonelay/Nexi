import { MarketKlineController } from "../../../backend/src/market/market-kline.controller";
import { MarketKlineQueryService } from "../../../backend/src/market/market-kline-query.service";

describe('MarketKlineController', () => {
  it('keeps a known missing finalized minute stale even without an interior gap', async () => {
    const candle = { time: Math.floor(Date.now()/60_000)*60, provider: 'binance-spot', isFinal: false, observedAt: new Date().toISOString() };
    const klines = { list: jest.fn().mockResolvedValue([candle]), persist: jest.fn() };
    const providers = { fetchHistory: jest.fn().mockResolvedValue([]) };
    const recovery = { hasUnresolvedClosedMinute: jest.fn().mockReturnValue(true) };
    const service = new MarketKlineQueryService(klines as never, providers as never, recovery as never);
    const result = await service.list({ symbol:'BTCUSDT', interval:'1m', limit:40 } as never);
    expect(result.dataState).toBe('STALE');
    expect(providers.fetchHistory).toHaveBeenCalledTimes(1);
  });

  it('hydrates a missing chart window through the provider router and persists it', async () => {
    const candle = {
      symbol: 'AXPUSDT', interval: '1h', openTime: new Date('2026-08-31T00:00:00.000Z'),
      closeTime: new Date('2026-08-31T00:59:59.999Z'), open: '100', high: '110', low: '95', close: '105',
      volume: '42', provider: 'gate', source: 'gate:rest:stock-candlesticks', observedAt: new Date(), receivedAt: new Date(),
    };
    const klines = {
      list: jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([candle]),
      persist: jest.fn().mockResolvedValue(candle),
    };
    const providers = { fetchHistory: jest.fn().mockResolvedValue([candle]) };
    const queryService = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);
    const controller = new MarketKlineController(queryService);

    await expect(controller.list({ symbol: 'AXP/USDT', interval: '1h', limit: 40 } as never)).resolves.toMatchObject({
      dataState: 'LIVE', symbol: 'AXPUSDT', interval: '1h', candles: [candle],
    });
    expect(providers.fetchHistory).toHaveBeenCalledWith('AXPUSDT', '1h', 40);
    expect(klines.persist).toHaveBeenCalledWith(candle);
    expect(klines.list).toHaveBeenCalledTimes(2);
  });

  it('recovers a stale nonempty market window from authoritative provider history', async () => {
    const stale = { observedAt: new Date(Date.now() - 180_000).toISOString(), close: '10' };
    const fresh = { observedAt: new Date().toISOString(), close: '11' };
    const klines = {
      list: jest.fn().mockResolvedValueOnce([stale]).mockResolvedValueOnce([stale, fresh]),
      persist: jest.fn().mockResolvedValue(fresh),
    };
    const providers = { fetchHistory: jest.fn().mockResolvedValue([fresh]) };
    const service = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);

    const result = await service.list({ symbol: 'BTCUSDT', interval: '1m', limit: 40 } as never);

    expect(result.dataState).toBe('LIVE');
    expect(result.candles).toHaveLength(2);
    expect(providers.fetchHistory).toHaveBeenCalledWith('BTCUSDT', '1m', 40);
    expect(klines.persist).toHaveBeenCalledWith(fresh);
  });

  it('throttles provider probes for repeatedly stale windows without changing stale status', async () => {
    const stale = { observedAt: new Date(Date.now() - 180_000).toISOString(), close: '10' };
    const klines = { list: jest.fn().mockResolvedValue([stale]), persist: jest.fn() };
    const providers = { fetchHistory: jest.fn().mockResolvedValue([]) };
    const service = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);

    expect((await service.list({ symbol: 'BTCUSDT', interval: '1m', limit: 40 } as never)).dataState).toBe('STALE');
    expect((await service.list({ symbol: 'BTCUSDT', interval: '1m', limit: 40 } as never)).dataState).toBe('STALE');
    expect(providers.fetchHistory).toHaveBeenCalledTimes(1);
  });

  it('repairs a missing interior finalized Binance minute even when the newest row is LIVE', async () => {
    const now = Date.now();
    const minute = Math.floor(now / 60_000) * 60_000;
    const at = (offset: number) => ({
      time: Math.floor((minute + offset * 60_000) / 1000),
      observedAt: new Date(now - 2_000).toISOString(),
      provider: 'binance-spot',
      interval: '1m',
      closeTime: new Date(minute + offset * 60_000 + 59_999),
      isFinal: true,
      close: '100',
    });
    const existing = [at(-3), at(-1)];
    const recovered = at(-2);
    const klines = {
      list: jest.fn().mockResolvedValueOnce(existing).mockResolvedValueOnce([at(-3), recovered, at(-1)]),
      persist: jest.fn(),
      reconcileRecoveredOneMinuteBuckets: jest.fn().mockResolvedValue(undefined),
    };
    const providers = { fetchHistory: jest.fn().mockResolvedValue([recovered]) };
    const service = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);
    const result = await service.list({ symbol: 'BTCUSDT', interval: '1m', limit: 40 } as never);

    expect(providers.fetchHistory).toHaveBeenCalledWith('BTCUSDT', '1m', 40);
    expect(klines.persist).toHaveBeenCalledWith(recovered);
    expect(klines.reconcileRecoveredOneMinuteBuckets).toHaveBeenCalledTimes(1);
    expect(result.dataState).toBe('LIVE');
  });

  it('does not persist or reaggregate an unfinished Binance REST minute', async () => {
    const now = Date.now();
    const openTime = Math.floor(now / 60_000) * 60_000;
    const partial = {
      symbol: 'BTCUSDT', interval: '1m', provider: 'binance-spot',
      openTime: new Date(openTime), closeTime: new Date(openTime + 59_999),
      source: 'binance:rest:kline', observedAt: new Date(now),
    };
    const klines = {
      list: jest.fn().mockResolvedValue([]),
      persist: jest.fn(),
      reconcileRecoveredOneMinuteBuckets: jest.fn(),
    };
    const providers = { fetchHistory: jest.fn().mockResolvedValue([partial]) };
    const queryService = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);
    const result = await queryService.list({ symbol: 'BTCUSDT', interval: '1m', limit: 40 } as never);
    expect(result.dataState).toBe('UNAVAILABLE');
    expect(klines.persist).not.toHaveBeenCalled();
    expect(klines.reconcileRecoveredOneMinuteBuckets).not.toHaveBeenCalled();
  });

  it('reports an unresolved Binance 1m interior gap as STALE without inventing candles', async () => {
    const now = Date.now();
    const minute = Math.floor(now / 60_000) * 60_000;
    const at = (offset: number) => ({
      time: Math.floor((minute + offset * 60_000) / 1000),
      observedAt: new Date(now - 2_000).toISOString(),
      provider: 'binance-spot', isFinal: true,
    });
    const klines = { list: jest.fn().mockResolvedValue([at(-3), at(-1)]), persist: jest.fn() };
    const providers = { fetchHistory: jest.fn().mockResolvedValue([]) };
    const service = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);
    const result = await service.list({ symbol: 'BTCUSDT', interval: '1m', limit: 40 } as never);
    expect(providers.fetchHistory).toHaveBeenCalledTimes(1);
    expect(result.dataState).toBe('STALE');
  });

  it('does not interpret session closures for other providers as missing Binance candles', async () => {
    const now = Date.now();
    const minute = Math.floor(now / 60_000) * 60_000;
    const at = (offset: number) => ({
      time: Math.floor((minute + offset * 60_000) / 1000),
      observedAt: new Date(now - 2_000).toISOString(),
      provider: 'biquote', isFinal: true,
    });
    const klines = { list: jest.fn().mockResolvedValue([at(-3), at(-1)]), persist: jest.fn() };
    const providers = { fetchHistory: jest.fn() };
    const service = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);
    const result = await service.list({ symbol: 'XAUUSD', interval: '1m', limit: 40 } as never);
    expect(providers.fetchHistory).not.toHaveBeenCalled();
    expect(result.dataState).toBe('LIVE');
  });

  it('never writes provider history for an explicitly bounded historical range', async () => {
    const stale = { observedAt: new Date('2024-01-01').toISOString() };
    const klines = { list: jest.fn().mockResolvedValue([stale]), persist: jest.fn() };
    const providers = { fetchHistory: jest.fn() };
    const service = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);

    await service.list({ symbol: 'BTCUSDT', interval: '1m', limit: 40, from: '2024-01-01T00:00:00Z' } as never);
    expect(providers.fetchHistory).not.toHaveBeenCalled();
    expect(klines.persist).not.toHaveBeenCalled();
  });

  it('treats a higher-timeframe aggregate updated within the 1m cadence as live', async () => {
    const now = Date.parse('2026-09-14T12:34:00.000Z');
    jest.spyOn(Date, 'now').mockReturnValue(now);
    const candle = {
      symbol: 'BTCUSDT', interval: '5m', openTime: new Date('2026-09-14T12:30:00.000Z'),
      closeTime: new Date('2026-09-14T12:32:59.999Z'), open: '100', high: '110', low: '98', close: '107',
      volume: '6', provider: 'binance-spot', source: 'derived:1m-aggregation',
      observedAt: new Date(now - 60_000).toISOString(), receivedAt: new Date(now - 60_000).toISOString(),
    };
    const klines = { list: jest.fn().mockResolvedValue([candle]), persist: jest.fn() };
    const providers = { fetchHistory: jest.fn() };
    const queryService = new MarketKlineQueryService(klines as never, providers as never, { hasUnresolvedClosedMinute: () => false } as never);

    await expect(queryService.list({ symbol: 'BTCUSDT', interval: '5m', limit: 40 } as never)).resolves.toMatchObject({ dataState: 'LIVE' });
    expect(providers.fetchHistory).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

});
