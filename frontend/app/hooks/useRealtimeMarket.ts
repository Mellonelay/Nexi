"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { normalizeCandle, readReferencePriceFormat } from "../lib/market-data";
import { apiBaseUrl } from "../lib/api";
import {
  applyMarketTick,
  applyMarketKline,
  appendRecoveryEvent,
  sortRecoveryEvents,
  type MarketRecoveryEvent,
  EMPTY_STREAM_SNAPSHOT,
  marketSnapshotForSymbol,
  type MarketStreamSnapshot,
  normalizeMarketTick,
  normalizeMarketKline,
  reconnectRecoveryStatus,
  shouldApplyRecovery,
  streamStatusAt,
  timeframeToSeconds,
} from "../lib/market-stream";

type KlinePayload = {
  candles?: unknown;
  dataState?: unknown;
  referencePriceFormat?: unknown;
};

const normalizedState = (value: unknown): MarketStreamSnapshot["status"] =>
  value === "LIVE" ||
  value === "STALE" ||
  value === "ERROR" ||
  value === "UNAVAILABLE" ||
  value === "CLOSED"
    ? value
    : "UNAVAILABLE";

async function loadBaseline(
  symbol: string,
  interval: string,
  signal: AbortSignal,
): Promise<MarketStreamSnapshot> {
  const params = new URLSearchParams({ symbol, interval, limit: "500" });
  const response = await fetch(`/api/market/klines?${params}`, {
    cache: "no-store",
    signal,
  });
  if (!response.ok)
    throw new Error(`Market baseline returned ${response.status}.`);
  const payload = (await response.json()) as KlinePayload;
  const revisions: MarketStreamSnapshot["candleRevisions"] = {};
  const rows = Array.isArray(payload.candles) ? payload.candles : [];
  const candles = rows
    .flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const record = row as Record<string, unknown>;
      const candle = normalizeCandle(record);
      if (!candle) return [];
      const observedAt =
        typeof record.observedAt === "string"
          ? Date.parse(record.observedAt)
          : Number(record.observedAt);
      revisions[String(candle.time)] = {
        observedAt: Number.isFinite(observedAt) ? observedAt : 0,
        sequence: null,
        provider: typeof record.provider === "string" ? record.provider : null,
        source: typeof record.source === "string" ? record.source : null,
        isFinal: record.isFinal === true,
      };
      return [candle];
    })
    .sort((left, right) => left.time - right.time);
  const latest = candles.at(-1);
  if (!latest) {
    const state = normalizedState(payload.dataState);
    return { ...EMPTY_STREAM_SNAPSHOT, status: state === "LIVE" ? "UNAVAILABLE" : state };
  }
  const lastKlineTimestamp = revisions[String(latest.time)]?.observedAt || null;
  return {
    status: normalizedState(payload.dataState) === "LIVE" && !lastKlineTimestamp ? "UNAVAILABLE" : normalizedState(payload.dataState),
    lastSequence: null,
    lastTimestamp: lastKlineTimestamp,
    lastQuoteTimestamp: null,
    lastKlineTimestamp,
    lastKlineProvider: revisions[String(latest.time)]?.provider ?? null,
    referencePriceFormat: readReferencePriceFormat(payload.referencePriceFormat, symbol, revisions[String(latest.time)]?.provider),
    lastKlineSource: revisions[String(latest.time)]?.source ?? null,
    lastKlineFinal: revisions[String(latest.time)]?.isFinal ?? null,
    candleRevisions: revisions,
    price: latest.close,
    candles,
  };
}

function startMarketBaseline(symbol: string, interval: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  const cancel = () => {
    clearTimeout(timeout);
    controller.abort();
  };
  const promise = loadBaseline(symbol, interval, controller.signal)
    .finally(() => clearTimeout(timeout));
  return { promise, cancel };
}

