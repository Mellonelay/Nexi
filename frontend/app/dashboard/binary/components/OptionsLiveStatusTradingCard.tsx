import type { ReactNode } from "react";
import LocalDateTime from "../../../components/LocalDateTime";
import PositionReference from "./PositionReference";

export type OptionsLivePosition = Readonly<{
  id: string;
  symbol: string;
  direction: string;
  amount: string | number | null;
  entryPrice: string | number | null;
  duration: number | null;
  openedAt: string | null;
  expiresAt: string | null;
}>;

export interface OptionsLiveStatusTradingCardProps {
  readonly position: OptionsLivePosition;
  readonly contextLabel?: string;
  readonly statusLabel: string;
  readonly pendingSettlement: boolean;
  readonly currentReference: string | null;
  readonly estimatedGrossReturn: string | null;
  readonly countdown: ReactNode;
  readonly acceptedRate?: string | null;
  readonly assetIcon?: ReactNode;
  readonly chartShortcut?: ReactNode;
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs leading-4 text-[#A99DB8]">{label}</dt>
      <dd className="mt-1 break-words [overflow-wrap:anywhere] text-sm leading-5 font-semibold tabular-nums text-white">
        {value}
      </dd>
    </div>
  );
}

export default function OptionsLiveStatusTradingCard({
  position,
  contextLabel = "Live position",
  statusLabel,
  pendingSettlement,
  currentReference,
  estimatedGrossReturn,
  countdown,
  acceptedRate,
  assetIcon,
  chartShortcut,
}: OptionsLiveStatusTradingCardProps) {
  const quoteAsset = position.symbol.split("/")[1]?.trim();
  const statusTone = pendingSettlement
    ? "border-cyan-300/25 bg-cyan-300/[0.06] text-cyan-100"
    : "border-violet-300/25 bg-violet-300/10 text-[#E3D8FF]";
  return (
    <article
      data-testid="options-live-status-card"
      className={
        "nexi-station-card min-w-0 rounded-2xl border p-3 sm:p-4 " +
        (pendingSettlement
          ? "border-cyan-300/25 bg-cyan-300/[0.025]"
          : "border-violet-300/15")
      }
      aria-label="Options live status"
    >
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#48C0CC]">
            {contextLabel}
          </p>
          <h2 className="mt-1 min-w-0 break-words text-base font-semibold text-white sm:text-lg">
            <span className="flex min-w-0 flex-wrap items-center gap-2">{assetIcon}{position.symbol} · {position.direction}</span>
          </h2>
        </div>
        <span
          className={
            "shrink-0 rounded-full border px-3 py-1 text-xs font-semibold " +
            statusTone
          }
        >
          {statusLabel}
        </span>
      </header>
      {countdown}
      <dl className="mt-3 grid min-w-0 grid-cols-2 gap-x-3 gap-y-2">
        <Metric
          label="Stake"
          value={position.amount === null ? "—" : `${position.amount} USDT`}
        />
        <Metric label="Payout rate" value={acceptedRate == null ? "Unavailable" : acceptedRate + "%"} />
        <Metric
          label="Entry price"
          value={
            position.entryPrice === null
              ? "—"
              : `${position.entryPrice}${quoteAsset ? ` ${quoteAsset}` : ""}`
          }
        />
        <Metric
          label="Current reference"
          value={currentReference ?? "—"}
        />
        <div
          className="col-span-full min-w-0 rounded-xl border border-violet-300/10 bg-white/[0.02] px-3 py-2"
        >
          <Metric
            label="Estimated gross return"
            value={
              pendingSettlement
                ? "Not settled"
                : estimatedGrossReturn === null
                  ? "—"
                  : `${estimatedGrossReturn} USDT`
            }
          />
        </div>
      </dl>
      <div className="mt-2 flex min-w-0 flex-wrap items-start justify-between gap-x-3 border-t border-violet-300/10">
      <details className="min-w-0 grow open:basis-full">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-[#C3BBD0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF]">
          Trade details
        </summary>
        <dl className="mt-2 grid min-w-0 grid-cols-2 gap-x-3 gap-y-2 border-t border-violet-300/10 pt-2">
          <Metric label="Expiry" value={<LocalDateTime value={position.expiresAt} timeStyle="short" />} />
          <Metric label="Duration" value={position.duration === null ? "—" : `${position.duration}s`} />
          <div className="col-span-full min-w-0"><PositionReference key={position.id} id={position.id} /></div>
        </dl>
      </details>
      {chartShortcut}
      </div>
    </article>
  );
}
