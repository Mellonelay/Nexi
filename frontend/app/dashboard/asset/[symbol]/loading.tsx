import TradingChartLoading from '../../../components/TradingChartLoading';

export default function Loading() {
  return (
    <div className="nexi-page-content mx-auto min-w-0 max-w-7xl" role="status" aria-live="polite">
      <div className="nexi-station-header min-h-16 rounded-xl border p-3">
        <span className="text-sm text-[var(--nexi-text-muted)]">Loading instrument…</span>
      </div>
      <div className="nexi-station-card mt-3 rounded-2xl p-2">
        <div className="h-[clamp(200px,calc(var(--nexi-available-height)*0.36),400px)] sm:h-[clamp(260px,calc(var(--nexi-available-height)*0.46),560px)] lg:h-[clamp(260px,calc(var(--nexi-available-height)*0.62),640px)]">
          <TradingChartLoading />
        </div>
      </div>
    </div>
  );
}
