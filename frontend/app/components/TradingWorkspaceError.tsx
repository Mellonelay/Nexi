'use client';

export default function TradingWorkspaceError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="nexi-page-content mx-auto max-w-2xl" role="alert">
      <div className="nexi-raised-panel rounded-2xl border border-[var(--nexi-border-raised)] p-4">
        <h1 className="text-lg font-semibold">Trading workspace unavailable</h1>
        <p className="mt-2 text-sm text-[var(--nexi-text-secondary)]">
          If you submitted an order or position, verify its status before submitting another.
        </p>
        <button type="button" onClick={reset} className="nexi-interactive mt-4 min-h-11 rounded-xl border border-violet-300/30 px-4 text-sm font-semibold">
          Retry workspace
        </button>
      </div>
    </section>
  );
}
