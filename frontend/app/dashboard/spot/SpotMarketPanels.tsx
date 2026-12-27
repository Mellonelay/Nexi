import { useState } from 'react';
import dynamic from 'next/dynamic';
import LocalDateTime from '../../components/LocalDateTime';
import TimeframeSelector, { type ChartInterval } from '../../components/TimeframeSelector';
import TradingChartLoading from '../../components/TradingChartLoading';
import { findAsset } from '../../lib/asset-registry';
import { formatMarketDecimal } from '../../lib/format-market-decimal';
import type { MarketDataStatus, ReferencePriceFormat } from '../../lib/market-data';
import { decimalNonNegativeDifference } from '../../lib/trading-states';
import type { MarketConnectionStatus, OrderBookRow, SpotWorkspaceProps } from './spot-workspace-types';

type ChartProps = Pick<SpotWorkspaceProps, 'displayPair' | 'normalizedSymbol' | 'chartInterval' | 'setChartInterval'
  | 'sessionClosed' | 'mobileMarketPanel' | 'setMobileMarketPanel' | 'chartExpanded'
  | 'referencePriceFormat' | 'marketHigh' | 'marketLow' | 'marketVolume' | 'marketVolumeDecimal'>;
type ReferenceProps = Pick<SpotWorkspaceProps, 'mobileMarketPanel' | 'normalizedSymbol' | 'baseSymbol' | 'quoteSymbol'
  | 'bids' | 'asks' | 'bookStatus' | 'setPrice' | 'marketTrades' | 'tradeStatus' | 'referencePriceFormat'>;


const RealtimeTradingChart = dynamic(() => import('../../components/RealtimeTradingChart'), {
  ssr: false,
  loading: TradingChartLoading,
});


export function SpotRealtimeTradingChart({ symbol, interval, marketStatus, expanded, onExpandedChange }: { symbol: string; interval: ChartInterval; marketStatus?: MarketDataStatus; expanded: boolean; onExpandedChange?: (value: boolean) => void }) {
  return <RealtimeTradingChart symbol={symbol} type="spot" interval={interval} marketStatus={marketStatus} expanded={expanded} onExpandedChange={onExpandedChange} />;
}

const orderBookRowKey = (row: OrderBookRow) => `${row.id ?? ''}:${row.price}:${row.amount}`;

// Preserve provider decimal digits; registry precision is a display policy, not an executable tick size.
export const formatInstrumentReferencePrice = (value: string | number, instrument: string, format?: ReferencePriceFormat) =>
  formatMarketDecimal(String(value), !format, format?.precision ?? findAsset(instrument)?.precision ?? 0);

