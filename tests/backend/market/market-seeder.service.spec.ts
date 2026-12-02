import { MarketSeederService } from "../../../backend/src/market/market-seeder.service";

describe('MarketSeederService reconciliation gate', () => {
  const originalBackfill = process.env.MARKET_BACKFILL_ON_STARTUP;

  afterEach(() => {
    process.env.MARKET_BACKFILL_ON_STARTUP = originalBackfill;
    jest.restoreAllMocks();
  });

  it('persists finalized REST minutes but never materializes an unfinished Binance bar', async () => {
    const now = Date.now();
    const completedOpen = now - 120_000;
    const currentOpen = Math.floor(now / 60_000) * 60_000;
    const historical = [completedOpen, '1', '2', '1', '2', '4', completedOpen + 59_999, '0', 1, '0', '0'];
    const unfinished = [currentOpen, '2', '3', '1', '2', '5', currentOpen + 59_999, '0', 1, '0', '0'];
    const persist = jest.fn().mockResolvedValue(undefined);
    const adapter = {
      isEnabled: jest.fn().mockReturnValue(true),
      configuredSymbols: jest.fn().mockReturnValue(['BTCUSDT']),
      fetchKlines: jest.fn().mockResolvedValue([historical, unfinished]),
    };
    const service = new MarketSeederService(
      { ensureCatalog: jest.fn() } as never,
      { persist } as never,
      adapter as never,
    );
    await expect(service.syncMarketData()).resolves.toEqual({ state: 'COMPLETE' });
    expect(persist).toHaveBeenCalledTimes(1);
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({
      symbol: 'BTCUSDT',
      source: 'binance:rest:kline',
      closeTime: new Date(completedOpen + 59_999),
      observedAt: new Date(completedOpen + 59_999),
    }));
  });

  it('shares one in-flight catalog reconciliation across startup consumers', async () => {
    process.env.MARKET_BACKFILL_ON_STARTUP = 'false';
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const marketAuthority = { ensureCatalog: jest.fn().mockReturnValue(gate) };
    const service = new MarketSeederService(
      marketAuthority as never,
      { persist: jest.fn() } as never,
      { isEnabled: jest.fn().mockReturnValue(false) } as never,
    );

    service.onModuleInit();
    const consumerWait = service.ensureReconciled();
    expect(marketAuthority.ensureCatalog).toHaveBeenCalledTimes(1);
    release();
    await consumerWait;
    expect(marketAuthority.ensureCatalog).toHaveBeenCalledTimes(1);
  });
});
