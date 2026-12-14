import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/admin/components/PageHeader";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import {
  DataTable,
  type DataTableColumn,
  type DataTableFilter,
} from "@/admin/components/DataTable";
import { DetailDrawer } from "@/admin/components/DetailDrawer";
import { ConsequentialActionDialog } from "@/admin/components/ConsequentialActionDialog";
import { AuditTimeline } from "@/admin/components/AuditTimeline";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { useAdminData, useAdminQuery } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WithdrawalPaymentEvidence } from "@/admin/data/provider";
import type {
  Withdrawal,
  WithdrawalApprovalState,
  WithdrawalProcessingState,
  WithdrawalRiskState,
} from "@/admin/types";
import { ShieldCheck, ShieldX, XCircle, Search } from "lucide-react";

export const Route = createFileRoute("/withdrawals")({ component: Page });

type PendingAction =
  | { kind: "approve"; row: Withdrawal }
  | { kind: "reject"; row: Withdrawal }
  | { kind: "review"; row: Withdrawal }
  | { kind: "return-review"; row: Withdrawal }
  | { kind: "complete"; row: Withdrawal }
  | { kind: "failed"; row: Withdrawal };

function Page() {
  return (
    <RouteGuard permission="withdrawals.view">
      <Inner />
    </RouteGuard>
  );
}