export function SpotChartArea({displayPair, normalizedSymbol, chartInterval, setChartInterval, sessionClosed, mobileMarketPanel, setMobileMarketPanel, chartExpanded, referencePriceFormat, marketHigh, marketLow, marketVolume, marketVolumeDecimal}: ChartProps) {
  const compactVolume = marketVolume === null ? '—' : new Intl.NumberFormat(undefined, { notation: 'compact', maximumSignificantDigits: 5 }).format(marketVolume);
  const reportedVolume = marketVolume === null ? '—' : formatMarketDecimal(marketVolumeDecimal ?? String(marketVolume));
  const displayedVolume = compactVolume === '0' && reportedVolume !== '—' ? reportedVolume : compactVolume;
  return (
    <>
          <div className="nexi-trading-heading order-1 sr-only min-w-0 flex-wrap items-end justify-between gap-3 md:not-sr-only md:flex">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A78BFA]">Spot trading</p>
              <h1 id="spot-market-heading" className="mt-1 text-2xl font-semibold">{displayPair}</h1>
            </div>
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-2" aria-label="Market connection status">
            </div>
          </div>

          <div className="nexi-spot-mobile-switch order-2 grid min-w-0 grid-cols-3 border-b border-violet-300/20" role="group" aria-label="Mobile market view">
            {([
              ['CHART', 'Chart'],
              ['BOOK', 'Order book'],
              ['TRADES', 'Trades'],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={mobileMarketPanel === value} data-haptic="selection" onClick={() => setMobileMarketPanel(value)} className={`nexi-interactive min-h-11 min-w-0 px-1 text-xs ${mobileMarketPanel === value ? 'border-b-2 border-[#6D41FF] bg-[rgba(109,65,255,0.10)] text-white' : 'text-[#C3BBD0] hover:text-white'}`}>{label}</button>
            ))}
          </div>

          <div className={`nexi-spot-panel nexi-trading-chart-card nexi-station-card order-3 min-w-0 overflow-hidden rounded-xl sm:rounded-2xl ${mobileMarketPanel === 'CHART' ? 'block' : 'hidden'}`}>
            <div className="nexi-trading-intervals flex min-w-0 items-center gap-2 border-b border-white/5 px-3 py-2">
              <TimeframeSelector interval={chartInterval} onChange={setChartInterval} />
            </div>
            <div className="nexi-trading-plot-shell">
              <SpotRealtimeTradingChart symbol={normalizedSymbol} interval={chartInterval} marketStatus={sessionClosed ? 'CLOSED' : undefined} expanded={chartExpanded} />
            </div>
          </div>
          {(marketHigh !== null || marketLow !== null || marketVolume !== null) && <details className="mx-3 mt-2 rounded-xl border border-violet-300/15 sm:mx-4">
            <summary className="min-h-11 cursor-pointer px-3 text-xs font-semibold text-[#C3BBD0]">24h market statistics</summary>
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-x-3 gap-y-2 border-t border-white/5 px-3 py-2 text-xs leading-4">
              <div className="min-w-0"><dt className="text-[#8C8299]">24h high</dt><dd className="break-words font-mono tabular-nums text-[#C3BBD0]">{marketHigh === null ? '—' : formatMarketDecimal(String(marketHigh), false, referencePriceFormat?.precision ?? 0)}</dd></div>
              <div className="min-w-0"><dt className="text-[#8C8299]">24h low</dt><dd className="break-words font-mono tabular-nums text-[#C3BBD0]">{marketLow === null ? '—' : formatMarketDecimal(String(marketLow), false, referencePriceFormat?.precision ?? 0)}</dd></div>
              <div className="min-w-0"><dt className="text-[#8C8299]">24h volume</dt><dd className="min-w-0 font-mono tabular-nums text-[#C3BBD0]"><bdi className="[overflow-wrap:anywhere]">{displayedVolume}</bdi>{reportedVolume !== '—' && displayedVolume !== reportedVolume && <details className="mt-1"><summary className="flex min-h-11 cursor-pointer items-center text-xs text-[#CFC4FF] underline underline-offset-2">Full volume</summary><bdi className="block [overflow-wrap:anywhere]">{reportedVolume}</bdi></details>}</dd></div>
            </dl>
          </details>}
    </>
  );
}

