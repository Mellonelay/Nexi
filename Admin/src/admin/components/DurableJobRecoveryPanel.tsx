import { useEffect, useMemo, useRef, useState } from "react";
import { TechnicalReference } from "@/admin/components/TechnicalReference";
import { useQuery } from "@tanstack/react-query";
import type {
  AdminDurableJobsControllerListFailedResponse,
  AdminDurableJobsControllerReplayResponse,
} from "../../../../shared/contracts/generated";
import { useAdminData } from "@/admin/data/context";
import {
  adminQueryScope,
  adminScopedQueryKey,
  isAdminAuthorizationError,
} from "@/admin/data/query-keys";
import { useAdminSession } from "@/admin/session/session";
import { ConsequentialActionDialog } from "@/admin/components/ConsequentialActionDialog";
import { StatusBadge } from "@/admin/components/StatusBadge";
import { Button } from "@/components/ui/button";

type FailedJob = AdminDurableJobsControllerListFailedResponse[number];
type ReplayIntent = {
  id: string;
  queue: string;
  generation: number;
  reason: string;
  status: "unknown" | "conflict";
};
const PAGE_LIMIT = 100;

function validJobIdentity(value: Partial<ReplayIntent>): boolean {
  return (
    typeof value.id === "string" &&
    /^[a-f0-9]{64}$/.test(value.id) &&
    typeof value.queue === "string" &&
    Boolean(value.queue) &&
    typeof value.generation === "number" &&
    Number.isSafeInteger(value.generation) &&
    value.generation >= 0 &&
    value.generation < Number.MAX_SAFE_INTEGER
  );
}
function validReplayReason(value: Partial<ReplayIntent>): boolean {
  return (
    typeof value.reason === "string" &&
    value.reason.trim().length >= 3 &&
    value.reason.trim().length <= 500
  );
}
function readOriginal(key: string): ReplayIntent | null {
  const raw = localStorage.getItem(key);
  if (raw === null) return null;
  const value = JSON.parse(raw) as Partial<ReplayIntent> | null;
  if (
    !value ||
    !validJobIdentity(value) ||
    !validReplayReason(value) ||
    (value.status !== "unknown" && value.status !== "conflict")
  )
    throw new Error("Saved original replay is unreadable. Do not submit a replacement.");
  return value as ReplayIntent;
}

function sameIntent(a: ReplayIntent, b: ReplayIntent): boolean {
  return (
    a.id === b.id && a.queue === b.queue && a.generation === b.generation && a.reason === b.reason
  );
}
function requireOriginal(
  key: string,
  intent: ReplayIntent,
  status: ReplayIntent["status"],
): ReplayIntent {
  const stored = readOriginal(key);
  if (!stored || stored.status !== status || !sameIntent(stored, intent))
    throw new Error("The saved replay changed. Inspect its original identity before proceeding.");
  return stored;
}
function prepareOriginal(
  key: string,
  intent: ReplayIntent,
  reconcile: boolean,
  currentJob: FailedJob | undefined,
  listCurrent: boolean,
): ReplayIntent {
  if (reconcile) return requireOriginal(key, intent, "unknown");
  if (readOriginal(key))
    throw new Error("Resolve the saved original replay before creating a new one.");
  if (!listCurrent || !currentJob || currentJob.leaseUntil !== null)
    throw new Error("Failed job state changed. Refresh the list and investigate before replaying.");
  localStorage.setItem(key, JSON.stringify(intent));
  return requireOriginal(key, intent, "unknown");
}
async function withReplayLock<T>(key: string, action: () => T | Promise<T>) {
  if (!navigator.locks)
    throw new Error("Safe recovery requires browser locking. No replay submitted.");
  return navigator.locks.request(key, { ifAvailable: true }, async (lock) => {
    if (!lock) throw new Error("Another tab is reconciling this durable replay.");
    return action();
  });
}
function statusOf(error: unknown): number | undefined {
  return error && typeof error === "object" && "status" in error && typeof error.status === "number"
    ? error.status
    : undefined;
}
const auditTimeFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});
function displayTime(value: number) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? `${auditTimeFormat.format(date)} UTC` : "Unavailable";
}

