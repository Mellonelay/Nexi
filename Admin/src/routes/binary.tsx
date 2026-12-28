import { useQuery, useQueryClient } from "@tanstack/react-query";
import { TechnicalReference } from "@/admin/components/TechnicalReference";
import { formatAdminProfileId } from "@/admin/data/profile-identity";
import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useAdminData } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import { validBinaryStakeBounds } from "@/admin/data/binary-global-terms";
import {
  adminQueryScope,
  adminScopedQueryKey,
  type AdminQueryScope,
} from "@/admin/data/query-keys";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { BinaryPair, BinaryPosition, BinaryGlobalConfiguration } from "@/admin/types";
import { mapBinaryInternal } from "@/admin/types";
import { isOngoingBinaryPositionStatus } from "@/admin/data/binary-position-view";
import { Pause, Play, RefreshCw } from "lucide-react";
import { z } from "zod";

const binarySearchSchema = z.object({
  view: z.enum(["positions", "pairs", "audit"]).optional(),
  reference: z.string().optional(),
});

export const Route = createFileRoute("/binary")({
  validateSearch: binarySearchSchema,
  component: Page,
});

type PendingSettle = { pos: BinaryPosition };
type BinaryQueryResource = "pairs" | "positions" | "global-configuration";

function binaryQueryKey(resource: BinaryQueryResource, scope: AdminQueryScope) {
  return adminScopedQueryKey("binary", resource, scope);
}
type BinaryQueryKey = ReturnType<typeof binaryQueryKey>;

function isAuthorizationError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    (error.status === 401 || error.status === 403)
  );
}

function Page() {
  return (
    <RouteGuard permission="binary.view">
      <Inner />
    </RouteGuard>
  );
}

function Inner() {
  const search = Route.useSearch();
  const view = search.reference ? "positions" : (search.view ?? "positions");
  const provider = useAdminData();
  const session = useAdminSession();
  const queryClient = useQueryClient();
  const canView = session.can("binary.view");
  // Stable scope identity avoids needless Query refetches/socket resubscriptions on rerenders.
  const queryScope = useMemo(() => adminQueryScope(session), [session]);
  const pairsKey = useMemo(() => binaryQueryKey("pairs", queryScope), [queryScope]);
  const positionsKey = useMemo(() => binaryQueryKey("positions", queryScope), [queryScope]);
  const pairsQ = useQuery({
    queryKey: pairsKey,
    queryFn: ({ signal }) => provider.listBinaryPairs(signal),
    enabled: canView,
    refetchInterval: view === "pairs" ? 30_000 : false,
    refetchIntervalInBackground: false,
  });
  const posQ = useQuery({
    queryKey: positionsKey,
    queryFn: ({ signal }) => provider.listBinaryPositions(signal),
    enabled: canView,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const refreshPositions = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: positionsKey, exact: true });
  }, [positionsKey, queryClient]);

  // Events carry no position or customer data. Re-read the authorized HTTP
  // projection and let Query coalesce this with focus/reconnect/readback work.
  useEffect(() => {
    if (!canView || !provider.subscribeToBinaryPositions) return;
    return provider.subscribeToBinaryPositions(() => {
      refreshPositions();
      // Pair availability advances via the same durable configuration event.
      if (view === "pairs") void queryClient.invalidateQueries({ queryKey: pairsKey, exact: true });
    });
  }, [canView, pairsKey, provider, queryClient, refreshPositions, view]);

  const authorizationError = isAuthorizationError(pairsQ.error)
    ? pairsQ.error
    : isAuthorizationError(posQ.error)
      ? posQ.error
      : undefined;
  if (pairsQ.isPending || posQ.isPending)
    return (
      <Shell>
        <LoadingSkeleton rows={5} />
      </Shell>
    );
  if (authorizationError || (!pairsQ.data && pairsQ.error) || (!posQ.data && posQ.error))
    return (
      <Shell>
        <ErrorState
          title="Could not load binary"
          description={
            (authorizationError ?? pairsQ.error ?? posQ.error)?.message ??
            "Binary data is unavailable."
          }
        />
      </Shell>
    );

  const pairs = pairsQ.data ?? [];
  const positions = posQ.data ?? [];
  const refreshError = pairsQ.error ?? posQ.error;
  const open = positions.filter((p) => p.status === "open").length;
  const maintenance = pairs.filter((p) => p.maintenance).length;

  return (
    <Shell maintenance={maintenance} open={open}>
      <div className="rounded-md border border-border/60 bg-background/40 p-3 text-xs text-muted-foreground">
        <span className="mono text-primary">Public labels</span> are{" "}
        <span className="text-foreground">Long</span> and{" "}
        <span className="text-foreground">Short</span>; internally mapped to
        <span className="mono text-warning"> UP</span> and{" "}
        <span className="mono text-warning">DOWN</span>. Duration, payout and stake limits are
        configured globally across eligible pairs.
      </div>

      {refreshError ? (
        <p
          role="alert"
          className="rounded-md border border-warning/40 px-3 py-2 text-xs text-warning"
        >
          Refresh failed; showing previously loaded Binary data. {refreshError.message}
        </p>
      ) : null}

      {view === "pairs" ? (
        <PairsPanel
          key={queryScope.join("\u001f")}
          pairs={pairs}
          queryScope={queryScope}
          pairsKey={pairsKey}
        />
      ) : view === "audit" ? (
        <AuditTimeline actionPrefix="binary." limit={40} />
      ) : (
        <PositionsPanel
          key={queryScope.join("\u001f")}
          positions={positions}
          onRefresh={refreshPositions}
          reference={search.reference}
        />
      )}
      {view !== "audit" ? (
        <details className="border-t border-border/60 pt-3">
          <summary className="cursor-pointer text-xs font-medium">Binary audit history</summary>
          <div className="pt-3">
            <AuditTimeline actionPrefix="binary." limit={40} />
          </div>
        </details>
      ) : null}
    </Shell>
  );
}

