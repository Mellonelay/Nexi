import type { MarketKlineInput, MarketKlineInterval } from './market-kline.contract';

export type ProviderQuoteEvent = {
  kind: 'ticker';
  symbol: string;
  provider: string;
  source: string;
  providerInstrument: string;
  priceType: 'BID' | 'ASK' | 'MID' | 'LAST' | 'CANDLE_CLOSE' | 'REFERENCE';
  eventTime: number;
  price?: string;
  change24h?: string;
  volume24h?: string;
  high24h?: string;
  low24h?: string;
  bid?: string;
  ask?: string;
  spread?: string;
  sessionState?: 'OPEN' | 'CLOSED';
};

export type ProviderKlineEvent = {
  kind: 'kline';
  symbol: string;
  provider: string;
  source: string;
  providerInstrument: string;
  eventTime: number;
  openTime: number;
  closeTime: number;
  interval: MarketKlineInterval;
  open: string;
  high: string;
  low: string;
  close: string;
  volume?: string;
  closed: boolean;
};

export type ProviderDepthEvent = {
  kind: 'depth';
  symbol: string;
  provider: string;
  source: string;
  providerInstrument: string;
  eventTime: number;
  updateId: number;
  bids: Array<[string, string]>;
  asks: Array<[string, string]>;
};

export type ProviderTradeEvent = {
  kind: 'trade';
  symbol: string;
  provider: string;
  source: string;
  providerInstrument: string;
  eventTime: number;
  tradeTime: number;
  tradeId: number;
  price: string;
  quantity: string;
  maker: boolean;
};

export type MarketProviderEvent = ProviderQuoteEvent | ProviderKlineEvent | ProviderDepthEvent | ProviderTradeEvent;

export interface MarketProviderRuntimeSymbol {
  symbol: string;
  providerInstrument: string;
}

/** Public provider quote increment, not a NEXI executable-order rule. */
export interface MarketReferencePriceFormat {
  symbol: string;
  provider: string;
  source: 'exchangeInfo:PRICE_FILTER';
  tickSize: string;
  observedAt: string;
  expiresAt: string;
}

export interface MarketDepthLevel { orderId: string; price: string; amount: string }

export interface MarketDepthSnapshot {
  pair: string;
  lastUpdateId: number;
  bids: MarketDepthLevel[];
  asks: MarketDepthLevel[];
  state: 'LIVE' | 'UNAVAILABLE';
  provider: string;
  source: string;
  observedAt: string | null;
  referencePriceFormat?: MarketReferencePriceFormat;
}

export interface MarketProviderAdapter {
  readonly provider: string;
  configure?(symbols: readonly MarketProviderRuntimeSymbol[]): void;
  isEnabled(): boolean;
  start(onEvent: (event: MarketProviderEvent) => void): Promise<void>;
  stop(): void | Promise<void>;
  fetchHistory?(symbol: string, interval: MarketKlineInterval, limit: number): Promise<MarketKlineInput[]>;
  referencePriceFormat?(symbol: string): MarketReferencePriceFormat | undefined;
  fetchDepth?(symbol: string, limit: number): Promise<MarketDepthSnapshot>;
  fetchTrades?(symbol: string, limit: number): Promise<unknown>;
}
