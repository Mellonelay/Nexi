import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  DataTable,
  type DataTableColumn,
  type DataTableFilter,
} from "@/admin/components/DataTable";
import { DetailDrawer } from "@/admin/components/DetailDrawer";
import { GovernanceShell } from "@/admin/components/GovernancePrimitives";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { useAdminQuery } from "@/admin/data/context";
import { ROLE_LIST } from "@/admin/config/roles";
import type { AdminUser } from "@/admin/types";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/admins")({ component: Page });

function Page() {
  return (
    <RouteGuard permission="admins.view">
      <Inner />
    </RouteGuard>
  );
}
function Inner() {
  const adminsQ = useAdminQuery("listAdmins", (p, signal) => p.listAdmins(signal));
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const admins = adminsQ.data ?? [];
  if (adminsQ.loading)
    return (
      <GovernanceShell title="Admin Accounts" description="Governed operator identity and access.">
        <LoadingSkeleton rows={5} />
      </GovernanceShell>
    );
  if (adminsQ.error)
    return (
      <GovernanceShell title="Admin Accounts" description="Governed operator identity and access.">
        <ErrorState title="Could not load admin accounts" description={adminsQ.error.message} />
      </GovernanceShell>
    );
  const cols: DataTableColumn<AdminUser>[] = [
    {
      key: "name",
      header: "Account",
      sortValue: (a) => a.displayName,
      cell: (a) => (
        <div>
          <div className="font-medium">{a.displayName}</div>
          <div className="text-xs text-muted-foreground">{a.email}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      sortValue: (a) => a.role,
      cell: (a) => (
        <span className="mono text-xs text-primary">
          {ROLE_LIST.find((r) => r.id === a.role)?.label ?? a.role}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortValue: (a) => a.status ?? "unknown",
      cell: (a) => (
        <StatusBadge
          tone={
            a.status === "suspended"
              ? "destructive"
              : a.status === "invited"
                ? "warning"
                : "success"
          }
        >
          {a.status ?? "unknown"}
        </StatusBadge>
      ),
    },
    {
      key: "mfa",
      header: "MFA",
      cell: (a) => (
        <StatusBadge
          tone={
            a.mfaState === "enabled" || a.mfaEnabled
              ? "success"
              : a.mfaState === "unknown"
                ? "neutral"
                : "warning"
          }
        >
          {a.mfaState ??
            (a.mfaEnabled === undefined ? "unknown" : a.mfaEnabled ? "enabled" : "not enabled")}
        </StatusBadge>
      ),
    },
    {
      key: "last",
      header: "Last active",
      sortValue: (a) => a.lastActiveAt,
      cell: (a) => (
        <span className="mono text-xs text-muted-foreground">
          {new Date(a.lastActiveAt).toLocaleString()}
        </span>
      ),
    },
  ];
  const filters: DataTableFilter<AdminUser>[] = [
    {
      key: "status",
      label: "status",
      options: [
        { value: "active", label: "Active" },
        { value: "suspended", label: "Suspended" },
        { value: "invited", label: "Invited" },
      ],
      match: (a, v) => (a.status ?? "unknown") === v,
    },
  ];
  return (
    <GovernanceShell
      title="Admin Accounts"
      description="Review operator identity, roles and sessions. Role assignments require separately approved provisioning."
    >
      <DataTable
        data={admins}
        columns={cols}
        filters={filters}
        searchable={(a) => `${a.displayName} ${a.email} ${a.role}`}
        searchPlaceholder="Search account…"
        rowKey={(a) => a.id}
        onRowClick={setSelected}
        rowActions={(a) => (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setSelected(a)}>
              Inspect
            </Button>
          </div>
        )}
      />
      <DetailDrawer
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
        title={selected?.displayName ?? ""}
        subtitle={selected?.email}
        badges={
          selected ? (
            <StatusBadge tone={selected.status === "suspended" ? "destructive" : "success"}>
              {selected.status ?? "unknown"}
            </StatusBadge>
          ) : null
        }
        sections={
          selected
            ? [
                {
                  id: "identity",
                  title: "Account",
                  fields: [
                    {
                      label: "Role",
                      value: ROLE_LIST.find((r) => r.id === selected.role)?.label ?? selected.role,
                    },
                    {
                      label: "MFA",
                      value:
                        selected.mfaState ??
                        (selected.mfaEnabled === undefined
                          ? "Unknown"
                          : selected.mfaEnabled
                            ? "Enabled"
                            : "Not enabled"),
                    },
                    {
                      label: "Last active",
                      value: new Date(selected.lastActiveAt).toLocaleString(),
                    },
                    { label: "Persisted assignments", value: selected.roleAssignments?.map(a => a.roleId).join(", ") || "None" },
                    { label: "Active sessions", value: String((selected.sessions ?? []).filter(s => s.active).length) },
                  ],
                },
                {
                  id: "audit",
                  title: "Recent audit",
                  content: (
                    <p className="text-xs text-muted-foreground">
                      Review linked audit records to inspect linked before/after events for {selected.id}.
                    </p>
                  ),
                },
              ]
            : []
        }
      />
    </GovernanceShell>
  );
}
