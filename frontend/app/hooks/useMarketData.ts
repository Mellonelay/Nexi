'use client';

import { createContext, createElement, useContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { io } from 'socket.io-client';
import { apiBaseUrl } from '../lib/api';
import { applyMarketSnapshot, applyMarketTick, marketCatalog } from '../lib/market-catalog';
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
  const [prices, setPrices] = useState(() => marketCatalog());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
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
      try {
        const response = await fetch('/api/market/prices', {
          cache: 'no-store',
          // A hung request must not leave the 15-second polling owner pending forever.
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)]),
        });
        if (!response.ok) throw new Error('Market prices unavailable');
        const data: unknown = await response.json();
        if (!controller.signal.aborted) {
          setPrices((current) => applyMarketSnapshot(current, data, response.headers.get('x-nexi-market-source')));
          setError(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setPrices(marketCatalog());
          setError(true);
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
  }, []);

  useEffect(() => {
    if (!apiBaseUrl) return;
    const socket = io(`${apiBaseUrl}/market`, {
      transports: ['polling', 'websocket'],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
      reconnectionDelayMax: 8_000,
    });
    const handleSnapshot = (payload: unknown) => {
      setPrices((current) => applyMarketSnapshot(current, payload));
      setError(false);
    };
    const handleTick = (payload: unknown) => {
      setPrices((current) => applyMarketTick(current, payload));
    };
    const handleConnect = () => {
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
  }, []);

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
