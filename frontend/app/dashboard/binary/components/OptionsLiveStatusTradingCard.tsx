import type { ReactNode } from "react";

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
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 p-1">
      <dt className="text-xs leading-4 text-[#A99DB8]">{label}</dt>
      <dd className="mt-1 break-words [overflow-wrap:anywhere] text-sm leading-5 font-semibold tabular-nums text-white">
        {value}
      </dd>
    </div>
  );
}

function timestampLabel(value: string | null) {
  if (!value) return "Unavailable";
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp)
    ? new Date(timestamp)
        .toISOString()
        .replace("T", " ")
        .replace(".000Z", " UTC")
        .replace("Z", " UTC")
    : "Unavailable";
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
}: OptionsLiveStatusTradingCardProps) {
  const quoteAsset = position.symbol.split("/")[1]?.trim();
  const statusTone = pendingSettlement
    ? "border-amber-300/30 bg-amber-300/10 text-amber-100"
    : "border-violet-300/25 bg-violet-300/10 text-[#E3D8FF]";
  return (
    <article
      data-testid="options-live-status-card"
      className="nexi-station-card min-w-0 rounded-2xl p-3 sm:p-4"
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
      <dl className="mt-3 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2 sm:gap-3">
        <Metric
          label="Stake"
          value={position.amount === null ? "—" : `${position.amount} USDT`}
        />
        <Metric label="Accepted payout rate" value={acceptedRate == null ? "Unavailable" : acceptedRate + "%"} />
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
          value={currentReference ?? "Unavailable"}
        />
        <Metric
          label="Estimated gross return"
          value={
            pendingSettlement
              ? "Not settled"
              : estimatedGrossReturn === null
                ? "Unavailable"
                : `${estimatedGrossReturn} USDT`
          }
        />
        <Metric
          label="Duration"
          value={position.duration === null ? "—" : `${position.duration}s`}
        />
      </dl>
      <details className="mt-3 rounded-xl border border-violet-300/10 bg-[#0B0711] px-3 py-2">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-[#C3BBD0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF]">
          Trade details
        </summary>
        <dl className="mt-2 grid min-w-0 gap-2 border-t border-violet-300/10 pt-2 sm:grid-cols-3">
          <Metric
            label="Opened (UTC)"
            value={timestampLabel(position.openedAt)}
          />
          <Metric
            label="Expiry (UTC)"
            value={timestampLabel(position.expiresAt)}
          />
          <Metric label="Position ID" value={position.id} />
          <Metric label="Settlement" value="Not settled" />
        </dl>
      </details>
    </article>
  );
}
