import { jest } from '@jest/globals';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MarketAuthorityService } from "../../../backend/src/market/market-authority.service";
import { MarketAssetMetadataService } from "../../../backend/src/market/market-asset-metadata.service";
import { MarketProviderRouterService } from "../../../backend/src/market/market-provider-router.service";
import { MarketPublicController } from "../../../backend/src/market/market-public.controller";

describe('MarketPublicController asset detail', () => {
  it('adds metadata to the existing canonical asset and leaves the list path untouched', async () => {
    const asset = { symbol: 'AAPLUSDT', category: 'stock', canonicalAssetId: 'stock:AAPL' };
    const details = { companyName: 'Apple Inc.', status: 'FRESH' };
    const authority = {
      getAsset: jest.fn<() => Promise<typeof asset>>().mockResolvedValue(asset),
      getAssets: jest.fn<() => Promise<typeof asset[]>>().mockResolvedValue([asset]),
    };
    const metadata = { getProfile: jest.fn<() => Promise<typeof details>>().mockResolvedValue(details) };
    const providers = {};

    const controller = new MarketPublicController(
      authority as unknown as MarketAuthorityService,
      providers as MarketProviderRouterService,
      metadata as unknown as MarketAssetMetadataService,
    );

    await expect(controller.getAsset('AAPLUSDT')).resolves.toEqual({ ...asset, details });
    await expect(controller.listAssets()).resolves.toEqual([asset]);
    expect(authority.getAsset).toHaveBeenCalledWith('AAPLUSDT');
    expect(metadata.getProfile).toHaveBeenCalledWith(asset);
    expect(authority.getAssets).toHaveBeenCalledTimes(1);
  });

  it('accepts a canonical ticker and enriches the resolved market pair', async () => {
    const asset = { symbol: 'BTCUSDT', category: 'crypto', canonicalAssetId: 'crypto:btc' };
    const details = { projectName: 'Bitcoin', status: 'FRESH' };
    const authority = { getAsset: jest.fn<() => Promise<typeof asset>>().mockResolvedValue(asset) };
    const metadata = { getProfile: jest.fn<() => Promise<typeof details>>().mockResolvedValue(details) };
    const controller = new MarketPublicController(
      authority as unknown as MarketAuthorityService,
      {} as MarketProviderRouterService,
      metadata as unknown as MarketAssetMetadataService,
    );

    await expect(controller.getAsset('BTC')).resolves.toEqual({ ...asset, details });
    expect(authority.getAsset).toHaveBeenCalledWith('BTC');
    expect(metadata.getProfile).toHaveBeenCalledWith(asset);
  });

  it('rejects malformed symbols at the HTTP boundary before calling the market authority', async () => {
    const authority = { getAsset: jest.fn<() => Promise<null>>().mockResolvedValue(null) };
    const metadata = { getProfile: jest.fn() };
    const controller = new MarketPublicController(
      authority as unknown as MarketAuthorityService,
      {} as MarketProviderRouterService,
      metadata as unknown as MarketAssetMetadataService,
    );

    await expect(controller.getAsset('B@TC')).rejects.toBeInstanceOf(BadRequestException);
    expect(authority.getAsset).not.toHaveBeenCalled();
    expect(metadata.getProfile).not.toHaveBeenCalled();
  });

  it('returns not found for a well-formed symbol outside the canonical catalog', async () => {
    const authority = { getAsset: jest.fn<() => Promise<null>>().mockResolvedValue(null) };
    const metadata = { getProfile: jest.fn() };
    const controller = new MarketPublicController(
      authority as unknown as MarketAuthorityService,
      {} as MarketProviderRouterService,
      metadata as unknown as MarketAssetMetadataService,
    );

    await expect(controller.getAsset('ZZZZZZ')).rejects.toBeInstanceOf(NotFoundException);
    expect(metadata.getProfile).not.toHaveBeenCalled();
  });
});

describe('bounded reference trade-gap lookup', () => {
  it('keeps the default recent path and selects exact ID recovery only when requested', async () => {
    const recent = jest.fn(async () => [{ id: 'recent' }]);
    const gap = jest.fn(async () => [{ id: 'binance:BTCUSDT:101' }]);
    const controller = new MarketPublicController({} as never,
      { fetchTrades: recent, fetchTradeGap: gap } as never, {} as never);
    await expect(controller.trades('BTCUSDT', undefined, '2')).resolves.toEqual([{ id: 'recent' }]);
    await expect(controller.trades('BTC/USDT', undefined, '2', '101')).resolves.toEqual([{ id: 'binance:BTCUSDT:101' }]);
    expect(gap).toHaveBeenCalledWith('BTCUSDT', 101, 2);
    await expect(controller.trades('BTCUSDT', undefined, '2', '9007199254740991')).rejects.toBeInstanceOf(BadRequestException);
    await expect(controller.trades('BTCUSDT', undefined, '2', '1e3')).rejects.toBeInstanceOf(BadRequestException);
    expect(gap).toHaveBeenCalledTimes(1);
  });

  it('coalesces identical browser requests and does not run an overlapping recovery for the same pair', async () => {
    let finish!: (result: unknown[]) => void;
    const pending = new Promise<unknown[]>(resolve => { finish = resolve; });
    const binance = { supports: () => true, isEnabled: () => true, fetchTradeGap: jest.fn(() => pending) };
    const db = { marketProviderConfig: { findFirst: jest.fn(async () => ({ key: 'binance-spot' })) } };
    const router = Reflect.construct(MarketProviderRouterService,
      [binance, ...new Array(15).fill({}), db]) as MarketProviderRouterService;
    const first = router.fetchTradeGap('BTCUSDT', 101, 2);
    const second = router.fetchTradeGap('BTCUSDT', 101, 2);
    await expect(router.fetchTradeGap('BTCUSDT', 102, 2)).resolves.toBeNull();
    finish([{ id: 'binance:BTCUSDT:101' }]);
    expect(await first).toEqual(await second);
    expect(binance.fetchTradeGap).toHaveBeenCalledTimes(1);
    expect(db.marketProviderConfig.findFirst).toHaveBeenCalledTimes(1);
  });
});
