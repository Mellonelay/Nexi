import { useCallback, useEffect, useRef, useState } from "react";

// An operator alert is a short two-tone notice, not a continuous alarm.
// Browsers require activation before audible output. Never request playback
// for history or resume audio without a trusted operator interaction.
export function useOperatorAlertSound(actorId: string) {
  const preferenceKey = "nexi.admin.operator-alert-sound:" + actorId;
  const [enabled, setEnabled] = useState(true);
  const [ready, setReady] = useState(false);
  const [supported, setSupported] = useState(true);
  const audio = useRef<AudioContext | null>(null);
  const lastPlayedAt = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    try {
      setEnabled(localStorage.getItem(preferenceKey) !== "off");
    } catch {
      /* local preference unavailable */
    }
    setSupported(typeof window.AudioContext === "function");
    return () => {
      mounted.current = false;
      const context = audio.current;
      audio.current = null;
      if (context) {
        context.onstatechange = null;
        void context.close().catch(() => undefined);
      }
    };
  }, [preferenceKey]);

  const unlock = useCallback(async () => {
    if (typeof window.AudioContext !== "function") return;
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      context.onstatechange = () => {
        if (mounted.current && audio.current === context) setReady(context.state === "running");
      };
      if (context.state !== "running") await context.resume();
      if (mounted.current && audio.current === context) setReady(context.state === "running");
    } catch {
      if (mounted.current) setReady(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled || ready || !supported) return;
    const activate = (event: Event) => {
      if (event.isTrusted) void unlock();
    };
    document.addEventListener("pointerdown", activate, { passive: true });
    document.addEventListener("keydown", activate);
    return () => {
      document.removeEventListener("pointerdown", activate);
      document.removeEventListener("keydown", activate);
    };
  }, [enabled, ready, supported, unlock]);

  const toggle = useCallback(() => {
    if (!supported) return;
    // A click on the speaker explicitly arms audio if still locked.
    const next = !enabled || !ready;
    setEnabled(next);
    try {
      localStorage.setItem(preferenceKey, next ? "on" : "off");
    } catch {
      /* in-tab control remains available */
    }
    if (next) void unlock();
  }, [enabled, preferenceKey, ready, supported, unlock]);

  const play = useCallback(() => {
    const context = audio.current;
    if (
      !enabled ||
      !context ||
      context.state !== "running" ||
      Date.now() - lastPlayedAt.current < 1500
    )
      return;
    lastPlayedAt.current = Date.now();
    try {
      const now = context.currentTime;
      for (const [tone, delay] of [
        [880, 0],
        [1175, 0.18],
      ] as const) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = "triangle";
        oscillator.frequency.setValueAtTime(tone, now + delay);
        gain.gain.setValueAtTime(0, now + delay);
        gain.gain.linearRampToValueAtTime(0.28, now + delay + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.15);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.onended = () => {
          oscillator.disconnect();
          gain.disconnect();
        };
        oscillator.start(now + delay);
        oscillator.stop(now + delay + 0.16);
      }
    } catch {
      /* visual notification remains authoritative */
    }
  }, [enabled]);

  return { enabled, ready, supported, toggle, play };
}
