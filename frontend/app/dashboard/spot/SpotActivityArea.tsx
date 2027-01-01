import LocalDateTime from '../../components/LocalDateTime';
import { formatMarketDecimal } from '../../lib/format-market-decimal';
import type { SpotWorkspaceProps } from './spot-workspace-types';

export function SpotActivityArea({historyTab, setHistoryTab, historyRows, historyStatus, displayPair, onCancelOrder, cancellingOrderId, cancelFeedback, unknownSpotCancelOrderId, recheckSpotCancel}: Pick<SpotWorkspaceProps, 'historyTab' | 'setHistoryTab' | 'historyRows' | 'historyStatus' | 'displayPair' | 'onCancelOrder' | 'cancellingOrderId' | 'cancelFeedback' | 'unknownSpotCancelOrderId' | 'recheckSpotCancel'>) {
  return (
          <section className="nexi-station-card order-6 min-w-0 rounded-2xl" aria-label="Spot activity">
            <div className="grid min-w-0 grid-cols-3 border-b border-white/5" role="group" aria-label="Spot activity">
              {([
                ['OPEN', 'Open', 'Open orders'],
                ['ORDERS', 'Orders', 'Order history'],
                ['TRADES', 'Trades', 'Trade history'],
              ] as const).map(([value, mobileLabel, desktopLabel]) => (
                <button key={value} type="button" aria-pressed={historyTab === value} data-haptic="selection" onClick={() => setHistoryTab(value)} className={`min-h-12 min-w-0 px-1 text-xs sm:px-2 sm:text-sm ${historyTab === value ? 'border-b-2 border-[#8B5CF6] text-white' : 'text-[#8C8299]'}`}>
                  <span className="sm:hidden">{mobileLabel}</span>
                  <span className="hidden sm:inline">{desktopLabel}</span>
                </button>
              ))}
            </div>
            <div className="p-4">
              {cancelFeedback && <p role="status" className="mb-3 text-xs text-amber-200">{cancelFeedback}</p>}
              {unknownSpotCancelOrderId && <button type="button" onClick={() => void recheckSpotCancel()} className="mb-3 min-h-11 w-full rounded-lg border border-amber-300/30 px-3 text-sm font-semibold text-amber-100">Check cancellation status</button>}
              {historyRows.length > 0 ? (
                <div className="space-y-2">{historyRows.slice(0, 30).map((row) => {
                  const id = String(row.id ?? row.orderId ?? [historyTab, row.pair, row.side, row.amount ?? row.quantity, row.price, row.createdAt ?? row.executedAt].map((value) => String(value ?? '')).join(':'));
                  const pair = String(row.pair ?? displayPair);
                  const statusCode = String(row.status ?? row.state ?? '').toUpperCase();
                  const isStop = String(row.type ?? '').toUpperCase() === 'STOP';
                  const status = historyTab === 'TRADES' ? 'Executed' : isStop && row.triggeredAt == null && ['OPEN', 'PARTIALLY_FILLED'].includes(statusCode) ? 'Waiting for trigger' : ({ OPEN: isStop ? 'Limit active' : 'Open', PARTIALLY_FILLED: 'Partially filled', FILLED: 'Filled', CANCELED: 'Canceled', CANCELLED: 'Canceled', REJECTED: 'Rejected', PENDING: 'Processing', PENDING_REVIEW: 'In review', SUBMITTING: 'Processing' } as Record<string, string>)[statusCode] ?? 'Status unavailable';
                  const rowSide = row.side ? String(row.side) : '';
                  const rowAmount = String(row.amount ?? row.quantity ?? row.filled ?? '—');
                  const rowPrice = String(row.price ?? row.entryPrice ?? '—');
                  const when = row.createdAt ?? row.executedAt ?? row.updatedAt;
                  const isOrder = historyTab !== 'TRADES';
                  const canCancel = historyTab === 'OPEN' && typeof row.id === 'string'
                    && String(row.reserveScope ?? 'MAIN').toUpperCase() !== 'MARGIN'
                    && ['OPEN', 'PARTIALLY_FILLED'].includes(statusCode);
                  const filled = row.filled === undefined ? null : String(row.filled);
                  const remaining = row.remaining === undefined ? null : String(row.remaining);
                   const orderTotal = row.amount ?? row.quantity;
                   const fillValue = filled === null ? Number.NaN : Number(filled);
                   const remainingValue = remaining === null ? Number.NaN : Number(remaining);
                   const totalValue = orderTotal == null ? Number.NaN : Number(orderTotal);
                   const fillProgress = statusCode === 'PARTIALLY_FILLED' && Number.isFinite(fillValue) && Number.isFinite(remainingValue) && Number.isFinite(totalValue) && fillValue >= 0 && remainingValue >= 0 && totalValue > 0 && fillValue <= totalValue ? (fillValue / totalValue) * 100 : null;
                  const reserved = row.reservedAmount === undefined ? null : String(row.reservedAmount);
                  const reserveAsset = String(row.reserveAsset ?? '');
                  const feePaid = row.feePaid === null || row.feePaid === undefined ? null : String(row.feePaid);
                  const feeAsset = String(row.feeAsset ?? row.quoteAsset ?? '');
                  const compact = (value: string) => {
                    const formatted = formatMarketDecimal(value);
                    const [whole, fraction] = formatted.split('.');
                    if (!fraction || fraction.length <= 8 || (!/[1-9]/.test(whole) && !/[1-9]/.test(fraction.slice(0, 8)))) return formatted;
                    return whole + '.' + fraction.slice(0, 8).replace(/0+$/, '').padEnd(1, '0') + '…';
                  };
                  const feeLabel = historyTab === 'TRADES' ? 'Fee paid' : 'Fees paid';
                  const feeValue = feePaid === null
                    ? 'Unavailable'
                    : formatMarketDecimal(feePaid) + (feeAsset ? ' ' + feeAsset : '');
                  return <article key={id} className="rounded-xl border border-violet-300/10 bg-[#0B0711] p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{pair}{rowSide ? ` · ${rowSide}` : ''}{isStop ? ' · Stop Limit' : ''}</span><span className={`rounded-full border px-2 py-1 text-xs font-medium ${statusCode === 'PARTIALLY_FILLED' ? 'border-cyan-300/35 bg-cyan-300/10 text-cyan-100' : 'border-violet-300/20 text-[#C3BBD0]'}`}>{status}</span></div><dl className="mt-2 grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4"><div className="min-w-0"><dt className="text-xs text-[#8C8299]">{isOrder ? 'Order amount' : 'Executed amount'}</dt><dd className="[overflow-wrap:anywhere] font-mono tabular-nums">{compact(rowAmount)}</dd></div><div className="min-w-0"><dt className="text-xs text-[#8C8299]">{isOrder ? String(row.type ?? '').toUpperCase() === 'MARKET' ? 'Price limit' : 'Limit price' : 'Fill price'}</dt><dd className="[overflow-wrap:anywhere] font-mono tabular-nums">{compact(rowPrice)}</dd></div>{isStop && <div className="min-w-0"><dt className="text-xs text-[#8C8299]">Stop threshold</dt><dd className="[overflow-wrap:anywhere] font-mono tabular-nums">{row.stopPrice == null ? 'Unavailable' : compact(String(row.stopPrice))}</dd></div>}<div className="min-w-0"><dt className="text-xs text-[#8C8299]">Time</dt><dd className="text-xs text-[#C3BBD0]"><LocalDateTime value={when == null ? null : String(when)} dateStyle="short" timeStyle="short" /></dd></div><div className="min-w-0"><dt className="text-xs text-[#8C8299]">{feeLabel}</dt><dd className="[overflow-wrap:anywhere] font-mono tabular-nums">{feeValue}</dd></div></dl>{isStop && row.triggeredAt != null && <p className="mt-2 text-xs text-[#C3BBD0]">Trigger observation: <LocalDateTime value={String(row.triggerObservedAt ?? row.triggeredAt)} dateStyle="short" timeStyle="short" />. The limit price is still required for a match.</p>}{fillProgress !== null && filled !== null && orderTotal != null && <div className="mt-3"><div role="progressbar" aria-label={`${pair} partial fill`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fillProgress)} className="h-2.5 overflow-hidden rounded-full bg-white/10"><div aria-hidden="true" className="h-full rounded-full bg-[#48C0CC]" style={{ width: `${fillProgress}%` }} /></div><p className="mt-1 text-xs text-[#C3BBD0]">Filled {compact(filled)} / {compact(String(orderTotal))} {String(row.baseAsset ?? pair.split('/')[0])}</p></div>}{isOrder && <div className="mt-2 flex flex-wrap gap-3 text-xs text-[#A99DB8]">{fillProgress === null && filled !== null && <span>Filled {compact(filled)}</span>}{remaining !== null && <span>Remaining {compact(remaining)}</span>}{reserved !== null && <span>Held for order {compact(reserved)} {reserveAsset}</span>}</div>}<details className="mt-2 text-xs text-[#C3BBD0]"><summary className="flex min-h-11 cursor-pointer items-center">Exact execution details</summary><div className="grid gap-1 [overflow-wrap:anywhere]"><div>Amount: {formatMarketDecimal(rowAmount)} {String(row.baseAsset ?? pair.split('/')[0])}</div><div>Price: {formatMarketDecimal(rowPrice)} {feeAsset}</div>{isStop && row.stopPrice != null && <div>Stop threshold: {formatMarketDecimal(String(row.stopPrice))} {feeAsset}</div>}{filled !== null && <div>Filled: {formatMarketDecimal(filled)}</div>}{remaining !== null && <div>Remaining: {formatMarketDecimal(remaining)}</div>}{reserved !== null && <div>Held: {formatMarketDecimal(reserved)} {reserveAsset}</div>}</div>
                  {historyTab === 'ORDERS' && row.executedBase !== undefined && <p className="mt-2 min-w-0 text-xs leading-5 text-[#C3BBD0]">Executed: {formatMarketDecimal(String(row.executedBase))} {String(row.baseAsset ?? pair.split('/')[0])} · Quote total before fees: {formatMarketDecimal(String(row.executedQuote ?? '—'))} {String(row.quoteAsset ?? '')}{row.averageExecutionPrice != null ? ` · Average fill: ${formatMarketDecimal(String(row.averageExecutionPrice))} ${String(row.quoteAsset ?? '')} per ${String(row.baseAsset ?? pair.split('/')[0])}` : ''}. Order price and held funds are not fill totals.</p>}</details>{canCancel && <button type="button" aria-label="Cancel remaining order" disabled={cancellingOrderId !== null || unknownSpotCancelOrderId !== null} onClick={() => onCancelOrder(id)} className="mt-3 min-h-11 rounded-lg border border-amber-300/30 px-3 text-xs font-semibold text-amber-100 disabled:opacity-50">{cancellingOrderId === id ? 'Cancelling…' : 'Cancel remaining order'}</button>}</article>;
                })}</div>
              ) : (
                <div className="flex min-h-32 items-center justify-center text-center text-sm text-[#8C8299]">{historyStatus === 'LOADING' ? 'Loading activity…' : historyStatus === 'ERROR' ? 'Activity could not be loaded. Refresh to try again.' : historyTab === 'OPEN' ? 'No open orders.' : historyTab === 'ORDERS' ? 'No order history.' : 'No trade history.'}</div>
              )}
            </div>
          </section>
  );
}
