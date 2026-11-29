import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { PageHeader } from "@/admin/components/PageHeader";
import { MetricCard } from "@/admin/components/MetricCard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { ProviderBadge } from "@/admin/components/ProviderBadge";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { useAdminQuery } from "@/admin/data/context";
import { DataTable, type DataTableColumn } from "@/admin/components/DataTable";
import { useAdminSession } from "@/admin/session/session";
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
  const users = useAdminQuery("listUsers", (p, signal) => (canUsers ? p.listUsers(signal) : Promise.resolve([])), [canUsers]);
  const sessions = useAdminQuery(
    "listSessions", (p, signal) => (canSessions ? p.listSessions(signal) : Promise.resolve([])),
    [canSessions],
  );
  const withdrawals = useAdminQuery(
    "listWithdrawals", (p) => (canWithdrawals ? p.listWithdrawals() : Promise.resolve([])),
    [canWithdrawals],
  );
  const deposits = useAdminQuery(
    "listDeposits", (p) => (canDeposits ? p.listDeposits() : Promise.resolve([])),
    [canDeposits],
  );
  const binary = useAdminQuery(
    "listBinaryPositions", (p, signal) => (canBinary ? p.listBinaryPositions(signal) : Promise.resolve([])),
    [canBinary],
  );
  const kyc = useAdminQuery("listKyc", (p, signal) => (canKyc ? p.listKyc(signal) : Promise.resolve([])), [canKyc]);
  const audit = useAdminQuery("listAudit", (p) => (canAudit ? p.listAudit() : Promise.resolve([])), [canAudit]);

  const loading = [
    canUsers && users.loading,
    canSessions && sessions.loading,
    canWithdrawals && withdrawals.loading,
    canDeposits && deposits.loading,
    canBinary && binary.loading,
    canKyc && kyc.loading,
    canAudit && audit.loading,
  ].some(Boolean);
  const queueErrors = [
    canKyc && kyc.error && "KYC reviews",
    canWithdrawals && withdrawals.error && "withdrawals",
  ].filter(Boolean);
  const workItems = buildOverviewWorkItems({
    kyc: kyc.data ?? [],
    withdrawals: withdrawals.data ?? [],
    access: { kyc: canKyc, withdrawals: canWithdrawals },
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
              value={
                withdrawals.error
                  ? "Unavailable"
                  : (withdrawals.data?.filter((w) => w.status === "pending").length ?? 0)
              }
              icon={<Wallet className="h-4 w-4" />}
              tone="warning"
            />
          )}
          {canDeposits && (
            <MetricCard
              label="Deposits this month"
              value={
                deposits.error ? (
                  "Unavailable"
                ) : (
                  <MonthlyAmounts
                    rows={deposits.data ?? []}
                    dateOf={(row) => row.creditedAt}
                    include={(row) => row.status === "credited"}
                  />
                )
              }
              hint="Per asset · credited this UTC month · latest 500 API records"
              icon={<ArrowDownLeft className="h-4 w-4" />}
              tone="success"
            />
          )}
          {canWithdrawals && (
            <MetricCard
              label="Withdrawals this month"
              value={
                withdrawals.error ? (
                  "Unavailable"
                ) : (
                  <MonthlyAmounts
                    rows={withdrawals.data ?? []}
                    dateOf={(row) => row.createdAt}
                    include={(row) => row.status === "confirmed"}
                  />
                )
              }
              hint="Per asset · settled requests created this UTC month · latest 500 API records"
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
              {queueErrors.length ? "—" : `${workItems.length} items`}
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
              <DataTable
                data={workItems}
                columns={workColumns}
                rowKey={(item) => item.id}
                selectedKey={selected?.id}
                onRowClick={(item) => setSelectedId(item.id)}
                searchable={(item) => `${item.label} ${item.category} ${item.status}`}
                searchPlaceholder="Search operations"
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
                      <span className="text-foreground">{a.actor}</span> · target{" "}
                      <span className="mono">{a.target}</span>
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

function MonthlyAmounts<T extends { asset: string; amount: string }>({
  rows,
  dateOf,
  include,
}: {
  rows: T[];
  dateOf: (row: T) => string | undefined;
  include: (row: T) => boolean;
}) {
  const now = new Date();
  const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const nextMonth = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1);
  const totals = new Map<string, bigint>();

  for (const row of rows) {
    const timestamp = dateOf(row);
    if (!include(row) || !timestamp) continue;
    const time = Date.parse(timestamp);
    const match = /^(\d+)(?:\.(\d{1,18}))?$/.exec(row.amount);
    if (!Number.isFinite(time) || time < monthStart || time >= nextMonth || !match) continue;
    const amount = BigInt(match[1]) * 10n ** 18n + BigInt((match[2] ?? "").padEnd(18, "0") || "0");
    totals.set(row.asset, (totals.get(row.asset) ?? 0n) + amount);
  }

  const entries = [...totals].sort(([left], [right]) => left.localeCompare(right));
  if (entries.length === 0) return <span>0</span>;

  return (
    <span className="flex flex-col gap-1 text-base">
      {entries.map(([asset, amount]) => {
        const whole = amount / 10n ** 18n;
        const fraction = (amount % 10n ** 18n).toString().padStart(18, "0").replace(/0+$/, "");
        return (
          <span key={asset}>
            {asset} {whole}
            {fraction ? `.${fraction}` : ""}
          </span>
        );
      })}
    </span>
  );
}