export function useRealtimeMarket(symbol: string, interval = "1m") {
  const streamKey = JSON.stringify([symbol, interval]);
  const [{ snapshotKey, snapshot }, setStreamState] = useState<{
    snapshotKey: string;
    snapshot: MarketStreamSnapshot;
  }>({
    snapshotKey: streamKey,
    snapshot: { ...EMPTY_STREAM_SNAPSHOT, status: "CONNECTING" },
  });
  const intervalSeconds = timeframeToSeconds(interval);
  const retryRef = useRef<{ key: string; request: () => void } | null>(null);
  const retryCandles = useCallback(() => {
    if (retryRef.current?.key === streamKey) retryRef.current.request();
  }, [streamKey]);

  useEffect(() => {
    let disposed = false;
    let published = false;
    let baselineRequest: ReturnType<typeof startMarketBaseline> | null = null;
    const requestBaseline = async () => {
      baselineRequest?.cancel();
      const request = startMarketBaseline(symbol, interval);
      baselineRequest = request;
      try {
        return await request.promise;
      } finally {
        if (baselineRequest === request) baselineRequest = null;
      }
    };
    const publishSnapshot = (next: MarketStreamSnapshot) => {
      if (disposed) return;
      published = true;
      const status = streamStatusAt(next, Date.now(), Math.max(15_000, intervalSeconds * 2_000));
      setStreamState({ snapshotKey: streamKey, snapshot: status === next.status ? next : { ...next, status } });
    };
    const setSnapshot = (update: MarketStreamSnapshot | ((current: MarketStreamSnapshot) => MarketStreamSnapshot)) => {
      if (!published || disposed) return;
      setStreamState((current) => {
        if (disposed || current.snapshotKey !== streamKey) return current;
        const next = typeof update === "function" ? update(current.snapshot) : update;
        return next === current.snapshot ? current : { snapshotKey: streamKey, snapshot: next };
      });
    };
    let staleTimer: ReturnType<typeof setInterval> | null = null;
    let worker: Worker | null = null;
    let socket: ReturnType<typeof io> | null = null;
    let connectedOnce = false;
    let recoveryGeneration = 0;
    let recovering = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let recoveryInFlight = false;
    let workerGeneration = 0;
    let recoverFromOverflow: (() => void) | null = null;
    let recoveryEvents: MarketRecoveryEvent[] = [];
    const bufferRecoveryEvent = (event: MarketRecoveryEvent): boolean => {
      if (!recovering) return true;
      const buffered = appendRecoveryEvent(recoveryEvents, event);
      if (!buffered) {
        // An incomplete replay cannot be represented as live chart data.
        recoveryGeneration++;
        recoveryInFlight = false;
        recovering = false;
        recoveryEvents = [];
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        workerGeneration++;
        setSnapshot((current) => ({
          ...current,
          status: reconnectRecoveryStatus(current),
        }));
        recoverFromOverflow?.();
        return false;
      }
      recoveryEvents = buffered;
      // Replay only after the accepted recovery baseline. Never advance the
      // visible worker from an incomplete buffered reconnect sequence.
      return false;
    };
    let cleanupStream: (() => void) | null = null;

    const initialize = async () => {
      const startupGeneration = recoveryGeneration;
      const reduceEvents = (baseline: MarketStreamSnapshot, events: MarketRecoveryEvent[]) =>
        events.reduce((current, event) => event.type === "TICK"
          ? applyMarketTick(current, event.tick, intervalSeconds)
          : applyMarketKline(current, event.kline), baseline);
      const initialPromise = requestBaseline().catch(
        () => ({ ...EMPTY_STREAM_SNAPSHOT, status: "ERROR" as const }),
      );
      const apiUrl = apiBaseUrl;
      if (!apiUrl) {
        const initial = await initialPromise;
        if (disposed) return;
        publishSnapshot(initial);
        retryRef.current = { key: streamKey, request: () => {
          if (disposed || baselineRequest) return;
          setSnapshot((current) => ({ ...current, status: reconnectRecoveryStatus(current) }));
          void requestBaseline().then((next) => {
            if (next.candles.length) publishSnapshot(next);
            else setSnapshot((current) => ({ ...current, status: next.status }));
          }).catch(() => {
            setSnapshot((current) => ({ ...current, status: "ERROR" }));
          });
        } };
        return;
      }

      // Subscribe while the historical candle baseline loads. Events are buffered
      // and replayed after the baseline so opening the socket never waits on REST.
      recovering = true;
      socket = io(`${apiUrl}/market`, {
        // The API is reached through the VPS Nginx proxy. Start with the
        // reliable polling handshake, then allow websocket upgrade and retry
        // all transports after an authenticated page reload.
        transports: ["polling", "websocket"],
        tryAllTransports: true,
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 500,
        reconnectionDelayMax: 8_000,
      });

      const handleTick = (raw: unknown) => {
        if (disposed || document.visibilityState === "hidden") return;
        const tick = normalizeMarketTick(raw, symbol);
        if (!tick) return;
        if (!bufferRecoveryEvent({ type: "TICK", tick })) return;
        if (worker)
          worker.postMessage({
            type: "TICK",
            tick,
            generation: workerGeneration,
          });
        else
          setSnapshot((current) =>
            applyMarketTick(current, tick, intervalSeconds),
          );
      };

      const handleSnapshot = (raw: unknown) => {
        if (disposed) return;
        const selected = marketSnapshotForSymbol(raw, symbol);
        if (!selected || selected.status !== "LIVE" || selected.price === null || selected.lastTimestamp === null) return;
        // Snapshot quotes and incremental quotes must traverse the same reducer.
        // A separate React-state write would be lost on the next worker reply.
        handleTick({ symbol, price: selected.price, timestamp: selected.lastTimestamp,
          sequence: selected.lastSequence ?? undefined, state: "LIVE" });
      };

      const handleKline = (raw: unknown) => {
        if (disposed) return;
        const kline = normalizeMarketKline(raw, symbol, interval);
        if (!kline) return;
        if (!bufferRecoveryEvent({ type: "KLINE", kline })) return;
        if (worker)
          worker.postMessage({
            type: "KLINE",
            kline,
            generation: workerGeneration,
          });
        else setSnapshot((current) => applyMarketKline(current, kline));
      };

      const scheduleRecovery = (delay = 1_000) => {
        if (disposed || retryTimer || recoveryInFlight) return;
        recovering = true;
        // Invalidate an initial in-flight baseline as soon as recovery starts,
        // not only when the delayed recovery request eventually begins.
        recoveryGeneration++;
        baselineRequest?.cancel();
        baselineRequest = null;
        setSnapshot((current) => ({ ...current, status: reconnectRecoveryStatus(current) }));
        recoveryEvents = [];
        // Invalidate any already-queued worker reply at the recovery boundary.
        workerGeneration++;
        retryTimer = setTimeout(() => {
          retryTimer = null;
          const generation = ++recoveryGeneration;
          recoveryInFlight = true;
          void requestBaseline()
            .then((baseline) => {
              if (
                !shouldApplyRecovery(generation, recoveryGeneration, disposed)
              )
                return;
              recoveryInFlight = false;
              recovering = false;
              const events = sortRecoveryEvents(recoveryEvents);
              recoveryEvents = [];
              // A successful HTTP response without history does not close a
              // reconnect gap. Preserve the last accepted history and retry.
              if (!baseline.candles.length || baseline.status !== "LIVE") {
                // A stale or incomplete read is useful history, not proof of
                // repaired continuity. Do not let replay promote it to LIVE.
                if (baseline.candles.length) {
                  publishSnapshot({ ...baseline, status: baseline.status === "CLOSED" ? "CLOSED" : "STALE" });
                } else if (published) {
                  setSnapshot((current) => ({ ...current, status: reconnectRecoveryStatus(current) }));
                } else {
                  publishSnapshot(baseline);
                }
                if (socket?.connected) scheduleRecovery(10_000);
                return;
              }
              // Atomically publish the REST baseline plus accepted ordered
              // replay. No intermediate worker baseline is visible as LIVE.
              const recovered = reduceEvents(baseline, events);
              if (worker) {
                const token = ++workerGeneration;
                worker.postMessage({
                  type: "INIT",
                  intervalSeconds,
                  snapshot: recovered,
                  generation: token,
                });
              } else {
                publishSnapshot(recovered);
              }
            })
            .catch(() => {
              if (
                !shouldApplyRecovery(generation, recoveryGeneration, disposed)
              )
                return;
              recoveryInFlight = false;
              recovering = false;
              recoveryEvents = [];
              setSnapshot((current) => ({
                ...current,
                status: reconnectRecoveryStatus(current),
              }));
              if (socket?.connected) scheduleRecovery(10_000);
            });
        }, delay);
      };
      recoverFromOverflow = () => scheduleRecovery();
      retryRef.current = { key: streamKey, request: () => {
        if (disposed || recoveryInFlight) return;
        if (retryTimer !== null) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        scheduleRecovery(0);
      } };

      const handleConnect = () => {
        const isReconnect = connectedOnce;
        connectedOnce = true;
        if (!isReconnect && !published) return;

        // Socket.IO does not guarantee missed-event replay unless connection-state
        // recovery or an application cursor is enabled. Re-anchor every recovered
        // transport to the authoritative REST Kline history instead of inventing
        // events that may have been missed while disconnected.
        setSnapshot((current) => ({
          ...current,
          status: reconnectRecoveryStatus(current),
        }));
        scheduleRecovery();
      };
      const handleReconnectAttempt = () =>
        setSnapshot((current) => ({ ...current, status: "RECONNECTING" }));
      const handleDisconnect = () => {
        recoveryGeneration++;
        baselineRequest?.cancel();
        baselineRequest = null;
        recoveryInFlight = false;
        recovering = false;
        recoveryEvents = [];
        if (retryTimer) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        workerGeneration++;
        setSnapshot((current) => ({
          ...current,
          status: reconnectRecoveryStatus(current),
        }));
      };
      const handleConnectError = () =>
        setSnapshot((current) => ({
          ...current,
          status: reconnectRecoveryStatus(current),
        }));
      socket.on("connect", handleConnect);
      socket.io.on("reconnect_attempt", handleReconnectAttempt);
      socket.on("disconnect", handleDisconnect);
      socket.on("connect_error", handleConnectError);
      socket.on("market_tick", handleTick);
      socket.on("market_snapshot", handleSnapshot);
      socket.on("market_kline", handleKline);
      const handleVisibility = () => {
        if (disposed || document.visibilityState !== "visible" || !socket?.connected || !published) return;
        setSnapshot((current) => {
          const status = streamStatusAt(current, Date.now(), Math.max(15_000, intervalSeconds * 2_000));
          return status === current.status ? current : { ...current, status };
        });
        scheduleRecovery();
      };
      document.addEventListener("visibilitychange", handleVisibility);

      cleanupStream = () => {
        document.removeEventListener("visibilitychange", handleVisibility);
        socket?.off("connect", handleConnect);
        socket?.io.off("reconnect_attempt", handleReconnectAttempt);
        socket?.off("disconnect", handleDisconnect);
        socket?.off("connect_error", handleConnectError);
        socket?.off("market_tick", handleTick);
        socket?.off("market_snapshot", handleSnapshot);
        socket?.off("market_kline", handleKline);
        socket?.disconnect();
        if (worker) worker.onmessage = null;
      };

      staleTimer = setInterval(() => {
        setSnapshot((current) => {
          const status = streamStatusAt(current, Date.now(), Math.max(15_000, intervalSeconds * 2_000));
          return status === current.status ? current : { ...current, status };
        });
      }, 5_000);

      const initial = await initialPromise;
      if (disposed) return;
      if (startupGeneration !== recoveryGeneration) {
        // A disconnect/overflow may have invalidated the startup request.
        // Publish only historical context if no newer baseline was accepted.
        if (!published) publishSnapshot({ ...initial, status: reconnectRecoveryStatus(initial) });
        if (socket?.connected && !recovering) scheduleRecovery();
        return;
      }
      const startupEvents = sortRecoveryEvents(recoveryEvents);
      recoveryEvents = [];
      recovering = false;
      if (initial.status !== "LIVE") {
        publishSnapshot(initial);
        if (socket?.connected) scheduleRecovery();
        return;
      }

      const startWorker = (initial: MarketStreamSnapshot, startupEvents: MarketRecoveryEvent[]): boolean => {
        if (typeof Worker !== "undefined") {
          try {
            const candidate = new Worker("/market-stream-worker.js");
            worker = candidate;
            candidate.onmessage = (
              event: MessageEvent<{ generation: number; snapshot: MarketStreamSnapshot }>,
            ) => {
              if (!disposed && worker === candidate && event.data?.generation === workerGeneration)
                publishSnapshot(event.data.snapshot);
            };
            const fallback = () => {
              if (disposed || worker !== candidate) return;
              candidate.onmessage = null;
              candidate.onerror = null;
              candidate.onmessageerror = null;
              candidate.terminate();
              worker = null;
              workerGeneration++;
              if (!published) {
                const historical = reduceEvents(initial, startupEvents);
                publishSnapshot({ ...historical, status: reconnectRecoveryStatus(historical) });
              } else {
                setSnapshot((current) => ({ ...current, status: reconnectRecoveryStatus(current) }));
              }
              if (socket?.connected) scheduleRecovery();
            };
            candidate.onerror = fallback;
            candidate.onmessageerror = fallback;
            const generation = ++workerGeneration;
            candidate.postMessage({ type: "INIT", intervalSeconds, snapshot: reduceEvents(initial, startupEvents), generation });
            return true;
          } catch {
            worker?.terminate();
            worker = null;
            workerGeneration++;
            // Some wallet hosts deny Workers. The existing reducer is the
            // equivalent supported fallback, not a separate data authority.
          }
        }
        return false;
      };
      if (startWorker(initial, startupEvents)) return;
      publishSnapshot(reduceEvents(initial, startupEvents));
    };

    void initialize();

    return () => {
      disposed = true;
      if (retryRef.current?.key === streamKey) retryRef.current = null;
      baselineRequest?.cancel();
      baselineRequest = null;
      recoverFromOverflow = null;
      if (staleTimer) clearInterval(staleTimer);
      clearTimeout(retryTimer ?? undefined);
      retryTimer = null;
      cleanupStream?.();
      socket?.disconnect();
      worker?.terminate();
    };
  }, [interval, intervalSeconds, streamKey, symbol]);

  return {
    ...(snapshotKey === streamKey ? snapshot : { ...EMPTY_STREAM_SNAPSHOT, status: "CONNECTING" as const }),
    retryCandles,
  };
}
