import TradingChartLoading from './TradingChartLoading';

export default function TradingWorkspaceLoading({ optionsWorkspace = false }: { optionsWorkspace?: boolean }) {
  const ticket = (
    <div aria-hidden="true" className="nexi-station-card grid min-h-64 content-start gap-3 rounded-2xl p-3 sm:p-5">
      {Array.from({ length: 4 }, (_, index) => <div key={index} className="min-h-11 rounded-xl border border-white/5 bg-white/[0.025]" />)}
    </div>
  );
  return (
    <div className="min-h-full min-w-0" aria-label="Loading trading workspace">
      <div aria-hidden="true" className="nexi-station-header flex min-h-16 items-center gap-3 border-b px-3 py-2">
        <div className="h-11 w-11 rounded-lg bg-white/5" />
        <div className="h-5 w-32 max-w-full rounded bg-white/5" />
      </div>
      {optionsWorkspace && <div aria-hidden="true" className="mx-3 mt-2 grid grid-cols-3 gap-2 rounded-xl border border-white/5 p-2 sm:mx-4">{Array.from({ length: 3 }, (_, index) => <div key={index} className="h-9 rounded-lg bg-white/5" />)}</div>}
      <div className={["nexi-trading-workspace grid min-w-0 gap-3 p-3 sm:gap-4 sm:p-4", optionsWorkspace ? "nexi-options-workspace" : ""].join(" ")}>
        <div className="nexi-station-card min-w-0 overflow-hidden rounded-2xl">
          <div aria-hidden="true" className="min-h-12 border-b border-white/5" />
          <div className="nexi-trading-plot-shell"><TradingChartLoading /></div>
        </div>
        {ticket}
      </div>
    </div>
  );
}
