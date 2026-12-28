import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { adminQueryScope, adminScopedQueryKey } from "@/admin/data/query-keys";
import { useAdminData } from "@/admin/data/context";
import { useAdminSession } from "@/admin/session/session";
import {
  configurationIntentEvent,
  configurationPermission,
  readConfigurationIntents,
  isTerminalIntent,
  type ConfigurationIntent,
} from "@/admin/data/configuration-intent";
import { toast } from "sonner";

/** Resolves the original operator request only on an explicit action, never on mounting. */
export function PendingConfigurationRecovery() {
  const session = useAdminSession();
  const provider = useAdminData();
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState<ConfigurationIntent[]>([]);
  const [invalidActor, setInvalidActor] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const lock = useRef(false);
  const actorId = session.identityStatus === "ready" ? session.actorId : null;
  useEffect(() => {
    const sync = () => {
      try {
        const found = actorId ? readConfigurationIntents(actorId) : { intents: [], invalid: false };
        setSaved(found.intents);
        setInvalidActor(found.invalid ? actorId : null);
      } catch {
        setSaved([]);
        setInvalidActor(actorId);
      }
    };
    sync();
    window.addEventListener(configurationIntentEvent, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(configurationIntentEvent, sync);
      window.removeEventListener("storage", sync);
    };
  }, [actorId]);
  if (!actorId || !provider.resumeConfigurationMutation) return null;
  const active = saved.filter((intent) => intent.actorId === actorId);
  if (!active.length && invalidActor !== actorId) return null;
  const retry = async (saved: ConfigurationIntent) => {
    if (
      lock.current ||
      saved.actorId !== actorId ||
      !session.can(configurationPermission[saved.kind])
    )
      return;
    lock.current = true;
    setBusy(saved.key);
    const scope = adminQueryScope(session);
    const invalidate = (section: string, resource: string) => {
      void queryClient
        .invalidateQueries({ queryKey: adminScopedQueryKey(section, resource, scope), exact: true })
        .catch(() => undefined);
    };
    try {
      const result = await provider.resumeConfigurationMutation!(actorId, saved.key);
      if (saved.kind === "binary-pair") invalidate("binary", "pairs");
      toast.success(
        isTerminalIntent(saved.kind)
          ? "Original operator request reconciled"
          : "Original configuration request reconciled",
        {
          description:
            typeof result.revokedSessionCount === "number"
              ? `${result.revokedSessionCount} sessions revoked by the original request`
              : "Original request recorded in the audit trail.",
        },
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Original request remains unresolved.");
    } finally {
      // A replay may intentionally emit no new realtime event; also refresh on a
      // rejected or uncertain response without treating that refetch as a receipt.
      if (saved.kind === "message-moderation") {
        invalidate("messages", "messages");
        invalidate("messages", "moderation");
      }
      if (saved.kind === "maintenance-schedule" || saved.kind === "maintenance-cancel")
        invalidate("maintenance", "windows");
      if (saved.kind.startsWith("announcement-")) invalidate("announcements", "list");
      if (isTerminalIntent(saved.kind))
        void queryClient.invalidateQueries({ queryKey: ["admin", "data"] }).catch(() => undefined);
      lock.current = false;
      setBusy(null);
    }
  };
  return (
    <>
      {invalidActor === actorId && (
        <p role="alert" className="rounded-md border border-border p-3 text-sm">
          A saved request could not be read. Reconcile its original details before trying that
          action again.
        </p>
      )}
      {active.map((saved) => {
        const allowed = session.can(configurationPermission[saved.kind]);
        const detail =
          saved.kind === "system-config" ? String(saved.body.value) : JSON.stringify(saved.body);
        return (
          <section
            key={saved.key}
            className="rounded-md border border-border p-3 space-y-2"
            aria-label="Unresolved original request"
          >
            <p role="status" className="text-sm font-medium">
              Original {isTerminalIntent(saved.kind) ? "operator request" : "change"} awaiting
              confirmation{allowed ? `: ${saved.target}` : ""}
            </p>
            <p className="text-sm text-muted-foreground">
              Retry uses the exact saved request and audit identity, without creating another
              change.
            </p>
            {allowed && (
              <details className="text-xs">
                <summary className="cursor-pointer">
                  Original reviewed details ({saved.kind})
                </summary>
                <pre className="whitespace-pre-wrap break-all">{detail}</pre>
              </details>
            )}
            <Button
              variant="outline"
              disabled={busy !== null || !allowed}
              onClick={() => void retry(saved)}
            >
              {busy === saved.key ? "Checking original request…" : "Retry original request"}
            </Button>
          </section>
        );
      })}
    </>
  );
}
