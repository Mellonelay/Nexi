export default function DashboardLoading() {
  return (
    <div className="nexi-page-shell min-h-full min-w-0">
      <div className="nexi-page-content mx-auto max-w-7xl" role="status" aria-live="polite">
        <div className="nexi-station-header mb-3 min-h-24 rounded-2xl border p-3 sm:mb-6 sm:p-5">
          <p className="text-sm text-[var(--nexi-text-muted)]">Loading workspace…</p>
          <div aria-hidden="true" className="mt-3 h-5 w-2/5 rounded bg-white/5" />
        </div>
        <div aria-hidden="true" className="grid min-w-0 gap-3">
          <div className="nexi-raised-panel min-h-36 rounded-2xl border border-[var(--nexi-border-raised)]" />
          <div className="nexi-raised-panel min-h-24 rounded-2xl border border-[var(--nexi-border-raised)]" />
        </div>
      </div>
    </div>
  );
}