function Inner() {
  const provider = useAdminData();
  const session = useAdminSession();
  const q = useAdminQuery('listWithdrawals', (p, signal) => p.listWithdrawals(signal));
  const reference = useRouterState({
    select: (state) => {
      const value = (state.location.search as { reference?: unknown }).reference;
      return typeof value === "string" ? value : undefined;
    },
  });
  const [selectedId, setSelectedId] = useState<string | null>(reference ?? null);
  useEffect(() => {
    if (reference) setSelectedId(reference);
  }, [reference]);
  const [pending, setPending] = useState<PendingAction | null>(null);

  const rows = useMemo(() => q.data ?? [], [q.data]);
  const selected = useMemo(
    () => (selectedId ? (rows.find((r) => r.id === selectedId) ?? null) : null),
    [rows, selectedId],
  );

  if (q.loading)
    return (
      <Shell>
        <LoadingSkeleton rows={5} />
      </Shell>
    );
  if (q.error)
    return (
      <Shell>
        <ErrorState title="Could not load withdrawals" description={q.error.message} />
      </Shell>
    );

  const canApprove = session.can("withdrawals.approve");
  const queueCount = rows.filter(
    (r) => r.approvalState !== "approved" && r.approvalState !== "rejected",
  ).length;
  const processingCount = rows.filter(
    (r) => r.processingState === "queued" || r.processingState === "processing" || r.processingState === "broadcast",
  ).length;

  const columns: DataTableColumn<Withdrawal>[] = [
    {
      key: "id",
      header: "Request",
      sortValue: (w) => w.id,
      cell: (w) => <span className="mono text-xs text-muted-foreground">{w.id}</span>,
    },
    { key: "user", header: "User", cell: (w) => <span className="mono text-xs">{w.userId}</span> },
    {
      key: "asset",
      header: "Asset",
      cell: (w) => <span className="mono text-sm font-medium text-primary">{w.asset}</span>,
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      sortValue: (w) => Number(w.amount),
      cell: (w) => <span className="mono text-xs">{w.amount}</span>,
    },
    {
      key: "fee",
      header: "Fee",
      align: "right",
      cell: (w) => <span className="mono text-xs">{w.fee ?? "—"}</span>,
    },
    {
      key: "destination",
      header: "Destination",
      cell: (w) => (
        <span className="mono text-[11px] text-muted-foreground">{shortAddr(w.destination)}</span>
      ),
    },
    {
      key: "network",
      header: "Network",
      cell: (w) => <span className="mono text-xs">{w.network}</span>,
    },
    {
      key: "risk",
      header: "Risk",
      cell: (w) =>
        w.riskState ? (
          <StatusBadge tone={riskTone(w.riskState)}>{w.riskState}</StatusBadge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: "approval",
      header: "Approval",
      cell: (w) =>
        w.approvalState ? (
          <StatusBadge tone={approvalTone(w.approvalState)}>
            {w.approvalState.replace("_", " ")}
          </StatusBadge>
        ) : (
          <StatusBadge tone={approvalTone(mapLegacyApproval(w.status))}>
            {mapLegacyApproval(w.status).replace("_", " ")}
          </StatusBadge>
        ),
    },
    {
      key: "processing",
      header: "Processing",
      cell: (w) =>
        w.processingState ? (
          <StatusBadge tone={processingTone(w.processingState)}>{processingLabel(w)}</StatusBadge>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: "requested",
      header: "Requested",
      sortValue: (w) => w.createdAt,
      cell: (w) => (
        <span className="mono text-[11px] text-muted-foreground">
          {new Date(w.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      key: "tx",
      header: "Tx",
      cell: (w) =>
        w.txHash ? (
          <span className="mono text-[11px] text-muted-foreground">{shortHash(w.txHash)}</span>
        ) : (
          <span className="text-xs italic text-muted-foreground/60">—</span>
        ),
    },
  ];

  const filters: DataTableFilter<Withdrawal>[] = [
    {
      key: "approval",
      label: "approval",
      options: (
        ["pending_review", "additional_review", "approved", "rejected"] as WithdrawalApprovalState[]
      ).map((s) => ({ value: s, label: s.replace("_", " ") })),
      match: (w, v) => (w.approvalState ?? mapLegacyApproval(w.status)) === v,
    },
    {
      key: "processing",
      label: "processing",
      options: (
        [
          "queued",
          "processing",
          "broadcast",
          "completed",
          "failed",
          "cancelled",
        ] as WithdrawalProcessingState[]
      ).map((s) => ({ value: s, label: s })),
      match: (w, v) => w.processingState === v,
    },
    {
      key: "risk",
      label: "risk",
      options: (["clean", "review", "flagged", "blocked"] as WithdrawalRiskState[]).map((s) => ({
        value: s,
        label: s,
      })),
      match: (w, v) => w.riskState === v,
    },
    {
      key: "asset",
      label: "asset",
      options: Array.from(new Set(rows.map((r) => r.asset))).map((a) => ({ value: a, label: a })),
      match: (w, v) => w.asset === v,
    },
    {
      key: "network",
      label: "network",
      options: Array.from(new Set(rows.map((r) => r.network))).map((n) => ({ value: n, label: n })),
      match: (w, v) => w.network === v,
    },
  ];

  return (
    <Shell total={rows.length} queue={queueCount} processing={processingCount}>
      <DataTable
        data={rows}
        columns={columns}
        filters={filters}
        searchable={(w) =>
          `${w.id} ${w.userId} ${w.asset} ${w.destination} ${w.network} ${w.txHash ?? ""}`
        }
        searchPlaceholder="Search request, user, address, tx…"
        rowKey={(w) => w.id}
        onRowClick={(w) => setSelectedId(w.id)}
        rowActions={(w) => (
          <RowActions
            row={w}
            onAct={(a) => setPending(a)}
            onInspect={() => setSelectedId(w.id)}
            canApprove={canApprove}
          />
        )}
      />

      <DetailDrawer
        open={!!selected}
        onOpenChange={(o) => {
          if (!o) setSelectedId(null);
        }}
        title={selected ? <span className="mono">{selected.id}</span> : ""}
        subtitle={
          selected
            ? `${selected.userId} · ${selected.amount} ${selected.asset} · ${selected.network}`
            : undefined
        }
        badges={
          selected ? (
            <>
              {selected.riskState ? (
                <StatusBadge tone={riskTone(selected.riskState)}>
                  risk · {selected.riskState}
                </StatusBadge>
              ) : null}
              <StatusBadge
                tone={approvalTone(selected.approvalState ?? mapLegacyApproval(selected.status))}
              >
                approval ·{" "}
                {(selected.approvalState ?? mapLegacyApproval(selected.status)).replace("_", " ")}
              </StatusBadge>
              {selected.processingState ? (
                <StatusBadge tone={processingTone(selected.processingState)}>
                  processing · {processingLabel(selected)}
                </StatusBadge>
              ) : null}
            </>
          ) : null
        }
        sections={
          selected
            ? [
                {
                  id: "request",
                  title: "Request",
                  fields: [
                    { label: "Request ID", value: selected.id, mono: true },
                    { label: "User", value: selected.userId, mono: true },
                    { label: "Asset", value: selected.asset, mono: true },
                    { label: "Network", value: selected.network, mono: true },
                    { label: "Amount", value: selected.amount, mono: true },
                    { label: "Fee", value: selected.fee ?? "—", mono: true },
                    { label: "Total reserved", value: selected.reservedAmount ?? "—", mono: true },
                    { label: "Destination", value: selected.destination, mono: true },
                    {
                      label: "Requested at",
                      value: new Date(selected.createdAt).toLocaleString(),
                      mono: true,
                    },
                    { label: "Approver", value: selected.approver ?? "—" },
                    { label: selected.settlementProvenance === "MANUAL_PAYMENT_VERIFIED" ? "Transaction reference" : "Recorded reference", value: selected.txHash ?? "—", mono: true },
                  ],
                },
                {
                  id: "review",
                  title: "Review notes",
                  content: (
                    <div className="rounded-md border border-border/60 bg-background/40 p-3 text-sm">
                      {selected.reviewNote ? (
                        <p className="whitespace-pre-wrap text-foreground/90">
                          {selected.reviewNote}
                        </p>
                      ) : (
                        <p className="text-xs italic text-muted-foreground">
                          No review notes recorded.
                        </p>
                      )}
                    </div>
                  ),
                },
                {
                  id: "audit",
                  title: "Audit timeline",
                  content: <AuditTimeline targetId={selected.id} heading="" limit={20} />,
                },
              ]
            : []
        }
        actions={
          selected ? (
            <DetailActions row={selected} onAct={(a) => setPending(a)} canApprove={canApprove} />
          ) : null
        }
      />

      {pending ? (
        <ActionDialog
          key={pending.kind + ":" + pending.row.id}
          action={pending}
          onClose={() => setPending(null)}
          provider={provider}
          session={session}
        />
      ) : null}
    </Shell>
  );
}

function RowActions({
  row,
  onAct,
  onInspect,
  canApprove,
}: {
  row: Withdrawal;
  onAct: (a: PendingAction) => void;
  onInspect: () => void;
  canApprove: boolean;
}) {
  const approval = row.approvalState ?? mapLegacyApproval(row.status);
  return (
    <div className="flex justify-end gap-2">
      <Button variant="outline" size="sm" data-testid={`wd-inspect-${row.id}`} onClick={onInspect}>
        Inspect
      </Button>
      {approval === "pending_review" ? (
        <>
          <Button
            size="sm"
            data-testid={`wd-approve-${row.id}`}
            disabled={!canApprove}
            onClick={() => onAct({ kind: "approve", row })}
          >
            <ShieldCheck className="mr-1 h-3.5 w-3.5" /> Approve
          </Button>
          <Button
            size="sm"
            variant="destructive"
            data-testid={`wd-reject-${row.id}`}
            disabled={!canApprove}
            onClick={() => onAct({ kind: "reject", row })}
          >
            <ShieldX className="mr-1 h-3.5 w-3.5" /> Reject
          </Button>
        </>
      ) : null}
    </div>
  );
}

function DetailActions({
  row,
  onAct,
  canApprove,
}: {
  row: Withdrawal;
  onAct: (a: PendingAction) => void;
  canApprove: boolean;
}) {
  const approval = row.approvalState ?? mapLegacyApproval(row.status);
  const processing = row.processingState;
  const canReview = canApprove && approval === "pending_review";
  const canDecide = canApprove && approval === "pending_review";
  const canReturn = canApprove && approval === "additional_review";
  const canComplete = canApprove && approval === "approved" && processing === "queued";
  const canFail = canComplete;

  return (
    <>
      {canReview ? (
        <Button
          variant="outline"
          size="sm"
          data-testid="wd-detail-review"
          onClick={() => onAct({ kind: "review", row })}
        >
          <Search className="mr-1 h-3.5 w-3.5" /> Request additional review
        </Button>
      ) : null}
      {canReturn ? (
        <Button
          variant="outline"
          size="sm"
          data-testid="wd-detail-return-review"
          onClick={() => onAct({ kind: "return-review", row })}
        >
          Return to pending review
        </Button>
      ) : null}
      {canDecide ? (
        <>
          <Button
            variant="destructive"
            size="sm"
            data-testid="wd-detail-reject"
            onClick={() => onAct({ kind: "reject", row })}
          >
            <ShieldX className="mr-1 h-3.5 w-3.5" /> Reject
          </Button>
          <Button
            size="sm"
            data-testid="wd-detail-approve"
            onClick={() => onAct({ kind: "approve", row })}
          >
            <ShieldCheck className="mr-1 h-3.5 w-3.5" /> Approve
          </Button>
        </>
      ) : null}
      {canComplete ? (
        <Button size="sm" data-testid="wd-detail-complete" onClick={() => onAct({ kind: "complete", row })}>
          <ShieldCheck className="mr-1 h-3.5 w-3.5" /> Record verified payment
        </Button>
      ) : null}
      {canFail ? (
        <Button
          variant="destructive"
          size="sm"
          data-testid="wd-detail-failed"
          onClick={() => onAct({ kind: "failed", row })}
        >
          <XCircle className="mr-1 h-3.5 w-3.5" /> Mark failed
        </Button>
      ) : null}
    </>
  );
}

function ActionDialog({
  action,
  onClose,
  provider,
  session,
}: {
  action: PendingAction;
  onClose: () => void;
  provider: ReturnType<typeof useAdminData>;
  session: ReturnType<typeof useAdminSession>;
}) {
  const row = action.row;
  const currentApproval = row.approvalState ?? mapLegacyApproval(row.status);
  const [payment, setPayment] = useState<WithdrawalPaymentEvidence>({
    asset: "", network: "", address: "", amount: "", txHash: "", paymentVerified: false,
  });
  const [paymentNotSent, setPaymentNotSent] = useState(false);
  const paidAmount = canonicalDecimal(payment.amount);
  const paymentReady = payment.paymentVerified &&
    payment.asset.trim().toUpperCase() === row.asset.toUpperCase() &&
    payment.network.trim().toUpperCase() === row.network.toUpperCase() &&
    payment.address.trim() === row.destination &&
    paidAmount !== null && paidAmount === canonicalDecimal(row.amount) &&
    /^[A-Za-z0-9]{16,256}$/.test(payment.txHash.trim());

  const configs: Record<
    PendingAction["kind"],
    {
      title: string;
      description: string;
      actionName: string;
      submitLabel: string;
      successMessage: string;
      destructive?: boolean;
      current: React.ReactNode;
      proposed: React.ReactNode;
      onConfirm: (reason: string) => Promise<import("@/admin/data/provider").MutationResult>;
    }
  > = {
    approve: {
      title: "Approve withdrawal",
      description: "Records approval and retains the reservation. No external transfer is sent.",
      actionName: "withdrawals.approve",
      submitLabel: "Approve",
      successMessage: "Withdrawal approved",
      current: (
        <StatusBadge tone={approvalTone(currentApproval)}>
          {currentApproval.replace("_", " ")}
        </StatusBadge>
      ),
      proposed: <StatusBadge tone="success">approved</StatusBadge>,
      onConfirm: (reason) => provider.decideWithdrawal(row.id, "approved", ctx(session, reason)),
    },
    reject: {
      title: "Reject withdrawal",
      description: "Denies the request and cancels processing. Funds remain in the user's wallet.",
      actionName: "withdrawals.reject",
      submitLabel: "Reject",
      successMessage: "Withdrawal rejected",
      destructive: true,
      current: (
        <StatusBadge tone={approvalTone(currentApproval)}>
          {currentApproval.replace("_", " ")}
        </StatusBadge>
      ),
      proposed: <StatusBadge tone="destructive">rejected</StatusBadge>,
      onConfirm: (reason) => provider.decideWithdrawal(row.id, "rejected", ctx(session, reason)),
    },
    review: {
      title: "Request additional review",
      description:
        "Sends the request into deeper compliance review. Approver actions are gated until returned.",
      actionName: "withdrawals.request_review",
      submitLabel: "Request review",
      successMessage: "Review requested",
      current: (
        <StatusBadge tone={approvalTone(currentApproval)}>
          {currentApproval.replace("_", " ")}
        </StatusBadge>
      ),
      proposed: <StatusBadge tone="warning">additional review</StatusBadge>,
      onConfirm: (reason) => provider.requestWithdrawalReview(row.id, ctx(session, reason)),
    },
    "return-review": {
      title: "Return to pending review",
      description: "Returns the request to the decision queue without moving or releasing funds.",
      actionName: "withdrawals.return_from_review",
      submitLabel: "Return to review",
      successMessage: "Returned to pending review",
      current: <StatusBadge tone={approvalTone(currentApproval)}>{currentApproval.replaceAll("_", " ")}</StatusBadge>,
      proposed: <StatusBadge tone="warning">pending review</StatusBadge>,
      onConfirm: (reason) => provider.returnWithdrawalFromReview(row.id, ctx(session, reason)),
    },
    complete: {
      title: "Record verified manual payment",
      description: "Only after an external payment was executed and checked. Record the actual payment facts against the accepted request; this action does not send cryptocurrency. If the result is uncertain, reconcile the original request and audit before retrying; do not send payment again.",
      actionName: "withdrawals.complete",
      submitLabel: "Record payment",
      successMessage: "Verified manual payment recorded",
      current: <StatusBadge tone="warning">Awaiting manual payment</StatusBadge>,
      proposed: <StatusBadge tone="success">Manual payment recorded</StatusBadge>,
      onConfirm: (reason) => provider.completeWithdrawal(row.id, {
        asset: payment.asset.trim().toUpperCase(),
        network: payment.network.trim().toUpperCase(),
        address: payment.address.trim(),
        amount: payment.amount.trim(),
        txHash: payment.txHash.trim(),
        paymentVerified: payment.paymentVerified,
      }, ctx(session, reason)),
    },
    failed: {
      title: "Mark as failed",
      description: "Only if no external payment was sent. Records processing failure and releases the original reservation.",
      actionName: "withdrawals.mark_failed",
      submitLabel: "Mark failed",
      successMessage: "Marked failed",
      destructive: true,
      current: (
        <StatusBadge tone={processingTone(row.processingState)}>
          {row.processingState ?? "—"}
        </StatusBadge>
      ),
      proposed: <StatusBadge tone="destructive">failed</StatusBadge>,
      onConfirm: (reason) =>
        provider.setWithdrawalProcessing(row.id, "failed", ctx(session, reason), paymentNotSent),
    },
  };

  const c = configs[action.kind];

  return (
    <ConsequentialActionDialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={c.title}
      description={c.description}
      target={
        <span>
          {row.amount} {row.asset} · {shortAddr(row.destination)}
        </span>
      }
      targetId={row.id}
      action={c.actionName}
      permission="withdrawals.approve"
      currentState={c.current}
      proposedState={c.proposed}
      destructive={c.destructive}
      submitLabel={c.submitLabel}
      successMessage={c.successMessage}
      confirmationReady={action.kind === "complete" ? paymentReady : action.kind === "failed" ? paymentNotSent : true}
      onConfirm={c.onConfirm}
      onSuccess={onClose}
    >
      {action.kind === "complete" ? (
        <div className="grid gap-3 text-xs">
          <div className="rounded-md border border-border/60 p-3">
            <p className="font-semibold">Accepted request (read-only)</p>
            <p className="mt-1">{row.amount} {row.asset} · {row.network} · fee {row.fee ?? "—"} {row.asset} · reserved {row.reservedAmount ?? "—"} {row.asset}</p>
            <p className="mono mt-1 break-all">{row.destination}</p>
          </div>
          <p className="text-muted-foreground">Enter facts from the verified external transaction, not estimated or planned values.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["asset", "Paid asset", 32],
              ["network", "Payment network", 64],
              ["amount", "Recipient amount (excluding fee)", 80],
              ["address", "Actual recipient address", 256],
              ["txHash", "Actual transaction reference", 256],
            ] as const).map(([key, label, maxLength]) => (
              <label key={key} className={key === "address" || key === "txHash" ? "grid gap-1 sm:col-span-2" : "grid gap-1"}>
                {label}
                <Input autoComplete="off" maxLength={maxLength} value={payment[key]} className="mono"
                  onChange={(event) => setPayment((previous) => ({ ...previous, [key]: event.target.value, paymentVerified: false }))} />
              </label>
            ))}
          </div>
          <label className="flex items-start gap-2">
            <input type="checkbox" checked={payment.paymentVerified} onChange={(event) => setPayment((previous) => ({ ...previous, paymentVerified: event.target.checked }))} />
            <span>I executed and independently verified this payment against the accepted request. Record it and settle the original reservation once.</span>
          </label>
          {!paymentReady && <p className="text-muted-foreground">All actual payment facts must match the accepted request, including the exact recipient amount. Enter the transaction reference and confirm verification.</p>}
        </div>
      ) : action.kind === "failed" ? (
        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" checked={paymentNotSent} onChange={(event) => setPaymentNotSent(event.target.checked)} />
          <span>I confirm that no external payment was sent. Release this request's original reservation.</span>
        </label>
      ) : null}
    </ConsequentialActionDialog>
  );
}

function ctx(session: ReturnType<typeof useAdminSession>, reason: string) {
  return {
    actor: session.actorName,
    role: session.roleId,
    environment: session.environment,
    reason,
  };
}

function Shell({
  children,
  total,
  queue,
  processing,
}: {
  children: React.ReactNode;
  total?: number;
  queue?: number;
  processing?: number;
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Withdrawals"
        description="Manual withdrawal review, approved payment queue, verified completion and linked audit history."
        badges={
          <>
            <ProviderBadge />
            {total !== undefined ? (
              <StatusBadge tone="info" dot={false}>
                {total} total
              </StatusBadge>
            ) : null}
            {queue ? (
              <StatusBadge tone="warning" dot={false}>
                {queue} in queue
              </StatusBadge>
            ) : null}
            {processing ? (
              <StatusBadge tone="primary" dot={false}>
                {processing} awaiting processing
              </StatusBadge>
            ) : null}
          </>
        }
      />
      {children}
    </div>
  );
}

function riskTone(r: WithdrawalRiskState) {
  switch (r) {
    case "clean":
      return "success" as const;
    case "review":
      return "warning" as const;
    case "flagged":
      return "destructive" as const;
    case "blocked":
      return "destructive" as const;
  }
}
function approvalTone(a: WithdrawalApprovalState) {
  switch (a) {
    case "pending_review":
      return "warning" as const;
    case "additional_review":
      return "warning" as const;
    case "approved":
      return "success" as const;
    case "rejected":
      return "destructive" as const;
  }
}
function canonicalDecimal(value: string): string | null {
  if (!/^\d+(?:\.\d+)?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().split(".");
  const integral = whole.replace(/^0+(?=\d)/, "");
  const decimal = fraction.replace(/0+$/, "");
  return decimal ? integral + "." + decimal : integral;
}
function processingLabel(row: Withdrawal): string {
  if (row.processingState === "queued") return "Awaiting manual payment";
  if (row.processingState === "completed") {
    if (row.settlementProvenance === "MANUAL_PAYMENT_VERIFIED") return "Manual payment recorded";
    if (row.settlementProvenance === "DETERMINISTIC_TEST_NON_LIVE") return "Non-live simulation";
    return "Settlement provenance unavailable";
  }
  return row.processingState ?? "—";
}
function processingTone(p: WithdrawalProcessingState | undefined) {
  switch (p) {
    case "queued":
      return "neutral" as const;
    case "processing":
      return "info" as const;
    case "broadcast":
      return "primary" as const;
    case "completed":
      return "success" as const;
    case "failed":
      return "destructive" as const;
    case "cancelled":
      return "neutral" as const;
    default:
      return "neutral" as const;
  }
}
function mapLegacyApproval(status: Withdrawal["status"]): WithdrawalApprovalState {
  switch (status) {
    case "pending":
      return "pending_review";
    case "approved":
    case "broadcast":
    case "confirmed":
      return "approved";
    case "rejected":
    case "cancelled":
      return "rejected";
  }
}
function shortAddr(a: string) {
  if (a.length <= 16) return a;
  return `${a.slice(0, 8)}…${a.slice(-6)}`;
}
function shortHash(h: string) {
  if (h.length <= 16) return h;
  return `${h.slice(0, 8)}…${h.slice(-6)}`;
}
