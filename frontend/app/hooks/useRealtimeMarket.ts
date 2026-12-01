"use client";

import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { normalizeCandle } from "../lib/market-data";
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
): Promise<MarketStreamSnapshot> {
  const params = new URLSearchParams({ symbol, interval, limit: "240" });
  const response = await fetch(`/api/market/klines?${params}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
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
    status: normalizedState(payload.dataState),
    lastSequence: null,
    lastTimestamp: lastKlineTimestamp,
    lastQuoteTimestamp: null,
    lastKlineTimestamp,
    lastKlineProvider: revisions[String(latest.time)]?.provider ?? null,
    lastKlineSource: revisions[String(latest.time)]?.source ?? null,
    lastKlineFinal: revisions[String(latest.time)]?.isFinal ?? null,
    candleRevisions: revisions,
    price: latest.close,
    candles,
  };
}

export function useRealtimeMarket(symbol: string, interval = "1m") {
  const [snapshot, setSnapshot] = useState<MarketStreamSnapshot>({
    ...EMPTY_STREAM_SNAPSHOT,
    status: "CONNECTING",
  });
  const streamKey = JSON.stringify([symbol, interval]);
  const [snapshotKey, setSnapshotKey] = useState(streamKey);
  const intervalSeconds = timeframeToSeconds(interval);

  useEffect(() => {
    let disposed = false;
    let staleTimer: ReturnType<typeof setInterval> | null = null;
    let worker: Worker | null = null;
    let socket: ReturnType<typeof io> | null = null;
    let connectedOnce = false;
    let recoveryGeneration = 0;
    let recovering = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let workerGeneration = 0;
    let recoverFromOverflow: (() => void) | null = null;
    let recoveryEvents: MarketRecoveryEvent[] = [];
    const bufferRecoveryEvent = (event: MarketRecoveryEvent): boolean => {
      if (!recovering) return true;
      const buffered = appendRecoveryEvent(recoveryEvents, event);
      if (!buffered) {
        // An incomplete replay cannot be represented as live chart data.
        recoveryGeneration++;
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
      return true;
    };
    let cleanupStream: (() => void) | null = null;

    const initialize = async () => {
      const initialPromise = loadBaseline(symbol, interval).catch(
        () => ({ ...EMPTY_STREAM_SNAPSHOT, status: "ERROR" as const }),
      );
      const apiUrl = apiBaseUrl;
      if (!apiUrl) {
        const initial = await initialPromise;
        if (disposed) return;
        setSnapshot(initial);
        setSnapshotKey(JSON.stringify([symbol, interval]));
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
        if (!selected) return;
        setSnapshot((previous) => ({
          ...previous,
          price: selected.price ?? previous.price,
          lastQuoteTimestamp:
            selected.lastTimestamp ?? previous.lastQuoteTimestamp,
          lastSequence: selected.lastSequence ?? previous.lastSequence,
        }));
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

      const scheduleRecovery = () => {
        if (disposed || retryTimer) return;
        recovering = true;
        recoveryEvents = [];
        retryTimer = setTimeout(() => {
          retryTimer = null;
          const generation = ++recoveryGeneration;
          void loadBaseline(symbol, interval)
            .then((baseline) => {
              if (
                !shouldApplyRecovery(generation, recoveryGeneration, disposed)
              )
                return;
              recovering = false;
              const events = sortRecoveryEvents(recoveryEvents);
              recoveryEvents = [];
              if (worker) {
                const token = ++workerGeneration;
                worker.postMessage({
                  type: "INIT",
                  intervalSeconds,
                  snapshot: baseline,
                  generation: token,
                });
                for (const event of events)
                  worker.postMessage({ ...event, generation: token });
              } else {
                setSnapshot(
                  events.reduce(
                    (current, event) =>
                      event.type === "TICK"
                        ? applyMarketTick(current, event.tick, intervalSeconds)
                        : applyMarketKline(current, event.kline),
                    baseline,
                  ),
                );
              }
            })
            .catch(() => {
              if (
                !shouldApplyRecovery(generation, recoveryGeneration, disposed)
              )
                return;
              recovering = false;
              recoveryEvents = [];
              setSnapshot((current) => ({
                ...current,
                status: reconnectRecoveryStatus(current),
              }));
            });
        }, 1_000);
      };
      recoverFromOverflow = scheduleRecovery;

      const handleConnect = () => {
        const isReconnect = connectedOnce;
        connectedOnce = true;
        if (!isReconnect) return;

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

      cleanupStream = () => {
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
        setSnapshot((current) => ({
          ...current,
          status: streamStatusAt(
            current,
            Date.now(),
            Math.max(15_000, intervalSeconds * 2_000),
          ),
        }));
      }, 5_000);

      const initial = await initialPromise;
      if (disposed) return;
      setSnapshotKey(JSON.stringify([symbol, interval]));
      const startupEvents = sortRecoveryEvents(recoveryEvents);
      recoveryEvents = [];
      recovering = false;

      if (typeof Worker !== "undefined") {
        worker = new Worker("/market-stream-worker.js");
        worker.onmessage = (
          event: MessageEvent<{
            generation: number;
            snapshot: MarketStreamSnapshot;
          }>,
        ) => {
          if (!disposed && event.data?.generation === workerGeneration)
            setSnapshot(event.data.snapshot);
        };
        const generation = ++workerGeneration;
        worker.postMessage({
          type: "INIT",
          intervalSeconds,
          snapshot: initial,
          generation,
        });
        for (const event of startupEvents)
          worker.postMessage({ ...event, generation });
      } else {
        setSnapshot(
          startupEvents.reduce(
            (current, event) =>
              event.type === "TICK"
                ? applyMarketTick(current, event.tick, intervalSeconds)
                : applyMarketKline(current, event.kline),
            initial,
          ),
        );
      }
    };

    void initialize();

    return () => {
      disposed = true;
      recoverFromOverflow = null;
      if (staleTimer) clearInterval(staleTimer);
      if (retryTimer) clearTimeout(retryTimer);
      cleanupStream?.();
      socket?.disconnect();
      worker?.terminate();
    };
  }, [interval, intervalSeconds, symbol]);

  return snapshotKey === streamKey
    ? snapshot
    : { ...EMPTY_STREAM_SNAPSHOT, status: "CONNECTING" as const };
}
