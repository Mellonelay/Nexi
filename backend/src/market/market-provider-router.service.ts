import { Injectable, Logger } from '@nestjs/common';
import { BinanceSpotAdapter } from './binance-spot.adapter';
import type { BinanceMarketTrade } from './binance-spot.adapter';
import type { MarketDepthSnapshot } from './market-provider.adapter';
import { MarketProviderAdapter, MarketProviderEvent, MarketProviderRuntimeSymbol } from './market-provider.adapter';
import type { MarketKlineInput, MarketKlineInterval } from './market-kline.contract';
import { SqlitePrismaService } from '../sqlite/sqlite-prisma.service';
import { getMarketSourcePolicy, getProviderMapping, installRuntimeProviderMappings } from './market-source-registry';
import { MetalsApiMarketAdapter } from './metals-api-market.adapter';
import { MetalpriceApiMarketAdapter } from './metalprice-api-market.adapter';
import { OandaMarketAdapter } from './oanda-market.adapter';
import { FawazCurrencyMarketAdapter } from './fawaz-currency-market.adapter';
import { RzzroIndustrialMetalsMarketAdapter } from './rzzro-industrial-metals-market.adapter';
import { YahooMarketAdapter } from './yahoo-market.adapter';
import { BiquoteMarketAdapter } from './biquote-market.adapter';
import { MoexUsdRubAdapter } from './moex-usdrub.adapter';
import { CoinGeckoMarketAdapter } from './coingecko-market.adapter';
import { CoinMarketCapMarketAdapter } from './coinmarketcap-market.adapter';
import { OkxMarketAdapter, BitgetMarketAdapter, HtxMarketAdapter, BybitMarketAdapter, GateMarketAdapter } from './public-exchange-market.adapter';

@Injectable()
export class MarketProviderRouterService {
  private readonly logger = new Logger(MarketProviderRouterService.name);
  private readonly adapters: readonly MarketProviderAdapter[];
  private readonly activeProviders = new Set<string>();
  private lifecycleGeneration = 0;
  private startingGeneration?: number;
  private stopping = false;
  private tradeGapActive = 0;
  private nextTradeGapAt = 0;
  private readonly tradeGapBySymbol = new Map<string, {
    fromId: number; limit: number; expiresAt: number; result: Promise<BinanceMarketTrade[] | null>;
  }>();

  constructor(
    private readonly binance: BinanceSpotAdapter,
    oanda: OandaMarketAdapter,
    metalsApi: MetalsApiMarketAdapter,
    metalpriceApi: MetalpriceApiMarketAdapter,
    fawazCurrency: FawazCurrencyMarketAdapter,
    rzzroIndustrialMetals: RzzroIndustrialMetalsMarketAdapter,
    yahoo: YahooMarketAdapter,
    biquote: BiquoteMarketAdapter,
    moex: MoexUsdRubAdapter,
    coingecko: CoinGeckoMarketAdapter,
    coinmarketcap: CoinMarketCapMarketAdapter,
    okx: OkxMarketAdapter,
    bitget: BitgetMarketAdapter,
    htx: HtxMarketAdapter,
    bybit: BybitMarketAdapter,
    gate: GateMarketAdapter,
    private readonly d1: SqlitePrismaService,
  ) {
    this.adapters = [binance, moex, biquote, yahoo, coingecko, coinmarketcap, oanda, metalsApi, metalpriceApi, fawazCurrency, rzzroIndustrialMetals, okx, bitget, htx, bybit, gate];
  }

  referencePriceFormat(symbol: string, provider: string | null | undefined) {
    if (!provider || !getProviderMapping(symbol, provider)) return undefined;
    const adapter = this.adapters.find((candidate) => candidate.provider === provider && candidate.isEnabled());
    return adapter?.referencePriceFormat?.(symbol);
  }

  async start(onEvent: (event: MarketProviderEvent) => void): Promise<boolean> {
    if (this.stopping) return false;
    if (this.activeProviders.size > 0) return true;
    if (this.startingGeneration === this.lifecycleGeneration) return false;
    const generation = ++this.lifecycleGeneration;
    this.startingGeneration = generation;
    try {
      return await this.startProviders(onEvent, generation);
    } finally {
      if (this.startingGeneration === generation) this.startingGeneration = undefined;
    }
  }

