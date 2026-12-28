import { createFileRoute, useRouterState } from "@tanstack/react-router";
import { TechnicalReference } from "@/admin/components/TechnicalReference";
import { formatAdminProfileId } from "@/admin/data/profile-identity";
import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/admin/components/PageHeader";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import {
  DataTable,
  type DataTableColumn,
  type DataTableFilter,
} from "@/admin/components/DataTable";
import { DetailDrawer } from "@/admin/components/DetailDrawer";
import { ConsequentialActionDialog } from "@/admin/components/ConsequentialActionDialog";
import { AuditTimeline } from "@/admin/components/AuditTimeline";
import { ErrorState } from "@/admin/components/states";
import { useFinancialQueueControls } from "@/admin/data/financial-queue";
import { useAdminData, useAdminQuery } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import { Button } from "@/components/ui/button";
import { ShieldCheck, ShieldX } from "lucide-react";
import type { Withdrawal, WithdrawalApprovalState, WithdrawalRiskState } from "@/admin/types";

export const Route = createFileRoute("/withdrawals")({ component: Page });

type PendingAction = { kind: "approve"; row: Withdrawal } | { kind: "reject"; row: Withdrawal };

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
  const controls = useFinancialQueueControls();
  const q = useAdminQuery(
    "withdrawalQueuePage",
    (p, signal) => p.listWithdrawalPage(controls.query, signal),
    [controls.query],
  );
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

  const rows = useMemo(() => (q.error ? [] : (q.data?.rows ?? [])), [q.data, q.error]);
  const pendingRead = useAdminQuery(
    "withdrawalActionReceipt",
    (p, signal) =>
      pending
        ? p.listWithdrawalPage({ reference: pending.row.id, limit: 2 }, signal)
        : Promise.resolve(null),
    [pending?.row.id],
  );
  useEffect(() => {
    const receipt = pendingRead.data?.rows;
    if (!pendingRead.error && receipt?.length === 1)
      setPending((current) => (isWithdrawalActionResolved(current, receipt) ? null : current));
  }, [pendingRead.data, pendingRead.error]);
  const exact = useAdminQuery(
    "withdrawalQueueDetail",
    (p, signal) =>
      selectedId
        ? p.listWithdrawalPage({ reference: selectedId, limit: 2 }, signal)
        : Promise.resolve(null),
    [selectedId],
  );
  const selected =
    selectedId &&
    !exact.error &&
    exact.data?.rows.length === 1 &&
    exact.data.rows[0].id === selectedId
      ? exact.data.rows[0]
      : null;

  const canApprove = session.can("withdrawals.approve");
  const queueCount = q.error ? undefined : q.data?.pending;

  const columns: DataTableColumn<Withdrawal>[] = [
    {
      key: "user",
      header: "User",
      sortValue: (w) => formatAdminProfileId(w.userCode),
      cell: (w) => <span className="mono text-xs">{formatAdminProfileId(w.userCode)}</span>,
    },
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
          <StatusBadge
            tone={w.legacyState === "failed" ? "destructive" : approvalTone(w.approvalState)}
          >
            {withdrawalApprovalLabel(w, w.approvalState)}
          </StatusBadge>
        ) : (
          <StatusBadge tone={approvalTone(mapLegacyApproval(w.status))}>
            {mapLegacyApproval(w.status).replace("_", " ")}
          </StatusBadge>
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
      header: "Legacy tx",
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
      key: "status",
      label: "approval",
      options: (["pending_review", "approved", "rejected"] as WithdrawalApprovalState[]).map(
        (s) => ({ value: s, label: s.replace("_", " ") }),
      ),
      match: (w, v) => (w.approvalState ?? mapLegacyApproval(w.status)) === v,
    },
    {
      key: "asset",
      label: "asset",
      options: Array.from(
        new Set([
          ...(q.data?.assets ?? []),
          ...(controls.filters.asset && controls.filters.asset !== "__all"
            ? [controls.filters.asset]
            : []),
        ]),
      ).map((a) => ({ value: a, label: a })),
      match: (w, v) => w.asset === v,
    },
    {
      key: "network",
      label: "network",
      options: Array.from(
        new Set([
          ...(q.data?.networks ?? []),
          ...(controls.filters.network && controls.filters.network !== "__all"
            ? [controls.filters.network]
            : []),
        ]),
      ).map((n) => ({ value: n, label: n })),
      match: (w, v) => w.network === v,
    },
  ];

  return (
    <Shell total={q.error ? undefined : q.data?.total} pending={queueCount}>
      {q.error && (
        <ErrorState
          title="Could not load withdrawals"
          description={q.error.message}
          onRetry={q.refresh}
        />
      )}
      {selectedId && !selected && (
        <p role="status">
          {exact.loading
            ? "Loading referenced record…"
            : exact.error
              ? "Referenced record unavailable."
              : exact.data?.rows.length === 0
                ? "Referenced record not found."
                : "Reference could not be uniquely resolved."}
        </p>
      )}
      <DataTable
        remote={controls.remote(q.error ? undefined : q.data, q.loading)}
        emptyTitle={q.loading ? "Loading queue…" : q.error ? "Queue unavailable" : "No results"}
        data={rows}
        columns={columns}
        filters={filters}
        searchable={(w) =>
          `${w.id} ${formatAdminProfileId(w.userCode)} ${w.userId} ${w.asset} ${w.destination} ${w.network} ${w.txHash ?? ""}`
        }
        searchPlaceholder="Search request, Profile ID, address, tx…"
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
        title={selected ? "Withdrawal" : ""}
        subtitle={
          selected
            ? `Profile ${formatAdminProfileId(selected.userCode)} · ${selected.amount} ${selected.asset} · ${selected.network}`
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
                {withdrawalApprovalLabel(
                  selected,
                  selected.approvalState ?? mapLegacyApproval(selected.status),
                )}
              </StatusBadge>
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
                    {
                      label: "Record reference",
                      value: <TechnicalReference value={selected.id} />,
                    },
                    {
                      label: "Profile ID",
                      value: formatAdminProfileId(selected.userCode),
                      mono: true,
                    },
                    { label: "Asset", value: selected.asset, mono: true },
                    { label: "Network", value: selected.network, mono: true },
                    { label: "Amount", value: selected.amount, mono: true },
                    { label: "Fee", value: selected.fee ?? "—", mono: true },
                    {
                      label: selected.approvalPostingExists
                        ? "Total internal debit"
                        : "Total reserved",
                      value: selected.reservedAmount ?? "—",
                      mono: true,
                    },
                    { label: "Destination", value: selected.destination, mono: true },
                    {
                      label: "Requested at",
                      value: new Date(selected.createdAt).toLocaleString(),
                      mono: true,
                    },
                    { label: "Approver", value: selected.approver ?? "—" },
                    ...(selected.txHash
                      ? [
                          {
                            label: "Legacy transaction reference",
                            value: selected.txHash,
                            mono: true,
                          },
                        ]
                      : []),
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
          onClose={() => setPending((current) => (current === pending ? null : current))}
          provider={provider}
          session={session}
          profileId={formatAdminProfileId(pending.row.userCode)}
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
  return (
    <div className="flex justify-end gap-2">
      <Button variant="outline" size="sm" data-testid={`wd-inspect-${row.id}`} onClick={onInspect}>
        Inspect
      </Button>
      {isWithdrawalPendingReview(row) ? (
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
  if (!canApprove || !isWithdrawalPendingReview(row)) return null;
  return (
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
  );
}

function ActionDialog({
  action,
  onClose,
  provider,
  session,
  profileId,
}: {
  action: PendingAction;
  onClose: () => void;
  provider: ReturnType<typeof useAdminData>;
  session: ReturnType<typeof useAdminSession>;
  profileId: string;
}) {
  const row = action.row;
  const approved = action.kind === "approve";
  const currentApproval = row.approvalState ?? mapLegacyApproval(row.status);
  const title = approved ? "Approve withdrawal" : "Reject withdrawal";
  const decision = approved ? "approved" : "rejected";
  return (
    <ConsequentialActionDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      description={
        approved
          ? "Approving deducts the accepted withdrawal amount and configured fee from Funding. NEXI does not send an external blockchain payment."
          : "Rejecting releases the original amount and configured fee reservation back to Funding."
      }
      target={
        <span>
          {row.amount} {row.asset} · {row.network} · Profile {profileId} ·{" "}
          {shortAddr(row.destination)}
        </span>
      }
      targetId={row.id}
      action={approved ? "withdrawals.approve" : "withdrawals.reject"}
      permission="withdrawals.approve"
      currentState={
        <StatusBadge tone={approvalTone(currentApproval)}>
          {currentApproval.replaceAll("_", " ")}
        </StatusBadge>
      }
      proposedState={
        <StatusBadge tone={approved ? "success" : "destructive"}>{decision}</StatusBadge>
      }
      destructive={!approved}
      submitLabel={approved ? "Approve" : "Reject"}
      successMessage={approved ? "Withdrawal approved" : "Withdrawal rejected"}
      onConfirm={(reason) => provider.decideWithdrawal(row.id, decision, ctx(session, reason))}
      onSuccess={onClose}
    >
      <div className="grid gap-2 rounded-md border border-border/60 p-3 text-xs">
        <p className="font-semibold">Accepted request</p>
        <p>
          {row.amount} {row.asset} · fee {row.fee ?? "—"} {row.asset} · total reserved{" "}
          {row.reservedAmount ?? "—"} {row.asset}
        </p>
        <p>{row.network}</p>
        <p className="mono break-all">{row.destination}</p>
        <p className="text-muted-foreground">
          Approval completes the internal balance deduction. It is not evidence of an external
          wallet payment.
        </p>
      </div>
    </ConsequentialActionDialog>
  );
}

function ctx(session: ReturnType<typeof useAdminSession>, reason: string) {
  return {
    actorId: session.actorId ?? undefined,
    actor: session.actorName,
    role: session.roleId,
    environment: session.environment,
    reason,
  };
}

function Shell({
  children,
  total,
  pending,
}: {
  children: React.ReactNode;
  total?: number;
  pending?: number;
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Withdrawals"
        description="Review withdrawal requests and approve or reject them. Approval records the internal balance deduction; external wallet payments are outside NEXI."
        badges={
          <>
            {total !== undefined ? (
              <StatusBadge tone="info" dot={false}>
                {total} total
              </StatusBadge>
            ) : null}
            {pending ? (
              <StatusBadge tone="warning" dot={false}>
                {pending} pending review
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
    case "approved":
      return "success" as const;
    case "rejected":
      return "destructive" as const;
  }
}
function withdrawalApprovalLabel(row: Withdrawal, state: WithdrawalApprovalState): string {
  const key = row.legacyState ?? `${state}:${row.approvalPostingExists}`;
  const labels: Record<string, string> = {
    approval_only: "approval recorded · deduction not established",
    failed: "legacy failed · posting unverified",
    settled: "legacy settled · review posting",
    "approved:true": "approved · internal debit recorded",
  };
  return labels[key] ?? state.replace("_", " ");
}
function isWithdrawalPendingReview(row: Withdrawal): boolean {
  return (row.approvalState ?? mapLegacyApproval(row.status)) === "pending_review";
}

function isWithdrawalActionResolved(action: PendingAction | null, rows: Withdrawal[]): boolean {
  if (!action) return false;
  const current = rows.find((row) => row.id === action.row.id);
  return current !== undefined && !isWithdrawalPendingReview(current);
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
