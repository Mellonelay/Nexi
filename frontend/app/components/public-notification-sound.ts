"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SoundRuntime = {
  actorId: string;
  enabled: boolean;
  context: AudioContext | null;
  seen: Set<string>;
  lastPlayedAt: number;
};

/** Public inbox sound is a browser-local, account-scoped preference. It does
 * not change which durable notifications the backend delivers. The caller
 * supplies only live NOTIFICATION_SENT durable IDs, never a history page. */
export function usePublicNotificationSound(actorId: string | null) {
  const runtime = useRef<SoundRuntime | null>(null);
  const [status, setStatus] = useState({ actorId: null as string | null, enabled: false, ready: false, supported: false });
  const preferenceKey = actorId ? "nexi.public.notification-sound:" + actorId : null;

  const unlock = useCallback(async () => {
    const scope = runtime.current;
    if (!scope?.enabled || typeof window.AudioContext !== "function") return;
    try {
      const context = scope.context ?? new AudioContext();
      scope.context = context;
      const update = () => {
        if (runtime.current === scope && scope.context === context) {
          setStatus(previous => previous.actorId !== scope.actorId ? previous : {
            ...previous, ready: context.state === "running",
          });
        }
      };
      context.onstatechange = update;
      if (context.state !== "running") await context.resume();
      update();
    } catch {
      if (runtime.current === scope) setStatus(previous => ({ ...previous, ready: false }));
    }
  }, []);

  useEffect(() => {
    if (!actorId || !preferenceKey) return;
    const supported = typeof window.AudioContext === "function";
    let enabled = true;
    try { enabled = localStorage.getItem(preferenceKey) !== "off"; } catch { /* local preference unavailable */ }
    const scope: SoundRuntime = { actorId, enabled, context: null, seen: new Set(), lastPlayedAt: 0 };
    runtime.current = scope;
    // Publish the initial external-storage snapshot after this scope has
    // installed its browser listeners, and discard it if the actor changes.
    queueMicrotask(() => {
      if (runtime.current === scope) setStatus({ actorId, enabled: scope.enabled, ready: false, supported });
    });
    const activate = (event: Event) => {
      // Touch browsers may grant activation on pointerup/click rather than
      // pointerdown. Never attempt autoplay just because a session recovered.
      if (event.target instanceof Element && event.target.closest("[data-notification-sound-control]")) return;
      if (event.isTrusted && scope.enabled && scope.context?.state !== "running") void unlock();
    };
    const syncPreference = (event: StorageEvent) => {
      if (event.key !== preferenceKey || runtime.current !== scope) return;
      scope.enabled = event.newValue !== "off";
      setStatus(previous => ({ ...previous, enabled: scope.enabled }));
    };
    document.addEventListener("pointerup", activate, { passive: true });
    document.addEventListener("click", activate, { passive: true });
    document.addEventListener("keydown", activate);
    window.addEventListener("storage", syncPreference);
    return () => {
      document.removeEventListener("pointerup", activate);
      document.removeEventListener("click", activate);
      document.removeEventListener("keydown", activate);
      window.removeEventListener("storage", syncPreference);
      if (runtime.current === scope) runtime.current = null;
      if (scope.context) {
        scope.context.onstatechange = null;
        void scope.context.close().catch(() => undefined);
      }
    };
  }, [actorId, preferenceKey, unlock]);

  const toggle = useCallback(() => {
    const scope = runtime.current;
    if (!scope || scope.actorId !== actorId || !preferenceKey || typeof window.AudioContext !== "function") return;
    // Explicitly enable sound when browser activation has not been granted.
    const enabled = !scope.enabled || scope.context?.state !== "running";
    scope.enabled = enabled;
    setStatus(previous => ({ ...previous, enabled }));
    try { localStorage.setItem(preferenceKey, enabled ? "on" : "off"); } catch { /* in-tab control remains available */ }
    if (enabled) void unlock();
  }, [actorId, preferenceKey, unlock]);

  const play = useCallback((eventActorId: string, notificationId: string) => {
    const scope = runtime.current;
    if (!scope || scope.actorId !== eventActorId || !notificationId || scope.seen.has(notificationId)) return;
    // Observe the durable ID even if muted/locked. Enabling sound later never
    // replays notifications received while the user had no audible context.
    scope.seen.add(notificationId);
    if (scope.seen.size > 512) {
      const oldest = scope.seen.values().next().value;
      if (oldest !== undefined) scope.seen.delete(oldest);
    }
    const context = scope.context;
    if (!scope.enabled || !context || context.state !== "running" ||
        Date.now() - scope.lastPlayedAt < 1500) return;
    scope.lastPlayedAt = Date.now();
    try {
      const now = context.currentTime;
      for (const [frequency, delay] of [[740, 0], [1040, 0.13]] as const) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.setValueAtTime(frequency, now + delay);
        gain.gain.setValueAtTime(0, now + delay);
        gain.gain.linearRampToValueAtTime(0.24, now + delay + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.11);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        oscillator.start(now + delay);
        oscillator.stop(now + delay + 0.12);
      }
    } catch { /* the durable inbox remains authoritative */ }
  }, []);

  return {
    enabled: status.actorId === actorId && status.enabled,
    ready: status.actorId === actorId && status.ready,
    supported: status.actorId === actorId && status.supported,
    toggle, play,
  };
}
