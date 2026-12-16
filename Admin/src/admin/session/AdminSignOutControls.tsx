import { useRef, useState } from "react";
import type { AdminDataProvider } from "../data/provider";

export const ADMIN_SIGNOUT_NOTICE = "nexi.admin.signout_notice";

/** Both controls use the configured Admin auth owner; no Public token is touched. */
export function AdminSignOutControls({ provider }: { provider: AdminDataProvider }) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!provider.signOut) return null;

  const submit = async (allSessions: boolean) => {
    if (lock.current) return;
    if (allSessions && !window.confirm("Sign out every Admin session for your account?")) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const confirmed = await provider.signOut!(allSessions);
      if (confirmed) sessionStorage.removeItem(ADMIN_SIGNOUT_NOTICE);
      else sessionStorage.setItem(ADMIN_SIGNOUT_NOTICE,
        "This tab was signed out, but server session revocation could not be confirmed.");
      window.location.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Admin sign-out failed.");
      lock.current = false;
      setBusy(false);
    }
  };

  return (
    <details className="relative shrink-0">
      <summary className="cursor-pointer rounded-md border border-border px-2 py-2 text-xs font-medium text-foreground">
        {busy ? "Signing out…" : "Session"}
      </summary>
      <div className="absolute right-0 z-40 mt-2 flex w-56 flex-col gap-2 rounded-lg border border-border bg-card p-2 shadow-xl">
        <button type="button" disabled={busy} onClick={() => void submit(false)}
          className="min-h-10 rounded-md border border-border px-3 text-left text-sm disabled:opacity-50">
          Sign out
        </button>
        <button type="button" disabled={busy} onClick={() => void submit(true)}
          className="min-h-10 rounded-md border border-border px-3 text-left text-sm disabled:opacity-50">
          Sign out all Admin sessions
        </button>
        {error && <p role="alert" className="break-words text-xs text-destructive">{error}</p>}
      </div>
    </details>
  );
}
