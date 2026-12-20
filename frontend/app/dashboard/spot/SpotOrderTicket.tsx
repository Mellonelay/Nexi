import { Wallet } from 'lucide-react';
import { formatMarketDecimal } from '../../lib/format-market-decimal';
import { productStateLabel } from '../../lib/product-states';
import type { SpotWorkspaceProps } from './spot-workspace-types';

function SpotAvailableBalance({ availableBalance, exactAvailableBalance }: Pick<SpotWorkspaceProps, 'availableBalance' | 'exactAvailableBalance'>) {
  return <>
    <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2 text-xs"><span className="text-[#C3BBD0]">Available</span><span className="min-w-0 break-words tabular-nums">{availableBalance}</span></div>
    {exactAvailableBalance && <details className="text-xs text-[#C3BBD0]"><summary className="min-h-11 cursor-pointer py-3">Exact available balance</summary><p className="break-words [overflow-wrap:anywhere] font-mono tabular-nums">{exactAvailableBalance}</p></details>}
  </>;
}

export function SpotOrderTicket({side, setSide, orderType, setOrderType, price, setPrice, stopPrice, setStopPrice, amount, setAmount, baseSymbol, total, orderState, feedback, reviewReady, ready, unknownSpotIntentKey, recheckUnknownSpotOrder, availableBalance, exactAvailableBalance, openReview}: Omit<SpotWorkspaceProps, 'displayPair' | 'normalizedSymbol' | 'chartInterval' | 'chartExpanded' | 'setChartExpanded' | 'setChartInterval' | 'sessionClosed' | 'mobileMarketPanel' | 'setMobileMarketPanel' | 'bids' | 'asks' | 'bookStatus' | 'referencePriceFormat' | 'marketTrades' | 'tradeStatus' | 'historyTab' | 'setHistoryTab' | 'historyRows' | 'historyStatus' | 'onCancelOrder' | 'cancellingOrderId' | 'cancelFeedback' | 'unknownSpotCancelOrderId' | 'recheckSpotCancel' | 'quoteSymbol'>) {
  return (
        <aside className="nexi-spot-ticket nexi-ticket-container nexi-station-card order-5 h-fit min-w-0 overflow-hidden rounded-xl p-3 sm:rounded-2xl sm:p-5" aria-labelledby="spot-ticket-heading">
          <div className="hidden items-start justify-between gap-3 sm:flex">
            <div><p className="text-xs font-semibold uppercase tracking-[.12em] text-[#48C0CC]">Execution ticket</p><h2 id="spot-ticket-heading" className="mt-1 text-xl font-semibold gradient-text">Place a Spot order</h2></div>
            <Wallet className="mt-1 h-5 w-5 shrink-0 text-[#A995FF]" aria-hidden="true" />
          </div>
          <div className="mt-2.5 grid min-w-0 grid-cols-2 rounded-xl bg-[#0B0711] p-1 sm:mt-3" data-testid="spot-buy-sell">
            {(['BUY', 'SELL'] as const).map((value) => <button key={value} type="button" aria-pressed={side === value} data-haptic="selection" onClick={() => setSide(value)} className={`nexi-interactive min-h-11 min-w-0 rounded-lg px-1 text-xs font-semibold sm:text-sm ${side === value ? value === 'BUY' ? 'bg-emerald-400/15 text-[#22D3A6]' : 'bg-rose-400/15 text-[#FF5C7C]' : 'text-[#8C8299]'}`}>{value === 'BUY' ? 'Buy' : 'Sell'}</button>)}
          </div>
          <div className="mt-2 grid min-w-0 grid-cols-3 gap-1 rounded-xl bg-[#0B0711] p-1" role="group" aria-label="Order type" data-testid="spot-order-type">
            {(['MARKET', 'LIMIT', 'STOP'] as const).map((value) => <button key={value} type="button" aria-pressed={orderType === value} data-haptic="selection" onClick={() => setOrderType(value)} className={`nexi-interactive min-h-11 min-w-0 whitespace-normal rounded-lg px-1 text-xs leading-tight ${orderType === value ? 'border border-[#6D41FF] bg-[#6D41FF]/15 text-white' : 'border border-transparent text-[#C3BBD0] hover:text-white'}`}>{value === 'STOP' ? 'Stop Limit' : value[0] + value.slice(1).toLowerCase()}</button>)}
          </div>

          <div className="mt-2.5 space-y-2 sm:mt-3 sm:space-y-2.5" data-testid="spot-inputs">
            <SpotAvailableBalance availableBalance={availableBalance} exactAvailableBalance={exactAvailableBalance} />
            <label className="nexi-ticket-field grid min-w-0 gap-1 text-xs text-[#C3BBD0]"><span>Price (USDT)</span>
              <input type="number" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} disabled={orderType === 'MARKET'} placeholder={orderType === 'MARKET' ? 'Market price' : '—'} className="min-h-11 w-full min-w-0 rounded-xl border border-violet-300/15 bg-[#0B0711] px-3 text-right font-mono tabular-nums outline-none focus:border-[#8B5CF6]" />
            </label>
            {orderType === 'STOP' && <label className="nexi-ticket-field grid min-w-0 gap-1 text-xs text-[#C3BBD0]"><span>Stop price (USDT)</span>
              <input type="number" inputMode="decimal" value={stopPrice} onChange={(event) => setStopPrice(event.target.value)} placeholder="—" className="min-h-11 w-full min-w-0 rounded-xl border border-violet-300/15 bg-[#0B0711] px-3 text-right font-mono tabular-nums outline-none focus:border-[#8B5CF6]" />
            </label>}
            <label className="nexi-ticket-field grid min-w-0 gap-1 text-xs text-[#C3BBD0]"><span>Amount ({baseSymbol})</span>
              <input type="number" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" className="min-h-11 w-full min-w-0 rounded-xl border border-violet-300/15 bg-[#0B0711] px-3 text-right font-mono tabular-nums outline-none focus:border-[#8B5CF6]" />
            </label>
            <div className="grid min-w-0 grid-cols-4 gap-1.5">
              {[25, 50, 75, 100].map((percentage) => <button key={percentage} type="button" disabled aria-label={`${percentage}% allocation is unavailable`} className="min-h-11 min-w-0 rounded-lg border border-violet-300/10 px-0 text-xs text-[#8C8299] disabled:cursor-not-allowed">{percentage}%</button>)}
            </div>
            <p className="text-xs text-[#C3BBD0]">Automatic percentage allocation is unavailable. Enter the amount manually.</p>
            <p className="text-xs text-[#C3BBD0]">Take-profit and stop-loss are unavailable for Spot orders.</p>
          </div>

          <dl className="mt-1.5 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-2 border-t border-violet-300/15 py-3 text-xs">
            <div className="min-w-0"><dt className="text-[#8C8299]">Estimated total</dt><dd className="mt-0.5 min-w-0 break-words font-mono tabular-nums">{total === null ? '—' : `${formatMarketDecimal(total)} USDT`}</dd></div>
            <div className="min-w-0"><dt className="text-[#8C8299]">Fee</dt><dd className="mt-0.5 break-words text-[#C3BBD0]">Not yet confirmed</dd></div>
            {orderState !== 'DRAFT' && <div className="min-w-0"><dt className="text-[#8C8299]">State</dt><dd className="mt-0.5 break-words font-mono">{productStateLabel(orderState)}</dd></div>}
          </dl>

          {feedback && <p role="status" className="mt-3 text-sm text-[#C3BBD0]">{feedback}</p>}
          {unknownSpotIntentKey && <button type="button" onClick={() => void recheckUnknownSpotOrder(unknownSpotIntentKey)} className="mt-3 min-h-11 w-full rounded-xl border border-amber-300/30 px-3 text-sm font-semibold text-amber-100">Recheck original Spot order</button>}
          <button type="button" onClick={openReview} disabled={!reviewReady} data-testid="spot-submit-btn" className="nexi-interactive mt-1.5 min-h-11 w-full rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-4 text-sm font-semibold shadow-[0_0_24px_rgba(109,40,217,.28)] disabled:cursor-not-allowed disabled:from-[#21152F] disabled:to-[#21152F] disabled:text-[#766D82] disabled:shadow-none sm:mt-3 sm:min-h-11">
            {ready ? `Review ${side.toLowerCase()} order` : 'Enter valid order values'}
          </button>
        </aside>
  );
}
