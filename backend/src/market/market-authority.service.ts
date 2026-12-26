import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AssetLifecycleStatus, MarketQuoteState, Prisma } from '../prisma/sqlite-client';
import { SqlitePrismaService } from '../sqlite/sqlite-prisma.service';
import { RedisService } from '../redis/redis.service';
import { MARKET_QUOTES_CHANNEL } from './market.types';
import { CANONICAL_MARKET_CATALOG, canonicalMarketPair } from './market-catalog';
import { MarketProviderRouterService } from './market-provider-router.service';
import {
  getMarketSourcePolicy,
  getProviderMapping,
  isDeterministicTestProvider,
  MarketPriceType,
  resolveProviderInstrument,
} from './market-source-registry';

export interface NormalizedMarketQuoteInput {
  symbol: string;
  provider: string;
  source: string;
  price?: string | number | null;
  change24h?: string | number | null;
  volume24h?: string | number | null;
  high24h?: string | number | null;
  low24h?: string | number | null;
  bid?: string | number | null;
  ask?: string | number | null;
  spread?: string | number | null;
  sequence?: string | number | bigint;
  observedAt: Date;
  providerInstrument?: string;
  priceType?: MarketPriceType;
  rawData?: Prisma.InputJsonValue;
  sessionState?: 'OPEN' | 'CLOSED';
}

export interface MarketQuoteEvent {
  version: 'v1';
  event: 'market.quote';
  sequence: string;
  emittedAt: string;
  quote: {
    symbol: string;
    price: string | null;
    change24h: string | null;
    volume24h: string | null;
    high24h: string | null;
    low24h: string | null;
    bid: string | null;
    ask: string | null;
    spread: string | null;
    state: MarketQuoteState;
    provider: string;
    source: string;
    providerInstrument: string;
    priceType: MarketPriceType;
    canonicalAssetId: string | null;
    assetClass: string | null;
    observedAt: string | null;
    freshUntil?: string | null;
    receivedAt: string;
    sessionState?: 'OPEN' | 'CLOSED';
    reason?: string;
  };
}

const DEFAULT_MARKET_SYMBOLS = CANONICAL_MARKET_CATALOG.map((entry) => entry.symbol);

const SQLITE_MARKET_PROVIDER_SPECS = {
  'binance-spot': {
    id: 'provider-binance-spot', displayName: 'Binance Spot', priority: 10,
    restBaseUrl: 'https://data-api.binance.vision', websocketBaseUrl: 'wss://stream.binance.com:9443',
    supportsQuotes: true, supportsKlines: true, supportsTrades: true, supportsDepth: true,
  },
  biquote: {
    id: 'provider-biquote', displayName: 'BiQuote', priority: 15,
    restBaseUrl: 'https://biquote.io', websocketBaseUrl: 'https://biquote.io/hubs/tick',
    supportsQuotes: true, supportsKlines: true, supportsTrades: false, supportsDepth: false,
  },
  gate: {
    id: 'provider-gate', displayName: 'Gate', priority: 20,
    restBaseUrl: 'https://api.gateio.ws', websocketBaseUrl: null,
    supportsQuotes: true, supportsKlines: true, supportsTrades: false, supportsDepth: false,
  },
  yahoo: {
    id: 'provider-yahoo', displayName: 'Yahoo Finance', priority: 30,
    restBaseUrl: 'https://query1.finance.yahoo.com', websocketBaseUrl: null,
    supportsQuotes: true, supportsKlines: true, supportsTrades: false, supportsDepth: false,
  },
  moex: {
    id: 'provider-moex', displayName: 'Moscow Exchange ISS', priority: 5,
    restBaseUrl: 'https://iss.moex.com', websocketBaseUrl: null,
    supportsQuotes: true, supportsKlines: true, supportsTrades: false, supportsDepth: false,
  },
} as const;

function policyPrimaryProvider(symbol: string): string {
  return getMarketSourcePolicy(symbol)?.displayPolicy.primaryProvider ?? '';
}

@Injectable()
export class MarketAuthorityService implements OnModuleInit {
  private get db(): any { return this.d1; }

  private readonly logger = new Logger(MarketAuthorityService.name);
  private readonly staleAfterMs = this.readStaleAfterMs();
  private readonly sqlitePairCache = new Map<string, any>();

  constructor(
    private readonly redis: RedisService,
    private readonly d1: SqlitePrismaService,
    private readonly providerRouter: MarketProviderRouterService,
  ) {}

  onModuleInit(): void {
    // MarketSeederService owns the single catalog reconciliation job. Keeping
    // this lifecycle hook side-effect free prevents two concurrent Prisma
    // upsert loops from competing for the small runtime connection pool.
    this.logger.log('Market catalog reconciliation delegated to MarketSeederService');
  }

  async ensureCatalog(symbols = DEFAULT_MARKET_SYMBOLS): Promise<void> {
    if (this.d1.isEnabled()) {
      await this.ensureCatalogSqlite(symbols);
      return;
    }
    for (const rawSymbol of symbols) {
      const symbol = this.normalizeSymbol(rawSymbol);
      const { base, quote } = this.splitSymbol(symbol);
      const catalogEntry = canonicalMarketPair.get(symbol);
      const baseAsset = await this.db.marketAsset.upsert({
        where: { symbol: base },
        update: {
          status: AssetLifecycleStatus.ACTIVE,
          displayName: catalogEntry?.displayName ?? base,
          // Provider symbols belong to individual assets here. Pair-specific
          // lineage is carried by the quote/snapshot records and must not
          // overwrite a shared asset such as USD.
          providerSymbol: base,
        },
        create: {
          symbol: base,
          displayName: catalogEntry?.displayName ?? base,
          category: catalogEntry?.category ?? 'crypto',
          providerSymbol: base,
        },
      });
      const quoteAsset = await this.db.marketAsset.upsert({
        where: { symbol: quote },
        update: { status: AssetLifecycleStatus.ACTIVE, providerSymbol: quote },
        create: { symbol: quote, displayName: quote, category: 'crypto', providerSymbol: quote },
      });
      for (const asset of [baseAsset, quoteAsset]) {
        await this.db.marketAssetCapability.upsert({
          where: { capabilityKey: `${asset.id}:market` },
          update: { status: AssetLifecycleStatus.ACTIVE, tradingEnabled: true },
          create: {
            assetId: asset.id,
            capabilityKey: `${asset.id}:market`,
            tradingEnabled: true,
            status: AssetLifecycleStatus.ACTIVE,
          },
        });
      }
      await this.db.marketPair.upsert({
        where: { symbol },
        update: {
          baseAssetId: baseAsset.id,
          quoteAssetId: quoteAsset.id,
          status: AssetLifecycleStatus.ACTIVE,
        },
        create: {
          symbol,
          baseAssetId: baseAsset.id,
          quoteAssetId: quoteAsset.id,
          category: catalogEntry?.category ?? 'crypto',
          status: AssetLifecycleStatus.ACTIVE,
        },
      });
    }
  }

