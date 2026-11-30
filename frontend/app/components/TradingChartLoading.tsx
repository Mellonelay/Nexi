export default function TradingChartLoading() {
  return (
    <div className="relative flex h-full min-h-0 w-full items-center justify-center overflow-hidden rounded-lg bg-[#0B0711] text-sm text-[var(--nexi-text-muted)]" role="status" aria-live="polite">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-rows-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="border-b border-white/5" />)}
      </div>
      <span className="relative px-3 text-center">Preparing chart…</span>
    </div>
  );
}
