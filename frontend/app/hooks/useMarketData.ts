'use client';

import { createContext, createElement, useContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { io } from 'socket.io-client';
import { apiBaseUrl } from '../lib/api';
import { applyMarketSnapshot, applyMarketTick, hasMarketSnapshotRows, marketCatalog } from '../lib/market-catalog';
export type { MarketPair } from '../lib/market-catalog';

type MarketDataValue = {
  marketPairs: ReturnType<typeof marketCatalog>;
  metal: ReturnType<typeof marketCatalog>;
  shares: ReturnType<typeof marketCatalog>;
  forex: ReturnType<typeof marketCatalog>;
  loading: boolean;
  error: boolean;
  retryQuotes: () => void;
};

const MarketDataContext = createContext<MarketDataValue | null>(null);

export function MarketDataProvider({ children }: { children: ReactNode }) {
  type Quote = ReturnType<typeof marketCatalog>[number];
  const [quoteState, setQuoteState] = useState(() => ({
    accepted: marketCatalog(),
    failedRows: new Set<Quote>(),
    acceptedAt: new Map<Quote, number>(),
    error: false,
  }));
  const [loading, setLoading] = useState(true);
  const observation = useRef(0);
  const acceptSnapshot = useCallback((payload: unknown, provider: unknown, requestRevision: number) => {
    if (!hasMarketSnapshotRows(payload)) return false;
    const revision = ++observation.current;
    setQuoteState(current => {
      const accepted = applyMarketSnapshot(current.accepted, payload, provider, previous => (current.acceptedAt.get(previous) ?? 0) <= requestRevision);
      return { accepted, error: false,
        acceptedAt: new Map(accepted.map(row => [row, current.acceptedAt.get(row) ?? revision])),
        failedRows: new Set(accepted.filter(row => current.failedRows.has(row))) };
    });
    return true;
  }, []);
  const markRefreshFailure = useCallback((requestRevision: number) => {
    // A delayed REST error cannot make a newer accepted socket observation stale.
    setQuoteState(current => ({
      ...current, error: true, failedRows: new Set(current.accepted.filter(row =>
        current.failedRows.has(row) || (current.acceptedAt.get(row) ?? 0) <= requestRevision)),
    }));
  }, []);
  const prices = useMemo(() => quoteState.accepted.map(row =>
    quoteState.failedRows.has(row) && row.dataState === 'LIVE'
      ? { ...row, dataState: 'STALE' as const } : row), [quoteState]);
  const error = quoteState.error;
  // REST is the authoritative recovery path after a missed market socket interval.
  const refreshMarketRef = useRef<(() => void) | null>(null);
  const [retryRevision, setRetryRevision] = useState(0);
  const retryQuotes = useCallback(() => { setRetryRevision(revision => revision + 1); }, []);
  useEffect(() => { if (retryRevision > 0) refreshMarketRef.current?.(); }, [retryRevision]);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      const requestRevision = observation.current;
      try {
        const response = await fetch('/api/market/prices', {
          cache: 'no-store',
          // A hung request must not leave the 15-second polling owner pending forever.
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]),
        });
        if (!response.ok) throw new Error('Market prices unavailable');
        const data: unknown = await response.json();
        if (!controller.signal.aborted) {
          if (!acceptSnapshot(data, response.headers.get('x-nexi-market-source'), requestRevision)) {
            markRefreshFailure(requestRevision);
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          markRefreshFailure(requestRevision);
        }
      } finally {
        pending = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    refreshMarketRef.current = () => { void refresh(); };
    void refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => {
      controller.abort();
      refreshMarketRef.current = null;
      window.clearInterval(timer);
    };
  }, [acceptSnapshot, markRefreshFailure]);

  useEffect(() => {
    if (!apiBaseUrl) return;
    let socketSnapshotRevision = observation.current;
    const socket = io(`${apiBaseUrl}/market`, {
      transports: ['polling', 'websocket'],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 8_000,
    });
    const handleSnapshot = (payload: unknown) => {
      if (acceptSnapshot(payload, undefined, socketSnapshotRevision)) setLoading(false);
      else markRefreshFailure(socketSnapshotRevision);
    };
    const handleTick = (payload: unknown) => {
      const revision = ++observation.current;
      setQuoteState(current => {
        const accepted = applyMarketTick(current.accepted, payload);
        return { ...current, accepted,
          acceptedAt: new Map(accepted.map(row => [row, current.acceptedAt.get(row) ?? revision])),
          failedRows: new Set(accepted.filter(row => current.failedRows.has(row))) };
      });
    };
    const handleConnect = () => {
      socketSnapshotRevision = observation.current;
      // Reconcile any missed interval with persisted Backend state; never
      // assume Socket.IO connection recovery replays all market events.
      refreshMarketRef.current?.();
    };
    socket.on('connect', handleConnect);
    socket.on('market_snapshot', handleSnapshot);
    socket.on('market_tick', handleTick);
    return () => {
      socket.off('connect', handleConnect);
      socket.off('market_snapshot', handleSnapshot);
      socket.off('market_tick', handleTick);
      socket.disconnect();
    };
  }, [acceptSnapshot, markRefreshFailure]);

  const value = useMemo(() => ({
    marketPairs: prices.filter((item) => item.category === 'Crypto'),
    metal: prices.filter((item) => item.category === 'Metals'),
    shares: prices.filter((item) => item.category === 'Stocks'),
    forex: prices.filter((item) => item.category === 'Forex'),
    loading, error, retryQuotes,
  }), [prices, loading, error, retryQuotes]);

  return createElement(MarketDataContext.Provider, { value }, children);
}

export function useMarketData() {
  const value = useContext(MarketDataContext);
  if (!value) throw new Error('useMarketData must be used inside MarketDataProvider');
  return value;
}

// Additive reference expiry for opted-in non-Options surfaces. The original
// useMarketData contract and Binary consumers retain their existing behavior.
export function useFreshMarketData(enabled = true) {
  const value = useMarketData();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 500);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [enabled]);
  return useMemo(() => {
    if (!enabled) return value;
    const project = (rows: MarketDataValue['marketPairs']) => rows.map((row) => {
      if (row.dataState !== 'LIVE') return row;
      const expires = row.freshUntil ? Date.parse(row.freshUntil) : NaN;
      const observed = row.observedAt ? Date.parse(row.observedAt) : NaN;
      return Number.isFinite(observed) && observed > 0 && observed <= now + 5_000 &&
        Number.isFinite(expires) && expires >= observed && expires > now ? row : { ...row, dataState: 'STALE' as const };
    });
    return { ...value, marketPairs: project(value.marketPairs), metal: project(value.metal), shares: project(value.shares), forex: project(value.forex) };
  }, [value, now, enabled]);
}
