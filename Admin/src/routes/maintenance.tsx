import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { GovernanceShell, ReceiptBanner } from "@/admin/components/GovernancePrimitives";
import { useReceipt } from "@/admin/components/governance-hooks";
import { RouteGuard } from "@/admin/components/RouteGuard";
import { ConsequentialActionDialog } from "@/admin/components/ConsequentialActionDialog";
import { DurableJobRecoveryPanel } from "@/admin/components/DurableJobRecoveryPanel";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { LoadingSkeleton, ErrorState } from "@/admin/components/states";
import { useAdminData } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import {
  adminQueryScope,
  adminScopedQueryKey,
  type AdminQueryScope,
} from "@/admin/data/query-keys";
import type { MaintenanceScope, MaintenanceWindow } from "@/admin/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/maintenance")({ component: Page });
function maintenanceQueryKey(scope: AdminQueryScope) {
  return adminScopedQueryKey("maintenance", "windows", scope);
}

function isAuthorizationError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error.status === 401 || error.status === 403)
  );
}

function Page() {
  const session = useAdminSession();
  // Stable scope identity avoids needless Query refetches/socket resubscriptions on rerenders.
  const queryScope = useMemo(() => adminQueryScope(session), [session]);
  return (
    <RouteGuard permission="maintenance.view">
      <div className="flex min-w-0 flex-col gap-6">
        <Inner key={JSON.stringify(queryScope)} queryScope={queryScope} />
        <DurableJobRecoveryPanel />
      </div>
    </RouteGuard>
  );
}
function Inner({ queryScope }: { queryScope: AdminQueryScope }) {
  const provider = useAdminData();
  const session = useAdminSession();
  const receipt = useReceipt();
  const queryClient = useQueryClient();
  const queryKey = useMemo(() => maintenanceQueryKey(queryScope), [queryScope]);
  const q = useQuery({
    queryKey,
    queryFn: ({ signal }) => provider.listMaintenanceWindows(signal),
    enabled: session.can("maintenance.view"),
  });
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey, exact: true });
  }, [queryClient, queryKey]);
  const [scope, setScope] = useState<MaintenanceScope>("global");
  const [target, setTarget] = useState("all");
  const [scheduledAt, setScheduledAt] = useState(isoInput(60));
  const [endsAt, setEndsAt] = useState(isoInput(120));
  const [pending, setPending] = useState<{
    kind: "schedule" | "cancel";
    item?: MaintenanceWindow;
  } | null>(null);
  if (q.isPending)
    return (
      <GovernanceShell
        title="Maintenance"
        description="Audited maintenance schedule, not a service or traffic control."
      >
        <LoadingSkeleton rows={7} />
      </GovernanceShell>
    );
  if (isAuthorizationError(q.error) || (q.error && !q.data))
    return (
      <GovernanceShell
        title="Maintenance"
        description="Audited maintenance schedule, not a service or traffic control."
      >
        <ErrorState
          title="Could not load maintenance"
          description={q.error?.message ?? "Unknown error"}
        />
      </GovernanceShell>
    );
  const windows = q.data ?? [];
  const refreshError = q.error;
  const canEdit = session.can("maintenance.edit");
  return (
    <GovernanceShell
      title="Maintenance"
      description="Record and cancel planned windows. This schedule does not block traffic, pause trading, or change services."
    >
      <ReceiptBanner receipt={receipt.receipt} onDismiss={receipt.clear} />
      {refreshError ? (
        <p role="status" className="text-sm text-destructive">
          Maintenance windows could not be refreshed: {refreshError.message}
        </p>
      ) : null}
      <div className="surface-1 grid gap-3 rounded-lg border border-border/60 p-4 md:grid-cols-5">
        <div>
          <Label>Scope</Label>
          <select
            value={scope}
            aria-label="Maintenance scope"
            onChange={(e) => setScope(e.target.value as MaintenanceScope)}
            className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="global">Global</option>
            <option value="route">Route</option>
            <option value="market">Market</option>
            <option value="pair">Pair</option>
          </select>
        </div>
        <div>
          <Label htmlFor="maintenance-target">Target</Label>
          <Input
            id="maintenance-target"
            className="mt-1"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="maintenance-start">Start</Label>
          <Input
            id="maintenance-start"
            className="mt-1"
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="maintenance-end">End</Label>
          <Input
            id="maintenance-end"
            className="mt-1"
            type="datetime-local"
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
          />
        </div>
        <div className="flex items-end">
          <Button
            className="w-full"
            disabled={!canEdit || !target.trim()}
            onClick={() => setPending({ kind: "schedule" })}
          >
            Schedule
          </Button>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {windows.map((w) => (
          <div key={w.id} className="surface-1 rounded-lg border border-border/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-medium">{w.target}</span>
                <div className="mt-1 text-xs text-muted-foreground">
                  {w.scope} · {new Date(w.scheduledAt).toLocaleString()} →{" "}
                  {new Date(w.endsAt).toLocaleString()}
                </div>
              </div>
              <StatusBadge
                tone={
                  w.status === "active"
                    ? "warning"
                    : w.status === "scheduled"
                      ? "info"
                      : w.status === "cancelled"
                        ? "destructive"
                        : "neutral"
                }
              >
                {w.status === "active" ? "In scheduled window" : w.status}
              </StatusBadge>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{w.reason}</p>
            {w.status === "scheduled" || w.status === "active" ? (
              <Button
                className="mt-3"
                size="sm"
                variant="destructive"
                disabled={!canEdit}
                onClick={() => setPending({ kind: "cancel", item: w })}
              >
                Cancel window
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      {pending?.kind === "schedule" ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(o) => !o && setPending(null)}
          title="Schedule maintenance"
          description="The exact scope, target, timing, environment, and reason will be recorded."
          target={`${scope}:${target}`}
          targetId={`${scope}:${target}`}
          action="maintenance.schedule"
          permission="maintenance.edit"
          currentState="not scheduled"
          proposedState={`scheduled ${scheduledAt} → ${endsAt}`}
          onConfirm={async (reason) => {
            const result = await provider.scheduleMaintenanceWindow(
              {
                scope,
                target,
                scheduledAt: new Date(scheduledAt).toISOString(),
                endsAt: new Date(endsAt).toISOString(),
                reason,
              },
              {
                actorId: session.actorId ?? undefined,
                actor: session.actorName,
                role: session.roleId,
                environment: session.environment,
                reason,
              },
            );
            receipt.record("maintenance.schedule", result);
            refresh();
            return result;
          }}
        />
      ) : null}
      {pending?.kind === "cancel" && pending.item ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(o) => !o && setPending(null)}
          title="Cancel maintenance"
          description="Cancellation is auditable and preserves the original window history."
          target={pending.item.target}
          targetId={pending.item.id}
          action="maintenance.cancel"
          permission="maintenance.edit"
          currentState={pending.item.status}
          proposedState="cancelled"
          destructive
          onConfirm={async (reason) => {
            try {
              const result = await provider.cancelMaintenanceWindow(pending.item!.id, {
                actorId: session.actorId ?? undefined,
                actor: session.actorName,
                role: session.roleId,
                environment: session.environment,
                reason,
              });
              receipt.record("maintenance.cancel", result);
              return result;
            } finally {
              refresh();
            }
          }}
        />
      ) : null}
    </GovernanceShell>
  );
}
function isoInput(minutes: number) {
  const d = new Date(Date.now() + minutes * 60_000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