function SpotOrderBook({mobileMarketPanel, bids, asks, bookStatus, setPrice, baseSymbol, quoteSymbol, normalizedSymbol, referencePriceFormat}: Omit<ReferenceProps, 'marketTrades' | 'tradeStatus'>) {
  const [fullDepth, setFullDepth] = useState(false);
  const visibleBids = bookStatus === 'LIVE' ? bids : [];
  const visibleAsks = bookStatus === 'LIVE' ? asks : [];
  const spread = visibleBids[0] && visibleAsks[0] ? decimalNonNegativeDifference(visibleAsks[0].price, visibleBids[0].price) : null;
  return (
            <section className={`nexi-depth-panel nexi-spot-panel nexi-station-card min-w-0 overflow-hidden rounded-2xl ${mobileMarketPanel === 'BOOK' ? 'block' : 'hidden'}`} aria-labelledby="order-book-heading">
              <div className="flex items-center justify-between border-b border-white/5 px-4 py-3">
                <div><h2 id="order-book-heading" className="font-semibold">Market depth</h2><p className="text-xs leading-4 text-[#8C8299]">Binance Spot reference data · not executable NEXI liquidity</p></div>
                {bookStatus === 'LIVE' ? <span className="text-xs text-[#8C8299]">Live</span> : bookStatus === 'LOADING' ? <span className="text-xs text-[#8C8299]">Loading</span> : null}
              </div>
              <div className="nexi-depth-grid grid min-w-0 text-xs">
                <div className="min-w-0 p-3">
                  <div className="mb-2 grid min-h-7 min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 px-1 text-xs text-[#8C8299]"><span>Bid · {quoteSymbol}</span><span className="min-w-0 text-right">Quantity {baseSymbol}</span></div>
                  {visibleBids.slice(0, fullDepth ? 12 : 5).map((row) => {
                    const cells = <><span title={row.price} className="min-w-0 break-words [overflow-wrap:anywhere] text-sm text-[#22D3A6]">{formatInstrumentReferencePrice(row.price, normalizedSymbol, referencePriceFormat)}</span><span title={row.amount + ' ' + baseSymbol} className="min-w-0 break-words text-right text-xs text-[#C3BBD0]">{formatMarketDecimal(row.amount)}</span></>;
                    return fullDepth ? <button key={orderBookRowKey(row)} type="button" onClick={() => setPrice(row.price)} aria-label={"Use reference price " + row.price + " " + quoteSymbol} className="nexi-interactive grid min-h-11 min-w-0 w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 rounded px-1 text-left font-mono tabular-nums hover:bg-emerald-400/5">{cells}</button>
                      : <div key={orderBookRowKey(row)} className="grid min-h-7 min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 px-1 font-mono tabular-nums">{cells}</div>;
                  })}
                </div>
                <div className="min-w-0 p-3">
                  <div className="mb-2 grid min-h-7 min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 px-1 text-xs text-[#8C8299]"><span>Ask · {quoteSymbol}</span><span className="min-w-0 text-right">Quantity {baseSymbol}</span></div>
                  {visibleAsks.slice(0, fullDepth ? 12 : 5).map((row) => {
                    const cells = <><span title={row.price} className="min-w-0 break-words [overflow-wrap:anywhere] text-sm text-[#FF5C7C]">{formatInstrumentReferencePrice(row.price, normalizedSymbol, referencePriceFormat)}</span><span title={row.amount + ' ' + baseSymbol} className="min-w-0 break-words text-right text-xs text-[#C3BBD0]">{formatMarketDecimal(row.amount)}</span></>;
                    return fullDepth ? <button key={orderBookRowKey(row)} type="button" onClick={() => setPrice(row.price)} aria-label={"Use reference price " + row.price + " " + quoteSymbol} className="nexi-interactive grid min-h-11 min-w-0 w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 rounded px-1 text-left font-mono tabular-nums hover:bg-rose-400/5">{cells}</button>
                      : <div key={orderBookRowKey(row)} className="grid min-h-7 min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 px-1 font-mono tabular-nums">{cells}</div>;
                  })}
                </div>
              </div>
              {(visibleBids.length > 0 || visibleAsks.length > 0) && <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-white/5 px-3">
                <dl className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fit,minmax(min(100%,6rem),1fr))] gap-2 py-2 text-xs">
                  <div><dt className="text-[#C3BBD0]">Best bid</dt><dd className="break-words tabular-nums">{visibleBids[0] ? formatInstrumentReferencePrice(visibleBids[0].price, normalizedSymbol, referencePriceFormat) + ' ' + quoteSymbol : '—'}</dd></div>
                  <div><dt className="text-[#C3BBD0]">Best ask</dt><dd className="break-words tabular-nums">{visibleAsks[0] ? formatInstrumentReferencePrice(visibleAsks[0].price, normalizedSymbol, referencePriceFormat) + ' ' + quoteSymbol : '—'}</dd></div>
                  <div><dt className="text-[#C3BBD0]">Spread</dt><dd className="break-words tabular-nums">{spread === null ? '—' : formatInstrumentReferencePrice(spread, normalizedSymbol, referencePriceFormat) + ' ' + quoteSymbol}</dd></div>
                </dl>
                <button type="button" aria-expanded={fullDepth} onClick={() => setFullDepth(value => !value)} className="min-h-11 px-2 text-xs font-semibold text-violet-200">{fullDepth ? 'Show compact depth' : 'Show full depth'}</button>
              </div>}
              {visibleBids.length === 0 && visibleAsks.length === 0 && bookStatus === 'LOADING' && (
                <p className="px-4 pb-6 text-center text-sm text-[#8C8299]" role="status">Loading the order book…</p>
              )}
            </section>
  );
}

