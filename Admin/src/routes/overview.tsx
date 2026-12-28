import { createFileRoute } from "@tanstack/react-router";
import { isTechnicalReference } from "@/admin/components/TechnicalReference";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PageHeader } from "@/admin/components/PageHeader";
import { MetricCard } from "@/admin/components/MetricCard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { useAdminQuery } from "@/admin/data/context";
import type { MonthlyLedgerTotals } from "@/admin/data/provider";
import { DataTable, type DataTableColumn } from "@/admin/components/DataTable";
import { useAdminSession } from "@/admin/session/session";
import { formatAdminProfileId } from "@/admin/data/profile-identity";
import { buildOverviewWorkItems, type OverviewWorkItem } from "@/admin/data/overview-work-items";
import { LoadingSkeleton } from "@/admin/components/states";
import { Users, Activity, Wallet, ArrowDownLeft, ArrowUpRight, Timer } from "lucide-react";

export const Route = createFileRoute("/overview")({ component: OverviewPage });

function OverviewPage() {
  return (
    <RouteGuard permission="overview.view">
      <Inner />
    </RouteGuard>
  );
}

function Inner() {
  const session = useAdminSession();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const canUsers = session.can("users.view");
  const canSessions = session.can("sessions.view");
  const canWithdrawals = session.can("withdrawals.view");
  const canDeposits = session.can("deposits.view");
  const canBinary = session.can("binary.view");
  const canKyc = session.can("kyc.view");
  const canAudit = session.can("audit.view");
  const [utcMonth, setUtcMonth] = useState(() => new Date().toISOString().slice(0, 7));
  useEffect(() => {
    const updateMonth = () => setUtcMonth(new Date().toISOString().slice(0, 7));
    const timer = window.setInterval(updateMonth, 60_000);
    window.addEventListener("focus", updateMonth);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateMonth);
    };
  }, []);
  const users = useAdminQuery(
    "listUsers",
    (p, signal) => (canUsers ? p.listUsers(signal) : Promise.resolve([])),
    [canUsers],
  );
  const sessions = useAdminQuery(
    "listSessions",
    (p, signal) => (canSessions ? p.listSessions(signal) : Promise.resolve([])),
    [canSessions],
  );
  const withdrawals = useAdminQuery(
    "withdrawalQueuePreview",
    (p, signal) =>
      canWithdrawals
        ? p.listWithdrawalPage({ status: "pending", limit: 25 }, signal)
        : Promise.resolve(null),
    [canWithdrawals],
  );
  const monthlyDeposits = useAdminQuery(
    "monthlyDepositTotals",
    (p, signal) => (canDeposits ? p.monthlyDepositTotals(signal) : Promise.resolve(null)),
    [canDeposits, utcMonth],
  );
  const monthlyWithdrawals = useAdminQuery(
    "monthlyWithdrawalTotals",
    (p, signal) => (canWithdrawals ? p.monthlyWithdrawalTotals(signal) : Promise.resolve(null)),
    [canWithdrawals, utcMonth],
  );
  const binary = useAdminQuery(
    "listBinaryPositions",
    (p, signal) => (canBinary ? p.listBinaryPositions(signal) : Promise.resolve([])),
    [canBinary],
  );
  const kyc = useAdminQuery(
    "listKyc",
    (p, signal) => (canKyc ? p.listKyc(signal) : Promise.resolve([])),
    [canKyc],
  );
  const audit = useAdminQuery(
    "listAudit",
    (p) => (canAudit ? p.listAudit() : Promise.resolve([])),
    [canAudit],
  );

  const loading = [
    canUsers && users.loading,
    canSessions && sessions.loading,
    canWithdrawals && withdrawals.loading,
    canBinary && binary.loading,
    canKyc && kyc.loading,
    canAudit && audit.loading,
  ].some(Boolean);
  const queueErrors = [
    canKyc && kyc.error && "KYC reviews",
    canWithdrawals && withdrawals.error && "withdrawals",
  ].filter(Boolean);
  const profileIdFor = (id: string) => formatAdminProfileId(users.data?.find((user) => user.id === id)?.userCode);
  const visibleAuditIdentity = (id: string | null | undefined) => {
    if (!id) return "Unavailable";
    const profile = profileIdFor(id);
    return profile !== "Unavailable" ? "Profile " + profile : isTechnicalReference(id) ? "Recorded reference" : id;
  };
  const workItems = buildOverviewWorkItems({
    kyc: kyc.data ?? [],
    withdrawals: withdrawals.error ? [] : (withdrawals.data?.rows ?? []),
    access: { kyc: canKyc, withdrawals: canWithdrawals },
    profileIdFor,
  });
  const selected = workItems.find((item) => item.id === selectedId) ?? workItems[0] ?? null;
  const workColumns: DataTableColumn<OverviewWorkItem>[] = [
    {
      key: "label",
      header: "Work item",
      cell: (item) => <span className="font-medium">{item.label}</span>,
      sortValue: (item) => item.label,
    },
    {
      key: "category",
      header: "Area",
      cell: (item) => item.category,
      sortValue: (item) => item.category,
    },
    {
      key: "status",
      header: "Status",
      cell: (item) => (
        <StatusBadge
          tone={item.status === "down" || item.status === "escalated" ? "destructive" : "warning"}
        >
          {item.status}
        </StatusBadge>
      ),
      sortValue: (item) => item.status,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Operations Overview"
        description="Platform activity and pending operational work."
        badges={<ProviderBadge />}
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {canUsers && (
            <MetricCard
              label="Users"
              value={users.error ? "Unavailable" : (users.data?.length ?? 0)}
              icon={<Users className="h-4 w-4" />}
            />
          )}
          {canSessions && (
            <MetricCard
              label="Unrevoked sessions"
              value={
                sessions.error
                  ? "Unavailable"
                  : (sessions.data?.filter((s) => s.active).length ?? 0)
              }
              icon={<Activity className="h-4 w-4" />}
              tone="info"
            />
          )}
          {canWithdrawals && (
            <MetricCard
              label="Pending withdrawals"
              value={withdrawals.error ? "Unavailable" : (withdrawals.data?.pending ?? "—")}
              icon={<Wallet className="h-4 w-4" />}
              tone="warning"
            />
          )}
          {canDeposits && (
            <MetricCard
              label="Deposits this month"
              value={
                monthlyDeposits.error ? (
                  "Unavailable"
                ) : (
                  <MonthlyAmounts data={monthlyDeposits.data} />
                )
              }
              hint="Per asset · ledger-confirmed credits this UTC month"
              icon={<ArrowDownLeft className="h-4 w-4" />}
              tone="success"
            />
          )}
          {canWithdrawals && (
            <MetricCard
              label="Withdrawals this month"
              value={
                monthlyWithdrawals.error ? (
                  "Unavailable"
                ) : (
                  <MonthlyAmounts data={monthlyWithdrawals.data} />
                )
              }
              hint="Per asset · internally finalized principal this UTC month, excluding fees"
              icon={<ArrowUpRight className="h-4 w-4" />}
              tone="info"
            />
          )}
          {canBinary && (
            <MetricCard
              label="Open binary positions"
              value={
                binary.error
                  ? "Unavailable"
                  : (binary.data?.filter((b) => b.status === "open").length ?? 0)
              }
              icon={<Timer className="h-4 w-4" />}
              tone="primary"
            />
          )}
        </div>
      )}

      <section
        className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(18rem,1fr)]"
        aria-label="Operations queue"
      >
        <div className="surface-1 min-w-0 rounded-lg border border-border/60 p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-foreground">Operations queue</h2>
            <span className="mono text-xs text-muted-foreground">
              {queueErrors.length ? "—" : `${workItems.length} shown`}
            </span>
          </div>
          {loading ? (
            <LoadingSkeleton rows={3} />
          ) : (
            <>
              {queueErrors.length > 0 ? (
                <p role="status" className="mb-3 text-xs text-warning">
                  Some work queues are unavailable: {queueErrors.join(", ")}.
                </p>
              ) : null}
              {withdrawals.data &&
                !withdrawals.error &&
                withdrawals.data.pending > withdrawals.data.rows.length && (
                  <p className="mb-2 text-xs text-muted-foreground">
                    Showing the newest {withdrawals.data.rows.length} of {withdrawals.data.pending}{" "}
                    pending withdrawals.{" "}
                    <Link to="/withdrawals" className="text-primary underline">
                      View all withdrawals
                    </Link>
                    .
                  </p>
                )}
              <DataTable
                data={workItems}
                columns={workColumns}
                rowKey={(item) => item.id}
                selectedKey={selected?.id}
                onRowClick={(item) => setSelectedId(item.id)}
                searchable={(item) => `${item.label} ${item.category} ${item.status}`}
                searchPlaceholder="Search shown operations"
                emptyTitle={queueErrors.length ? "Queue data unavailable" : "No actionable work"}
                emptyDescription={
                  queueErrors.length
                    ? "Check the affected workspace before treating this queue as clear."
                    : "There are no pending items in the workspaces available to your role."
                }
                pageSize={6}
              />
            </>
          )}
        </div>
        <aside
          className="surface-1 rounded-lg border border-border/60 p-4"
          aria-label="Selected operation details"
        >
          <h2 className="mb-3 text-sm font-semibold text-foreground">Selected item</h2>
          {selected ? (
            <div className="flex min-h-32 flex-col items-start gap-3">
              <div>
                <p className="font-medium text-foreground">{selected.label}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {selected.category} · {selected.status}
                </p>
              </div>
              <Link
                to={selected.to}
                className="text-sm font-medium text-primary underline-offset-4 hover:underline"
              >
                Open workspace
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Select an item to see its workspace.</p>
          )}
        </aside>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {canAudit && (
          <div className="surface-1 rounded-lg border border-border/60 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-foreground">Recent admin actions</h2>
            </div>
            {audit.error ? (
              <p className="text-sm text-destructive">
                Recent admin actions are unavailable. Retry the Audit workspace.
              </p>
            ) : (
              <ul className="divide-y divide-border/50">
                {(audit.data ?? []).slice(0, 6).map((a) => (
                  <li key={a.id} className="py-2 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="mono text-xs text-primary">{a.action}</span>
                      <span className="mono text-[10px] text-muted-foreground">
                        {new Date(a.ts).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      <span className="text-foreground">{visibleAuditIdentity(a.actor)}</span> · target{" "}
                      <span className="mono">{visibleAuditIdentity(a.target)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MonthlyAmounts({ data }: { data?: MonthlyLedgerTotals | null }) {
  if (!data) return <span>Loading…</span>;
  return (
    <span className="flex flex-col gap-1 text-base">
      {data.totals.length ? (
        data.totals.map(({ asset, amount }) => (
          <span key={asset}>
            {asset} {amount}
          </span>
        ))
      ) : (
        <span>{data.unverifiedCount ? "Unavailable" : "0"}</span>
      )}
      <span className="text-xs text-muted-foreground">
        {data.monthStart.slice(0, 7)} UTC · posted evidence only
      </span>
      {data.unverifiedCount > 0 ? (
        <span className="text-xs text-muted-foreground">
          {data.unverifiedCount} unverified postings excluded
        </span>
      ) : null}
    </span>
  );
}