function Shell({
  children,
  maintenance,
  open,
}: {
  children: React.ReactNode;
  maintenance?: number;
  open?: number;
}) {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Binary Trading"
        description="Manage trading pairs, settings and ongoing trades."
        badges={
          <>
            <ProviderBadge />
            {maintenance ? (
              <StatusBadge tone="warning" dot={false}>
                {maintenance} maintenance
              </StatusBadge>
            ) : null}
            {open ? (
              <StatusBadge tone="primary" dot={false}>
                {open} open positions
              </StatusBadge>
            ) : null}
          </>
        }
      />
      {children}
    </div>
  );
}

function PairsPanel({
  pairs,
  queryScope,
  pairsKey,
}: {
  pairs: BinaryPair[];
  queryScope: AdminQueryScope;
  pairsKey: BinaryQueryKey;
}) {
  const provider = useAdminData();
  const session = useAdminSession();
  const queryClient = useQueryClient();
  const canEdit = session.can("binary.edit");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pausing, setPausing] = useState<BinaryPair | null>(null);
  const selected = useMemo(
    () => (selectedId ? (pairs.find((p) => p.id === selectedId) ?? null) : null),
    [pairs, selectedId],
  );
  const columns: DataTableColumn<BinaryPair>[] = [
    {
      key: "symbol",
      header: "Pair",
      sortValue: (p) => p.symbol,
      cell: (p) => <span className="mono text-sm font-medium text-primary">{p.symbol}</span>,
    },
    {
      key: "state",
      header: "Availability",
      cell: (p) => (
        <StatusBadge tone={p.maintenance ? "warning" : p.enabled ? "success" : "neutral"}>
          {p.maintenance ? "maintenance" : p.enabled ? "available" : "unavailable"}
        </StatusBadge>
      ),
    },
  ];
  const filters: DataTableFilter<BinaryPair>[] = [
    {
      key: "state",
      label: "availability",
      options: [
        { value: "enabled", label: "Available" },
        { value: "disabled", label: "Unavailable" },
        { value: "maintenance", label: "Maintenance" },
      ],
      match: (p, v) =>
        v === "enabled"
          ? p.enabled && !p.maintenance
          : v === "disabled"
            ? !p.enabled
            : p.maintenance,
    },
  ];
  return (
    <>
      <BinaryGlobalSettings queryScope={queryScope} />
      <div className="rounded-md border border-border/60 p-3 text-xs text-muted-foreground">
        Global Options settings control duration, payout and stake bounds per term for eligible
        pairs. Pair controls below preserve each pair's separate availability and maintenance
        settings.
      </div>
      <DataTable
        data={pairs}
        columns={columns}
        filters={filters}
        searchable={(p) => p.symbol}
        searchPlaceholder="Search pair…"
        rowKey={(p) => p.id}
        onRowClick={(p) => setSelectedId(p.id)}
        rowActions={(p) => (
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              data-testid={`bin-inspect-${p.id}`}
              onClick={() => setSelectedId(p.id)}
            >
              Inspect
            </Button>
            <Button
              variant={p.maintenance ? "default" : "destructive"}
              size="sm"
              disabled={!canEdit}
              data-testid={`bin-pause-${p.id}`}
              onClick={() => setPausing(p)}
            >
              {p.maintenance ? (
                <>
                  <Play className="mr-1 h-3.5 w-3.5" /> Resume
                </>
              ) : (
                <>
                  <Pause className="mr-1 h-3.5 w-3.5" /> Pause
                </>
              )}
            </Button>
          </div>
        )}
      />
      <DetailDrawer
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={selected ? <span className="mono text-primary">{selected.symbol}</span> : ""}
        subtitle={selected ? selected.symbol : undefined}
        badges={
          selected ? (
            <StatusBadge
              tone={selected.maintenance ? "warning" : selected.enabled ? "success" : "neutral"}
            >
              {selected.maintenance
                ? "maintenance"
                : selected.enabled
                  ? "available"
                  : "unavailable"}
            </StatusBadge>
          ) : null
        }
        sections={
          selected
            ? [
                {
                  id: "pair",
                  title: "Pair availability",
                  fields: [
                    { label: "Symbol", value: selected.symbol, mono: true },
                    {
                      label: "Availability",
                      value: selected.maintenance
                        ? "Maintenance"
                        : selected.enabled
                          ? "Available"
                          : "Unavailable",
                    },
                    {
                      label: "Shared policy",
                      value: "Global Binary Settings controls duration, payout and stake limits.",
                    },
                  ],
                },
                {
                  id: "audit",
                  title: "Audit timeline",
                  content: <AuditTimeline targetId={selected.id} heading="" limit={15} />,
                },
              ]
            : []
        }
        actions={
          selected ? (
            <Button
              variant={selected.maintenance ? "default" : "destructive"}
              size="sm"
              disabled={!canEdit}
              onClick={() => setPausing(selected)}
            >
              {selected.maintenance ? "Resume" : "Pause"}
            </Button>
          ) : null
        }
      />
      {pausing ? (
        <ConsequentialActionDialog
          open
          onOpenChange={(open) => {
            if (!open) setPausing(null);
          }}
          title={pausing.maintenance ? "Resume pair" : "Pause pair (maintenance)"}
          description="Paused pairs reject new positions. Existing positions continue toward strike."
          target={<span className="mono">{pausing.symbol}</span>}
          targetId={pausing.id}
          action={pausing.maintenance ? "binary.resume_pair" : "binary.pause_pair"}
          permission="binary.edit"
          currentState={
            <StatusBadge tone={pausing.maintenance ? "warning" : "success"}>
              {pausing.maintenance ? "maintenance" : "available"}
            </StatusBadge>
          }
          proposedState={
            <StatusBadge tone={pausing.maintenance ? "success" : "warning"}>
              {pausing.maintenance ? "available" : "maintenance"}
            </StatusBadge>
          }
          destructive={!pausing.maintenance}
          submitLabel={pausing.maintenance ? "Resume" : "Pause"}
          successMessage="Pair availability updated"
          onConfirm={(reason) =>
            provider.pauseBinaryPair(pausing.id, !pausing.maintenance, {
              actorId: session.actorId ?? undefined,
              actor: session.actorName,
              role: session.roleId,
              environment: session.environment,
              reason,
            })
          }
          onSuccess={() => {
            setPausing(null);
            void queryClient.invalidateQueries({ queryKey: pairsKey, exact: true });
          }}
        />
      ) : null}
    </>
  );
}