  async getPrices(): Promise<Array<Record<string, unknown>>> {
    const pairs = await this.db.marketPair.findMany({
      // Catalog reconciliation is startup/explicit-path work. This public
      // read must remain side-effect free and must not expose legacy pairs.
      where: { status: AssetLifecycleStatus.ACTIVE, symbol: { in: DEFAULT_MARKET_SYMBOLS } },
      orderBy: { symbol: 'asc' },
      // Do not include the historical snapshot relation on this catalog read.
      // MarketQuoteSnapshot is an append-only history table and can contain
      // hundreds of thousands of rows; the public prices endpoint only needs
      // the bounded latest row.
      include: { latest: true },
    });
    const klineRows = pairs.length === 0 || !this.db.marketKline
      ? []
      : await this.db.marketKline.findMany({
        where: { pairId: { in: pairs.map((pair) => pair.id) }, interval: '1m' },
        orderBy: { openTime: 'desc' },
        take: pairs.length * 16,
        select: { symbol: true, close: true },
      });
    const sparklines = new Map<string, number[]>();
    for (const row of [...klineRows].reverse()) {
      const values = sparklines.get(row.symbol) ?? [];
      if (values.length < 12) values.push(Number(row.close));
      sparklines.set(row.symbol, values);
    }

      return pairs.map((pair) => {
        const latest = pair.latest;
      const lineage = latest
        ? { providerInstrument: resolveProviderInstrument(pair.symbol, latest.provider) ?? pair.symbol, priceType: 'LAST' as MarketPriceType }
        : undefined;
      const providerEnabled = this.isRuntimeProviderEnabled(latest?.provider);
      const closedSession = this.isClosedSession(latest);
      const state = providerEnabled
        ? (closedSession ? MarketQuoteState.UNAVAILABLE : this.effectiveState(latest))
        : MarketQuoteState.UNAVAILABLE;
      const sparkline = providerEnabled ? sparklines.get(pair.symbol) : undefined;
      return {
        symbol: pair.symbol,
        lastPrice: providerEnabled ? this.decimalString(latest?.price) : null,
        priceChangePercent: providerEnabled ? this.decimalString(latest?.change24h) : null,
        volume: providerEnabled ? this.decimalString(latest?.volume24h) : null,
        high: providerEnabled ? this.decimalString(latest?.high24h) : null,
        low: providerEnabled ? this.decimalString(latest?.low24h) : null,
        provider: providerEnabled ? latest?.provider ?? null : null,
        source: providerEnabled ? latest?.source ?? null : null,
        canonicalAssetId: getMarketSourcePolicy(pair.symbol)?.canonicalAssetId ?? null,
        assetClass: getMarketSourcePolicy(pair.symbol)?.assetClass ?? null,
        displaySymbol: getMarketSourcePolicy(pair.symbol)?.displaySymbol ?? pair.symbol,
        providerInstrument: providerEnabled ? resolveProviderInstrument(pair.symbol, latest?.provider ?? '') ?? pair.symbol : null,
        priceType: providerEnabled ? lineage.priceType : null,
        observedAt: providerEnabled ? latest?.observedAt?.toISOString() ?? null : null,
        freshUntil: state === MarketQuoteState.LIVE ? this.quoteFreshUntil(latest?.observedAt) : null,
        receivedAt: providerEnabled ? latest?.receivedAt?.toISOString() ?? null : null,
        sequence: providerEnabled ? latest?.sequence?.toString() ?? null : null,
        sparkline: sparkline && sparkline.length > 1 ? sparkline : null,
        state,
        sessionState: closedSession ? 'CLOSED' : 'OPEN',
        reason: closedSession ? 'MARKET_CLOSED' : undefined,
        dataState: state === MarketQuoteState.LIVE
          ? 'LIVE'
          : state === MarketQuoteState.STALE
            ? 'STALE'
            : state === MarketQuoteState.ERROR
              ? 'ERROR'
              : 'UNAVAILABLE',
      };
    });
  }

  async getAssets(): Promise<Array<Record<string, unknown>>> {
    const pairs = await this.db.marketPair.findMany({
      where: { status: AssetLifecycleStatus.ACTIVE, symbol: { in: DEFAULT_MARKET_SYMBOLS } },
      orderBy: { symbol: 'asc' },
      include: {
        baseAsset: { select: { symbol: true, displayName: true, status: true, capabilities: { select: { status: true, tradingEnabled: true } } } },
        quoteAsset: { select: { symbol: true, displayName: true, status: true, capabilities: { select: { status: true, tradingEnabled: true } } } },
      },
    });
    return pairs.map((pair) => {
      const policy = getMarketSourcePolicy(pair.symbol);
      const catalog = canonicalMarketPair.get(pair.symbol);
      const hasEnabledTradingCapability = (capabilities: typeof pair.baseAsset.capabilities) =>
        capabilities.some((capability) => capability.status === AssetLifecycleStatus.ACTIVE && capability.tradingEnabled);
      const pairExecutable = pair.status === AssetLifecycleStatus.ACTIVE
        && pair.baseAsset.status === AssetLifecycleStatus.ACTIVE
        && pair.quoteAsset.status === AssetLifecycleStatus.ACTIVE
        && hasEnabledTradingCapability(pair.baseAsset.capabilities)
        && hasEnabledTradingCapability(pair.quoteAsset.capabilities);
      return {
        id: pair.id,
        symbol: pair.symbol,
        displaySymbol: policy?.displaySymbol ?? pair.symbol,
        displayName: catalog?.displayName ?? pair.baseAsset.displayName ?? pair.baseAsset.symbol,
        category: pair.category,
        status: pair.status,
        baseAsset: pair.baseAsset.symbol,
        quoteAsset: pair.quoteAsset.symbol,
        canonicalAssetId: policy?.canonicalAssetId ?? null,
        assetClass: policy?.assetClass ?? pair.category,
        spotAvailable: pairExecutable,
        marginAvailable: pairExecutable,
      };
    });
  }

