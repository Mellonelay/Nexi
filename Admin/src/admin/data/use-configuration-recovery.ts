import { useEffect, useRef, useState } from "react";
import {
  configurationIntentEvent,
  readConfigurationIntent,
  type ConfigurationResolution,
  type ConfigurationKind,
} from "./configuration-intent";

/** Freeze the original draft while its outcome is unknown, including cross-tab recovery. */
export function useConfigurationRecovery(
  actorId: string | null,
  domain: "mining" | "loan" | "notification" | "announcement" | "learn" | "wallet",
  onResolved: (resolution: ConfigurationResolution | undefined, kind?: ConfigurationKind) => void,
): boolean {
  const [pending, setPending] = useState(false);
  const callback = useRef(onResolved);
  useEffect(() => {
    callback.current = onResolved;
  }, [onResolved]);
  useEffect(() => {
    let previousKey: string | null = null;
    let previousKind: ConfigurationKind | undefined;
    const sync = (event?: Event) => {
      try {
        const saved = actorId ? readConfigurationIntent(actorId) : null;
        const currentKey =
          saved &&
          (domain === "notification"
            ? saved.kind === "customer-notification"
            : domain === "announcement" || domain === "learn" || domain === "wallet"
              ? saved.kind.startsWith(domain + "-") ||
                (domain === "wallet" && saved.kind === "network-state")
              : saved.kind === domain + "-create" || saved.kind === domain + "-update")
            ? saved.key
            : null;
        const oldKey = previousKey;
        const oldKind = previousKind;
        previousKey = currentKey;
        previousKind = currentKey ? saved?.kind : undefined;
        setPending(currentKey !== null);
        if (oldKey && oldKey !== currentKey) {
          const detail = event instanceof CustomEvent ? event.detail : null;
          const resolution =
            detail?.actorId === actorId && detail?.key === oldKey ? detail.resolution : undefined;
          callback.current(
            resolution === "accepted" || resolution === "rejected" ? resolution : undefined,
            oldKind,
          );
        }
      } catch {
        setPending(Boolean(actorId));
      }
    };
    sync();
    window.addEventListener(configurationIntentEvent, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(configurationIntentEvent, sync);
      window.removeEventListener("storage", sync);
    };
  }, [actorId, domain]);
  return pending;
}