function streamStatusText(status: MarketConnectionStatus) {
  if (status === 'LIVE') return 'Live market trades';
  if (status === 'GAP') return 'Recent trades incomplete';
  if (status === 'LOADING') return 'Loading';
  return null;
}

function recentTradesEmptyText(status: MarketConnectionStatus) {
  if (status === 'LOADING') return 'Loading recent trades…';
  if (status === 'GAP') return 'Some reference trades are missing. The trade list is incomplete.';
  if (status === 'EMPTY') return 'No recent reference trades yet.';
  return null;
}

function SpotRecentTrades({mobileMarketPanel, marketTrades, tradeStatus, baseSymbol, quoteSymbol, normalizedSymbol, referencePriceFormat}: Omit<ReferenceProps, 'bids' | 'asks' | 'bookStatus' | 'setPrice'>) {
  const statusText = streamStatusText(tradeStatus);
  const statusClass = tradeStatus === 'GAP' ? 'text-xs text-amber-200' : 'text-xs text-[#8C8299]';
  return (
            <section className={`nexi-spot-panel nexi-station-card min-w-0 overflow-hidden rounded-2xl ${mobileMarketPanel === 'TRADES' ? 'block' : 'hidden'}`} aria-labelledby="recent-trades-heading">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b border-white/5 px-3 py-3 sm:px-4">
                <div className="min-w-0"><h2 id="recent-trades-heading" className="font-semibold">Recent trades</h2><p className="text-xs leading-4 text-[#8C8299]">Binance Spot reference trades</p></div>
                {statusText && <span className={`${statusClass} max-w-full min-w-0 break-words text-right`}>{statusText}</span>}
              </div>
              {(tradeStatus === 'LIVE' || tradeStatus === 'GAP') && marketTrades.length > 0
                ? <>
                    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5.5rem] gap-1 border-b border-white/5 px-3 py-2 text-xs text-[#8C8299] sm:px-4"><span>Price ({quoteSymbol})</span><span>Amount ({baseSymbol})</span><span className="text-right">Time</span></div>
                    <div className="max-h-[min(calc(var(--nexi-available-height)*0.55),520px)] divide-y divide-white/5 overflow-y-auto text-xs">{marketTrades.slice(0, 50).map((trade) => <div key={trade.id} aria-label={`${trade.side} Binance reference trade at ${trade.price} ${quoteSymbol}, amount ${trade.amount} ${baseSymbol}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5.5rem] items-center gap-1 px-3 py-2 font-mono tabular-nums sm:px-4"><span className={`min-w-0 break-words ${trade.side === 'BUY' ? 'text-[#22D3A6]' : 'text-[#FF5C7C]'}`}><span className="block text-[10px] font-semibold">{trade.side === 'BUY' ? 'Buy' : 'Sell'}</span>{formatInstrumentReferencePrice(trade.price, normalizedSymbol, referencePriceFormat)}</span><span className="min-w-0 break-words text-[#C3BBD0]">{formatMarketDecimal(trade.amount)}</span><span className="min-w-0 whitespace-nowrap text-right text-[#8C8299]"><LocalDateTime value={trade.executedAt} timeStyle="medium" /></span></div>)}</div>
                  </>
                : recentTradesEmptyText(tradeStatus) && <div className="flex min-h-52 items-center justify-center p-6 text-center text-sm text-[#8C8299]" role="status">{recentTradesEmptyText(tradeStatus)}</div>}
            </section>
  );
}

export function SpotReferenceArea(props: ReferenceProps) {
  return (
    <div className={`nexi-spot-reference-area order-4 min-w-0 gap-4 ${props.mobileMarketPanel === 'CHART' ? 'hidden' : 'grid'}`}>
      <SpotOrderBook {...props} />
      <SpotRecentTrades {...props} />
    </div>
  );
}