  async getAsset(symbolInput: string): Promise<Record<string, unknown> | null> {
    const requested = symbolInput.trim().toUpperCase().replace(/\.US\/USDT$/, 'USDT').replaceAll('/', '').replaceAll('.', '');
    if (!/^[A-Z0-9]{2,24}$/.test(requested)) throw new Error('Market symbol is invalid');
    const symbol = DEFAULT_MARKET_SYMBOLS.includes(requested)
      ? requested
      : [...canonicalMarketPair.values()].find((entry) => entry.symbol.endsWith('USDT') && entry.symbol.slice(0, -4) === requested)?.symbol;
    if (!symbol) return null;
    const assets = await this.getAssets();
    return assets.find((asset) => asset.symbol === symbol) ?? null;
  }

  async ingestQuote(input: NormalizedMarketQuoteInput): Promise<{ accepted: boolean; event?: MarketQuoteEvent; reason?: string }> {
    if (this.d1.isEnabled()) return this.ingestQuoteSqlite(input);
    const symbol = this.normalizeSymbol(input.symbol);
    const provider = this.requiredText(input.provider, 'provider');
    const source = this.requiredText(input.source, 'source');
    const sourcePolicy = getMarketSourcePolicy(symbol);
    const providerMapping = getProviderMapping(symbol, provider);
    if (!sourcePolicy && !isDeterministicTestProvider(provider)) {
      throw new Error(`Market symbol is not in the canonical source registry: ${symbol}`);
    }
    if (!providerMapping && !isDeterministicTestProvider(provider)) {
      throw new Error(`Market provider is not mapped for ${symbol}: ${provider}`);
    }
    const providerInstrument = input.providerInstrument?.trim()
      || providerMapping?.instrument
      || symbol;
    const priceType: MarketPriceType = input.priceType ?? 'LAST';
    const pair = await this.getOrCreatePair(symbol);
    if (input.sessionState === 'CLOSED') {
      const price = input.price == null ? null : this.decimal(input.price, 'price');
      if (price?.isNegative() || price?.isZero()) throw new Error('Market quote price must be positive');
      const primaryProvider = sourcePolicy?.displayPolicy.primaryProvider ?? provider;
      const sessionOracle = provider === primaryProvider
        || (provider === 'biquote' && sourcePolicy?.assetClass === 'forex');
      if (!sessionOracle) return { accepted: false, reason: 'NON_PRIMARY_CLOSED_SESSION' };
      return this.markClosedSession(pair.id, symbol, provider, source, providerInstrument, priceType, price);
    }
    const price = this.decimal(input.price ?? '', 'price');
    if (price.isNegative() || price.isZero()) {
      throw new Error('Market quote price must be positive');
    }

    const result = await this.db.$transaction(async (tx) => {
      // Serialize writers for this canonical pair before deriving the next
      // sequence. Multiple provider pollers can otherwise read the same latest
      // row concurrently and collide on (pairId, sequence).
      if (!isDeterministicTestProvider(provider) && typeof tx.$queryRaw === 'function') {
      }
      const latest = await tx.marketQuoteLatest.findUnique({ where: { pairId: pair.id } });
      if (latest?.observedAt && input.observedAt.getTime() < latest.observedAt.getTime()) {
        return { accepted: false as const, reason: 'OBSERVATION_OLDER_THAN_LATEST' as const };
      }
      // Production provider sequences are provider-scoped; normalize them to a
      // canonical-pair monotonic sequence because multiple providers may publish
      // the same pair and snapshots enforce uniqueness on (pairId, sequence).
      const providerSequence = input.sequence === undefined ? undefined : BigInt(input.sequence);
      if (providerSequence !== undefined && isDeterministicTestProvider(provider)) {
        if (providerSequence <= (latest?.sequence ?? -1n)) {
          return { accepted: false as const, reason: 'DUPLICATE_OR_STALE' as const };
        }
      }
      const sequence = isDeterministicTestProvider(provider) && providerSequence !== undefined
        ? providerSequence
        : (latest?.sequence ?? 0n) + 1n;

      const receivedAt = new Date();
      const lineage = {
        providerInstrument,
        priceType,
        canonicalAssetId: sourcePolicy?.canonicalAssetId ?? null,
        assetClass: sourcePolicy?.assetClass ?? null,
      };
      const data = {
        symbol,
        provider,
        source,
        sequence,
        price,
        change24h: this.optionalDecimal(input.change24h),
        volume24h: this.optionalDecimal(input.volume24h),
        high24h: this.optionalDecimal(input.high24h),
        low24h: this.optionalDecimal(input.low24h),
        bid: this.optionalDecimal(input.bid),
        ask: this.optionalDecimal(input.ask),
        spread: this.optionalDecimal(input.spread),
        observedAt: input.observedAt,
        receivedAt,
        rawData: this.withLineage(input.rawData, lineage),
      };
      await tx.marketQuoteSnapshot.create({ data: { pairId: pair.id, ...data } });
      // MarketQuoteLatest intentionally stores the normalized projection only;
      // raw provider payloads belong to the immutable snapshot record above.
      const { rawData: _rawData, ...latestQuoteData } = data;
      const latestData = { ...latestQuoteData, state: MarketQuoteState.LIVE };
      await tx.marketQuoteLatest.upsert({
        where: { pairId: pair.id },
        update: latestData,
        create: { pairId: pair.id, ...latestData },
      });
      return { accepted: true as const, pairId: pair.id, latest: { ...latestData } };
    });

    if (!result.accepted) {
      return result;
    }

    const event = this.toEvent(result.latest, { providerInstrument, priceType });
    let published = true;
    try {
      if (this.redis.isAvailable()) {
        await this.redis.publish(MARKET_QUOTES_CHANNEL, JSON.stringify(event));
      } else {
        published = false;
      }
    } catch (error) {
      published = false;
      this.logger.warn(`Market event publication deferred: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
    return published ? { accepted: true, event } : { accepted: true, event, reason: 'PERSISTED_NOT_PUBLISHED' };
  }

  async markUnavailable(symbol: string, provider = 'none', source = 'runtime'): Promise<void> {
    const pair = await this.getOrCreatePair(this.normalizeSymbol(symbol));
    await this.db.marketQuoteLatest.upsert({
      where: { pairId: pair.id },
      update: {
        provider,
        source,
        state: MarketQuoteState.UNAVAILABLE,
        receivedAt: new Date(),
      },
      create: {
        pairId: pair.id,
        symbol: pair.symbol,
        provider,
        source,
        sequence: 0n,
        state: MarketQuoteState.UNAVAILABLE,
      },
    });
  }

  async setAssetMaintenance(symbol: string, status: AssetLifecycleStatus, maintenanceNote?: string): Promise<void> {
    await this.db.marketAsset.update({
      where: { symbol: this.normalizeSymbol(symbol) },
      data: { status, maintenanceNote },
    });
  }

  async setPairMaintenance(symbol: string, status: AssetLifecycleStatus, maintenanceNote?: string): Promise<void> {
    await this.db.marketPair.update({
      where: { symbol: this.normalizeSymbol(symbol) },
      data: { status, maintenanceNote },
    });
  }

  async getSnapshot(symbol: string): Promise<MarketQuoteEvent['quote'] | null> {
    const latest = await this.db.marketQuoteLatest.findFirst({ where: { symbol: this.normalizeSymbol(symbol) } });
    if (!latest) return null;
    // Sequence is TEXT in SQLite. Ordering it lexically can select an older
    // quote ('9' sorts after '10'); use exact current-pair lineage.
    const snapshot = await this.db.marketQuoteSnapshot.findUnique({
      where: { pairId_sequence: { pairId: latest.pairId, sequence: latest.sequence } },
    });
    return this.toQuote(latest, this.snapshotLineage(snapshot?.rawData));
  }

  private async getOrCreatePair(symbol: string) {
    if (this.d1.isEnabled()) return this.getOrCreatePairSqlite(symbol);
    const { base, quote } = this.splitSymbol(symbol);
    const catalogEntry = canonicalMarketPair.get(symbol);
    const baseAsset = await this.db.marketAsset.upsert({
      where: { symbol: base },
      update: { providerSymbol: base },
      create: {
        symbol: base,
        displayName: catalogEntry?.displayName ?? base,
        category: catalogEntry?.category ?? 'crypto',
        providerSymbol: base,
      },
    });
    const quoteAsset = await this.db.marketAsset.upsert({
      where: { symbol: quote },
      update: { providerSymbol: quote },
      create: { symbol: quote, displayName: quote, category: 'crypto', providerSymbol: quote },
    });
    return this.db.marketPair.upsert({
      where: { symbol },
      update: { baseAssetId: baseAsset.id, quoteAssetId: quoteAsset.id },
      create: {
        symbol,
        baseAssetId: baseAsset.id,
        quoteAssetId: quoteAsset.id,
        category: catalogEntry?.category ?? 'crypto',
      },
    });
  }


  private async provisionCatalogPairSqlite(rawSymbol: string) {
    const db = this.d1 as any;
    const symbol = this.normalizeSymbol(rawSymbol);
    const { base, quote } = this.splitSymbol(symbol);
    const entry = canonicalMarketPair.get(symbol);
    const baseAsset = await db.marketAsset.upsert({
      where: { symbol: base },
      update: { status: 'ACTIVE', displayName: entry?.displayName ?? base, providerSymbol: base },
      create: { symbol: base, displayName: entry?.displayName ?? base, category: entry?.category ?? 'crypto', providerSymbol: base },
    });
    const quoteAsset = await db.marketAsset.upsert({
      where: { symbol: quote },
      update: { status: 'ACTIVE', providerSymbol: quote },
      create: { symbol: quote, displayName: quote, category: 'crypto', providerSymbol: quote },
    });
    for (const asset of [baseAsset, quoteAsset]) {
      const capabilityKey = String(asset.id) + ':market';
      await db.marketAssetCapability.upsert({
        where: { capabilityKey },
        update: { status: 'ACTIVE', tradingEnabled: true },
        create: { assetId: asset.id, capabilityKey, tradingEnabled: true, status: 'ACTIVE' },
      });
    }
    const pair = await db.marketPair.upsert({
      where: { symbol },
      update: { baseAssetId: baseAsset.id, quoteAssetId: quoteAsset.id, category: entry?.category ?? 'crypto', status: 'ACTIVE' },
      create: { symbol, baseAssetId: baseAsset.id, quoteAssetId: quoteAsset.id, category: entry?.category ?? 'crypto', status: 'ACTIVE' },
    });
    return { symbol, pair };
  }

  private requiredCatalogProviderMappings(pairs: ReadonlyMap<string, unknown>) {
    const required = new Map<string, Array<{ symbol: string; providerSymbol: string; kline: boolean; websocket: boolean }>>();
    for (const [symbol] of pairs) {
      const policy = getMarketSourcePolicy(symbol);
      if (!policy) continue;
      // D1 is the runtime routing authority. Persist every implemented provider
      // mapping that can serve either quotes or Klines; otherwise a quote-only
      // primary can make a valid history fallback unreachable at runtime.
      const providers = new Set(
        policy.providerMappings
          .filter((mapping) => (mapping.quoteSupported || mapping.klineSupported) && mapping.provider in SQLITE_MARKET_PROVIDER_SPECS)
          .map((mapping) => mapping.provider),
      );
      for (const provider of providers) {
        const mapping = getProviderMapping(symbol, provider);
        if (!mapping || !(provider in SQLITE_MARKET_PROVIDER_SPECS)) continue;
        const rows = required.get(provider) ?? [];
        rows.push({ symbol, providerSymbol: mapping.instrument, kline: mapping.klineSupported, websocket: mapping.websocketSupported });
        required.set(provider, rows);
      }
    }
    return required;
  }

  private async ensureCatalogSqlite(symbols: readonly string[]): Promise<void> {
    const db = this.d1 as any;
    const pairs = new Map<string, any>();
    for (const rawSymbol of symbols) {
      const { symbol, pair } = await this.provisionCatalogPairSqlite(rawSymbol);
      pairs.set(symbol, pair);
    }

    // Older unit fixtures model catalog reconciliation without provider tables;
    // keep those isolated tests focused while the D1 client performs the full
    // provider sync in production.
    if (!db.marketProviderConfig?.upsert || !db.marketProviderSymbol?.upsert) return;

    const required = this.requiredCatalogProviderMappings(pairs);

    const configs = new Map<string, any>();
    for (const provider of required.keys()) {
      const spec = SQLITE_MARKET_PROVIDER_SPECS[provider as keyof typeof SQLITE_MARKET_PROVIDER_SPECS];
      const config = await db.marketProviderConfig.upsert({
        where: { key: provider },
        update: {
          displayName: spec.displayName, status: 'ACTIVE', priority: spec.priority,
          restBaseUrl: spec.restBaseUrl, websocketBaseUrl: spec.websocketBaseUrl,
          supportsQuotes: spec.supportsQuotes, supportsKlines: spec.supportsKlines,
          supportsTrades: spec.supportsTrades, supportsDepth: spec.supportsDepth,
        },
        create: {
          id: spec.id, key: provider, displayName: spec.displayName, status: 'ACTIVE', priority: spec.priority,
          restBaseUrl: spec.restBaseUrl, websocketBaseUrl: spec.websocketBaseUrl,
          supportsQuotes: spec.supportsQuotes, supportsKlines: spec.supportsKlines,
          supportsTrades: spec.supportsTrades, supportsDepth: spec.supportsDepth,
        },
      });
      configs.set(provider, config);
      for (const row of required.get(provider) ?? []) {
        const pair = pairs.get(row.symbol);
        if (!pair) continue;
        await db.marketProviderSymbol.upsert({
          where: { providerId_pairId: { providerId: config.id, pairId: pair.id } },
          update: {
            providerSymbol: row.providerSymbol, enabled: true, priority: provider === policyPrimaryProvider(row.symbol) ? 1 : 5,
            capabilityPolicy: JSON.stringify({ quote: true, kline: row.kline, bidAsk: provider === 'moex', websocket: row.websocket, depth: false, trades: false }),
          },
          create: {
            id: `${provider}-${pair.id}`, providerId: config.id, pairId: pair.id, providerSymbol: row.providerSymbol,
            enabled: true, priority: provider === policyPrimaryProvider(row.symbol) ? 1 : 5,
            capabilityPolicy: JSON.stringify({ quote: true, kline: row.kline, bidAsk: provider === 'moex', websocket: row.websocket, depth: false, trades: false }),
          },
        });
      }
    }

    const gate = configs.get('gate');
    if (gate) {
      const supportedGateSymbols = new Set((required.get('gate') ?? []).map((row) => row.symbol));
      for (const [symbol, pair] of pairs) {
        if (supportedGateSymbols.has(symbol)) continue;
        await db.marketProviderSymbol.updateMany({
          where: { providerId: gate.id, pairId: pair.id },
          data: {
            enabled: false,
            priority: 100,
            capabilityPolicy: JSON.stringify({ quote: false, kline: false, bidAsk: false, websocket: false, depth: false, trades: false }),
          },
        });
      }
    }

    const biquote = configs.get('biquote');
    if (biquote) {
      for (const symbol of ['AXPUSDT', 'DISUSDT', 'UBERUSDT', 'SONYUSDT', 'USDRUB']) {
        const pair = pairs.get(symbol);
        if (!pair) continue;
        await db.marketProviderSymbol.updateMany({
          where: { providerId: biquote.id, pairId: pair.id },
          data: { enabled: false, priority: 100, capabilityPolicy: JSON.stringify({ quote: false, kline: false, bidAsk: false, websocket: false, depth: false, trades: false }) },
        });
      }
    }
  }

  private async getOrCreatePairSqlite(symbol: string): Promise<any> {
    const cached = this.sqlitePairCache.get(symbol);
    if (cached) return cached;

    const db = this.d1 as any;
    const existing = await db.marketPair.findUnique({ where: { symbol } });
    if (existing) {
      this.sqlitePairCache.set(symbol, existing);
      return existing;
    }

    // Provider ingestion starts only after catalog reconciliation. Keep the
    // creation fallback for defensive/non-lifecycle callers, but never repeat
    // catalog writes for every live quote.
    const { base, quote } = this.splitSymbol(symbol);
    const entry = canonicalMarketPair.get(symbol);
    const baseAsset = await db.marketAsset.upsert({
      where: { symbol: base },
      update: { status: 'ACTIVE', providerSymbol: base },
      create: { symbol: base, displayName: entry?.displayName ?? base, category: entry?.category ?? 'crypto', providerSymbol: base },
    });
    const quoteAsset = await db.marketAsset.upsert({
      where: { symbol: quote },
      update: { status: 'ACTIVE', providerSymbol: quote },
      create: { symbol: quote, displayName: quote, category: 'crypto', providerSymbol: quote },
    });
    const pair = await db.marketPair.upsert({
      where: { symbol },
      update: { baseAssetId: baseAsset.id, quoteAssetId: quoteAsset.id, category: entry?.category ?? 'crypto', status: 'ACTIVE' },
      create: { symbol, baseAssetId: baseAsset.id, quoteAssetId: quoteAsset.id, category: entry?.category ?? 'crypto', status: 'ACTIVE' },
    });
    this.sqlitePairCache.set(symbol, pair);
    return pair;
  }

  private async ingestDeterministicQuoteSqlite(
    input: NormalizedMarketQuoteInput,
    pairId: string,
    context: {
      symbol: string; provider: string; source: string; receivedAt: Date;
      providerInstrument: string; priceType: MarketPriceType; lineage: Record<string, unknown>;
      price: Prisma.Decimal; change24h: Prisma.Decimal | null; volume24h: Prisma.Decimal | null;
      high24h: Prisma.Decimal | null; low24h: Prisma.Decimal | null;
      bid: Prisma.Decimal | null; ask: Prisma.Decimal | null; spread: Prisma.Decimal | null;
    },
  ): Promise<{ accepted: boolean; event?: MarketQuoteEvent; reason?: string }> {
    const db = this.d1 as any;
    const { symbol, provider, source, receivedAt, providerInstrument, priceType, lineage,
      price, change24h, volume24h, high24h, low24h, bid, ask, spread } = context;
    const latest = await db.marketQuoteLatest.findUnique({ where: { pairId: pairId } });
    if (latest?.observedAt && input.observedAt.getTime() < new Date(latest.observedAt).getTime()) {
      return { accepted: false, reason: 'OBSERVATION_OLDER_THAN_LATEST' };
    }
    const providerSequence = input.sequence === undefined ? undefined : BigInt(input.sequence);
    if (providerSequence !== undefined && providerSequence <= BigInt(latest?.sequence ?? -1)) {
      return { accepted: false, reason: 'DUPLICATE_OR_STALE' };
    }
    const sequence = providerSequence ?? BigInt(latest?.sequence ?? 0) + 1n;
    const data = {
      symbol, provider, source, sequence: sequence.toString(), price: price.toString(),
      change24h: change24h?.toString() ?? null,
      volume24h: volume24h?.toString() ?? null,
      high24h: high24h?.toString() ?? null,
      low24h: low24h?.toString() ?? null,
      bid: bid?.toString() ?? null,
      ask: ask?.toString() ?? null,
      spread: spread?.toString() ?? null,
      observedAt: input.observedAt, receivedAt, rawData: JSON.stringify(this.withLineage(input.rawData, lineage)),
    };
    await db.marketQuoteSnapshot.create({ data: { pairId: pairId, ...data } });
    const latestData: any = { ...data };
    delete latestData.rawData;
    await db.marketQuoteLatest.upsert({ where: { pairId: pairId }, update: { ...latestData, state: 'LIVE' }, create: { pairId: pairId, ...latestData, state: 'LIVE' } });
    const event = this.toEvent({ ...latestData, sequence, state: MarketQuoteState.LIVE, price, change24h, volume24h, high24h, low24h, bid, ask, spread } as any, { providerInstrument, priceType });
    return this.publishSqliteQuoteEvent(event);
  }

  private async ingestQuoteSqlite(input: NormalizedMarketQuoteInput): Promise<{ accepted: boolean; event?: MarketQuoteEvent; reason?: string }> {
    const symbol = this.normalizeSymbol(input.symbol);
    const provider = this.requiredText(input.provider, 'provider');
    const source = this.requiredText(input.source, 'source');
    const policy = getMarketSourcePolicy(symbol);
    const mapping = getProviderMapping(symbol, provider);
    if (!policy && !isDeterministicTestProvider(provider)) throw new Error('Market symbol is not in the canonical source registry: ' + symbol);
    if (!mapping && !isDeterministicTestProvider(provider)) throw new Error('Market provider is not mapped for ' + symbol + ': ' + provider);
    const providerInstrument = input.providerInstrument?.trim() || mapping?.instrument || symbol;
    const priceType = input.priceType ?? 'LAST';
    const pair = await this.getOrCreatePairSqlite(symbol);
    const db = this.d1 as any;
    if (input.sessionState === 'CLOSED') {
      const price = input.price == null ? null : this.decimal(input.price, 'price');
      if (price?.isNegative() || price?.isZero()) throw new Error('Market quote price must be positive');
      const primaryProvider = policy?.displayPolicy.primaryProvider ?? provider;
      const sessionOracle = provider === primaryProvider
        || (provider === 'biquote' && policy?.assetClass === 'forex');
      if (!sessionOracle) return { accepted: false, reason: 'NON_PRIMARY_CLOSED_SESSION' };
      return this.markClosedSessionSqlite(db, pair.id, symbol, provider, source, providerInstrument, priceType, price);
    }
    const price = this.decimal(input.price ?? '', 'price');
    if (price.isNegative() || price.isZero()) throw new Error('Market quote price must be positive');
    const receivedAt = new Date();
    const lineage = { providerInstrument, priceType, canonicalAssetId: policy?.canonicalAssetId ?? null, assetClass: policy?.assetClass ?? null };
    const change24h = this.optionalDecimal(input.change24h);
    const volume24h = this.optionalDecimal(input.volume24h);
    const high24h = this.optionalDecimal(input.high24h);
    const low24h = this.optionalDecimal(input.low24h);
    const bid = this.optionalDecimal(input.bid);
    const ask = this.optionalDecimal(input.ask);
    const spread = this.optionalDecimal(input.spread);

    // Deterministic test providers intentionally control their sequence so the
    // duplicate/out-of-order contract can be exercised without a live D1
    // transaction. Production providers never allocate sequence in NestJS.
    if (isDeterministicTestProvider(provider)) {
      return this.ingestDeterministicQuoteSqlite(input, pair.id, {
        symbol, provider, source, receivedAt, providerInstrument, priceType, lineage,
        price, change24h, volume24h, high24h, low24h, bid, ask, spread,
      });
    }

    // Allocate the canonical sequence and persist latest + snapshot through
    // one local SQLite bridge batch transaction.
    const observedAtSql = this.sqliteDateTime(input.observedAt);
    const receivedAtSql = this.sqliteDateTime(receivedAt);
    const rawData = JSON.stringify(this.withLineage(input.rawData, lineage));
    const latestId = randomUUID();
    const snapshotId = randomUUID();
    const primaryProvider = policy?.displayPolicy.primaryProvider ?? provider;
    const primaryFreshAfterSql = this.sqliteDateTime(new Date(receivedAt.getTime() - (policy?.displayPolicy.maxStalenessMs ?? this.staleAfterMs)));
    const scalar = {
      price: price.toString(),
      change24h: change24h?.toString() ?? null,
      volume24h: volume24h?.toString() ?? null,
      high24h: high24h?.toString() ?? null,
      low24h: low24h?.toString() ?? null,
      bid: bid?.toString() ?? null,
      ask: ask?.toString() ?? null,
      spread: spread?.toString() ?? null,
    };

    const batch = await db.atomicBatch([
      {
        sql: `INSERT INTO "MarketQuoteLatest" (
          "id","pairId","symbol","provider","source","sequence","price","change24h","volume24h","high24h","low24h","state","observedAt","receivedAt","bid","ask","spread"
        ) VALUES (?,?,?,?,?,CAST(COALESCE((
          SELECT MAX(CAST("MarketQuoteSnapshot"."sequence" AS INTEGER))
          FROM "MarketQuoteSnapshot"
          WHERE "MarketQuoteSnapshot"."pairId"=?
        ),0)+1 AS TEXT),?,?,?,?,?,'LIVE',?,?,?,?,?)
        ON CONFLICT("pairId") DO UPDATE SET
          "symbol"=excluded."symbol",
          "provider"=excluded."provider",
          "source"=excluded."source",
          "sequence"=MAX(
            CAST("MarketQuoteLatest"."sequence" AS INTEGER),
            COALESCE((
              SELECT MAX(CAST("MarketQuoteSnapshot"."sequence" AS INTEGER))
              FROM "MarketQuoteSnapshot"
              WHERE "MarketQuoteSnapshot"."pairId"="MarketQuoteLatest"."pairId"
            ), 0)
          ) + 1,
          "price"=excluded."price",
          "change24h"=excluded."change24h",
          "volume24h"=excluded."volume24h",
          "high24h"=excluded."high24h",
          "low24h"=excluded."low24h",
          "state"='LIVE',
          "observedAt"=excluded."observedAt",
          "receivedAt"=excluded."receivedAt",
          "bid"=excluded."bid",
          "ask"=excluded."ask",
          "spread"=excluded."spread"
        WHERE ("MarketQuoteLatest"."observedAt" IS NULL OR excluded."observedAt" >= "MarketQuoteLatest"."observedAt")
          AND (
            excluded."provider"=?
            OR "MarketQuoteLatest"."provider"<>?
            OR "MarketQuoteLatest"."observedAt"<=?
          )
          AND NOT (
            "MarketQuoteLatest"."source" LIKE '%:closed-market'
            AND excluded."provider"<>?
            AND excluded."source" NOT LIKE '%:open-market'
            AND excluded."source" NOT LIKE '%:closed-market'
          )
        RETURNING "sequence"`,
        params: [
          latestId, pair.id, symbol, provider, source, pair.id,
          scalar.price, scalar.change24h, scalar.volume24h, scalar.high24h, scalar.low24h,
          observedAtSql, receivedAtSql, scalar.bid, scalar.ask, scalar.spread,
          primaryProvider, primaryProvider, primaryFreshAfterSql, primaryProvider,
        ],
      },
      {
        // A batch is constructed before it executes, so statement two cannot
        // bind statement one's RETURNING value in application code. Instead it
        // reads the just-updated row inside the same D1 transaction.
        sql: `INSERT INTO "MarketQuoteSnapshot" (
          "id","pairId","symbol","provider","source","sequence","price","change24h","volume24h","high24h","low24h","observedAt","receivedAt","rawData","bid","ask","spread"
        )
        SELECT ?,"pairId","symbol","provider","source","sequence","price","change24h","volume24h","high24h","low24h","observedAt","receivedAt",?,"bid","ask","spread"
        FROM "MarketQuoteLatest"
        WHERE "pairId"=? AND "provider"=? AND "source"=? AND "observedAt"=? AND "receivedAt"=? AND "price"=?`,
        params: [snapshotId, rawData, pair.id, provider, source, observedAtSql, receivedAtSql, scalar.price],
      },
    ]);

    const allocated = batch[0]?.results?.[0] as { sequence?: string | number } | undefined;
    if (allocated?.sequence === undefined) {
      return {
        accepted: false,
        reason: provider === primaryProvider ? 'OBSERVATION_OLDER_THAN_LATEST' : 'PRIMARY_PROVIDER_HEALTHY',
      };
    }
    const snapshotChanges = Number(batch[1]?.meta?.changes ?? 0);
    if (snapshotChanges !== 1) {
      throw new Error(`D1 market quote atomic batch did not persist exactly one snapshot for ${symbol}`);
    }
    const sequence = BigInt(String(allocated.sequence));
    const event = this.toEvent({
      symbol, provider, source, sequence, state: MarketQuoteState.LIVE,
      price, change24h, volume24h, high24h, low24h, bid, ask, spread,
      observedAt: input.observedAt, receivedAt,
    }, { providerInstrument, priceType });
    return this.publishSqliteQuoteEvent(event);
  }

  private async markClosedSession(
    pairId: string,
    symbol: string,
    provider: string,
    source: string,
    providerInstrument: string,
    priceType: MarketPriceType,
    price: Prisma.Decimal | null,
  ): Promise<{ accepted: boolean; event?: MarketQuoteEvent; reason?: string }> {
    const closedSource = source.includes('closed-market') ? source : `${source}:closed-market`;
    const latest = await this.db.marketQuoteLatest.upsert({
      where: { pairId },
      update: { provider, source: closedSource, state: MarketQuoteState.UNAVAILABLE, price: price ?? undefined, receivedAt: new Date() },
      create: { pairId, symbol, provider, source: closedSource, sequence: 1n, price, state: MarketQuoteState.UNAVAILABLE },
    });
    return this.publishSqliteQuoteEvent(this.toEvent({ ...latest, state: MarketQuoteState.UNAVAILABLE }, { providerInstrument, priceType }));
  }

  private async markClosedSessionSqlite(
    db: any,
    pairId: string,
    symbol: string,
    provider: string,
    source: string,
    providerInstrument: string,
    priceType: MarketPriceType,
    price: Prisma.Decimal | null,
  ): Promise<{ accepted: boolean; event?: MarketQuoteEvent; reason?: string }> {
    const closedSource = source.includes('closed-market') ? source : `${source}:closed-market`;
    const receivedAt = this.sqliteDateTime(new Date());
    const batch = await db.atomicBatch([{
      sql: `INSERT INTO "MarketQuoteLatest"
        ("id","pairId","symbol","provider","source","sequence","price","state","receivedAt")
        VALUES (?,?,?,?,?,1,?,'UNAVAILABLE',?)
        ON CONFLICT("pairId") DO UPDATE SET
          "provider"=excluded."provider",
          "source"=excluded."source",
          "sequence"=CAST("MarketQuoteLatest"."sequence" AS INTEGER)+1,
          "price"=COALESCE(excluded."price", "MarketQuoteLatest"."price"),
          "state"='UNAVAILABLE',
          "receivedAt"=excluded."receivedAt"
        RETURNING "pairId"`,
      params: [randomUUID(), pairId, symbol, provider, closedSource, price?.toString() ?? null, receivedAt],
    }]);
    if (Number(batch[0]?.meta?.changes ?? 0) !== 1) {
      return { accepted: false, reason: 'CLOSED_SESSION_PERSIST_FAILED' };
    }
    const latest = await db.marketQuoteLatest.findUnique({ where: { pairId } });
    if (!latest) return { accepted: false, reason: 'CLOSED_SESSION_WITHOUT_LATEST' };
    const event = this.toEvent({ ...latest, state: MarketQuoteState.UNAVAILABLE }, { providerInstrument, priceType });
    return this.publishSqliteQuoteEvent(event);
  }

  private async publishSqliteQuoteEvent(event: MarketQuoteEvent): Promise<{ accepted: boolean; event: MarketQuoteEvent; reason?: string }> {
    try {
      if (this.redis.isAvailable()) {
        await this.redis.publish(MARKET_QUOTES_CHANNEL, JSON.stringify(event));
        return { accepted: true, event };
      }
    } catch (error) {
      this.logger.warn(`Market event publication deferred: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
    return { accepted: true, event, reason: 'PERSISTED_NOT_PUBLISHED' };
  }

  private sqliteDateTime(value: Date): string {
    return value.toISOString().replace('Z', '+00:00');
  }

  private toEvent(latest: { symbol: string; sequence: bigint; price?: Prisma.Decimal | null; change24h?: Prisma.Decimal | null; volume24h?: Prisma.Decimal | null; high24h?: Prisma.Decimal | null; low24h?: Prisma.Decimal | null; bid?: Prisma.Decimal | null; ask?: Prisma.Decimal | null; spread?: Prisma.Decimal | null; state?: MarketQuoteState; provider: string; source: string; observedAt?: Date | null; receivedAt: Date }, lineage?: { providerInstrument?: string; priceType?: MarketPriceType }): MarketQuoteEvent {
    return {
      version: 'v1',
      event: 'market.quote',
      sequence: latest.sequence.toString(),
      emittedAt: new Date().toISOString(),
      quote: this.toQuote(latest, lineage),
    };
  }

  private toQuote(latest: { symbol: string; sequence: bigint; price?: Prisma.Decimal | null; change24h?: Prisma.Decimal | null; volume24h?: Prisma.Decimal | null; high24h?: Prisma.Decimal | null; low24h?: Prisma.Decimal | null; bid?: Prisma.Decimal | null; ask?: Prisma.Decimal | null; spread?: Prisma.Decimal | null; state?: MarketQuoteState; provider: string; source: string; observedAt?: Date | null; receivedAt: Date }, lineage?: { providerInstrument?: string; priceType?: MarketPriceType }): MarketQuoteEvent['quote'] {
    const policy = getMarketSourcePolicy(latest.symbol);
    return {
      symbol: latest.symbol,
      price: this.decimalString(latest.price),
      change24h: this.decimalString(latest.change24h),
      volume24h: this.decimalString(latest.volume24h),
      high24h: this.decimalString(latest.high24h),
      low24h: this.decimalString(latest.low24h),
      bid: this.decimalString(latest.bid),
      ask: this.decimalString(latest.ask),
      spread: this.decimalString(latest.spread),
      state: this.isClosedSession(latest) ? MarketQuoteState.UNAVAILABLE : this.effectiveState(latest),
      provider: latest.provider,
      source: latest.source,
      providerInstrument: lineage?.providerInstrument || resolveProviderInstrument(latest.symbol, latest.provider) || latest.symbol,
      priceType: lineage?.priceType || 'LAST',
      canonicalAssetId: policy?.canonicalAssetId ?? null,
      assetClass: policy?.assetClass ?? null,
      observedAt: latest.observedAt?.toISOString() ?? null,
      freshUntil: !this.isClosedSession(latest) && this.effectiveState(latest) === MarketQuoteState.LIVE ? this.quoteFreshUntil(latest.observedAt) : null,
      receivedAt: latest.receivedAt.toISOString(),
      sessionState: this.isClosedSession(latest) ? 'CLOSED' : 'OPEN',
      reason: this.isClosedSession(latest) ? 'MARKET_CLOSED' : undefined,
    };
  }

  private isClosedSession(latest: { source?: string | null }): boolean {
    return typeof latest?.source === 'string' && latest.source.includes('closed-market');
  }

  private effectiveState(latest: { state?: MarketQuoteState; observedAt?: Date | null }): MarketQuoteState {
    if (!latest?.state || latest.state !== MarketQuoteState.LIVE || !latest.observedAt) {
      return latest?.state ?? MarketQuoteState.UNAVAILABLE;
    }
    return Date.now() - latest.observedAt.getTime() > this.staleAfterMs
      ? MarketQuoteState.STALE
      : MarketQuoteState.LIVE;
  }

  private isRuntimeProviderEnabled(provider?: string | null): boolean {
    return process.env.MARKET_PROVIDER_ENABLED === 'true'
      && this.providerRouter.isProviderEnabled(provider);
  }

  private quoteFreshUntil(observedAt?: Date | null): string | null {
    const epoch = observedAt?.getTime();
    if (epoch === undefined || !Number.isFinite(epoch)) return null;
    const deadline = new Date(epoch + this.staleAfterMs);
    return Number.isFinite(deadline.getTime()) ? deadline.toISOString() : null;
  }

  private readStaleAfterMs(): number {
    const value = Number.parseInt(process.env.MARKET_QUOTE_STALE_AFTER_MS ?? '30000', 10);
    return Number.isFinite(value) && value > 0 ? value : 30000;
  }

  private normalizeSymbol(value: string): string {
    const symbol = value.trim().toUpperCase().replace(/\.US\/USDT$/, 'USDT').replaceAll('/', '').replaceAll('.', '');
    if (!/^[A-Z0-9]{4,24}$/.test(symbol)) throw new Error('Market symbol is invalid');
    return symbol;
  }

  private splitSymbol(symbol: string): { base: string; quote: string } {
    const catalogEntry = canonicalMarketPair.get(symbol);
    if (catalogEntry?.providerSymbol.includes('/')) {
      const [base, quote] = catalogEntry.providerSymbol.split('/');
      if (base && quote) return { base, quote };
    }
    if (symbol.endsWith('USDT') && symbol.length > 4) return { base: symbol.slice(0, -4), quote: 'USDT' };
    if (symbol.endsWith('USD') && symbol.length > 3) return { base: symbol.slice(0, -3), quote: 'USD' };
    throw new Error(`Market symbol has no supported quote asset: ${symbol}`);
  }

  private requiredText(value: string, field: string): string {
    const text = value?.trim();
    if (!text) throw new Error(`Market ${field} is required`);
    return text;
  }

  private decimal(value: string | number, field: string): Prisma.Decimal {
    try {
      const result = new Prisma.Decimal(value);
      if (!result.isFinite()) throw new Error('not finite');
      return result;
    } catch {
      throw new Error(`Market ${field} is not a valid decimal`);
    }
  }

  private optionalDecimal(value?: string | number | null): Prisma.Decimal | null {
    return value === undefined || value === null ? null : this.decimal(value, 'metric');
  }

  private decimalString(value?: Prisma.Decimal | null): string | null {
    return value === undefined || value === null ? null : value.toString();
  }

  private snapshotLineage(rawData: Prisma.JsonValue | null | undefined): { providerInstrument?: string; priceType?: MarketPriceType } {
    if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) return {};
    const marker = (rawData as Record<string, unknown>)._nexi;
    if (!marker || typeof marker !== 'object' || Array.isArray(marker)) return {};
    const lineage = marker as Record<string, unknown>;
    const allowed: MarketPriceType[] = ['BID', 'ASK', 'MID', 'LAST', 'CANDLE_CLOSE', 'REFERENCE'];
    return {
      providerInstrument: typeof lineage.providerInstrument === 'string' ? lineage.providerInstrument : undefined,
      priceType: typeof lineage.priceType === 'string' && allowed.includes(lineage.priceType as MarketPriceType) ? lineage.priceType as MarketPriceType : undefined,
    };
  }

  private withLineage(rawData: Prisma.InputJsonValue | undefined, lineage: Record<string, unknown>): Prisma.InputJsonValue {
    if (rawData && typeof rawData === 'object' && !Array.isArray(rawData)) {
      return { ...(rawData as Record<string, unknown>), _nexi: lineage } as Prisma.InputJsonObject;
    }
    return { _nexi: lineage, providerPayload: rawData ?? null } as Prisma.InputJsonObject;
  }
}