  private async startProviders(onEvent: (event: MarketProviderEvent) => void, generation: number): Promise<boolean> {
    const runtimePolicy = await this.loadRuntimePolicy(generation);
    if (generation !== this.lifecycleGeneration) return false;
    const configured = runtimePolicy.size > 0 ? [...runtimePolicy.keys()] : this.configuredProviders();
    const selected = this.adapters.filter((adapter) => configured.includes(adapter.provider));
    if (selected.length === 0) {
      this.logger.warn(`Configured market provider is unsupported or missing: ${configured.join(', ') || 'missing'}.`);
      return false;
    }
    let started = false;
    for (const adapter of selected) {
      const symbols = runtimePolicy.get(adapter.provider);
      if (symbols) adapter.configure?.(symbols);
      if (!adapter.isEnabled()) continue;
      await adapter.start((event) => {
        if (generation === this.lifecycleGeneration) onEvent(event);
      });
      if (generation !== this.lifecycleGeneration) return false;
      this.activeProviders.add(adapter.provider);
      started = true;
    }
    this.logger.log(`Active market providers: ${[...this.activeProviders].join(', ') || 'none'}.`);
    return started;
  }

  async fetchHistory(symbol: string, interval: MarketKlineInterval, limit: number): Promise<MarketKlineInput[]> {
    const normalized = symbol.trim().toUpperCase().replaceAll('/', '');
    const candidates = await this.historyCandidates(normalized);
    for (const provider of candidates) {
      const adapter = this.adapters.find((candidate) => candidate.provider === provider);
      const mapping = getProviderMapping(normalized, provider);
      if (!adapter?.fetchHistory || !mapping?.klineSupported) continue;
      try {
        const rows = await adapter.fetchHistory(normalized, interval, limit);
        if (rows.length > 0) {
          this.logger.log(`Market history ${normalized} ${interval}: ${rows.length} row(s) from ${provider}.`);
          return rows;
        }
      } catch (error) {
        this.logger.warn(`Market history ${normalized} ${interval} failed via ${provider}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
    return [];
  }

  private async historyCandidates(symbol: string): Promise<string[]> {
    if (this.d1.isEnabled()) {
      try {
        const providers = await this.d1.marketProviderConfig.findMany({
          where: { status: 'ACTIVE', supportsKlines: true },
          orderBy: [{ priority: 'asc' }, { key: 'asc' }],
          include: {
            symbols: {
              where: { enabled: true },
              orderBy: { priority: 'asc' },
              include: { pair: { select: { symbol: true, status: true } } },
            },
          },
        });
        return providers
          .flatMap((provider) => provider.symbols
            .filter((mapping) => mapping.pair.status === 'ACTIVE' && mapping.pair.symbol === symbol)
            .map((mapping) => ({ provider: provider.key, mappingPriority: mapping.priority, providerPriority: provider.priority })))
          .sort((a, b) => a.mappingPriority - b.mappingPriority || a.providerPriority - b.providerPriority || a.provider.localeCompare(b.provider))
          .map((entry) => entry.provider);
      } catch (error) {
        this.logger.warn(`D1 market history policy load failed for ${symbol}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
    return getMarketSourcePolicy(symbol)?.providerMappings
      .filter((mapping) => mapping.klineSupported)
      .map((mapping) => mapping.provider) ?? [];
  }

  async stop(): Promise<void> {
    const generation = ++this.lifecycleGeneration;
    this.stopping = true;
    this.activeProviders.clear();
    const results = await Promise.allSettled(this.adapters.map(async (adapter) => adapter.stop()));
    if (generation === this.lifecycleGeneration) this.stopping = false;
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    if (rejected.length > 0) {
      this.logger.warn(`Market provider shutdown completed with ${rejected.length} provider error(s).`);
    }
  }

  isProviderEnabled(provider?: string | null): boolean {
    if (!provider) return false;
    if (this.activeProviders.size > 0) return this.activeProviders.has(provider.trim().toLowerCase());
    return this.configuredProviders().includes(provider.trim().toLowerCase());
  }

  async currentStatus(): Promise<Array<Record<string, unknown>>> {
    const providers = await this.d1.marketProviderConfig.findMany({
      orderBy: [{ priority: 'asc' }, { key: 'asc' }],
      select: {
        key: true, displayName: true, status: true, priority: true,
        supportsQuotes: true, supportsKlines: true, supportsTrades: true, supportsDepth: true,
        symbols: {
          where: { enabled: true },
          select: { providerSymbol: true, pair: { select: { symbol: true, status: true } } },
        },
      },
    });
    return providers.map((provider) => ({
      key: provider.key,
      displayName: provider.displayName,
      status: provider.status,
      priority: provider.priority,
      runtimeActive: this.activeProviders.has(provider.key),
      capabilities: {
        quotes: provider.supportsQuotes,
        klines: provider.supportsKlines,
        trades: provider.supportsTrades,
        depth: provider.supportsDepth,
      },
      symbols: provider.symbols
        .filter((mapping) => mapping.pair.status === 'ACTIVE')
        .map((mapping) => ({ symbol: mapping.pair.symbol, providerSymbol: mapping.providerSymbol })),
    }));
  }

  async fetchDepth(symbolInput: string, limit = 20): Promise<MarketDepthSnapshot | null> {
    return this.fetchMicrostructure<MarketDepthSnapshot>(symbolInput, 'supportsDepth', 'fetchDepth', limit);
  }

  async fetchTrades(symbolInput: string, limit = 50): Promise<unknown | null> {
    return this.fetchMicrostructure<unknown[]>(symbolInput, 'supportsTrades', 'fetchTrades', limit);
  }

  async fetchTradeGap(symbol: string, fromId: number, limit: number): Promise<BinanceMarketTrade[] | null> {
    if (!this.binance.isEnabled() || !this.binance.supports(symbol)) return null;
    const existing = this.tradeGapBySymbol.get(symbol);
    const now = Date.now();
    if (existing && existing.expiresAt > now) {
      return existing.fromId === fromId && existing.limit === limit ? existing.result : null;
    }
    if (this.tradeGapActive >= 2 || this.nextTradeGapAt > now) return null;
    // One work item per configured pair, with a shared rate cap across all browsers.
    this.nextTradeGapAt = now + 500;
    this.tradeGapActive += 1;
    const entry = { fromId, limit, expiresAt: Number.POSITIVE_INFINITY, result: Promise.resolve<BinanceMarketTrade[] | null>(null) };
    this.tradeGapBySymbol.set(symbol, entry);
    entry.result = this.d1.marketProviderConfig.findFirst({
      where: { key: 'binance-spot', status: 'ACTIVE', supportsTrades: true,
        symbols: { some: { enabled: true, pair: { symbol, status: 'ACTIVE' } } } },
      select: { key: true },
    }).then(mapping => mapping ? this.binance.fetchTradeGap(symbol, fromId, limit) : null)
      .catch(() => null).finally(() => {
        entry.expiresAt = Date.now() + 3_000;
        this.tradeGapActive -= 1;
        for (const [pair, item] of this.tradeGapBySymbol) {
          if (item.expiresAt <= Date.now()) this.tradeGapBySymbol.delete(pair);
        }
      });
    return entry.result;
  }

  private async fetchMicrostructure<T>(
    symbolInput: string,
    capability: 'supportsDepth' | 'supportsTrades',
    method: 'fetchDepth' | 'fetchTrades',
    limit: number,
  ): Promise<T | null> {
    const symbol = symbolInput.trim().toUpperCase().replaceAll('/', '');
    const providers = await this.d1.marketProviderConfig.findMany({
      where: {
        status: 'ACTIVE',
        [capability]: true,
        symbols: { some: { enabled: true, pair: { symbol, status: 'ACTIVE' } } },
      },
      orderBy: [{ priority: 'asc' }, { key: 'asc' }],
      select: { key: true },
    });
    for (const provider of providers) {
      const adapter = this.adapters.find((candidate) => candidate.provider === provider.key);
      const operation = adapter?.[method];
      if (!adapter?.isEnabled() || typeof operation !== 'function') continue;
      try {
        return await operation.call(adapter, symbol, limit) as T;
      } catch (error) {
        this.logger.warn(`Market ${method} ${symbol} failed via ${provider.key}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
    return null;
  }

  private configuredProviders(): string[] {
    const multi = process.env.MARKET_PROVIDER_NAMES?.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean) ?? [];
    const legacy = process.env.MARKET_PROVIDER_NAME?.trim().toLowerCase();
    return [...new Set(multi.length ? multi : legacy ? [legacy] : [])];
  }

  private async loadRuntimePolicy(generation: number): Promise<Map<string, MarketProviderRuntimeSymbol[]>> {
    if (!this.d1.isEnabled()) return new Map();
    try {
      const providers = await this.d1.marketProviderConfig.findMany({
        where: { status: 'ACTIVE', supportsQuotes: true },
        orderBy: [{ priority: 'asc' }, { key: 'asc' }],
        include: {
          symbols: {
            where: { enabled: true },
            orderBy: { priority: 'asc' },
            include: { pair: { select: { symbol: true, status: true } } },
          },
        },
      });
      if (generation !== this.lifecycleGeneration) return new Map();
      const allMappings: Array<{ symbol: string; provider: string; providerInstrument: string }> = [];
      const bySymbol = new Map<string, Array<{ provider: string; symbol: string; providerInstrument: string; mappingPriority: number; providerPriority: number }>>();
      for (const provider of providers) {
        for (const mapping of provider.symbols) {
          if (mapping.pair.status !== 'ACTIVE') continue;
          const staticMapping = getMarketSourcePolicy(mapping.pair.symbol)?.providerMappings
            .find((candidate) => candidate.provider === provider.key);
          if (!staticMapping?.quoteSupported) continue;
          const entry = {
            provider: provider.key,
            symbol: mapping.pair.symbol,
            providerInstrument: mapping.providerSymbol,
            mappingPriority: mapping.priority,
            providerPriority: provider.priority,
          };
          allMappings.push(entry);
          const existing = bySymbol.get(entry.symbol) ?? [];
          existing.push(entry);
          bySymbol.set(entry.symbol, existing);
        }
      }
      installRuntimeProviderMappings(allMappings);

      const selected = new Map<string, MarketProviderRuntimeSymbol[]>();
      for (const entries of bySymbol.values()) {
        entries.sort((a, b) => a.mappingPriority - b.mappingPriority || a.providerPriority - b.providerPriority || a.provider.localeCompare(b.provider));
        for (const entry of entries.slice(0, 2)) {
          const symbols = selected.get(entry.provider) ?? [];
          symbols.push({ symbol: entry.symbol, providerInstrument: entry.providerInstrument });
          selected.set(entry.provider, symbols);
        }
      }
      // MOEX remains the primary USD/RUB quote authority. BiQuote is also
      // required as the explicit session oracle when D1 has no BiQuote mapping.
      const biquoteUsdRub = getMarketSourcePolicy('USDRUB')?.providerMappings
        .find((mapping) => mapping.provider === 'biquote' && mapping.quoteSupported);
      const biquoteSymbols = selected.get('biquote') ?? [];
      if (biquoteUsdRub && !biquoteSymbols.some((entry) => entry.symbol === 'USDRUB')) {
        biquoteSymbols.push({ symbol: 'USDRUB', providerInstrument: biquoteUsdRub.instrument });
        selected.set('biquote', biquoteSymbols);
      }
      this.logger.log(`Loaded D1 market policy: ${allMappings.length} callable mapping(s), ${selected.size} active provider(s).`);
      return selected;
    } catch (error) {
      this.logger.warn(`D1 market policy load failed; using bootstrap provider configuration: ${error instanceof Error ? error.message : 'unknown error'}`);
      return new Map();
    }
  }
}
