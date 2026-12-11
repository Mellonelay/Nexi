export default function TradingChartLoading() {
  return (
    <div className="nexi-trading-chart relative min-w-0 w-full overflow-hidden rounded-lg bg-[#080720] text-sm text-[var(--nexi-text-muted)]" role="status" aria-live="polite">
      <div className="nexi-chart-canvas-host relative flex min-h-0 w-full items-center justify-center">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-rows-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="border-b border-white/5" />)}
      </div>
      <span className="relative px-3 text-center">Preparing chart…</span>
      </div>
    </div>
  );
}