function BinaryGlobalSettings({ queryScope }: { queryScope: AdminQueryScope }) {
  const provider = useAdminData();
  const session = useAdminSession();
  const queryClient = useQueryClient();
  const canEdit = session.can("binary.edit");
  const queryKey = useMemo(() => binaryQueryKey("global-configuration", queryScope), [queryScope]);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => provider.getBinaryGlobalConfiguration(signal),
  });
  // A saved policy from another Admin session uses the same durable outbox
  // invalidation as position changes. Never replace an operator's dirty draft.
  useEffect(() => {
    if (!provider.subscribeToBinaryPositions) return;
    return provider.subscribeToBinaryPositions(() => {
      void queryClient.invalidateQueries({ queryKey, exact: true });
    });
  }, [provider, queryClient, queryKey]);
  const [draft, setDraft] = useState<BinaryGlobalConfiguration | null>(null);
  const [dirty, setDirty] = useState(false);
  const [payoutInputs, setPayoutInputs] = useState<Record<number, string>>({});
  const [newDurationSeconds, setNewDurationSeconds] = useState("");
  const reason = "Admin action: update Binary configuration";
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (query.data && !dirty) {
      setDraft(query.data);
      setPayoutInputs(
        Object.fromEntries(
          query.data.durations.map((item) => [
            item.durationSeconds,
            item.payoutRate > 0 ? (item.payoutRate * 100).toFixed(8).replace(/\.?0+$/, "") : "",
          ]),
        ),
      );
    }
  }, [dirty, query.data]);

  const durations = draft?.durations ?? [];
  const valid = Boolean(
    draft &&
    durations.length >= 1 &&
    durations.length <= 64 &&
    new Set(durations.map((item) => item.durationSeconds)).size === durations.length &&
    durations.every(
      (item) =>
        Number.isSafeInteger(item.durationSeconds) &&
        item.durationSeconds >= 1 &&
        item.durationSeconds <= 86400,
    ) &&
    durations.every(
      (item) =>
        /^(?:\d+)(?:\.\d{1,8})?$/.test(payoutInputs[item.durationSeconds] ?? "") &&
        Number.isFinite(item.payoutRate) &&
        item.payoutRate > 0 &&
        validBinaryStakeBounds(item.minStake, item.maxStake),
    ),
  );
  const updateDuration = (
    durationSeconds: number,
    patch: Partial<BinaryGlobalConfiguration["durations"][number]>,
  ) => {
    setDirty(true);
    setDraft((current) =>
      current
        ? {
            ...current,
            durations: current.durations.map((item) =>
              item.durationSeconds === durationSeconds ? { ...item, ...patch } : item,
            ),
          }
        : current,
    );
  };
  const addDuration = () => {
    const seconds = Number(newDurationSeconds);
    if (
      !canEdit ||
      saving ||
      !Number.isSafeInteger(seconds) ||
      seconds < 1 ||
      seconds > 86400 ||
      durations.length >= 64 ||
      durations.some((item) => item.durationSeconds === seconds)
    )
      return;
    setDirty(true);
    setDraft((current) =>
      current
        ? {
            ...current,
            durations: [
              ...current.durations,
              {
                durationSeconds: seconds,
                payoutRate: 0,
                minStake: "",
                maxStake: "",
                enabled: false,
              },
            ].sort((a, b) => a.durationSeconds - b.durationSeconds),
          }
        : current,
    );
    setPayoutInputs((current) => ({ ...current, [seconds]: "" }));
    setNewDurationSeconds("");
  };
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || !valid || !canEdit || saving) return;
    setSaving(true);
    setMessage(null);
    try {
      const result = await provider.updateBinaryGlobalConfiguration(
        {
          expectedVersion: draft.version,
          durations: draft.durations,
        },
        {
          actor: session.actorName,
          role: session.roleId,
          environment: session.environment,
          reason: reason.trim(),
        },
      );
      setMessage(result.ok ? "Global settings saved." : "Settings were not accepted.");
      await queryClient.invalidateQueries({ queryKey, exact: true });
      if (queryClient.getQueryState(queryKey)?.status === "success") setDirty(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save global settings.");
    } finally {
      setSaving(false);
    }
  };
  const authorizationError = isAuthorizationError(query.error);

  return (
    <form
      onSubmit={save}
      className="space-y-4 rounded-lg border border-border/60 bg-background/40 p-4"
    >
      <div>
        <h2 className="font-semibold">Global Binary Settings</h2>
        <p className="text-xs text-muted-foreground">
          Configure duration, payout and stake limits independently for each Options term. Changes
          apply to new positions only; already accepted positions preserve their terms.
        </p>
        {draft?.version === 0 && (
          <p role="status" className="mt-2 text-sm text-warning">
            No global policy is saved. Set each duration's seconds, payout and minimum/maximum
            stake, then choose availability. Existing pair terms remain active until saved.
          </p>
        )}
      </div>
      {query.isPending && !draft ? (
        <LoadingSkeleton rows={2} />
      ) : authorizationError || (query.error && !draft) ? (
        <ErrorState
          title="Could not load global Binary settings"
          description={query.error?.message ?? "Binary settings are unavailable."}
        />
      ) : !draft ? (
        <p className="text-sm text-muted-foreground">Global settings are not configured.</p>
      ) : (
        <>
          {query.error ? (
            <p role="alert" className="text-xs text-warning">
              Refresh failed; showing the last loaded settings. Saving is disabled until settings
              can be confirmed. {query.error.message}
            </p>
          ) : null}
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Add duration (seconds)">
              <Input
                type="number"
                min={1}
                max={86400}
                step={1}
                value={newDurationSeconds}
                disabled={!canEdit || saving || durations.length >= 64}
                onChange={(event) => setNewDurationSeconds(event.target.value)}
              />
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={
                !canEdit ||
                saving ||
                durations.length >= 64 ||
                !Number.isSafeInteger(Number(newDurationSeconds)) ||
                Number(newDurationSeconds) < 1 ||
                Number(newDurationSeconds) > 86400 ||
                durations.some((item) => item.durationSeconds === Number(newDurationSeconds))
              }
              onClick={addDuration}
            >
              Add duration
            </Button>
            <p className="text-xs text-muted-foreground">
              Durations can be edited or removed. Accepted positions keep their original versioned
              terms.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {durations.map((setting, index) => {
              const duration = setting.durationSeconds;
              return (
                <div key={duration} className="space-y-3 rounded-md border border-border/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-medium">Options term {index + 1}</h3>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={!canEdit || saving || durations.length <= 1}
                      onClick={() => {
                        setDirty(true);
                        setDraft((current) =>
                          current
                            ? {
                                ...current,
                                durations: current.durations.filter((_, i) => i !== index),
                              }
                            : current,
                        );
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                  {setting ? (
                    <>
                      <Field label="Duration (seconds)">
                        <Input
                          type="number"
                          min={1}
                          max={86400}
                          step={1}
                          defaultValue={duration}
                          disabled={!canEdit || saving}
                          onBlur={(event) => {
                            const seconds = Number(event.target.value);
                            if (
                              Number.isSafeInteger(seconds) &&
                              seconds >= 1 &&
                              seconds <= 86400 &&
                              !durations.some(
                                (term, i) => i !== index && term.durationSeconds === seconds,
                              )
                            ) {
                              setDirty(true);
                              setDraft((current) =>
                                current
                                  ? {
                                      ...current,
                                      durations: current.durations.map((term, i) =>
                                        i === index ? { ...term, durationSeconds: seconds } : term,
                                      ),
                                    }
                                  : current,
                              );
                              setPayoutInputs((current) => {
                                const next = { ...current };
                                next[seconds] = next[duration] ?? "";
                                if (seconds !== duration) delete next[duration];
                                return next;
                              });
                            } else {
                              event.target.value = String(duration);
                              setMessage(
                                "Duration must be unique and between 1 and 86400 seconds.",
                              );
                            }
                          }}
                        />
                      </Field>
                      <Field label="Minimum stake">
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={setting.minStake}
                          disabled={!canEdit || saving}
                          onChange={(event) =>
                            updateDuration(duration, { minStake: event.target.value })
                          }
                        />
                      </Field>
                      <Field label="Maximum stake">
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={setting.maxStake}
                          disabled={!canEdit || saving}
                          onChange={(event) =>
                            updateDuration(duration, { maxStake: event.target.value })
                          }
                        />
                      </Field>
                      <Field label="Payout (%)">
                        <Input
                          type="text"
                          inputMode="decimal"
                          value={payoutInputs[duration] ?? ""}
                          disabled={!canEdit || saving}
                          onChange={(e) => {
                            const value = e.target.value;
                            setPayoutInputs((current) => ({ ...current, [duration]: value }));
                            const [whole, fraction = ""] = value.split(".");
                            const padded = whole.padStart(3, "0");
                            updateDuration(duration, {
                              payoutRate: /^\d+(?:\.\d*)?$/.test(value)
                                ? Number(padded.slice(0, -2) + "." + padded.slice(-2) + fraction)
                                : Number.NaN,
                            });
                          }}
                        />
                      </Field>
                      <label className="flex items-center justify-between gap-3 text-xs">
                        <span>Duration available</span>
                        <Switch
                          checked={setting.enabled}
                          disabled={!canEdit || saving}
                          onCheckedChange={(enabled) => updateDuration(duration, { enabled })}
                        />
                      </label>
                    </>
                  ) : (
                    <p className="text-xs text-destructive">Missing from backend configuration.</p>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!canEdit || !valid || saving || Boolean(query.error)}>
              {saving
                ? "Saving…"
                : draft.version === 0
                  ? "Initialize global settings"
                  : "Save global settings"}
            </Button>
            {draft.version > 0 ? (
              <span className="text-xs text-muted-foreground">
                Configuration version {draft.version}
              </span>
            ) : null}
            {message ? (
              <span role="status" className="text-xs text-muted-foreground">
                {message}
              </span>
            ) : null}
          </div>
        </>
      )}
    </form>
  );
}

function PositionsPanel({
  positions,
  onRefresh,
  reference,
}: {
  positions: BinaryPosition[];
  onRefresh: () => void;
  reference?: string;
}) {
  const session = useAdminSession();
  const canSettle = session.can("binary.settle");
  const canEdit = session.can("binary.edit");
  const [selectedId, setSelectedId] = useState<string | null>(
    () =>
      reference ??
      positions.find((position) => isOngoingBinaryPositionStatus(position.status))?.id ??
      null,
  );
  const [pending, setPending] = useState<PendingSettle | null>(null);
  const [researchDraft, setResearchDraft] = useState<"DEFAULT" | "NORMAL" | "WIN" | "LOSS">(
    "DEFAULT",
  );
  const [pendingResearch, setPendingResearch] = useState<{
    position: BinaryPosition;
    mode: typeof researchDraft;
    actorId: string;
  } | null>(null);
  const selected = positions.find((position) => position.id === selectedId) ?? null;

  useEffect(() => {
    if (reference) {
      setSelectedId(reference);
      return;
    }
    if (!selectedId || !positions.some((position) => position.id === selectedId)) {
      setSelectedId(
        positions.find((position) => isOngoingBinaryPositionStatus(position.status))?.id ?? null,
      );
    }
  }, [positions, reference, selectedId]);

  useEffect(() => {
    setResearchDraft(selected?.researchOverride ?? "DEFAULT");
  }, [selected?.id, selected?.researchControlVersion, selected?.researchOverride]);

  const columns: DataTableColumn<BinaryPosition>[] = [
    {
      key: "user",
      header: "User",
      sortValue: (p) => formatAdminProfileId(p.userCode),
      cell: (p) => <span className="mono text-xs">{formatAdminProfileId(p.userCode)}</span>,
    },
    { key: "pair", header: "Pair", cell: (p) => <span className="mono text-sm">{p.pair}</span> },
    {
      key: "direction",
      header: "Direction",
      cell: (p) => (
        <div className="flex flex-col text-xs leading-tight">
          <StatusBadge tone={directionTone(p.direction)} dot={false}>
            {p.direction}
          </StatusBadge>
          <span className="mono text-[10px] text-muted-foreground">
            → {mapBinaryInternal(p.direction)}
          </span>
        </div>
      ),
    },
    {
      key: "duration",
      header: "Duration",
      align: "right",
      cell: (p) => <span className="mono text-xs">{p.duration}s</span>,
    },
    {
      key: "stake",
      header: "Stake",
      align: "right",
      cell: (p) => <span className="mono text-xs">{p.stake}</span>,
    },
    {
      key: "open",
      header: "Open",
      align: "right",
      cell: (p) => <span className="mono text-xs">{p.openPrice}</span>,
    },
    {
      key: "expiresAt",
      header: "Expires",
      cell: (p) => <span className="mono text-xs">{formatPositionExpiry(p.expiresAt)}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (p) => (
        <StatusBadge tone={posTone(p.status)}>{binaryPositionStatusLabel(p.status)}</StatusBadge>
      ),
    },
  ];

  const filters: DataTableFilter<BinaryPosition>[] = [
    {
      key: "status",
      label: "status",
      options: [
        { value: "ongoing", label: "Ongoing" },
        { value: "open", label: "Open" },
        { value: "settling", label: "Settling" },
        { value: "settlement-delayed", label: "Settlement delayed" },
        { value: "won", label: "Won" },
        { value: "lost", label: "Lost" },
        { value: "error", label: "Error" },
        { value: "unavailable", label: "Unrecognized" },
      ],
      match: (p, v) => (v === "ongoing" ? isOngoingBinaryPositionStatus(p.status) : p.status === v),
    },
    {
      key: "user",
      label: "client",
      options: Array.from(
        new Map(
          positions.map((position) => [
            position.userId,
            { value: position.userId, label: formatAdminProfileId(position.userCode) },
          ]),
        ).values(),
      )
        .filter((option) => option.label !== "Unavailable")
        .sort((a, b) => a.label.localeCompare(b.label)),
      match: (position, userId) => position.userId === userId,
    },
    {
      key: "pair",
      label: "pair",
      options: Array.from(new Set(positions.map((position) => position.pair)))
        .sort()
        .map((pair) => ({ value: pair, label: pair })),
      match: (position, pair) => position.pair === pair,
    },
  ];

  return (
    <>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <DataTable
          data={positions}
          columns={columns}
          filters={filters}
          key={reference ? `reference:${reference}` : "ongoing"}
          initialFilterValues={reference ? {} : { status: "ongoing" }}
          selectedKey={selectedId}
          searchable={(p) => `${p.id} ${formatAdminProfileId(p.userCode)} ${p.userId} ${p.pair}`}
          searchPlaceholder="Search position, Profile ID, pair…"
          rowKey={(p) => p.id}
          toolbarRight={
            <Button variant="outline" size="sm" onClick={onRefresh}>
              <RefreshCw className="mr-2 h-3.5 w-3.5" />
              Refresh view
            </Button>
          }
          onRowClick={(p) => setSelectedId(p.id)}
          rowActions={(p) => (
            <div className="flex justify-end gap-2">
              <PositionSettleAction
                position={p}
                canSettle={canSettle}
                onSettle={() => setPending({ pos: p })}
                label="Settle"
              />
            </div>
          )}
        />

        <PositionInspector
          position={selected}
          profileId={formatAdminProfileId(selected?.userCode)}
          researchDraft={researchDraft}
          canEdit={canEdit}
          canSettle={canSettle}
          onResearchDraftChange={setResearchDraft}
          onSaveResearch={(position) => {
            if (session.actorId)
              setPendingResearch({ position, mode: researchDraft, actorId: session.actorId });
          }}
          onSettle={(position) => setPending({ pos: position })}
        />
      </div>

      <PositionActionDialogs
        pending={pending}
        pendingResearch={pendingResearch?.position ?? null}
        researchDraft={pendingResearch?.mode ?? researchDraft}
        researchActorId={pendingResearch?.actorId ?? null}
        onCloseSettlement={() => setPending(null)}
        onCloseResearch={() => setPendingResearch(null)}
        onRefresh={onRefresh}
      />
    </>
  );
}

function PositionActionDialogs({
  pending,
  pendingResearch,
  researchDraft,
  researchActorId,
  onCloseSettlement,
  onCloseResearch,
  onRefresh,
}: {
  pending: PendingSettle | null;
  pendingResearch: BinaryPosition | null;
  researchDraft: "DEFAULT" | "NORMAL" | "WIN" | "LOSS";
  researchActorId: string | null;
  onCloseSettlement: () => void;
  onCloseResearch: () => void;
  onRefresh: () => void;
}) {
  const provider = useAdminData();
  const session = useAdminSession();
  const researchRequest = useRef<{ fingerprint: string; key: string } | null>(null);
  useEffect(() => {
    researchRequest.current = null;
  }, [pendingResearch]);

  return (
    <>
      {pending ? (
        <ConsequentialActionDialog
          open
          onOpenChange={onCloseSettlement}
          title="Settle position"
          description="Requests settlement through the active provider. The Admin does not choose the trade outcome."
          target={
            <span className="mono">
              {pending.pos.pair} position · Profile {formatAdminProfileId(pending.pos.userCode)}
            </span>
          }
          targetId={pending.pos.id}
          action="binary.settle_position"
          permission="binary.settle"
          currentState={<StatusBadge tone="info">open</StatusBadge>}
          proposedState={<StatusBadge tone="info">provider settlement</StatusBadge>}
          submitLabel="Settle"
          successMessage="Position settled"
          onConfirm={(reason) =>
            provider.settleBinaryPosition(pending.pos.id, {
              actor: session.actorName,
              role: session.roleId,
              environment: session.environment,
              reason,
            })
          }
          onSuccess={() => {
            onCloseSettlement();
            onRefresh();
          }}
        />
      ) : null}
      {pendingResearch ? (
        <ConsequentialActionDialog
          open
          onOpenChange={onCloseResearch}
          title="Save Binary trade setting"
          description="Available on any open Options position before expiry, regardless of funding origin. The choice is version-checked and audited."
          target={
            <span className="mono">
              {pendingResearch.pair} · {pendingResearch.direction} · {pendingResearch.stake} USDT ·
              Profile {formatAdminProfileId(pendingResearch.userCode)}
            </span>
          }
          targetId={pendingResearch.id}
          action="binary.research_position_override"
          permission="binary.edit"
          variant="binary-research"
          currentState={
            <StatusBadge tone="info">{pendingResearch.researchOverride ?? "Default"}</StatusBadge>
          }
          proposedState={<StatusBadge tone="warning">{researchDraft}</StatusBadge>}
          confirmationReady={
            Boolean(researchActorId) &&
            researchActorId === session.actorId &&
            pendingResearch.researchControlVersion !== undefined &&
            pendingResearch.status === "open" &&
            Date.parse(pendingResearch.expiresAt) > Date.now()
          }
          submitLabel="Save setting"
          successMessage="Binary trade setting saved"
          onConfirm={() => {
            const version = pendingResearch.researchControlVersion;
            if (
              !researchActorId ||
              session.actorId !== researchActorId ||
              version === undefined ||
              pendingResearch.status !== "open" ||
              !(Date.parse(pendingResearch.expiresAt) > Date.now())
            )
              throw new Error("Position changed or expired. Refresh positions.");
            const fingerprint = JSON.stringify([pendingResearch.id, researchDraft, version]);
            if (researchRequest.current?.fingerprint !== fingerprint)
              researchRequest.current = { fingerprint, key: crypto.randomUUID() };
            return provider.setBinaryResearchPositionOverride(
              pendingResearch.id,
              researchDraft,
              version,
              {
                actor: session.actorName,
                role: session.roleId,
                environment: session.environment,
                reason: "",
                actorId: researchActorId,
                idempotencyKey: researchRequest.current.key,
              },
            );
          }}
          onSuccess={() => {
            onCloseResearch();
            onRefresh();
          }}
        >
          <TechnicalReference value={pendingResearch.id} label="View position reference" />
        </ConsequentialActionDialog>
      ) : null}
    </>
  );
}

function PositionInspector({
  position,
  profileId,
  researchDraft,
  canEdit,
  canSettle,
  onResearchDraftChange,
  onSaveResearch,
  onSettle,
}: {
  position: BinaryPosition | null;
  profileId: string;
  researchDraft: "DEFAULT" | "NORMAL" | "WIN" | "LOSS";
  canEdit: boolean;
  canSettle: boolean;
  onResearchDraftChange: (value: "DEFAULT" | "NORMAL" | "WIN" | "LOSS") => void;
  onSaveResearch: (position: BinaryPosition) => void;
  onSettle: (position: BinaryPosition) => void;
}) {
  if (!position) {
    return (
      <aside
        aria-label="Selected position details"
        className="surface-1 min-w-0 rounded-lg border border-border/60 p-4"
      >
        <div className="py-8 text-sm text-muted-foreground">
          Select a position to inspect its details and available controls.
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Selected position details"
      className="surface-1 min-w-0 rounded-lg border border-border/60 p-4"
      data-testid="binary-position-inspector"
    >
      <div className="flex flex-col gap-4">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate font-semibold">{position.pair} position</h2>
            <TechnicalReference value={position.id} label="View position reference" />
          </div>
          <StatusBadge tone={posTone(position.status)}>
            {binaryPositionStatusLabel(position.status)}
          </StatusBadge>
        </header>
        <PositionFacts position={position} profileId={profileId} />
        <PositionResearchControl
          position={position}
          draft={researchDraft}
          canEdit={canEdit}
          onDraftChange={onResearchDraftChange}
          onSave={() => onSaveResearch(position)}
        />
        <PositionSettleAction
          position={position}
          canSettle={canSettle}
          onSettle={() => onSettle(position)}
          label="Settle through market result"
        />
        <details className="border-t border-border/60 pt-3">
          <summary className="cursor-pointer text-xs font-medium">Position audit history</summary>
          <div className="pt-3">
            <AuditTimeline targetId={position.id} heading="" limit={15} />
          </div>
        </details>
      </div>
    </aside>
  );
}

function PositionFacts({ position, profileId }: { position: BinaryPosition; profileId: string }) {
  return (
    <dl className="grid grid-cols-2 gap-3 text-sm">
      <PositionFact label="Profile ID" value={profileId} />
      <PositionFact
        label="Direction"
        value={`${position.direction} · ${mapBinaryInternal(position.direction)}`}
      />
      <PositionFact label="Duration" value={`${position.duration}s`} />
      <PositionFact label="Stake" value={position.stake} />
      <PositionFact label="Open price" value={position.openPrice} />
      <PositionFact label="Expires" value={formatPositionExpiry(position.expiresAt)} />
      <PositionFact label="Payout" value={position.payout ?? "—"} />
    </dl>
  );
}

function PositionFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="break-all text-xs text-foreground">{value}</dd>
    </div>
  );
}

function PositionResearchControl({
  position,
  draft,
  canEdit,
  onDraftChange,
  onSave,
}: {
  position: BinaryPosition;
  draft: "DEFAULT" | "NORMAL" | "WIN" | "LOSS";
  canEdit: boolean;
  onDraftChange: (value: "DEFAULT" | "NORMAL" | "WIN" | "LOSS") => void;
  onSave: () => void;
}) {
  if (position.status !== "open") {
    return (
      <ResearchControlNotice message="This position is no longer open, so its research setting cannot be changed." />
    );
  }
  // The Backend also checks the expiry inside its guarded versioned mutation.
  // Do not present an expired position as eligible even when settlement is delayed.
  const expiryMs = Date.parse(position.expiresAt);
  if (!Number.isFinite(expiryMs) || expiryMs <= Date.now()) {
    return (
      <ResearchControlNotice message="This position has expired. Its outcome setting can no longer be changed." />
    );
  }
  return (
    <PositionResearchEditor
      position={position}
      draft={draft}
      canEdit={canEdit}
      onDraftChange={onDraftChange}
      onSave={onSave}
    />
  );
}

function ResearchControlNotice({ message }: { message: string }) {
  return (
    <section className="border-t border-border/60 pt-4">
      <h3 className="text-sm font-semibold">Binary Trading Control</h3>
      <p className="text-xs text-muted-foreground">{message}</p>
    </section>
  );
}

function PositionResearchEditor({
  position,
  draft,
  canEdit,
  onDraftChange,
  onSave,
}: {
  position: BinaryPosition;
  draft: "DEFAULT" | "NORMAL" | "WIN" | "LOSS";
  canEdit: boolean;
  onDraftChange: (value: "DEFAULT" | "NORMAL" | "WIN" | "LOSS") => void;
  onSave: () => void;
}) {
  return (
    <section className="flex flex-col gap-3 border-t border-border/60 pt-4">
      <div>
        <h3 className="text-sm font-semibold">Binary Trading Control</h3>
        <p className="text-xs text-muted-foreground">
          Applies only to this eligible open test position before settlement.
        </p>
      </div>
      <PositionResearchSummary position={position} />
      <PositionResearchInput
        position={position}
        draft={draft}
        canEdit={canEdit}
        onDraftChange={onDraftChange}
        onSave={onSave}
      />
    </section>
  );
}

function PositionResearchSummary({ position }: { position: BinaryPosition }) {
  return (
    <dl className="grid grid-cols-2 gap-2 text-xs">
      <PositionFact label="Account default" value={position.researchDefault ?? "NORMAL"} />
      <PositionFact label="Position override" value={position.researchOverride ?? "Default"} />
      <PositionFact
        label="Effective mode"
        value={position.researchOverride ?? position.researchDefault ?? "NORMAL"}
      />
      <PositionFact label="Control version" value={String(position.researchControlVersion ?? 0)} />
    </dl>
  );
}

function PositionResearchInput({
  position,
  draft,
  canEdit,
  onDraftChange,
  onSave,
}: {
  position: BinaryPosition;
  draft: "DEFAULT" | "NORMAL" | "WIN" | "LOSS";
  canEdit: boolean;
  onDraftChange: (value: "DEFAULT" | "NORMAL" | "WIN" | "LOSS") => void;
  onSave: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        This position
        <select
          aria-label="Binary position control"
          value={draft}
          onChange={(event) => onDraftChange(event.target.value as typeof draft)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
        >
          <option value="DEFAULT">Default</option>
          <option value="NORMAL">Normal</option>
          <option value="WIN">Win</option>
          <option value="LOSS">Lose</option>
        </select>
      </label>
      <Button
        size="sm"
        disabled={
          !canEdit ||
          position.researchControlVersion === undefined ||
          draft === (position.researchOverride ?? "DEFAULT")
        }
        onClick={onSave}
      >
        Save position setting
      </Button>
    </div>
  );
}

function PositionSettleAction({
  position,
  canSettle,
  onSettle,
  label,
}: {
  position: BinaryPosition;
  canSettle: boolean;
  onSettle: () => void;
  label: string;
}) {
  if (position.status !== "open") return null;
  return (
    <Button variant="outline" disabled={!canSettle} onClick={onSettle}>
      {label}
    </Button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

function binaryPositionStatusLabel(status: BinaryPosition["status"]) {
  return status === "settlement-delayed" ? "Settlement delayed" : status;
}

function posTone(s: BinaryPosition["status"]) {
  switch (s) {
    case "open":
      return "info" as const;
    case "settling":
    case "settlement-delayed":
      return "warning" as const;
    case "won":
      return "success" as const;
    case "lost":
      return "destructive" as const;
    case "error":
      return "destructive" as const;
    default:
      return "neutral" as const;
  }
}

function directionTone(direction: BinaryPosition["direction"]) {
  return direction === "long" ? ("success" as const) : ("destructive" as const);
}

function formatPositionExpiry(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unavailable" : date.toLocaleString();
}