/** Integrated into the existing maintenance workspace; not a retired reconciliation route. */
export function DurableJobRecoveryPanel() {
  const session = useAdminSession();
  const provider = useAdminData();
  if (session.identityStatus !== "ready" || !session.actorId || !session.can("reconciliation.view"))
    return null;
  if (!provider.listFailedDurableJobs || !provider.replayDurableJob)
    return (
      <section className="surface-1 rounded-lg border border-border/60 p-4">
        <h2 className="font-medium">Durable job recovery</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The authenticated durable-job operator API is not connected.
        </p>
      </section>
    );
  return <RecoveryPanel key={JSON.stringify(adminQueryScope(session))} actorId={session.actorId} />;
}

function RecoveryPanel({ actorId }: { actorId: string }) {
  const session = useAdminSession();
  const provider = useAdminData();
  const queryScope = useMemo(() => adminQueryScope(session), [session]);
  const [cursorTrail, setCursorTrail] = useState<Array<string | undefined>>([undefined]);
  const cursor = cursorTrail[cursorTrail.length - 1];
  const queryKey = useMemo(
    () =>
      [...adminScopedQueryKey("maintenance", "failed-durable-jobs", queryScope), cursor] as const,
    [queryScope, cursor],
  );
  const query = useQuery({
    queryKey,
    // The extra row proves another page exists without a separate snapshot or a guessed total.
    queryFn: ({ signal }) =>
      provider.listFailedDurableJobs!(PAGE_LIMIT + 1, actorId, signal, cursor),
    enabled: session.can("reconciliation.view") && session.actorId === actorId,
    retry: false,
  });
  const storageKey = `nexi:admin:durable-replay:${actorId}`;
  const [saved, setSaved] = useState<{
    ready: boolean;
    intent: ReplayIntent | null;
    blocked: boolean;
  }>({ ready: false, intent: null, blocked: false });
  const [selected, setSelected] = useState<FailedJob | null>(null);
  const [receipt, setReceipt] = useState<AdminDurableJobsControllerReplayResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  useEffect(() => {
    const load = () => {
      try {
        setSaved({ ready: true, intent: readOriginal(storageKey), blocked: false });
      } catch {
        setSaved({ ready: true, intent: null, blocked: true });
      }
    };
    load();
    const changed = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) load();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [storageKey]);

  const canResolve = session.can("reconciliation.resolve") && session.actorId === actorId;
  const listCurrent = query.isSuccess && !query.isFetching && !query.isError;
  const actionable = (row: FailedJob) =>
    canResolve &&
    saved.ready &&
    !saved.blocked &&
    !saved.intent &&
    !busy &&
    listCurrent &&
    row.leaseUntil === null &&
    row.generation < Number.MAX_SAFE_INTEGER;
  const refresh = () => {
    void query.refetch();
  };

  async function replay(intent: ReplayIntent, reconcile: boolean) {
    if (!canResolve || inFlight.current || !provider.replayDurableJob)
      throw new Error("Recovery is not available for this operator.");
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      return await withReplayLock(storageKey, async () => {
        const currentJob = query.data?.find(
          (row) =>
            row.id === intent.id &&
            row.generation === intent.generation &&
            row.queue === intent.queue,
        );
        const original = prepareOriginal(storageKey, intent, reconcile, currentJob, listCurrent);
        setSaved({ ready: true, intent: original, blocked: false });
        setSelected(null);
        try {
          const result = await provider.replayDurableJob!(
            original.id,
            { expectedGeneration: original.generation, reason: original.reason },
            actorId,
          );
          if (result.queue !== original.queue)
            throw new Error("Replay queue identity is unconfirmed");
          requireOriginal(storageKey, original, "unknown");
          localStorage.removeItem(storageKey);
          setSaved({ ready: true, intent: null, blocked: false });
          setReceipt(result);
          return result;
        } catch (error) {
          if (statusOf(error) === 409) {
            const conflict = { ...original, status: "conflict" as const };
            localStorage.setItem(storageKey, JSON.stringify(conflict));
            setSaved({ ready: true, intent: conflict, blocked: false });
            setNotice(
              "The server returned a generation or original-receipt conflict. No matching replay receipt was confirmed. Review audit and current failed jobs; do not advance the generation automatically.",
            );
          } else {
            setNotice(
              "Replay outcome is unknown. Keep the exact original generation and reason; reconcile it rather than creating another replay.",
            );
          }
          throw error;
        } finally {
          refresh();
        }
      });
    } finally {
      inFlight.current = false;
      setBusy(false);
      try {
        setSaved({ ready: true, intent: readOriginal(storageKey), blocked: false });
      } catch {
        setSaved({ ready: true, intent: null, blocked: true });
      }
    }
  }

  async function acknowledgeConflict(intent: ReplayIntent) {
    if (!canResolve || !listCurrent || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await withReplayLock(storageKey, () => {
        requireOriginal(storageKey, intent, "conflict");
        localStorage.removeItem(storageKey);
        setSaved({ ready: true, intent: null, blocked: false });
        setNotice(
          "Conflict acknowledged. Select a current failed generation only after investigating its state.",
        );
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not acknowledge conflict.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const authError = isAdminAuthorizationError(query.error);
  const disabled = statusOf(query.error) === 503;
  const rows = authError || disabled ? [] : (query.data ?? []).slice(0, PAGE_LIMIT);
  const hasNext = listCurrent && (query.data?.length ?? 0) > PAGE_LIMIT;
  const page = cursorTrail.length;
  const goNext = () => {
    const last = rows.at(-1);
    if (!hasNext || !last || inFlight.current) return;
    setSelected(null);
    const next = `${last.updatedAt}:${last.id}`;
    setCursorTrail((current) => (current.at(-1) === next ? current : [...current, next]));
  };
  const goPrevious = () => {
    if (page === 1 || inFlight.current) return;
    setSelected(null);
    setCursorTrail((current) => (current.length > 1 ? current.slice(0, -1) : current));
  };
  return (
    <section
      aria-labelledby="durable-recovery-heading"
      className="surface-1 min-w-0 space-y-4 rounded-lg border border-border/60 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="durable-recovery-heading" className="font-medium">
            Durable job recovery
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Review failed journal generations. Replay re-accepts the original job; it does not prove
            delivery, financial completion or service state.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={query.isFetching}>
          {query.isFetching ? "Refreshing…" : "Refresh failed jobs"}
        </Button>
      </div>
      {notice && (
        <p role="status" className="break-words text-sm text-muted-foreground">
          {notice}
        </p>
      )}
      {saved.blocked && (
        <p role="alert" className="text-sm text-destructive">
          Original replay recovery data is unavailable. Do not submit a replacement.
        </p>
      )}
      {saved.intent && (
        <div className="min-w-0 space-y-2 rounded-md border border-border/60 p-3">
          <h3 className="font-medium">
            {saved.intent.status === "conflict"
              ? "Original replay conflict"
              : "Original replay unresolved"}
          </h3>
          <TechnicalReference value={saved.intent.id} label="View original job reference" />
          <p className="text-sm">
            {saved.intent.queue} · generation {saved.intent.generation}
          </p>
          <p className="break-words text-sm text-muted-foreground">
            Original reason: {saved.intent.reason}
          </p>
          {saved.intent.status === "conflict" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={!canResolve || busy || !listCurrent}
              onClick={() => void acknowledgeConflict(saved.intent!)}
            >
              Acknowledge conflict after review
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled={!canResolve || busy}
              onClick={() =>
                void replay(saved.intent!, true).catch((error) =>
                  setNotice(
                    (current) =>
                      current ??
                      (error instanceof Error ? error.message : "Original replay is unconfirmed."),
                  ),
                )
              }
            >
              Reconcile original replay
            </Button>
          )}
        </div>
      )}
      {receipt && (
        <div
          role="status"
          className="min-w-0 rounded-md border border-success/40 bg-success/10 p-3 text-sm"
        >
          <p className="font-medium">
            {receipt.replayed ? "Original replay receipt recovered" : "Replay recorded"}
          </p>
          <p>
            {receipt.queue} · generation {receipt.previousGeneration} → {receipt.generation} ·{" "}
            {displayTime(receipt.replayedAt)}
          </p>
          <TechnicalReference value={receipt.auditId} label="View audit reference" />
          <TechnicalReference value={receipt.id} label="View job reference" />
          <p className="text-xs text-muted-foreground">
            Journal acceptance only. Job completion has not been established.
          </p>
        </div>
      )}
      {query.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading failed jobs…
        </p>
      ) : authError ? (
        <p role="alert" className="text-sm text-destructive">
          Failed jobs are unavailable to the current operator.
        </p>
      ) : disabled ? (
        <p role="status" className="text-sm text-muted-foreground">
          Local durable processing is disabled or unavailable. No recovery action is available.
        </p>
      ) : query.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Failed-job list could not be refreshed. Recovery from listed jobs is disabled until
          refreshed.
        </p>
      ) : null}
      {listCurrent && !rows.length && (
        <p role="status" className="text-sm text-muted-foreground">
          {page === 1 ? "No failed durable jobs." : "No remaining failed jobs on this page."}
        </p>
      )}
      {rows.length > 0 && (
        <>
          <p className="text-xs text-muted-foreground">
            Page {page} · {rows.length} failed jobs{query.isError ? " · last read only" : ""}.
          </p>
          <ul className="divide-y divide-border/60 rounded-md border border-border/60">
            {rows.map((row) => (
              <li key={row.id} className="min-w-0 space-y-2 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-medium">{row.queue}</span>{" "}
                    <StatusBadge tone="destructive">Failed</StatusBadge>
                  </div>
                  {canResolve && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!actionable(row)}
                      onClick={() => setSelected(row)}
                    >
                      Review replay
                    </Button>
                  )}
                </div>
                <TechnicalReference value={row.id} label="View job reference" />
                <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Generation</dt>
                    <dd className="tabular-nums">{row.generation}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Attempts (generation / lifetime)</dt>
                    <dd className="tabular-nums">
                      {row.generationAttempts} / {row.attempts}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Updated</dt>
                    <dd>{displayTime(row.updatedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Error</dt>
                    <dd className="break-words">{row.lastError ?? "Not recorded"}</dd>
                  </div>
                </dl>
                {row.leaseUntil !== null && (
                  <p className="text-xs text-destructive">
                    Lease state is not clear. Investigate before replay.
                  </p>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {(page > 1 || hasNext) && (
        <nav
          aria-label="Failed job pages"
          className="flex flex-wrap items-center justify-between gap-2"
        >
          <Button
            variant="outline"
            size="sm"
            disabled={page === 1 || busy || query.isFetching}
            onClick={goPrevious}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!hasNext || busy || query.isFetching}
            onClick={goNext}
          >
            Next
          </Button>
        </nav>
      )}
      {selected && (
        <ConsequentialActionDialog
          open
          onOpenChange={(open) => {
            if (!open) setSelected(null);
          }}
          title="Review durable job replay"
          description="Re-accepts this exact failed generation. It does not establish that the job has completed."
          target={selected.queue}
          targetId={selected.id}
          action="durable-job.replay"
          permission="reconciliation.resolve"
          currentState={`Failed generation ${selected.generation} · ${selected.generationAttempts} attempts`}
          proposedState={`Pending generation ${selected.generation + 1}`}
          confirmationReady={actionable(selected)}
          submitLabel="Confirm replay"
          successMessage="Replay receipt recorded"
          onConfirm={async (reason) => {
            const result = await replay(
              {
                id: selected.id,
                queue: selected.queue,
                generation: selected.generation,
                reason,
                status: "unknown",
              },
              false,
            );
            return { ok: true, auditId: result.auditId, replayed: result.replayed };
          }}
        />
      )}
    </section>
  );
}
