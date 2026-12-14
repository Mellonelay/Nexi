import TradingChartLoading from '../../../components/TradingChartLoading';

export default function Loading() {
  return (
    <div className="nexi-page-content mx-auto min-w-0 max-w-7xl" role="status" aria-live="polite">
      <div className="nexi-station-header min-h-16 rounded-xl border p-3">
        <span className="text-sm text-[var(--nexi-text-muted)]">Loading instrument…</span>
      </div>
      <div className="nexi-station-card mt-3 rounded-2xl p-2">
        <div className="nexi-asset-chart min-w-0">
          <TradingChartLoading />
        </div>
      </div>
    </div>
  );
}
