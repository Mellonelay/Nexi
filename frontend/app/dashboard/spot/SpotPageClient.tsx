'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import TimeframeSelector, { type ChartInterval } from '../../components/TimeframeSelector';
import { useRouter, useSearchParams } from 'next/navigation';
import { SpotChartArea, SpotReferenceArea, SpotRealtimeTradingChart, formatInstrumentReferencePrice } from './SpotMarketPanels';
import { SpotActivityArea } from './SpotActivityArea';
import { SpotOrderTicket } from './SpotOrderTicket';
import type { HistoryTab, MarketConnectionStatus, MarketTradeRow, MobileMarketPanel, OrderBookRow, OrderType, SpotHistoryRow, SpotWorkspaceProps } from './spot-workspace-types';
import ModalSurface from '../../components/ModalSurface';
import SafeBackButton from '../../components/SafeBackButton';
import { io } from 'socket.io-client';
import api, { apiBaseUrl } from '../../lib/api';
import { financialRejectionMessage } from '../../lib/financial-rejection';
import SymbolSelector from '../../components/SymbolSelector';
import { displaySpendableAmount } from '../wallet/components/wallet-display-amount';
import { marketChangeDisplay } from '../../lib/market-change-display';
import { formatMarketDecimal } from '../../lib/format-market-decimal';
import { useFreshMarketData } from '../../hooks/useMarketData';
import { useActivePair } from '../../state/ActivePairProvider';
import { normalizePair } from '../../state/active-instrument';
import { findAsset } from '../../lib/asset-registry';
import { compareMarketPrices, readReferencePriceFormat, type ReferencePriceFormat, type MarketDataStatus } from '../../lib/market-data';
import { hasMarketTradeGap, marketTradeSequence } from '../../lib/market-stream';
import { getIntentKey, type PendingIntentKey } from '../../lib/intent-key';
import { readPendingEconomicIntent, persistPendingEconomicIntent, clearPendingEconomicIntent } from '../../lib/pending-economic-intent';
import { getSessionGeneration, hasAuthSession } from '../../lib/auth-session';
import { sessionPrincipalId } from '../../lib/wallet-auth';
import { invalidateWalletAuthority, walletOverviewQueryOptions } from '../../lib/wallet-queries';
import { authorizationFailure } from '../../lib/query-error-state';
import { spotExecutionPairsQueryOptions } from '../../lib/public-reference-queries';
import {
  closeMarginPosition,
  cancelPendingMarginPosition,
  getMarginExitIntent,
  getMarginQuote,
  getUnmatchedMarginBorrowRecovery,
  repayUnmatchedMarginBorrow,
  type MarginBorrowRecovery,
  listMarginPositions,
  markMarginPosition,
  openMarginPosition,
  type MarginDirection,
  type MarginLeverage,
  type MarginPositionResponse,
  type MarginQuoteResponse,
} from '../../lib/margin-api';
import {
  normalizeSpotOrderState,
  estimateDecimalProduct,
  positiveNumber,
  spotOrderReady,
  SpotOrderState,
} from '../../lib/trading-states';

type SpotSurface = 'SPOT' | 'MARGIN';
type WalletReadState = 'UNAUTHENTICATED' | 'LOADING' | 'LIVE' | 'STALE' | 'ERROR';
type ScopedBalance = { available: string; locked: string; total: string };
type WalletOverviewRead = { state: WalletReadState; scopes: Record<string, Record<string, ScopedBalance>> };

function readWalletOverview(payload: unknown): WalletOverviewRead {
  if (!payload || typeof payload !== 'object' || !Array.isArray((payload as { assets?: unknown }).assets)) return { state: 'ERROR', scopes: {} };
  const assets = (payload as { assets: unknown[] }).assets;
  const scopes: WalletOverviewRead['scopes'] = {};
  for (const value of assets) {
    if (!value || typeof value !== 'object') continue;
    const asset = value as { asset?: unknown; scopes?: unknown };
    const symbol = String(asset.asset ?? '').trim().toUpperCase();
    if (!symbol || !asset.scopes || typeof asset.scopes !== 'object') continue;
    for (const [scope, rawBalance] of Object.entries(asset.scopes as Record<string, unknown>)) {
      if (!rawBalance || typeof rawBalance !== 'object') continue;
      const balance = rawBalance as { state?: unknown; accountExists?: unknown; available?: unknown; locked?: unknown; total?: unknown };
      const unopened = balance.state === 'NOT_OPENED' && balance.accountExists === false &&
        balance.available === '0' && balance.locked === '0' && balance.total === '0';
      if (balance.accountExists !== true && !unopened) continue;
      const available = String(balance.available ?? '');
      const locked = String(balance.locked ?? '');
      const total = String(balance.total ?? '');
      if (![available, locked, total].every((amount) => /^[0-9]+([.][0-9]+)?$/.test(amount))) continue;
      (scopes[scope.toUpperCase()] ??= {})[symbol] = { available, locked, total };
    }
  }
  return { state: 'LIVE', scopes };
}

// Readable monetary display is rounded with integer decimal arithmetic, not
// JavaScript floating point. The API balance remains the exact authority.
function displayScopedAmount(value: string, asset: string): string {
  const found = /^([0-9]+)(?:\.([0-9]+))?$/.exec(value);
  if (!found) return value;
  const precision = asset.toUpperCase() === 'USDT' ? 2 : 8;
  const unit = BigInt(10) ** BigInt(precision);
  const fraction = found[2] ?? '';
  const base = BigInt(found[1]) * unit + BigInt(fraction.slice(0, precision).padEnd(precision, '0'));
  const scaled = base + BigInt(Number(fraction.charAt(precision) >= '5'));
  if (scaled === BigInt(0) && /[1-9]/.test(value)) return formatMarketDecimal(value);
  const integer = (scaled / unit).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fixed = (scaled % unit).toString().padStart(precision, '0');
  const visible = precision === 2 ? fixed : fixed.replace(/0+$/, '');
  return visible ? integer + '.' + visible : integer;
}

function walletAmountLabel(state: WalletReadState, balance: ScopedBalance | undefined, asset: string, kind: 'available' | 'locked' = 'available') {
  if (state === 'UNAUTHENTICATED') return 'Verify wallet';
  if (state === 'LOADING') return 'Loading…';
  if (state === 'ERROR') return 'Balance unavailable';
  if (state === 'STALE') return 'Balance unavailable';
  if (!balance) return 'Account balance unavailable · ' + asset;
  const amount = kind === 'available' ? displaySpendableAmount(balance.available, asset) : displayScopedAmount(balance.locked, asset);
  return amount + ' ' + asset;
}


function walletBalancePresentation(state: WalletReadState, balance: ScopedBalance | undefined, asset: string, kind: "available" | "locked" = "available") {
  const label = walletAmountLabel(state, balance, asset, kind);
  if (state !== 'LIVE' || !balance) return { label, exact: null };
  const exact = formatMarketDecimal(balance[kind]) + ' ' + asset;
  return { label, exact: exact === label ? null : exact };
}

function MarginWalletAmount({ state, balance, kind }: { state: WalletReadState; balance: ScopedBalance | undefined; kind: "available" | "locked" }) {
  const { label, exact } = walletBalancePresentation(state, balance, "USDT", kind);
  return <>
    <p className="mt-1 min-w-0 break-words font-mono">{label}</p>
    {exact && <details className="mt-1 text-[#C3BBD0]">
      <summary className="flex min-h-11 cursor-pointer items-center">Exact<span className="sr-only"> margin {kind} amount</span></summary>
      <p className="break-all font-mono">{exact}</p>
    </details>}
  </>;
}

const numberFormatter = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 10 });
const finiteRows = (value: unknown): OrderBookRow[] => {
  if (!Array.isArray(value)) return [];
  const rows = value.flatMap((row) => {
    if (!row || typeof row !== 'object') return [];
    const item = Array.isArray(row) ? null : row as Record<string, unknown>;
    const rawPrice = Array.isArray(row) ? row[0] : item?.price;
    const rawAmount = Array.isArray(row) ? row[1] : item?.remaining ?? item?.amount;
    const price = Number(rawPrice);
    const amount = Number(rawAmount);
    if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(amount) || amount <= 0) return [];
    return [{
      id: typeof item?.id === 'string' ? item.id : item?.orderId !== undefined ? String(item.orderId) : undefined,
      price: String(rawPrice), amount: String(rawAmount),
    }];
  });
  return rows.filter((row, index, all) => all.findIndex((candidate) => compareMarketPrices(candidate.price, row.price) === 0) === index);
};

const finiteTrades = (value: unknown): MarketTradeRow[] => {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== 'object') return [];
    const item = row as Record<string, unknown>;
    const rawPrice = item.price;
    const rawAmount = item.amount ?? item.quantity ?? item.qty;
    const price = Number(rawPrice);
    const amount = Number(rawAmount);
    const id = item.id !== undefined && item.id !== null ? String(item.id) : item.tradeId !== undefined && item.tradeId !== null
      ? `binance:${normalizePair(String(item.symbol ?? ''))}:${String(item.tradeId)}` : null;
    const timestamp = typeof item.executedAt === 'string' ? item.executedAt : Number(item.tradeTime);
    const executedAt = typeof timestamp === 'string' ? timestamp : Number.isFinite(timestamp) && timestamp > 0 && Number.isFinite(new Date(timestamp).getTime()) ? new Date(timestamp).toISOString() : null;
    const side = item.side === 'BUY' || item.maker === false ? 'BUY' : item.side === 'SELL' || item.maker === true ? 'SELL' : null;
    return id && executedAt && side && Number.isFinite(Date.parse(executedAt)) && Number.isFinite(price) && price > 0 && Number.isFinite(amount) && amount > 0
      ? [{ id, price: String(rawPrice), amount: String(rawAmount), executedAt, side }]
      : [];
  });
};

const compareTradesNewestFirst = (left: MarketTradeRow, right: MarketTradeRow) => {
  const byTime = Date.parse(right.executedAt) - Date.parse(left.executedAt);
  if (byTime) return byTime;
  const leftId = /(?:^|:)(\d+)$/.exec(left.id)?.[1];
  const rightId = /(?:^|:)(\d+)$/.exec(right.id)?.[1];
  if (!leftId || !rightId) return right.id.localeCompare(left.id);
  const leftSequence = BigInt(leftId);
  const rightSequence = BigInt(rightId);
  return leftSequence === rightSequence ? 0 : leftSequence > rightSequence ? -1 : 1;
};

function useSpotHistory(userId: string | null, historyTab: HistoryTab, refreshRevision: number, sessionGeneration: number) {
  const queryClient = useQueryClient();
  const previousRevision = useRef(refreshRevision);
  const query = useQuery({
    queryKey: ['wallet', 'spot-history', userId, sessionGeneration, historyTab],
    enabled: Boolean(userId) && hasAuthSession() && sessionGeneration === getSessionGeneration(),
    queryFn: async ({ signal }) => {
      const endpoint = historyTab === 'OPEN' ? '/spot/orders/open' : historyTab === 'ORDERS' ? '/spot/orders/history' : '/spot/trades/history';
      const response = await api.get(endpoint, { timeout: 15_000, signal });
      if (signal.aborted || getSessionGeneration() !== sessionGeneration || sessionPrincipalId() !== userId) throw new Error('Wallet session changed');
      if (!Array.isArray(response.data)) throw new Error('Invalid Spot history response');
      return response.data.filter((row: unknown): row is SpotHistoryRow => Boolean(row && typeof row === 'object'));
    },
    staleTime: 15_000,
    refetchInterval: 12_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  useEffect(() => {
    if (previousRevision.current === refreshRevision) return;
    previousRevision.current = refreshRevision;
    if (userId && sessionPrincipalId() === userId && getSessionGeneration() === sessionGeneration) {
      void queryClient.invalidateQueries({ queryKey: ['wallet', 'spot-history', userId, sessionGeneration] });
    }
  }, [queryClient, refreshRevision, sessionGeneration, userId]);

  if (!userId || !hasAuthSession() || sessionGeneration !== getSessionGeneration() || sessionPrincipalId() !== userId) return { rows: [], status: 'UNAVAILABLE' as const };
  if (query.isError) return { rows: [], status: 'ERROR' as const };
  if (query.isPending || query.isStale && query.isFetching) return { rows: [], status: 'LOADING' as const };
  return { rows: query.data ?? [], status: query.data?.length ? 'LIVE' as const : 'UNAVAILABLE' as const };
}

function useSpotMarketFeed({
  backendConfigured,
  displayPair,
  normalizedSymbol,
  referenceFeedSupported,
}: {
  backendConfigured: boolean;
  displayPair: string;
  normalizedSymbol: string;
  referenceFeedSupported: boolean;
}) {
  const feedKey = JSON.stringify([normalizedSymbol, displayPair, backendConfigured, referenceFeedSupported]);
  const [publishedFeedKey, setPublishedFeedKey] = useState<string | null>(null);
  const [referenceFormat, setReferenceFormat] = useState<ReferencePriceFormat>();
  const [bids, setBids] = useState<OrderBookRow[]>([]);
  const [asks, setAsks] = useState<OrderBookRow[]>([]);
  const [trades, setTrades] = useState<MarketTradeRow[]>([]);
  const [tradeStatus, setTradeStatus] = useState<MarketConnectionStatus>('UNAVAILABLE');
  const [bookStatus, setBookStatus] = useState<'LOADING' | 'LIVE' | 'UNAVAILABLE' | 'ERROR' | 'CONNECTION_LOST'>('UNAVAILABLE');

  useEffect(() => {
    let cancelled = false;
    let lastBookAt = 0;
    let lastTradeAt = 0;
    let depthRevision = 0;
    let tradeRevision = 0;
    let depthRequestSequence = 0;
    let tradeRequestSequence = 0;
    let lastTradeRecoveryAt = 0;
    let tradeRecoveryAttempts = 0;
    let tradeRecoveryInFlight = false;
    let tradeRecoveryTimer: number | undefined;
    let lastTradeId: bigint | null = null;
    let missingTradeFrom: bigint | null = null;
    let missingTradeTo: bigint | null = null;
    let lastUpdateId = BigInt(0);
    const seenTrades = new Set<string>();
    const noteTradeSequence = (sequence: bigint | null, recordGap: boolean) => {
      if (sequence === null) return;
      if (recordGap && lastTradeId !== null && hasMarketTradeGap(lastTradeId, sequence)) {
        if (missingTradeFrom === null) missingTradeFrom = lastTradeId + BigInt(1);
        const end = sequence - BigInt(1);
        if (missingTradeTo === null || end > missingTradeTo) missingTradeTo = end;
      }
      if (lastTradeId === null || sequence > lastTradeId) lastTradeId = sequence;
    };
    const recoverKnownTradeGap = () => {
      // Advance only through proved raw IDs, retaining progress across pages.
      while (missingTradeFrom !== null && missingTradeTo !== null && missingTradeFrom <= missingTradeTo
        && seenTrades.has(`binance:${normalizedSymbol}:${missingTradeFrom}`)) missingTradeFrom += BigInt(1);
      if (missingTradeFrom !== null && missingTradeTo !== null && missingTradeFrom > missingTradeTo) {
        missingTradeFrom = null;
        missingTradeTo = null;
        tradeRecoveryAttempts = 0;
      }
      return missingTradeFrom === null;
    };
    setBids([]); setAsks([]); setTrades([]); setReferenceFormat(undefined);
    setPublishedFeedKey(feedKey);
    if (!backendConfigured || !referenceFeedSupported) {
      setBookStatus('UNAVAILABLE'); setTradeStatus('UNAVAILABLE');
      return () => { cancelled = true; };
    }
    setBookStatus('LOADING'); setTradeStatus('LOADING');

    const socket = io(`${apiBaseUrl}/market`, {
      transports: ['polling', 'websocket'], tryAllTransports: true, reconnection: true,
      reconnectionAttempts: Infinity, reconnectionDelay: 500, reconnectionDelayMax: 8_000,
    });
    const validEvent = (event: Record<string, unknown>, kind: 'depth' | 'trade') => {
      const eventTime = Number(event.eventTime);
      return normalizePair(String(event.symbol ?? '')) === normalizedSymbol
        && event.event === `market.reference.${kind}`
        && normalizePair(String(event.providerInstrument ?? '')) === normalizedSymbol
        && event.version === 'v1' && event.kind === kind && event.provider === 'binance-spot' && event.source === 'websocket'
        && Number.isFinite(eventTime) && eventTime <= Date.now() + 5_000 && Date.now() - eventTime < 30_000;
    };
    const refreshTrades = (backfill = false) => {
      const revision = tradeRevision;
      const request = ++tradeRequestSequence;
      const from = backfill ? missingTradeFrom : null;
      const through = backfill ? missingTradeTo : null;
      const limit = from !== null && through !== null ? Number(through - from + BigInt(1) > BigInt(100) ? BigInt(100) : through - from + BigInt(1)) : 50;
      if (backfill && (from === null || through === null || limit < 1)) return;
      if (backfill) tradeRecoveryInFlight = true;
      void api.get('/market/trades', { params: { symbol: normalizedSymbol, limit, ...(from !== null ? { fromId: from.toString() } : {}) }, timeout: backfill ? 6_000 : 15_000 })
        .then((response) => {
          if (cancelled || request !== tradeRequestSequence) return;
          const payload = response.data as unknown;
          if (!Array.isArray(payload)) {
            if (revision === tradeRevision) setTradeStatus(missingTradeFrom === null ? 'UNAVAILABLE' : 'GAP');
            return;
          }
          const rows = finiteTrades(payload.filter((row) => row && typeof row === 'object' && (row as Record<string, unknown>).provider === 'binance-spot' && (row as Record<string, unknown>).source === 'rest' && normalizePair(String((row as Record<string, unknown>).pair ?? (row as Record<string, unknown>).symbol ?? '')) === normalizedSymbol));
          if (!rows.length) {
            if (revision === tradeRevision) setTradeStatus(missingTradeFrom !== null ? 'GAP' : lastTradeAt ? socket.connected ? 'STALE' : 'CONNECTION_LOST' : 'EMPTY');
            return;
          }
          const latestTradeAt = rows.reduce((latest, row) => Math.max(latest, Date.parse(row.executedAt)), 0);
          if (latestTradeAt > Date.now() + 5_000 || (!backfill && Date.now() - latestTradeAt > 300_000)) {
            if (revision === tradeRevision) setTradeStatus(missingTradeFrom !== null ? 'GAP' : 'STALE');
            return;
          }
          const ordered = rows.sort(compareTradesNewestFirst);
          if (!backfill) {
            // A REST refresh after reconnect may jump forward just like a live event.
            const sequences = rows.map(row => marketTradeSequence(row.id)).filter((id): id is bigint => id !== null)
              .sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
            for (const id of sequences) noteTradeSequence(id, true);
          }
          for (const row of ordered) seenTrades.add(row.id);
          const gapRecovered = recoverKnownTradeGap();
          setTrades((current) => [...current, ...ordered]
            .filter((item, index, all) => all.findIndex((other) => other.id === item.id) === index)
            .sort(compareTradesNewestFirst).slice(0, 50));
          if (!backfill) lastTradeAt = Math.max(lastTradeAt, latestTradeAt);
          const fresh = lastTradeAt > 0 && Date.now() - lastTradeAt <= 30_000;
          setTradeStatus(socket.connected ? !gapRecovered ? 'GAP' : fresh ? 'LIVE' : 'STALE' : 'CONNECTION_LOST');
          while (seenTrades.size > 2_000) seenTrades.delete(seenTrades.values().next().value as string);
        })
        .catch(() => {
          if (!cancelled && revision === tradeRevision && request === tradeRequestSequence) {
            setTradeStatus(missingTradeFrom !== null ? 'GAP' : 'ERROR');
          }
        })
        .finally(() => {
          if (backfill) tradeRecoveryInFlight = false;
          if (!cancelled && socket.connected && missingTradeFrom !== null) scheduleTradeRecovery();
        });
    };

    const scheduleTradeRecovery = () => {
      if (tradeRecoveryTimer !== undefined || tradeRecoveryInFlight || tradeRecoveryAttempts >= 8
        || !socket.connected || missingTradeFrom === null) return;
      const delay = Math.max(0, 5_000 - (Date.now() - lastTradeRecoveryAt));
      tradeRecoveryTimer = window.setTimeout(() => {
        tradeRecoveryTimer = undefined;
        if (cancelled || !socket.connected || missingTradeFrom === null) return;
        lastTradeRecoveryAt = Date.now();
        tradeRecoveryAttempts += 1;
        refreshTrades(true);
      }, delay);
    };

    const isRestDepthSnapshot = (payload: Record<string, unknown>) =>
      normalizePair(String(payload.pair ?? payload.symbol ?? '')) === normalizedSymbol &&
      payload.provider === 'binance-spot' && payload.source === 'rest';
    const isCurrentDepthSnapshot = (payload: Record<string, unknown>, observedAt: number, snapshotUpdateId: string) =>
      payload.state === 'LIVE' && Number.isFinite(observedAt) &&
      /^[0-9]+$/.test(snapshotUpdateId) && !(Date.now() - observedAt > 30_000 || observedAt > Date.now() + 5_000);

    const refreshBook = () => {
      const revision = depthRevision;
      const request = ++depthRequestSequence;
      void api.get('/market/depth', { params: { symbol: normalizedSymbol, limit: 20 }, timeout: 15_000 })
        .then((response) => {
          if (cancelled || request !== depthRequestSequence) return;
          const payload = response.data as Record<string, unknown> | null;
          if (!payload || typeof payload !== 'object') {
            if (revision === depthRevision) setBookStatus('UNAVAILABLE');
            return;
          }
          const referenceMatches = isRestDepthSnapshot(payload);
          if (referenceMatches) {
            setReferenceFormat(readReferencePriceFormat(payload.referencePriceFormat, normalizedSymbol, 'binance-spot'));
          }
          if (revision !== depthRevision) return;
          const observedAt = Date.parse(String(payload.observedAt ?? ''));
          const snapshotUpdateId = String(payload.lastUpdateId ?? '');
          if (!referenceMatches || !isCurrentDepthSnapshot(payload, observedAt, snapshotUpdateId)) {
            setBookStatus('UNAVAILABLE'); return;
          }
          if (BigInt(snapshotUpdateId) < lastUpdateId) { setBookStatus('CONNECTION_LOST'); return; }
          const nextBids = finiteRows(payload.bids).sort((a, b) => compareMarketPrices(b.price, a.price));
          const nextAsks = finiteRows(payload.asks).sort((a, b) => compareMarketPrices(a.price, b.price));
          if (!nextBids.length || !nextAsks.length) { setBookStatus('UNAVAILABLE'); return; }
          lastUpdateId = BigInt(snapshotUpdateId);
          setBids(nextBids); setAsks(nextAsks);
          lastBookAt = Date.now();
          setBookStatus(socket.connected ? 'LIVE' : 'CONNECTION_LOST');
        })
        .catch(() => { if (!cancelled && revision === depthRevision && request === depthRequestSequence) setBookStatus('ERROR'); });
    };
    const handleDepth = (raw: unknown) => {
      if (cancelled || !raw || typeof raw !== 'object') return;
      const event = raw as Record<string, unknown>;
      const updateIdText = String(event.updateId ?? '');
      if (!validEvent(event, 'depth') || !/^\d+$/.test(updateIdText)) return;
      const updateId = BigInt(updateIdText);
      if (updateId <= lastUpdateId) return;
      const nextBids = finiteRows(event.bids).sort((a, b) => compareMarketPrices(b.price, a.price));
      const nextAsks = finiteRows(event.asks).sort((a, b) => compareMarketPrices(a.price, b.price));
      if (!nextBids.length || !nextAsks.length) return;
      lastUpdateId = updateId; depthRevision++; lastBookAt = Date.now();
      setBids(nextBids); setAsks(nextAsks); setBookStatus('LIVE');
    };
    const handleTrade = (raw: unknown) => {
      if (cancelled || !raw || typeof raw !== 'object') return;
      const event = raw as Record<string, unknown>;
      if (!validEvent(event, 'trade')) return;
      const [trade] = finiteTrades([event]);
      if (!trade || seenTrades.has(trade.id)) return;
      const sequence = marketTradeSequence(trade.id);
      noteTradeSequence(sequence, true);
      seenTrades.add(trade.id);
      const gapRecovered = recoverKnownTradeGap();
      if (seenTrades.size > 2_000) seenTrades.delete(seenTrades.values().next().value as string);
      tradeRevision++;
      const tradeTime = Date.parse(trade.executedAt);
      lastTradeAt = Math.max(lastTradeAt, tradeTime);
      setTrades((current) => [trade, ...current.filter((item) => item.id !== trade.id)]
        .sort(compareTradesNewestFirst).slice(0, 50));
      if (!gapRecovered) scheduleTradeRecovery();
      setTradeStatus(socket.connected
        ? !gapRecovered ? 'GAP' : Date.now() - lastTradeAt <= 30_000 ? 'LIVE' : 'STALE'
        : 'CONNECTION_LOST');
    };
    const handleConnect = () => { tradeRecoveryAttempts = 0; setBookStatus('LOADING'); setTradeStatus('LOADING'); refreshBook(); refreshTrades(); };
    const handleConnectionLoss = () => { setBookStatus('CONNECTION_LOST'); setTradeStatus('CONNECTION_LOST'); };
    const freshnessTimer = window.setInterval(() => {
      const now = Date.now();
      if (lastBookAt && now - lastBookAt > 30_000) setBookStatus('CONNECTION_LOST');
      if (lastTradeAt && now - lastTradeAt > 30_000) setTradeStatus(socket.connected ? missingTradeFrom !== null ? 'GAP' : 'STALE' : 'CONNECTION_LOST');
    }, 5_000);

    refreshBook(); refreshTrades();
    socket.on('disconnect', handleConnectionLoss); socket.on('connect_error', handleConnectionLoss);
    socket.on('connect', handleConnect); socket.on('market.reference.depth', handleDepth);
    socket.on('market.reference.trade', handleTrade);
    return () => {
      cancelled = true; window.clearInterval(freshnessTimer);
      if (tradeRecoveryTimer !== undefined) window.clearTimeout(tradeRecoveryTimer);
      socket.off('disconnect', handleConnectionLoss); socket.off('connect_error', handleConnectionLoss);
      socket.off('connect', handleConnect); socket.off('market.reference.depth', handleDepth);
      socket.off('market.reference.trade', handleTrade); socket.disconnect();
    };
  }, [backendConfigured, displayPair, normalizedSymbol, referenceFeedSupported, feedKey]);

  const feedEnabled = backendConfigured && referenceFeedSupported && publishedFeedKey === feedKey;
  return { bids: feedEnabled ? bids : [], asks: feedEnabled ? asks : [], trades: feedEnabled ? trades : [],
    referencePriceFormat: feedEnabled ? readReferencePriceFormat(referenceFormat, normalizedSymbol, 'binance-spot') : undefined,
    tradeStatus: feedEnabled ? tradeStatus : 'UNAVAILABLE', bookStatus: feedEnabled ? bookStatus : 'UNAVAILABLE' };
}



function MarginPositionsPanel({ marginPositions, marginPositionsState, refreshMarginPositions, userId, marginSubmitting, handleMarkMargin, handleCloseMargin, handleCancelPendingMargin }: {
  marginPositions: MarginPositionReadback[];
  marginPositionsState: 'LOADING' | 'READY' | 'STALE' | 'UNAVAILABLE' | 'DENIED';
  refreshMarginPositions: (userId: string) => Promise<MarginPositionReadStatus>;
  userId: string | null; marginSubmitting: boolean;
  handleMarkMargin: (positionId: string) => void | Promise<void>;
  handleCloseMargin: (positionId: string) => void | Promise<void>;
  handleCancelPendingMargin: (positionId: string) => void | Promise<void>;
}) {
  return (
          <div className="min-w-0 rounded-xl border border-violet-300/10 bg-[#0B0711] p-3">
            <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Positions</h3><span className="text-xs text-[#8C8299]">{marginPositionsState === 'READY' || marginPositionsState === 'STALE' ? `${marginPositions.length} loaded` : '—'}</span></div>
            {!userId && <p className="mt-5 text-center text-sm text-[#8C8299]">Verify the wallet to load margin positions.</p>}
            {userId && marginPositionsState === 'LOADING' && <p role="status" className="mt-5 text-center text-sm text-[#8C8299]">Loading margin positions…</p>}
            {userId && marginPositionsState === 'UNAVAILABLE' && <p role="status" className="mt-5 text-center text-sm text-[#8C8299]">Margin positions could not be loaded. Retry to check the account again.</p>}
            {userId && marginPositionsState === 'STALE' && <p role="status" className="mt-3 text-xs text-amber-100">Showing the last confirmed positions. The latest refresh failed.</p>}
            {userId && marginPositionsState === 'DENIED' && <p role="status" className="mt-5 text-center text-sm text-amber-100">Margin position access is unavailable for this session. Verify access and retry.</p>}
            {userId && marginPositionsState === 'READY' && marginPositions.length === 0 && <p className="mt-5 text-center text-sm text-[#8C8299]">No margin positions are currently recorded.</p>}
            {userId && marginPositionsState !== 'LOADING' && <button type="button" onClick={() => void refreshMarginPositions(userId)} className="mt-3 min-h-11 w-full rounded-lg border border-violet-300/15 px-3 text-sm font-semibold text-[#C3BBD0]">Refresh positions</button>}
            {marginPositions.length > 0 && <div className="mt-3 space-y-2">{marginPositions.map((position) => <article key={position.id} className="rounded-lg border border-violet-300/10 p-3 text-xs"><div className="flex flex-wrap items-center justify-between gap-2"><span className={position.direction === 'LONG' ? 'text-[#22D3A6]' : 'text-[#FF5C7C]'}>{position.accountPair ?? position.pair ?? 'Pair unavailable'} · {position.direction} {position.leverage}x</span><span className={`rounded-full border px-2 py-1 uppercase ${position.status === 'OPEN' ? 'border-cyan-300/30 bg-cyan-300/10 text-cyan-100' : position.status === 'PENDING' ? 'border-amber-300/30 bg-amber-300/10 text-amber-100' : 'border-violet-300/20 bg-violet-300/5 text-[#C3BBD0]'}`}>{position.status}</span></div><dl className="mt-3 grid min-w-0 grid-cols-1 gap-x-4 gap-y-2 min-[430px]:grid-cols-2">
              <div className="min-w-0"><dt className="text-[#8C8299]">Isolated collateral</dt><dd className="mt-1 break-words font-mono font-semibold tabular-nums">{position.collateral} {position.accountQuoteAsset ?? 'unit unavailable'}</dd></div>
              <div className="min-w-0"><dt className="text-[#8C8299]">Position quantity</dt><dd className="mt-1 [overflow-wrap:anywhere] font-mono font-semibold tabular-nums">{position.quantity ?? '—'} {findAsset(position.accountPair ?? position.pair ?? '')?.baseAsset ?? ''}</dd></div>
              <div className="min-w-0"><dt className="text-[#8C8299]">Borrowed liability</dt><dd className="mt-1 break-words font-mono font-semibold tabular-nums">{position.debtPrincipal ?? '—'} {position.debtAsset || ''}</dd></div>
              <div className="min-w-0"><dt className="text-[#8C8299]">Accrued interest</dt><dd className="mt-1 break-words font-mono font-semibold tabular-nums">{position.interestAccrued ?? '—'} {position.debtAsset || ''}</dd></div>
              <div className="min-w-0"><dt className="text-[#8C8299]">Entry / mark price</dt><dd className="mt-1 break-words font-mono font-semibold tabular-nums">{position.entryPrice} / {position.markPrice ?? '—'}</dd></div>
            </dl><p className="mt-2 text-xs leading-5 text-[#AFA4BC]">Borrowed principal and interest are liabilities, not transferable available balance.</p><div className="mt-2 flex flex-wrap gap-2">{position.status === 'OPEN' && <button type="button" disabled={marginSubmitting} onClick={() => void handleMarkMargin(position.id)} className="min-h-11 min-w-11 rounded border border-cyan-300/20 px-3 py-2 text-[#48C0CC] disabled:opacity-50">Mark</button>} {position.status === 'OPEN' && <button type="button" disabled={marginSubmitting} onClick={() => void handleCloseMargin(position.id)} className="min-h-11 rounded border border-rose-300/20 px-3 py-2 text-[#FF9CB0] disabled:opacity-50">Close</button>}
{position.status === 'PENDING' && !/^0+(?:\.0+)?$/.test(position.quantity) && <p role="status" className="text-xs text-amber-100">Partially filled entry. The executed portion and its debt remain recorded; only completely unfilled entries can be canceled. Refresh positions for execution updates.</p>}{position.status === 'PENDING' && /^0+(?:\.0+)?$/.test(position.quantity) && <button type="button" disabled={marginSubmitting} onClick={() => void handleCancelPendingMargin(position.id)} className="min-h-11 rounded border border-amber-300/25 px-3 py-2 text-amber-100 disabled:opacity-50">Cancel pending entry</button>}</div></article>)}</div>}
          </div>
  );
}

function MarginWorkspace({
  displayPair, normalizedSymbol, chartInterval, setChartInterval, sessionClosed, chartExpanded, setChartExpanded,
  marginDirection, setMarginDirection, marginLeverageOptions, effectiveMarginLeverage, setMarginLeverage,
  marginCollateral, setMarginCollateral, marginQuote, handleOpenMargin, marginReady, requestMarginQuote, marginQuoteRefreshing, marginQuoteRefreshFailed, marginPositions, marginPositionsState, refreshMarginPositions,
  userId, marginSubmitting, handleMarkMargin, handleCloseMargin, handleCancelPendingMargin, marginFeedback,
  marginUnknownIntentKey, recheckUnknownMarginOpening, marginBorrowRecovery, handleRepayUnmatchedBorrow, unknownMarginExit, recheckUnknownMarginExit, walletState, marginUsdtBalance,
}: {
  displayPair: string; normalizedSymbol: string; chartInterval: ChartInterval;
  chartExpanded: boolean; setChartExpanded: (value: boolean) => void;
  setChartInterval: React.Dispatch<React.SetStateAction<ChartInterval>>; sessionClosed: boolean;
  marginDirection: MarginDirection; setMarginDirection: React.Dispatch<React.SetStateAction<MarginDirection>>;
  marginLeverageOptions: MarginLeverage[]; effectiveMarginLeverage: MarginLeverage | 0;
  setMarginLeverage: React.Dispatch<React.SetStateAction<MarginLeverage>>;
  marginCollateral: string; setMarginCollateral: React.Dispatch<React.SetStateAction<string>>;
  marginQuote: MarginQuoteResponse | null; handleOpenMargin: () => void | Promise<void>; marginReady: boolean;
  requestMarginQuote: () => void | Promise<void>; marginQuoteRefreshing: boolean; marginQuoteRefreshFailed: boolean;
  marginPositions: MarginPositionReadback[]; marginPositionsState: 'LOADING' | 'READY' | 'STALE' | 'UNAVAILABLE' | 'DENIED'; refreshMarginPositions: (userId: string) => Promise<MarginPositionReadStatus>; userId: string | null; marginSubmitting: boolean;
  handleMarkMargin: (positionId: string) => void | Promise<void>;
  handleCloseMargin: (positionId: string) => void | Promise<void>;
  handleCancelPendingMargin: (positionId: string) => void | Promise<void>; marginFeedback: string | null;
  marginUnknownIntentKey: string | null; recheckUnknownMarginOpening: (key: string) => void | Promise<void>;
  marginBorrowRecovery: MarginBorrowRecovery | null; handleRepayUnmatchedBorrow: () => void | Promise<void>;
  unknownMarginExit: { positionId: string; operation: 'close' | 'cancel-pending'; key: string } | null;
  recheckUnknownMarginExit: () => void | Promise<void>;
  walletState: WalletReadState; marginUsdtBalance: ScopedBalance | undefined;
}) {
  return (
    <section className="nexi-margin-workspace nexi-station-card mx-3 mt-3 min-w-0 rounded-2xl p-3 sm:mx-4 sm:p-5" aria-labelledby="isolated-margin-heading">
        <div className="nexi-margin-heading flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#48C0CC]">Spot isolated margin</p>
            <h2 id="isolated-margin-heading" className="mt-1 text-lg font-semibold">{displayPair} margin workspace</h2>
          </div>
        </div>
        <div className="nexi-margin-chart-frame -mx-2 mt-4 min-w-0 overflow-hidden rounded-xl border border-violet-300/10 bg-[#0B0711] sm:-mx-5">
          <div className="nexi-trading-intervals flex min-w-0 items-center gap-2 border-b border-white/5 px-3 py-2">
            <TimeframeSelector interval={chartInterval} onChange={setChartInterval} />
          </div>
          <div className="nexi-trading-plot-shell">
            <SpotRealtimeTradingChart symbol={normalizedSymbol} interval={chartInterval} marketStatus={sessionClosed ? 'CLOSED' : undefined} expanded={chartExpanded} onExpandedChange={setChartExpanded} />
          </div>
        </div>
        <div className="mt-4 grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="min-w-0 space-y-3">
            <div className="grid min-w-0 grid-cols-2 gap-2 rounded-xl bg-[#0B0711] p-1" role="group" aria-label="Margin direction">
              {(['LONG', 'SHORT'] as const).map((value) => <button key={value} type="button" aria-pressed={marginDirection === value} data-haptic="selection" onClick={() => setMarginDirection(value)} className={`min-h-11 rounded-lg text-xs font-semibold ${marginDirection === value ? value === 'LONG' ? 'bg-emerald-400/15 text-[#22D3A6]' : 'bg-rose-400/15 text-[#FF5C7C]' : 'text-[#8C8299]'}`}>{value}</button>)}
            </div>
            <div className="grid min-w-0 grid-cols-3 gap-2" role="group" aria-label="Margin leverage">
              {marginLeverageOptions.map((value) => <button key={value} type="button" aria-pressed={effectiveMarginLeverage === value} data-haptic="selection" onClick={() => setMarginLeverage(value)} className={`min-h-11 rounded-lg border text-xs font-semibold ${effectiveMarginLeverage === value ? 'border-[#6D41FF] bg-[#6D41FF]/15 text-white' : 'border-violet-300/10 text-[#C3BBD0]'}`}>{value}x</button>)}
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-2 rounded-xl border border-violet-300/10 bg-[#0B0711] px-3 py-2 text-xs min-[430px]:grid-cols-2" aria-label="Margin wallet USDT balance">
              <div><p className="text-[#8C8299]">Margin available</p><MarginWalletAmount state={walletState} balance={marginUsdtBalance} kind="available" /></div>
              <div><p className="text-[#8C8299]">Margin locked</p><MarginWalletAmount state={walletState} balance={marginUsdtBalance} kind="locked" /></div>
            </div>
            <label className="block text-xs text-[#C3BBD0]">Collateral (USDT)
              <input type="number" inputMode="decimal" min="0" step="any" value={marginCollateral} onChange={(event) => setMarginCollateral(event.target.value)} placeholder="Enter positive collateral" className="mt-1 min-h-11 w-full rounded-xl border border-violet-300/15 bg-[#0B0711] px-3 text-right font-mono text-base outline-none focus:border-[#8B5CF6]" />
            </label>
            <dl className="grid min-w-0 grid-cols-2 gap-2 rounded-xl border border-violet-300/10 bg-[#0B0711] p-3 text-xs">
              {marginQuote?.state === 'LIVE' && marginQuote.price != null && <div><dt className="text-[#8C8299]">Last checked mark</dt><dd className="mt-1 break-words font-mono [overflow-wrap:anywhere]">{formatMarketDecimal(marginQuote.price)}</dd></div>}
              {marginQuote?.maintenanceRatio != null && <div><dt className="text-[#8C8299]">Maintenance ratio</dt><dd className="mt-1 font-mono">{marginQuote.maintenanceRatio}</dd></div>}
            </dl>
            {positiveNumber(marginCollateral) !== null && effectiveMarginLeverage > 0 && marginQuote?.state === 'LIVE' && <p className="text-xs text-[#C3BBD0]">Estimated borrowed value: {estimateDecimalProduct(marginCollateral, String(marginDirection === 'LONG' ? effectiveMarginLeverage - 1 : effectiveMarginLeverage)) ?? '—'} USDT. Actual debt is confirmed by the accepted position.</p>}
             {userId && <button type="button" onClick={() => void requestMarginQuote()} disabled={marginSubmitting || marginQuoteRefreshing} className="min-h-11 w-full rounded-lg border border-violet-300/20 px-3 text-xs font-semibold text-[#C3BBD0] disabled:opacity-50"><span aria-live="polite">{marginQuoteRefreshing ? 'Refreshing quote…' : marginQuoteRefreshFailed ? 'Retry Margin quote' : 'Refresh Margin quote'}</span></button>}
             {!marginReady && (!userId || marginUnknownIntentKey || marginSubmitting || (!marginQuoteRefreshing && marginQuote?.state === 'LIVE' && (effectiveMarginLeverage === 0 || positiveNumber(marginCollateral) === null))) && <p role="status" className="text-xs text-[#C3BBD0]">{!userId ? 'Verify your wallet to open a position.' : marginUnknownIntentKey ? 'Recheck the original opening before submitting another.' : marginSubmitting ? 'Your opening request is processing.' : effectiveMarginLeverage === 0 ? 'No eligible leverage is currently available.' : positiveNumber(marginCollateral) === null ? 'Enter positive collateral to continue.' : null}</p>}
             <button type="button" onClick={handleOpenMargin} disabled={!marginReady} className="min-h-11 w-full rounded-xl bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:from-[#21152F] disabled:to-[#21152F] disabled:text-[#766D82]">Open {marginDirection} {effectiveMarginLeverage}x</button>
          </div>
          <MarginPositionsPanel marginPositions={marginPositions} marginPositionsState={marginPositionsState} refreshMarginPositions={refreshMarginPositions} userId={userId} marginSubmitting={marginSubmitting} handleMarkMargin={handleMarkMargin} handleCloseMargin={handleCloseMargin} handleCancelPendingMargin={handleCancelPendingMargin} />
        </div>
        {marginFeedback && <p role="status" className="mt-3 text-xs text-[#C3BBD0]">{marginFeedback}</p>}
        {marginUnknownIntentKey && <div className="mt-3 min-w-0 space-y-2">
          <button type="button" disabled={marginSubmitting} onClick={() => void recheckUnknownMarginOpening(marginUnknownIntentKey)} className="min-h-11 w-full rounded-lg border border-amber-300/30 px-3 text-sm font-semibold text-amber-100 disabled:opacity-50">Recheck margin submission</button>
          {marginBorrowRecovery?.openIdempotencyKey === marginUnknownIntentKey && marginBorrowRecovery.status === 'REPAYABLE' && (
            <div className="min-w-0 rounded-lg border border-amber-300/25 p-3 text-sm">
              <p className="break-words leading-5 text-[#C3BBD0]">The original entry was canceled without a fill. Repay <span className="font-mono font-semibold tabular-nums [overflow-wrap:anywhere]">{marginBorrowRecovery.amount} {marginBorrowRecovery.asset}</span> from your Margin balance. This will not open another position.</p>
              <button type="button" disabled={marginSubmitting} onClick={() => void handleRepayUnmatchedBorrow()} className="mt-3 min-h-11 w-full rounded-lg border border-amber-300/30 px-3 text-sm font-semibold text-amber-100 disabled:opacity-50">Confirm repayment</button>
            </div>
          )}
        </div>}
        {unknownMarginExit && <button type="button" onClick={() => void recheckUnknownMarginExit()} className="mt-3 min-h-11 w-full rounded-lg border border-amber-300/30 px-3 text-sm font-semibold text-amber-100">Recheck original Margin {unknownMarginExit.operation === 'close' ? 'close' : 'cancellation'}</button>}
        <p className="mt-3 text-xs leading-5 text-[#8C8299]">Isolated margin uses only the collateral assigned to each position. Leverage increases both potential gains and losses.</p>
      </section>
  );
}

function SpotMarketArea(props: SpotWorkspaceProps) {
  return (
    <section className="nexi-spot-market" aria-labelledby="spot-market-heading">
      <SpotChartArea {...props} />
      <SpotReferenceArea {...props} />
      <SpotActivityArea {...props} />
    </section>
  );
}

function SpotWorkspace(props: SpotWorkspaceProps) {
  return (
    <div className="nexi-trading-workspace grid min-w-0 gap-3 p-3 sm:gap-4 sm:p-4">
      <SpotMarketArea {...props} />
      <SpotOrderTicket {...props} />
    </div>
  );
}

function SpotOrderReview({
  displayPair, side, orderType, amount, baseSymbol, quoteSymbol, price, stopPrice, total, ready, currentPrice,
  onClose, submitOrder, orderState,
}: {
  displayPair: string; side: 'BUY' | 'SELL'; orderType: OrderType; amount: string; baseSymbol: string; quoteSymbol: string;
  price: string; stopPrice: string; total: string | null; ready: boolean; currentPrice: number | null;
  onClose: () => void; submitOrder: () => void | Promise<void>; orderState: SpotOrderState;
}) {
  return (
    <ModalSurface open onClose={() => onClose()} title="Review Spot order">
        <div className="w-full max-w-md rounded-2xl border border-violet-300/15 bg-[#100A18] p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.1em] text-[#48C0CC]">Review order</p><h2 id="spot-confirm-title" className="mt-1 text-xl font-semibold">Confirm Spot order</h2></div></div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3"><dt className="text-[#8C8299]">Pair</dt><dd className="min-w-0 break-words text-right">{displayPair}</dd></div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3"><dt className="text-[#8C8299]">Side / type</dt><dd className="min-w-0 break-words text-right">{side} · {orderType === 'STOP' ? 'STOP LIMIT' : orderType}</dd></div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3"><dt className="text-[#8C8299]">Amount</dt><dd className="min-w-0 break-words text-right font-mono">{amount} {baseSymbol}</dd></div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3"><dt className="text-[#8C8299]">Price</dt><dd className="min-w-0 break-words text-right font-mono">{orderType === 'MARKET' ? currentPrice === null ? '—' : 'Market reference ' + formatInstrumentReferencePrice(currentPrice, displayPair) + ' ' + quoteSymbol : `${price} ${quoteSymbol}`}</dd></div>
            {orderType === 'STOP' && <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3"><dt className="text-[#8C8299]">Stop price</dt><dd className="min-w-0 break-words text-right font-mono">{stopPrice} {quoteSymbol}</dd></div>}
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3"><dt className="text-[#C3BBD0]">Estimated order value</dt><dd className="min-w-0 [overflow-wrap:anywhere] text-right tabular-nums">{total === null ? 'Unavailable' : formatMarketDecimal(total) + ' ' + quoteSymbol}</dd></div>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3"><dt className="text-[#C3BBD0]">Estimated debit before fees</dt><dd className="min-w-0 [overflow-wrap:anywhere] text-right tabular-nums">{side === 'SELL' ? amount + ' ' + baseSymbol : total === null ? 'Unavailable' : formatMarketDecimal(total) + ' ' + quoteSymbol}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt className="text-[#C3BBD0]">Execution fee</dt><dd>Not confirmed</dd></div>
          </dl>
          <p className="mt-3 text-xs leading-5 text-[#C3BBD0]">Estimates exclude fees. Actual reserve, execution and fee amounts come from order and fill records.{orderType === 'MARKET' ? ' Market execution prices may change.' : ''}</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => onClose()} className="min-h-12 rounded-xl border border-violet-300/15">Back</button>
            <button type="button" onClick={submitOrder} disabled={!ready || orderState === 'SUBMITTING'} className="min-h-12 rounded-xl bg-[#7C3AED] font-semibold disabled:opacity-50">{orderState === 'SUBMITTING' ? 'Submitting…' : 'Confirm'}</button>
          </div>
        </div>
      </ModalSurface>
  );
}

function resolvePriceStatus(marketLoading: boolean, market: { dataState?: string; sessionState?: string } | undefined, currentPrice: number | null, backendConfigured: boolean, marketRequestError: boolean): MarketDataStatus {
  if (marketLoading) return 'LOADING';
  if (market?.sessionState === 'CLOSED') return 'CLOSED';
  if (market?.dataState === 'LIVE' && currentPrice !== null) return 'LIVE';
  if (market?.dataState === 'STALE') return 'STALE';
  if (market?.dataState === 'ERROR' || marketRequestError) return 'ERROR';
  return backendConfigured ? 'UNAVAILABLE' : 'DISABLED';
}

function useSpotOrderState({
  normalizedSymbol,
  currentPrice,
  userId,
  sessionGeneration,
  backendConfigured,
  executionPairReady,
  referenceFreshUntil,
  displayPair,
  onOrderChanged,
}: {
  normalizedSymbol: string;
  currentPrice: number | null;
  userId: string | null;
  sessionGeneration: number;
  backendConfigured: boolean;
  executionPairReady: boolean;
  referenceFreshUntil?: string;
  displayPair: string;
  onOrderChanged: () => void;
}) {
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderType, setOrderType] = useState<OrderType>('LIMIT');
  const [price, setPrice] = useState('');
  const [stopPrice, setStopPrice] = useState('');
  const [amount, setAmount] = useState('');
  const [orderState, setOrderState] = useState<SpotOrderState>('DRAFT');
  const latestConfirmedOrder = useRef<{ id: string; state: SpotOrderState } | null>(null);
  const [confirmedOrderId, setConfirmedOrderId] = useState<string | null>(null);
  const [unknownSpotIntentKey, setUnknownSpotIntentKey] = useState<string | null>(null);
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const orderSubmissionLock = useRef(false);
  const orderRecoveryLock = useRef(false);
  const priceInitializedOrTouched = useRef(false);
  const setPriceFromUser: typeof setPrice = (value) => { priceInitializedOrTouched.current = true; setPrice(value); };
  const pendingSpotIntent = useRef<PendingIntentKey | null>(null);
  const [intentOwner, setIntentOwner] = useState<{ userId: string | null; generation: number } | null>(null);
  const ownerReady = intentOwner?.userId === userId && intentOwner.generation === sessionGeneration;
  const isCurrentSpotSession = () => ownerReady && !!userId
    && sessionPrincipalId() === userId && getSessionGeneration() === sessionGeneration;

  useEffect(() => {
    orderSubmissionLock.current = false;
    orderRecoveryLock.current = false;
    priceInitializedOrTouched.current = false;
    setIntentOwner({ userId, generation: sessionGeneration });
    setPrice('');
    setStopPrice('');
    setAmount('');
    setConfirmationOpen(false);
    const stored = userId ? readPendingEconomicIntent('spot-order', userId) : null;
    pendingSpotIntent.current = stored?.intent ?? null;
    setUnknownSpotIntentKey(stored?.intent.key ?? null);
    latestConfirmedOrder.current = null;
    setConfirmedOrderId(null);
    setOrderState(stored ? 'UNKNOWN' : 'DRAFT');
    setFeedback(stored ? 'A previous Spot order outcome is unresolved. Recheck the original order before submitting another.' : null);
  }, [userId, sessionGeneration]);

  useEffect(() => {
    if (currentPrice !== null && !priceInitializedOrTouched.current) {
      priceInitializedOrTouched.current = true;
      setPrice((current) => current || String(currentPrice));
    }
  }, [currentPrice, userId, sessionGeneration]);

  const applyLatestOrderReadback = useCallback((id: string, status: unknown) => {
    if (!ownerReady || !userId || sessionPrincipalId() !== userId || getSessionGeneration() !== sessionGeneration) return;
    const latest = latestConfirmedOrder.current;
    if (!latest || latest.id !== id || !['OPEN', 'PARTIALLY_FILLED'].includes(latest.state)) return;
    const next = normalizeSpotOrderState(status);
    if (!['OPEN', 'PARTIALLY_FILLED', 'FILLED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(next)
      || next === latest.state || (latest.state === 'PARTIALLY_FILLED' && next === 'OPEN')) return;
    latestConfirmedOrder.current = { id, state: next };
    setOrderState(next);
    setFeedback(next === 'FILLED' ? 'Order filled. Review trade history for execution details.'
      : next === 'PARTIALLY_FILLED' ? 'Order partially filled. Remaining quantity is shown in Open orders.'
      : next === 'CANCELLED' ? 'Unfilled order quantity was cancelled. Review trade and order history.'
      : null);
  }, [ownerReady, userId, sessionGeneration]);

  // Only reconcile the last confirmed order, even when a different history tab
  // is selected. Exact authenticated readback is independent of the order draft.
  const latestOrderQuery = useQuery({
    queryKey: ['wallet', 'spot-latest-order', userId, sessionGeneration, confirmedOrderId],
    enabled: ownerReady && !!userId && !!confirmedOrderId && ['OPEN', 'PARTIALLY_FILLED'].includes(orderState),
    queryFn: async ({ signal }) => {
      const response = await api.get<{ id?: string; status?: unknown } | null>(
        '/spot/orders/' + encodeURIComponent(confirmedOrderId!), { signal, timeout: 15000 },
      );
      if (signal.aborted || getSessionGeneration() !== sessionGeneration || sessionPrincipalId() !== userId
        || response.data?.id !== confirmedOrderId) throw new Error('Spot order readback not confirmed');
      return response.data;
    },
    refetchInterval: 12000,
    refetchIntervalInBackground: false,
    retry: false,
    staleTime: 5000,
  });
  useEffect(() => {
    const order = latestOrderQuery.data;
    if (typeof order?.id === 'string') applyLatestOrderReadback(order.id, order.status);
  }, [latestOrderQuery.data, applyLatestOrderReadback]);

  // The backend requires an approved live quote even for LIMIT/STOP reserves.
  const ready = orderType !== 'STOP' && ownerReady && executionPairReady && !unknownSpotIntentKey && currentPrice !== null && spotOrderReady({
    authenticated: Boolean(userId),
    backendConfigured,
    amount,
    orderType,
    price,
    stopPrice,
  });
  const executionPrice = orderType === 'MARKET' ? currentPrice : positiveNumber(price) === null ? null : price;
  const total = !executionPairReady || executionPrice === null || positiveNumber(amount) === null ? null : estimateDecimalProduct(amount, executionPrice);

  const reviewUnavailableReason = orderType === 'STOP' ? 'Stop-limit orders are currently unavailable.'
    : !backendConfigured ? 'Trading is not available right now.'
    : !executionPairReady ? 'Spot trading pair details are unavailable or disabled.'
    : !userId ? 'Sign in to submit an order.' : null;

  const openReview = () => {
    // Disabled drafts and superseded sessions cannot open a review or erase recovery feedback.
    if (!ready || !isCurrentSpotSession()) return;
    setFeedback(null);
    if (!referenceFreshUntil || !(Date.parse(referenceFreshUntil) > Date.now())) {
      setFeedback('No new order was submitted.');
      return;
    }
    setConfirmationOpen(true);
  };

  const recheckUnknownSpotOrder = async (key: string) => {
    if (!userId || !isCurrentSpotSession() || pendingSpotIntent.current?.key !== key || orderRecoveryLock.current) return;
    orderRecoveryLock.current = true;
    try {
      let response = await api.get<{ id?: string; idempotencyKey?: string; status?: unknown; type?: string } | null>('/spot/orders/by-intent', { params: { idempotencyKey: key } });
      if (!isCurrentSpotSession() || pendingSpotIntent.current?.key !== key) return;
      if (response.data?.idempotencyKey === key && response.data.type === 'MARKET' && ['OPEN', 'PARTIALLY_FILLED'].includes(String(response.data.status))) {
        response = await api.post('/spot/orders/recover', { idempotencyKey: key });
      }
      if (!isCurrentSpotSession() || pendingSpotIntent.current?.key !== key) return;
      if (!response.data || response.data.idempotencyKey !== key || typeof response.data.id !== 'string') {
        setFeedback('Spot order outcome remains unknown. Do not submit another order until account history confirms the result.');
        return;
      }
      if (!clearPendingEconomicIntent('spot-order', userId, key)) {
        setUnknownSpotIntentKey(key);
        setFeedback('Your order is confirmed. Check its status before submitting another order.');
        return;
      }
      pendingSpotIntent.current = null;
      setUnknownSpotIntentKey(null);
      const recoveredState = normalizeSpotOrderState(response.data.status);
      latestConfirmedOrder.current = { id: response.data.id, state: recoveredState };
      setConfirmedOrderId(response.data.id);
      setOrderState(recoveredState);
      setFeedback('The original Spot order was recovered from account records.');
      onOrderChanged();
    } catch {
      if (isCurrentSpotSession() && pendingSpotIntent.current?.key === key) setFeedback('We couldn’t confirm your Spot order. Check Order History before submitting another order.');
    } finally {
      if (isCurrentSpotSession()) orderRecoveryLock.current = false;
    }
  };

  const prepareSpotSubmission = (userId: string) => {
    const intent = { pair: displayPair, side, type: orderType, amount: amount.trim(), price: price.trim(), ...(orderType === 'STOP' ? { stopPrice: stopPrice.trim() } : {}) };
    pendingSpotIntent.current = getIntentKey(pendingSpotIntent.current, JSON.stringify([userId, intent]), 'spot');
    if (!persistPendingEconomicIntent('spot-order', { principal: userId, intent: { key: pendingSpotIntent.current.key, fingerprint: 'redacted' }, context: {} })) {
      const existing = readPendingEconomicIntent('spot-order', userId);
      pendingSpotIntent.current = existing?.intent ?? null;
      setUnknownSpotIntentKey(existing?.intent.key ?? 'unresolved');
      setOrderState('UNKNOWN');
      setFeedback('A previous Spot order may still be processing. No new order was submitted; recheck before trying again.');
      return;
    }
    return { intent, submittedKey: pendingSpotIntent.current.key };
  };

  const acceptSpotSubmission = (data: unknown, userId: string, submittedKey: string) => {
    if (!isCurrentSpotSession()) return;
    const confirmed = data as { id?: unknown; idempotencyKey?: unknown } | null;
    if (typeof confirmed?.id !== 'string' || confirmed.idempotencyKey !== submittedKey) {
      setOrderState('UNKNOWN');
      setUnknownSpotIntentKey(submittedKey);
      setConfirmationOpen(false);
      setFeedback('Spot order response could not be matched to its original intent. Recheck before another order.');
      void recheckUnknownSpotOrder(submittedKey);
      return;
    }
    if (!clearPendingEconomicIntent('spot-order', userId, submittedKey)) {
      setOrderState('UNKNOWN');
      setUnknownSpotIntentKey(submittedKey);
      setFeedback('Your Spot order was accepted. Check its status before submitting another order.');
      return;
    }
    pendingSpotIntent.current = null;
    setUnknownSpotIntentKey(null);
    onOrderChanged();
    const finalOrderState = normalizeSpotOrderState((data as { status?: unknown })?.status);
    latestConfirmedOrder.current = { id: confirmed.id, state: finalOrderState };
    setConfirmedOrderId(confirmed.id);
    setOrderState(finalOrderState);
    setConfirmationOpen(false);
    setAmount('');
    setFeedback(finalOrderState === 'FILLED'
      ? 'Order filled. Review trade history for execution details.'
      : finalOrderState === 'PARTIALLY_FILLED'
        ? 'Order partially filled. Remaining quantity is shown in Open orders.'
        : finalOrderState === 'OPEN'
          ? 'Order accepted and open; execution is not yet confirmed.'
          : finalOrderState === 'CANCELLED'
            ? 'Unfilled order quantity was cancelled. Review trade and order history.'
            : 'Order response received, but the final order state is not confirmed. Refresh history before retrying.');
  };

  const handleSpotSubmissionFailure = (error: unknown, userId: string) => {
    if (!isCurrentSpotSession()) return;
    const status = (error as { response?: { status?: number } } | null)?.response?.status;
    // Conflicts, timeouts and throttling do not prove the financial request was rolled back.
    const rejected = [400, 401, 403, 404, 422].includes(status ?? -1);
    setOrderState(rejected ? 'REJECTED' : 'UNKNOWN');
    if (rejected && pendingSpotIntent.current) {
      if (!clearPendingEconomicIntent('spot-order', userId, pendingSpotIntent.current.key)) {
        setUnknownSpotIntentKey(pendingSpotIntent.current.key);
        setFeedback('Your Spot order was rejected, but its status needs confirmation. Recheck before trying again.');
        return;
      }
      pendingSpotIntent.current = null;
      setUnknownSpotIntentKey(null);
    } else if (!rejected && pendingSpotIntent.current) {
      setUnknownSpotIntentKey(pendingSpotIntent.current.key);
      void recheckUnknownSpotOrder(pendingSpotIntent.current.key);
    }
    if (!rejected) onOrderChanged();
    setConfirmationOpen(false);
    setFeedback(rejected
      ? financialRejectionMessage('spot', error)
      : 'Order outcome is unknown. Check Open orders and Trade history before submitting again.');
  };

  const submitOrder = async () => {
    if (orderSubmissionLock.current || unknownSpotIntentKey || !ready || !userId || !isCurrentSpotSession()) return;
    if (!referenceFreshUntil || !(Date.parse(referenceFreshUntil) > Date.now())) { setFeedback('No new order was submitted.'); setConfirmationOpen(false); return; }
    orderSubmissionLock.current = true;
    latestConfirmedOrder.current = null;
    setConfirmedOrderId(null);
    setOrderState('SUBMITTING');
    setFeedback(null);
    try {
      const prepared = prepareSpotSubmission(userId);
      if (!prepared) return;
      const response = await api.post('/spot/order', { ...prepared.intent, idempotencyKey: prepared.submittedKey });
      acceptSpotSubmission(response.data, userId, prepared.submittedKey);
    } catch (error) {
      handleSpotSubmissionFailure(error, userId);
    } finally {
      if (isCurrentSpotSession()) orderSubmissionLock.current = false;
    }
  };

  const privateView = ownerReady
    ? { price, stopPrice, amount, orderState, feedback, total, unknownSpotIntentKey }
    : { price: '', stopPrice: '', amount: '', orderState: 'DRAFT' as const, feedback: null, total: null, unknownSpotIntentKey: null };

  return {
    side, setSide, orderType, setOrderType, ...privateView, setPrice: setPriceFromUser, setStopPrice, setAmount,
    confirmationOpen: ownerReady && confirmationOpen, setConfirmationOpen,
    reviewReady: ready, ready, reviewUnavailableReason, openReview, recheckUnknownSpotOrder, submitOrder, applyLatestOrderReadback,
  };
}

// Joined fields supplied by the authenticated Margin position list.
type MarginPositionReadback = MarginPositionResponse & {
  accountPair?: string;
  accountQuoteAsset?: string;
};

type MarginPositionReadStatus = 'READY' | 'FAILED' | 'SUPERSEDED';

type MarginQuoteReadResult = { status: 'READY'; quote: MarginQuoteResponse } | { status: 'FAILED' | 'SUPERSEDED' };

function useMarginReadback({
  userId,
  sessionGeneration,
  displayPair,
  normalizedSymbol,
  marginVisible,
  setMarginFeedback,
}: {
  userId: string | null;
  sessionGeneration: number;
  displayPair: string;
  normalizedSymbol: string;
  marginVisible: boolean;
  setMarginFeedback: (message: string | null) => void;
}) {
  const [marginQuote, setMarginQuote] = useState<MarginQuoteResponse | null>(null);
  const [marginQuoteRetryOwner, setMarginQuoteRetryOwner] = useState<{ userId: string; sessionGeneration: number; pair: string } | null>(null);
  const [marginPositions, setMarginPositions] = useState<MarginPositionReadback[]>([]);
  const initialPositionsState = userId ? 'LOADING' : 'DENIED';
  const [marginPositionsState, setMarginPositionsState] = useState<'LOADING' | 'READY' | 'STALE' | 'UNAVAILABLE' | 'DENIED'>(initialPositionsState);
  const [marginSnapshotOwner, setMarginSnapshotOwner] = useState({ userId, sessionGeneration });
  const marginPositionReadRevision = useRef(0);
  const marginQuoteReadRevision = useRef(0);
  const marginPositionOwnerRef = useRef({ userId, sessionGeneration });
  const isCurrentMarginSession = () => Boolean(userId && sessionPrincipalId() === userId
    && getSessionGeneration() === sessionGeneration);
  const isMarginSnapshotOwnerCurrent = marginSnapshotOwner.userId === userId
    && marginSnapshotOwner.sessionGeneration === sessionGeneration;
  const isCurrentMarginSnapshot = () => Boolean(isMarginSnapshotOwnerCurrent && isCurrentMarginSession());
  const currentMarginQuote = isMarginSnapshotOwnerCurrent
    && marginQuote && normalizePair(marginQuote.pair) === normalizedSymbol
    ? marginQuote : null;
  const marginQuoteRefreshFailed = Boolean(marginQuoteRetryOwner && marginQuoteRetryOwner.userId === userId
    && marginQuoteRetryOwner.sessionGeneration === sessionGeneration && marginQuoteRetryOwner.pair === displayPair
    && currentMarginQuote === null);
  const currentMarginPositions = isMarginSnapshotOwnerCurrent ? marginPositions : [];
  const currentMarginPositionsState = isMarginSnapshotOwnerCurrent ? marginPositionsState : initialPositionsState;
  useEffect(() => {
    let cancelled = false;
    const revision = ++marginPositionReadRevision.current;
    const quoteRevision = ++marginQuoteReadRevision.current;
    const hasToken = hasAuthSession();
    const authorizedSession = isCurrentMarginSession() && hasToken;
    const sameOwner = marginPositionOwnerRef.current.userId === userId
      && marginPositionOwnerRef.current.sessionGeneration === sessionGeneration;
    if (!sameOwner) {
      marginPositionOwnerRef.current = { userId, sessionGeneration };
      setMarginSnapshotOwner({ userId, sessionGeneration });
    }
    const hasPreviousPositions = sameOwner && marginPositions.length > 0;
    setMarginQuoteRetryOwner(null);
    setMarginQuote(null);
    if (!sameOwner || !authorizedSession) setMarginPositions([]);
    setMarginPositionsState(authorizedSession
      ? (hasPreviousPositions ? 'STALE' : 'LOADING')
      : 'DENIED');
    if (!authorizedSession || !isMarginSnapshotOwnerCurrent) {
      return () => { cancelled = true; };
    }

    setMarginFeedback(null);
    Promise.allSettled([getMarginQuote(displayPair), listMarginPositions()]).then(([quoteResult, positionsResult]) => {
      if (cancelled || !isCurrentMarginSnapshot()) return;
      if (quoteRevision === marginQuoteReadRevision.current) setMarginQuote(quoteResult.status === 'fulfilled' ? quoteResult.value : null);
      if (revision === marginPositionReadRevision.current) {
        if (positionsResult.status === 'fulfilled') { setMarginPositions(positionsResult.value); setMarginPositionsState('READY'); }
        else if (authorizationFailure(positionsResult.reason)) { setMarginPositions([]); setMarginPositionsState('DENIED'); }
        else setMarginPositionsState(hasPreviousPositions ? 'STALE' : 'UNAVAILABLE');
      }
    });
    return () => { cancelled = true; ++marginPositionReadRevision.current; ++marginQuoteReadRevision.current; };
  }, [displayPair, userId, sessionGeneration, marginSnapshotOwner.userId, marginSnapshotOwner.sessionGeneration]);

  const hasPendingMarginPosition = marginPositions.some(
    (position) => position.status === 'PENDING' || position.status === 'CLOSING',
  );
  useEffect(() => {
    if (!marginVisible || !userId || !hasPendingMarginPosition) return;
    let cancelled = false;
    let reading = false;
    const refresh = async () => {
      if (reading || document.visibilityState !== 'visible' || !isCurrentMarginSnapshot()) return;
      // Don't supersede an explicit readback or intent recovery.
      const revision = marginPositionReadRevision.current;
      reading = true;
      try {
        const positions = await listMarginPositions();
        if (!cancelled && isCurrentMarginSnapshot()
          && revision === marginPositionReadRevision.current)
          { setMarginPositions(positions); setMarginPositionsState('READY'); }
      } catch (error) {
        if (cancelled || !isCurrentMarginSnapshot() || revision !== marginPositionReadRevision.current) return;
        if (authorizationFailure(error)) { setMarginPositions([]); setMarginPositionsState('DENIED'); }
        else setMarginPositionsState(marginPositions.length ? 'STALE' : 'UNAVAILABLE');
      } finally {
        reading = false;
      }
    };
    const timer = window.setInterval(() => void refresh(), 15_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [marginVisible, userId, hasPendingMarginPosition, displayPair, sessionGeneration, marginPositions]);

  const refreshMarginPositions = async (requestUserId: string): Promise<MarginPositionReadStatus> => {
    const revision = ++marginPositionReadRevision.current;
    try {
      const positions = await listMarginPositions();
      if (requestUserId === userId && isCurrentMarginSnapshot() && revision === marginPositionReadRevision.current) {
        ++marginPositionReadRevision.current;
        setMarginPositions(positions);
        setMarginPositionsState('READY');
        return 'READY';
      }
    } catch (error) {
      if (requestUserId === userId && isCurrentMarginSnapshot() && revision === marginPositionReadRevision.current) {
        if (authorizationFailure(error)) { setMarginPositions([]); setMarginPositionsState('DENIED'); }
        else setMarginPositionsState(marginPositions.length ? 'STALE' : 'UNAVAILABLE');
        setMarginFeedback('Margin positions could not be refreshed.');
        return 'FAILED';
      }
    }
    return 'SUPERSEDED';
  };

  const refreshMarginQuote = async (origin: 'MANUAL' | 'OPENING'): Promise<MarginQuoteReadResult> => {
    if (!isCurrentMarginSnapshot()) return { status: 'SUPERSEDED' };
    const revision = ++marginQuoteReadRevision.current;
    setMarginQuoteRetryOwner(null);
    try {
      const quote = await getMarginQuote(displayPair);
      if (!isCurrentMarginSnapshot() || revision !== marginQuoteReadRevision.current) return { status: 'SUPERSEDED' };
      setMarginQuote(quote);
      setMarginQuoteRetryOwner(null);
      return { status: 'READY', quote };
    } catch {
      if (!isCurrentMarginSnapshot() || revision !== marginQuoteReadRevision.current) return { status: 'SUPERSEDED' };
      setMarginQuote(null);
      setMarginQuoteRetryOwner(origin === 'MANUAL' && userId ? { userId, sessionGeneration, pair: displayPair } : null);
      return { status: 'FAILED' };
    }
  };

  return {
    isMarginSnapshotOwnerCurrent, isCurrentMarginSnapshot, refreshMarginQuote, marginQuoteRefreshFailed,
    currentMarginQuote, currentMarginPositions, currentMarginPositionsState,
    beginMarginPositionRead: () => ++marginPositionReadRevision.current,
    claimMarginPositionRead: (revision: number) => {
      if (revision !== marginPositionReadRevision.current) return false;
      ++marginPositionReadRevision.current;
      return true;
    },
    setMarginPositions, setMarginPositionsState,
    refreshMarginPositions,
  };
}

function useMarginTradingState({
  userId,
  sessionGeneration,
  displayPair,
  normalizedSymbol,
  marginVisible,
  publicReferenceReady,
  publicReferenceFreshUntil,
}: {
  userId: string | null;
  sessionGeneration: number;
  displayPair: string;
  normalizedSymbol: string;
  marginVisible: boolean;
  publicReferenceReady: boolean;
  publicReferenceFreshUntil: string | undefined;
}) {
  const [marginDirection, setMarginDirection] = useState<MarginDirection>('LONG');
  const [marginLeverage, setMarginLeverage] = useState<MarginLeverage>(0);
  const [marginCollateral, setMarginCollateral] = useState('');
  const [marginFeedback, setMarginFeedback] = useState<string | null>(null);
  const [marginUnknownIntentKey, setMarginUnknownIntentKey] = useState<string | null>(null);
  const [marginBorrowRecovery, setMarginBorrowRecovery] = useState<MarginBorrowRecovery | null>(null);
  const marginRecoveryReadRevision = useRef(0);
  const queryClient = useQueryClient();
  const [marginSubmitting, setMarginSubmitting] = useState(false);
  const marginSubmissionLock = useRef(false);
  const [marginQuoteRefreshing, setMarginQuoteRefreshing] = useState(false);
  const marginQuoteRefreshLock = useRef(false);
  const {
    isMarginSnapshotOwnerCurrent, isCurrentMarginSnapshot,
    currentMarginQuote, currentMarginPositions, currentMarginPositionsState,
    beginMarginPositionRead, claimMarginPositionRead, setMarginPositions, setMarginPositionsState,
    refreshMarginPositions, refreshMarginQuote, marginQuoteRefreshFailed,
  } = useMarginReadback({ userId, sessionGeneration, displayPair, normalizedSymbol, marginVisible, setMarginFeedback });
  const pendingMarginIntent = useRef<PendingIntentKey | null>(null);
  const [unknownMarginExit, setUnknownMarginExit] = useState<{ positionId: string; operation: 'close' | 'cancel-pending'; key: string } | null>(null);


  useEffect(() => {
    marginSubmissionLock.current = false;
    marginQuoteRefreshLock.current = false;
    setMarginQuoteRefreshing(false);
    ++marginRecoveryReadRevision.current;
    setMarginBorrowRecovery(null);
    setMarginSubmitting(false);
    setMarginCollateral('');
    setMarginFeedback(null);
    const stored = userId ? readPendingEconomicIntent('margin-open', userId) : null;
    pendingMarginIntent.current = stored?.intent ?? null;
    setMarginUnknownIntentKey(stored?.intent.key ?? null);
    if (stored) setMarginFeedback('A previous Margin opening outcome is unresolved. Recheck the original position before another opening.');
    const savedExit = userId ? readPendingEconomicIntent('margin-exit', userId) : null;
    const operation = savedExit?.context.operation;
    setUnknownMarginExit(savedExit && (operation === 'close' || operation === 'cancel-pending') && savedExit.context.positionId
      ? { key: savedExit.intent.key, positionId: savedExit.context.positionId, operation }
      : null);
  }, [userId, sessionGeneration]);

  const marginCollateralValue = positiveNumber(marginCollateral);
  const marginLeverageOptions = useMemo(
    () => Array.from(new Set(currentMarginQuote?.leverageOptions ?? [])),
    [currentMarginQuote],
  );
  const effectiveMarginLeverage = marginLeverageOptions.includes(marginLeverage)
    ? marginLeverage
    : (marginLeverageOptions[0] ?? 0);
  // useFreshMarketData owns the live expiry projection; click paths also check the exact clock.
  const referenceValid = publicReferenceReady && Boolean(publicReferenceFreshUntil);
  const marginReady = Boolean(
    marginVisible && referenceValid && isMarginSnapshotOwnerCurrent && userId && currentMarginQuote?.state === 'LIVE'
    && effectiveMarginLeverage !== 0 && marginCollateralValue !== null && !marginSubmitting && !marginQuoteRefreshing
    && !marginUnknownIntentKey,
  );
  // Re-evaluate the actual committed UI identity after the asynchronous read.
  // A tab, wallet, pair, draft or reference change cannot authorize an old submit.
  const openingContext = useRef<{userId:string|null;sessionGeneration:number;pair:string;visible:boolean;ready:boolean;freshUntil:string|undefined;direction:MarginDirection;leverage:number;collateral:string}|null>(null);
  useLayoutEffect(() => {
    openingContext.current={userId,sessionGeneration,pair:displayPair,visible:marginVisible,ready:publicReferenceReady,
      freshUntil:publicReferenceFreshUntil,direction:marginDirection,leverage:effectiveMarginLeverage,collateral:marginCollateral.trim()};
    return () => { openingContext.current=null; };
  },[userId,sessionGeneration,displayPair,marginVisible,publicReferenceReady,publicReferenceFreshUntil,marginDirection,effectiveMarginLeverage,marginCollateral]);

  const requestMarginQuote = async () => {
    if (!userId || !marginVisible || !isCurrentMarginSnapshot() || marginSubmissionLock.current || marginQuoteRefreshLock.current) return;
    marginQuoteRefreshLock.current = true;
    setMarginQuoteRefreshing(true);
    try {
      await refreshMarginQuote('MANUAL');
    } finally {
      if (isCurrentMarginSnapshot()) {
        marginQuoteRefreshLock.current = false;
        setMarginQuoteRefreshing(false);
      }
    }
  };

  const confirmResolvedMarginOpening = (key: string, message: string) => {
    if (!userId || !isCurrentMarginSnapshot() || pendingMarginIntent.current?.key !== key) return;
    setMarginBorrowRecovery(null);
    if (!clearPendingEconomicIntent('margin-open', userId, key)) {
      setMarginUnknownIntentKey(key);
      setMarginFeedback('The original Margin outcome is confirmed. Recheck it before another opening.');
      return;
    }
    pendingMarginIntent.current = null;
    setMarginUnknownIntentKey(null);
    setMarginCollateral('');
    setMarginFeedback(message);
    void invalidateWalletAuthority(queryClient, userId).catch(() => {
      if (isCurrentMarginSnapshot()) setMarginFeedback(message + ' Refresh your wallet to check the latest balance.');
    });
  };

  const applyMarginRecoveryOutcome = (key: string, positionFound: boolean, recovery: Awaited<ReturnType<typeof getUnmatchedMarginBorrowRecovery>> | null) => {
    if (positionFound && recovery && recovery.status !== 'UNCONFIRMED') {
      setMarginFeedback('The original Margin records are inconsistent. Do not submit another opening; contact Support.');
    } else if (positionFound) {
      confirmResolvedMarginOpening(key, 'The submitted Margin position was found in your account records.');
    } else if (recovery?.status === 'REPAID') {
      confirmResolvedMarginOpening(key, 'Repayment of the original Margin borrow is confirmed.');
    } else if (recovery?.status === 'REPAYABLE') {
      setMarginBorrowRecovery(recovery);
      setMarginFeedback('Review the confirmed repayment amount before continuing.');
    } else {
      setMarginFeedback('The original Margin outcome remains unconfirmed. Recheck before another opening, or contact Support.');
    }
  };

  const recheckUnknownMarginOpening = async (key: string) => {
    if (!userId || !isCurrentMarginSnapshot() || pendingMarginIntent.current?.key !== key) return;
    const recoveryRevision = ++marginRecoveryReadRevision.current;
    const positionRevision = beginMarginPositionRead();
    setMarginBorrowRecovery(null);
    const [positionResult, recoveryResult] = await Promise.allSettled([
      listMarginPositions(), getUnmatchedMarginBorrowRecovery(key),
    ]);
    if (!isCurrentMarginSnapshot() || pendingMarginIntent.current?.key !== key
      || recoveryRevision !== marginRecoveryReadRevision.current) return;
    const positions = positionResult.status === 'fulfilled' && Array.isArray(positionResult.value) ? positionResult.value : null;
    if (positions && claimMarginPositionRead(positionRevision)) {
      setMarginPositions(positions);
      setMarginPositionsState('READY');
    }
    applyMarginRecoveryOutcome(key, Boolean(positions?.some((position) => position?.openIdempotencyKey === key)),
      recoveryResult.status === 'fulfilled' ? recoveryResult.value : null);
  };

  const handleRepayUnmatchedBorrow = async () => {
    const recovery = marginBorrowRecovery;
    if (!userId || !isCurrentMarginSnapshot() || marginSubmissionLock.current
      || recovery?.status !== 'REPAYABLE' || recovery.openIdempotencyKey !== pendingMarginIntent.current?.key
      || recovery.openIdempotencyKey !== marginUnknownIntentKey) return;
    const key = recovery.openIdempotencyKey;
    marginSubmissionLock.current = true;
    ++marginRecoveryReadRevision.current;
    setMarginSubmitting(true);
    setMarginBorrowRecovery(null);
    setMarginFeedback(null);
    try {
      // Only an explicit confirmation may submit the existing guarded command.
      // A lost response is not failure or success: recover the durable original intent.
      try { await repayUnmatchedMarginBorrow(key); } catch { /* reconcile below */ }
      if (isCurrentMarginSnapshot()) await recheckUnknownMarginOpening(key);
    } finally {
      if (isCurrentMarginSnapshot()) {
        marginSubmissionLock.current = false;
        setMarginSubmitting(false);
      }
    }
  };

  const handleOpenMargin = async () => {
    if (marginSubmissionLock.current || marginQuoteRefreshLock.current || marginUnknownIntentKey) return;
    if (!marginReady || !publicReferenceFreshUntil || !(Date.parse(publicReferenceFreshUntil) > Date.now()) ||
        marginCollateralValue === null || !userId || !isCurrentMarginSnapshot()) {
      setMarginFeedback(!userId ? 'Verify the wallet before opening an isolated-margin position.' : marginCollateralValue === null ? 'Enter positive collateral to continue.' : null);
      return;
    }
    marginSubmissionLock.current = true;
    setMarginSubmitting(true);
    setMarginFeedback(null);
    try {
      const intent = { userId, pair: displayPair, direction: marginDirection, leverage: effectiveMarginLeverage, collateral: marginCollateral.trim() };
      // Margin has its own quote authority and currently no public expiry field.
      // A fresh read is required before persisting any new economic intent.
      const quoteRead = await refreshMarginQuote('OPENING');
      const latestQuote = quoteRead.status === 'READY' ? quoteRead.quote : null;
      const owner = openingContext.current;
      if (!owner || owner.userId !== userId || owner.sessionGeneration !== sessionGeneration ||
          owner.pair !== intent.pair || !owner.visible || owner.direction !== intent.direction ||
          owner.leverage !== intent.leverage || owner.collateral !== intent.collateral || !isCurrentMarginSnapshot()) {
        if (owner?.userId === userId && owner.sessionGeneration === sessionGeneration)
          setMarginFeedback('Margin details changed during quote review. No position was submitted.');
        return;
      }
      if (!latestQuote || !owner.ready || !owner.freshUntil || !(Date.parse(owner.freshUntil) > Date.now())) {
        setMarginFeedback('No position was submitted.');
        return;
      }
      if (!latestQuote.leverageOptions.includes(intent.leverage) || latestQuote.maintenanceRatio !== currentMarginQuote?.maintenanceRatio) {
        setMarginFeedback('Margin terms changed. Review the current leverage and maintenance ratio before opening.');
        return;
      }
      pendingMarginIntent.current = getIntentKey(pendingMarginIntent.current, JSON.stringify(intent), 'margin');
      if (!persistPendingEconomicIntent('margin-open', { principal: userId, intent: { key: pendingMarginIntent.current.key, fingerprint: 'redacted' }, context: {} })) {
        const previous = readPendingEconomicIntent('margin-open', userId);
        pendingMarginIntent.current = previous?.intent ?? null;
        setMarginUnknownIntentKey(previous?.intent.key ?? 'unresolved');
        setMarginFeedback('A previous Margin opening may still be processing. No new position was opened; recheck before trying again.');
        return;
      }
      const submittedMarginKey = pendingMarginIntent.current.key;
      const opening = await openMarginPosition({
        pair: displayPair,
        direction: marginDirection,
        leverage: effectiveMarginLeverage,
        collateral: marginCollateral.trim(),
        idempotencyKey: pendingMarginIntent.current.key,
      });
      if (!isCurrentMarginSnapshot()) return;
      if (typeof opening?.id !== 'string' || opening.openIdempotencyKey !== submittedMarginKey) {
        setMarginUnknownIntentKey(submittedMarginKey);
        setMarginFeedback('Margin opening response did not confirm the original intent. Recheck the position before another opening.');
        void recheckUnknownMarginOpening(submittedMarginKey);
        return;
      }
      if (!clearPendingEconomicIntent('margin-open', userId, submittedMarginKey)) {
        setMarginUnknownIntentKey(submittedMarginKey);
        setMarginFeedback('Your Margin position was opened. Check its status before opening another position.');
        return;
      }
      pendingMarginIntent.current = null;
      setMarginUnknownIntentKey(null);
      setMarginCollateral('');
      setMarginFeedback(`${marginDirection} ${effectiveMarginLeverage}x position submitted.`);
      await Promise.all([refreshMarginPositions(userId), invalidateWalletAuthority(queryClient, userId)]).catch(() => {
        if (isCurrentMarginSnapshot()) setMarginFeedback('Margin opening was recorded. Refresh positions and Wallet to confirm the latest state.');
      });
    } catch (error) {
      if (!isCurrentMarginSnapshot()) return;
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      if ([400, 401, 403, 404, 422].includes(status ?? -1)) {
        if (pendingMarginIntent.current && !clearPendingEconomicIntent('margin-open', userId, pendingMarginIntent.current.key)) {
          setMarginUnknownIntentKey(pendingMarginIntent.current.key);
          setMarginFeedback('Your Margin request was rejected, but its status needs confirmation. Recheck before trying again.');
          return;
        }
        pendingMarginIntent.current = null;
        setMarginUnknownIntentKey(null);
        setMarginFeedback(financialRejectionMessage('margin', error));
      } else if (pendingMarginIntent.current) {
        const key = pendingMarginIntent.current.key;
        setMarginUnknownIntentKey(key);
        setMarginFeedback('Margin opening outcome is unknown. Recheck account positions; do not submit another opening.');
        void recheckUnknownMarginOpening(key);
      } else {
        setMarginFeedback('Margin opening could not be prepared. No position was submitted.');
      }
    } finally {
      if (isCurrentMarginSnapshot()) {
        marginSubmissionLock.current = false;
        setMarginSubmitting(false);
      }
    }
  };

  const recheckUnknownMarginExit = async () => {
    const pending = unknownMarginExit;
    if (!pending || !userId || !isCurrentMarginSnapshot()) return;
    try {
      const result = await getMarginExitIntent(pending.positionId, pending.key, pending.operation);
      if (!isCurrentMarginSnapshot()) return;
      if (!result.confirmed || result.positionId !== pending.positionId) {
        setMarginFeedback('The original Margin exit remains unconfirmed. Do not submit another exit request.');
        return;
      }
      if (!clearPendingEconomicIntent('margin-exit', userId, pending.key)) {
        setMarginFeedback('Your Margin exit is confirmed. Check its status before submitting another exit.');
        return;
      }
      setUnknownMarginExit(null);
      setMarginFeedback(result.state === 'CLOSING'
        ? 'Original close order confirmed. Settlement remains pending.'
        : result.state === 'CLOSED' || result.state === 'LIQUIDATED'
          ? 'Original Margin exit confirmed in account records.'
          : 'Original exit accepted. Refresh positions for current status.');
      await refreshMarginPositions(userId);
    } catch {
      if (isCurrentMarginSnapshot()) {
        setMarginFeedback('We couldn’t confirm your Margin exit. Check Positions before trying again.');
      }
    }
  };

  const requestMarginExit = async (positionId: string, operation: 'close' | 'cancel-pending') => {
    if (marginSubmissionLock.current || unknownMarginExit || !userId || !isCurrentMarginSnapshot()) return;
    // A single unresolved exit per principal prevents a new close/cancel with a different intent.
    const intent = getIntentKey(null, `${userId}:${positionId}:${operation}`, `margin:${operation}`);
    if (!persistPendingEconomicIntent('margin-exit', {
      principal: userId, intent: { key: intent.key, fingerprint: 'redacted' },
      context: { positionId, operation },
    })) {
      const previous = readPendingEconomicIntent('margin-exit', userId);
      const previousOperation = previous?.context.operation;
      if (previous && (previousOperation === 'close' || previousOperation === 'cancel-pending') && previous.context.positionId) {
        setUnknownMarginExit({ key: previous.intent.key, positionId: previous.context.positionId, operation: previousOperation });
      }
      setMarginFeedback('A previous Margin exit may still be processing. No new exit was submitted; recheck before trying again.');
      return;
    }
    setUnknownMarginExit({ positionId, operation, key: intent.key });
    marginSubmissionLock.current = true;
    setMarginSubmitting(true);
    setMarginFeedback(null);
    try {
      const result = operation === 'close'
        ? await closeMarginPosition(positionId, intent.key)
        : await cancelPendingMarginPosition(positionId, intent.key);
      if (!isCurrentMarginSnapshot()) return;
      if (result.positionId !== positionId ||
          !(['CLOSING', 'CLOSED', 'LIQUIDATED'].includes(result.state)) ||
          (operation === 'cancel-pending' && result.state !== 'CLOSED')) {
        setMarginFeedback('We couldn’t confirm your Margin exit. Check Positions before proceeding.');
        return;
      }
      if (!clearPendingEconomicIntent('margin-exit', userId, intent.key)) {
        setMarginFeedback('Your Margin exit is confirmed. Check its status before submitting another exit.');
        return;
      }
      setUnknownMarginExit(null);
      setMarginFeedback(result.state === 'CLOSING'
        ? 'Close order is recorded. The position remains CLOSING until settlement.'
        : 'Original Margin exit confirmed.');
      await refreshMarginPositions(userId);
    } catch {
      if (isCurrentMarginSnapshot()) {
        setMarginFeedback('Margin exit outcome is unknown. Recheck the original intent; do not submit a new request.');
      }
    } finally {
      if (isCurrentMarginSnapshot()) {
        marginSubmissionLock.current = false;
        setMarginSubmitting(false);
      }
    }
  };

  const handleCloseMargin = (positionId: string) => requestMarginExit(positionId, 'close');
  const handleCancelPendingMargin = (positionId: string) => requestMarginExit(positionId, 'cancel-pending');

  const handleMarkMargin = async (positionId: string) => {
    if (marginSubmissionLock.current || !userId || !isCurrentMarginSnapshot()) return;
    marginSubmissionLock.current = true;
    setMarginSubmitting(true);
    setMarginFeedback(null);
    try {
      await markMarginPosition(positionId);
      if (!isCurrentMarginSnapshot()) return;
      setMarginFeedback(null);
      await refreshMarginPositions(userId);
    } catch {
      if (!isCurrentMarginSnapshot()) return;
      // A lost response is not proof that the mark was not applied. Read back without retrying the command.
      setMarginFeedback('Check the position before trying again.');
      const readback = await refreshMarginPositions(userId);
      if (isCurrentMarginSnapshot() && readback === 'FAILED') {
        setMarginFeedback('Position update is unconfirmed. Recheck before trying again.');
      }
    } finally {
      if (isCurrentMarginSnapshot()) {
        marginSubmissionLock.current = false;
        setMarginSubmitting(false);
      }
    }
  };

  return {
    marginDirection, setMarginDirection, marginLeverageOptions, effectiveMarginLeverage, setMarginLeverage,
    marginCollateral: isMarginSnapshotOwnerCurrent ? marginCollateral : '',
    setMarginCollateral, marginQuote: referenceValid ? currentMarginQuote : null, marginReady, requestMarginQuote, marginQuoteRefreshing, marginQuoteRefreshFailed,
    marginPositions: currentMarginPositions, marginPositionsState: currentMarginPositionsState,
    refreshMarginPositions, marginSubmitting,
    handleOpenMargin, handleMarkMargin, handleCloseMargin, handleCancelPendingMargin,
    marginFeedback: isMarginSnapshotOwnerCurrent ? marginFeedback : null,
    marginUnknownIntentKey: isMarginSnapshotOwnerCurrent ? marginUnknownIntentKey : null,
    recheckUnknownMarginOpening,
    marginBorrowRecovery: isMarginSnapshotOwnerCurrent ? marginBorrowRecovery : null,
    handleRepayUnmatchedBorrow,
    unknownMarginExit: isMarginSnapshotOwnerCurrent ? unknownMarginExit : null,
    recheckUnknownMarginExit,
  };
}

function SpotHeader({
  displayPair,
  onSelectSymbol,
  referencePriceFormat,
  currentPrice,
  marketChange,
  priceStatus,
  chartExpanded, onExpandChart,
}: {
  displayPair: string;
  onSelectSymbol: (symbol: string) => void;
  referencePriceFormat?: ReferencePriceFormat;
  currentPrice: number | null;
  marketChange: number | null;
  priceStatus: MarketDataStatus;
  chartExpanded: boolean; onExpandChart: () => void;
}) {
  const change = marketChangeDisplay(marketChange);
  const changeClass = change.tone === 'neutral' ? 'text-[var(--nexi-text-secondary)]' : change.tone === 'positive' ? 'text-[var(--nexi-positive)]' : 'text-[var(--nexi-negative)]';
  return (
    <>
    <header className="nexi-station-header sticky top-0 z-20 min-w-0 border-b px-3 py-1 sm:px-4">
      <div className="nexi-market-heading nexi-spot-market-heading nexi-narrow-trading-heading flex min-h-12 min-w-0 flex-wrap items-center justify-between gap-2 sm:gap-3">
        <SafeBackButton fallback="/dashboard" label="Back to Quotes Hub" />
        <div className="nexi-trading-header-identity min-w-0 flex-[1_1_7.5rem]"><SymbolSelector compact currentSymbol={displayPair} onSelect={onSelectSymbol} /></div>
        <button type="button" aria-label={chartExpanded ? "Compact chart" : "Expand chart"} title={chartExpanded ? "Compact chart" : "Expand chart"} aria-expanded={chartExpanded} onClick={onExpandChart} className="nexi-spot-expand inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">{chartExpanded ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}<span className="hidden sm:inline">{chartExpanded ? "Compact chart" : "Expand chart"}</span></button>
        {currentPrice !== null && <div className="nexi-spot-market-price ml-auto min-w-0 max-w-full text-right" aria-label="Current market price">
          <p className="break-words [overflow-wrap:anywhere] font-mono text-sm font-semibold tabular-nums text-[#F5F7FB]">{formatMarketDecimal(String(currentPrice), false, referencePriceFormat?.precision ?? 0)}</p>
          {marketChange !== null && <p className={`mt-0.5 font-mono text-xs tabular-nums ${changeClass}`}>{change.text} 24h</p>}
        </div>}
        {priceStatus === 'CLOSED' && <span className="nexi-spot-closed ml-auto min-w-0 text-xs text-[var(--nexi-text-secondary)]">Market closed</span>}
      </div>
    </header>

    </>
  );
}

function SpotProductTabs({
  activeSurface,
  setActiveSurface,
}: {
  activeSurface: SpotSurface;
  setActiveSurface: React.Dispatch<React.SetStateAction<SpotSurface>>;
}) {
  return (
    <div className="nexi-trading-products mx-3 mt-3 grid grid-cols-2 rounded-xl border border-violet-300/10 bg-[#0B0711] p-1 sm:mx-4" role="group" aria-label="Spot product">
      {(['SPOT', 'MARGIN'] as const).map((value) => (
        <button key={value} type="button" aria-pressed={activeSurface === value} data-haptic="selection" onClick={() => setActiveSurface(value)} className={`nexi-interactive min-h-11 rounded-lg text-xs font-semibold sm:min-h-11 sm:text-sm ${activeSurface === value ? 'border border-violet-300/70 bg-[var(--nexi-cal-active)] text-white' : 'border border-transparent text-[#C3BBD0] hover:text-white'}`}>
          {value === 'SPOT' ? 'Spot' : 'Margin'}
        </button>
      ))}
    </div>
  );
}

function useSpotChartPresentation() {
  const [activeSurface, setActiveSurface] = useState<SpotSurface>('SPOT');
  const [mobileMarketPanel, setMobileMarketPanel] = useState<MobileMarketPanel>('CHART');
  const [chartInterval, setChartInterval] = useState<ChartInterval>('1m');
  const [chartExpanded, setChartExpanded] = useState(false);
  const headerExpanded = chartExpanded && (activeSurface === 'MARGIN' || mobileMarketPanel === 'CHART');
  const onExpandChart = () => {
    if (activeSurface === 'SPOT') setMobileMarketPanel('CHART');
    setChartExpanded(!headerExpanded);
  };
  return { activeSurface, setActiveSurface, mobileMarketPanel, setMobileMarketPanel,
    chartInterval, setChartInterval, chartExpanded, setChartExpanded, headerExpanded, onExpandChart };
}

function SpotPageBody({
  normalizedSymbol,
  baseSymbol,
  displayPair,
  backendConfigured,
  onSelectSymbol,
}: {
  normalizedSymbol: string;
  baseSymbol: string;
  displayPair: string;
  backendConfigured: boolean;
  onSelectSymbol: (symbol: string) => void;
}) {

  const { marketPairs, metal, shares, forex, loading: marketLoading, error: marketRequestError } = useFreshMarketData();
  const market = [...marketPairs, metal, shares, forex].flat().find((row) => normalizePair(row.symbol) === normalizedSymbol);
  const currentPrice = market?.dataState === 'LIVE' && market.sessionState === 'OPEN' &&
    market.source !== 'fallback' && !market.authorityRevoked && market.sequence !== undefined &&
    market.price !== null && Number.isFinite(market.price) && market.price > 0 ? market.price : null;
  const executionPairs = useQuery(spotExecutionPairsQueryOptions(backendConfigured));
  const executionPair = executionPairs.isSuccess && !executionPairs.isStale ? executionPairs.data.find((row) => row.symbol === normalizedSymbol) : undefined;
  const executionPairReady = executionPair?.spotAvailable === true;
  const executionBase = executionPair?.baseAsset ?? '—';
  const executionQuote = executionPair?.quoteAsset ?? '—';
  const marketChange = currentPrice !== null ? market?.change ?? null : null;

  const [userId, setUserId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const walletOverviewQuery = useQuery(walletOverviewQueryOptions(userId));
  const walletOverview = useMemo<WalletOverviewRead>(() => {
    if (!userId) return { state: 'UNAUTHENTICATED', scopes: {} };
    if (walletOverviewQuery.isError) return { state: 'ERROR', scopes: {} };
    if (walletOverviewQuery.data === undefined) return { state: 'LOADING', scopes: {} };
    const read = readWalletOverview(walletOverviewQuery.data);
    if (read.state === 'ERROR' || (!walletOverviewQuery.isFetching && !walletOverviewQuery.isStale)) return read;
    return { ...read, state: 'STALE' };
  }, [userId, walletOverviewQuery.data, walletOverviewQuery.isError, walletOverviewQuery.isFetching, walletOverviewQuery.isStale]);
  const { bids, asks, trades: marketTrades, tradeStatus, bookStatus, referencePriceFormat } = useSpotMarketFeed({
    backendConfigured,
    displayPair,
    normalizedSymbol,
    referenceFeedSupported: market?.category === 'Crypto',
  });
  const [historyTab, setHistoryTab] = useState<HistoryTab>('OPEN');
  const [historyRevision, setHistoryRevision] = useState(0);
  const [orderSessionGeneration, setOrderSessionGeneration] = useState(getSessionGeneration);
  const { rows: historyRows, status: historyStatus } = useSpotHistory(userId, historyTab, historyRevision, orderSessionGeneration);
  const { activeSurface, setActiveSurface, mobileMarketPanel, setMobileMarketPanel,
    chartInterval, setChartInterval, chartExpanded, setChartExpanded, headerExpanded, onExpandChart } = useSpotChartPresentation();
  const {
    side, setSide, orderType, setOrderType, price, setPrice,
    stopPrice, setStopPrice, amount, setAmount, orderState,
    confirmationOpen, setConfirmationOpen, feedback, total, reviewReady, ready, reviewUnavailableReason, openReview,
    unknownSpotIntentKey, recheckUnknownSpotOrder, submitOrder, applyLatestOrderReadback,
  } = useSpotOrderState({ normalizedSymbol, currentPrice, userId, sessionGeneration: orderSessionGeneration, backendConfigured, executionPairReady, referenceFreshUntil: market?.freshUntil, displayPair, onOrderChanged: () => {
    if (sessionPrincipalId() !== userId || getSessionGeneration() !== orderSessionGeneration) return;
    setHistoryRevision((value) => value + 1);
    void invalidateWalletAuthority(queryClient, userId);
  } });
  const {
    marginDirection, setMarginDirection, marginLeverageOptions, effectiveMarginLeverage, setMarginLeverage,
    marginCollateral, setMarginCollateral, marginQuote, marginReady, requestMarginQuote, marginQuoteRefreshing, marginQuoteRefreshFailed, marginPositions, marginPositionsState, refreshMarginPositions, marginSubmitting,
    handleOpenMargin, handleMarkMargin, handleCloseMargin, handleCancelPendingMargin, marginFeedback,
    marginUnknownIntentKey, recheckUnknownMarginOpening, marginBorrowRecovery, handleRepayUnmatchedBorrow, unknownMarginExit, recheckUnknownMarginExit,
  } = useMarginTradingState({ userId, sessionGeneration: orderSessionGeneration, displayPair, normalizedSymbol, marginVisible: activeSurface === 'MARGIN', publicReferenceReady: currentPrice !== null, publicReferenceFreshUntil: market?.freshUntil });

  useEffect(() => {
    const sync = () => {
      setUserId(sessionPrincipalId());
      setOrderSessionGeneration(getSessionGeneration());
    };
    sync();
    window.addEventListener('nexi:wallet-session', sync);
    const refreshHistory = () => setHistoryRevision((value) => value + 1);
    window.addEventListener('nexi:wallet-authority-changed', refreshHistory);
    return () => {
      window.removeEventListener('nexi:wallet-session', sync);
      window.removeEventListener('nexi:wallet-authority-changed', refreshHistory);
    };
  }, []);

  const priceStatus = resolvePriceStatus(marketLoading, market, currentPrice, backendConfigured, marketRequestError);
  const spotBalances = walletOverview.scopes.SPOT ?? {};
  const marginUsdtBalance = walletOverview.scopes.MARGIN?.USDT;
  const spotSpendAsset = executionPair ? (side === 'BUY' ? executionPair.quoteAsset : executionPair.baseAsset) : null;
  const spotAvailableBalance = spotSpendAsset ? walletBalancePresentation(walletOverview.state, spotBalances[spotSpendAsset], spotSpendAsset) : { label: 'Trading pair details unavailable', exact: null };
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelFeedback, setCancelFeedback] = useState<string | null>(null);
  const [unknownSpotCancelOrderId, setUnknownSpotCancelOrderId] = useState<string | null>(null);
  const cancelInFlight = useRef(false);
  const [cancelReview, setCancelReview] = useState<{
    id: string; principal: string; generation: number; pair: string;
  } | null>(null);

  const getCancelableRow = (id: string) => historyTab === 'OPEN' && historyStatus === 'LIVE'
    ? historyRows.find((row) => row.id === id && String(row.reserveScope ?? 'MAIN').toUpperCase() !== 'MARGIN'
      && ['OPEN', 'PARTIALLY_FILLED'].includes(String(row.status ?? row.state ?? '').toUpperCase()))
    : undefined;

  const openCancelReview = (id: string) => {
    if (!userId || sessionPrincipalId() !== userId || orderSessionGeneration !== getSessionGeneration()
      || cancelInFlight.current || unknownSpotCancelOrderId || confirmationOpen) return;
    const row = getCancelableRow(id);
    if (!row) return;
    setCancelReview({ id, principal: userId, generation: orderSessionGeneration, pair: String(row.pair ?? 'Pair unavailable') });
  };

  useEffect(() => {
    const saved = userId ? readPendingEconomicIntent('spot-cancel', userId) : null;
    setUnknownSpotCancelOrderId(saved?.context.orderId ?? null);
    setCancelReview(null);
    setCancelFeedback(null);
    setCancellingOrderId(null);
  }, [userId, orderSessionGeneration]);

  const recheckSpotCancel = async () => {
    if (!unknownSpotCancelOrderId || !userId || sessionPrincipalId() !== userId) return;
    const orderId = unknownSpotCancelOrderId;
    const generation = orderSessionGeneration;
    if (generation !== getSessionGeneration()) return;
    try {
      const response = await api.get<{ id?: string; status?: string } | null>(
        `/spot/orders/${encodeURIComponent(orderId)}`,
      );
      if (sessionPrincipalId() !== userId || generation !== getSessionGeneration()
        || readPendingEconomicIntent('spot-cancel', userId)?.context.orderId !== orderId) return;
      const order = response.data;
      if (order?.id !== orderId || !['CANCELED', 'FILLED', 'REJECTED'].includes(String(order.status))) {
        setCancelFeedback('Original cancellation remains unconfirmed. Review the order without submitting another cancellation.');
        return;
      }
      applyLatestOrderReadback(orderId, order.status);
      if (!clearPendingEconomicIntent('spot-cancel', userId, orderId)) {
        setCancelFeedback('The order status is confirmed. Check it before submitting another cancellation.');
        return;
      }
      setUnknownSpotCancelOrderId(null);
      setCancelFeedback(order.status === 'CANCELED'
        ? 'Your order cancellation is confirmed.'
        : 'Order reached a terminal state before cancellation could be confirmed.');
      setHistoryRevision((value) => value + 1);
      void invalidateWalletAuthority(queryClient, userId);
    } catch {
      if (sessionPrincipalId() === userId && generation === getSessionGeneration()) setCancelFeedback('We couldn’t confirm your cancellation. Check Order History before trying again.');
    }
  };

  const handleCancelSpotOrder = async () => {
    const review = cancelReview;
    if (!review || !userId || sessionPrincipalId() !== userId || review.principal !== userId
      || review.generation !== getSessionGeneration() || cancelInFlight.current || unknownSpotCancelOrderId) return;
    const orderId = review.id;
    const row = getCancelableRow(orderId);
    setCancelReview(null);
    if (!row || String(row.pair ?? 'Pair unavailable') !== review.pair) {
      setCancelFeedback('The order changed. Refresh Open Orders before requesting cancellation.');
      return;
    }
    const stillCurrent = () => sessionPrincipalId() === userId && getSessionGeneration() === review.generation;
    if (!persistPendingEconomicIntent('spot-cancel', {
      principal: userId, intent: { key: orderId, fingerprint: 'order' }, context: { orderId },
    })) {
      setUnknownSpotCancelOrderId(readPendingEconomicIntent('spot-cancel', userId)?.context.orderId ?? null);
      setCancelFeedback('A previous cancellation may still be processing. No new cancellation was submitted; recheck before trying again.');
      return;
    }
    cancelInFlight.current = true;
    setUnknownSpotCancelOrderId(orderId);
    setCancellingOrderId(orderId);
    setCancelFeedback(null);
    try {
      const response = await api.post<{ id?: string; status?: string }>('/spot/cancel', { orderId }, { timeout: 15_000 });
      if (!stillCurrent()) return;
      if (response.data?.id !== orderId || response.data.status !== 'CANCELED') {
        setCancelFeedback('Cancellation response is not definitive. Recheck the original order before further action.');
        return;
      }
      applyLatestOrderReadback(orderId, response.data.status);
      if (!clearPendingEconomicIntent('spot-cancel', userId, orderId)) {
        setCancelFeedback('The order status is confirmed. Check it before submitting another cancellation.');
        return;
      }
      setUnknownSpotCancelOrderId(null);
      setCancelFeedback('Order cancellation confirmed.');
      void invalidateWalletAuthority(queryClient, userId);
    } catch {
      if (stillCurrent()) {
        setCancelFeedback('Cancellation outcome is unknown. Recheck the persisted order before submitting another request.');
      }
    } finally {
      cancelInFlight.current = false;
      if (stillCurrent()) {
        setCancellingOrderId(null);
        setHistoryRevision((value) => value + 1);
      }
    }
  };

  return (
    <>
      <SpotHeader
        referencePriceFormat={referencePriceFormat}
        displayPair={displayPair}
        chartExpanded={headerExpanded}
        onExpandChart={onExpandChart}
        onSelectSymbol={onSelectSymbol}
        currentPrice={currentPrice}
        marketChange={marketChange}
        priceStatus={priceStatus}
      />
      <SpotProductTabs activeSurface={activeSurface} setActiveSurface={setActiveSurface} />

      {activeSurface === 'MARGIN' && <MarginWorkspace
        displayPair={displayPair} normalizedSymbol={normalizedSymbol} chartInterval={chartInterval} setChartInterval={setChartInterval} chartExpanded={chartExpanded} setChartExpanded={setChartExpanded}
        sessionClosed={market?.sessionState === 'CLOSED'} marginDirection={marginDirection} setMarginDirection={setMarginDirection}
        marginLeverageOptions={marginLeverageOptions} effectiveMarginLeverage={effectiveMarginLeverage} setMarginLeverage={setMarginLeverage}
        marginCollateral={marginCollateral} setMarginCollateral={setMarginCollateral} marginQuote={marginQuote}
        requestMarginQuote={requestMarginQuote} marginQuoteRefreshing={marginQuoteRefreshing} marginQuoteRefreshFailed={marginQuoteRefreshFailed}
        handleOpenMargin={handleOpenMargin} marginReady={marginReady} marginPositions={marginPositions} marginPositionsState={marginPositionsState} refreshMarginPositions={refreshMarginPositions} userId={userId}
        marginSubmitting={marginSubmitting} handleMarkMargin={handleMarkMargin} handleCloseMargin={handleCloseMargin} handleCancelPendingMargin={handleCancelPendingMargin}
        marginFeedback={marginFeedback} marginUnknownIntentKey={marginUnknownIntentKey}
        recheckUnknownMarginOpening={recheckUnknownMarginOpening} marginBorrowRecovery={marginBorrowRecovery} handleRepayUnmatchedBorrow={handleRepayUnmatchedBorrow} unknownMarginExit={unknownMarginExit} recheckUnknownMarginExit={recheckUnknownMarginExit} walletState={walletOverview.state} marginUsdtBalance={marginUsdtBalance}
      />}

      {activeSurface === 'SPOT' && <SpotWorkspace
        referencePriceFormat={referencePriceFormat}
        marketHigh={market?.dataState === 'LIVE' ? market.high ?? null : null}
        marketLow={market?.dataState === 'LIVE' ? market.low ?? null : null}
        marketVolume={market?.dataState === 'LIVE' ? market.vol ?? null : null}
        marketVolumeDecimal={market?.dataState === 'LIVE' ? market.volumeDecimal : undefined}
        availableBalance={spotAvailableBalance.label}
        exactAvailableBalance={spotAvailableBalance.exact}
        displayPair={displayPair} normalizedSymbol={normalizedSymbol} chartInterval={chartInterval} setChartInterval={setChartInterval} chartExpanded={chartExpanded} setChartExpanded={setChartExpanded}
        sessionClosed={market?.sessionState === 'CLOSED'} mobileMarketPanel={mobileMarketPanel} setMobileMarketPanel={setMobileMarketPanel}
        bids={bids} asks={asks} bookStatus={bookStatus} setPrice={setPrice} marketTrades={marketTrades} tradeStatus={tradeStatus}
        historyTab={historyTab} setHistoryTab={setHistoryTab} historyRows={historyRows} historyStatus={historyStatus}
        onCancelOrder={openCancelReview} cancellingOrderId={cancellingOrderId} cancelFeedback={cancelFeedback}
        unknownSpotCancelOrderId={unknownSpotCancelOrderId} recheckSpotCancel={recheckSpotCancel}
        side={side} setSide={setSide} orderType={orderType} setOrderType={setOrderType} price={price} stopPrice={stopPrice}
        setStopPrice={setStopPrice} amount={amount} setAmount={setAmount} baseSymbol={executionBase} quoteSymbol={executionQuote}
        total={total} orderState={orderState}
        feedback={unknownSpotIntentKey ? feedback : reviewUnavailableReason ?? feedback} reviewReady={reviewReady} openReview={openReview}
        unknownSpotIntentKey={unknownSpotIntentKey} recheckUnknownSpotOrder={recheckUnknownSpotOrder}
      />}

      {activeSurface === 'SPOT' && cancelReview && cancelReview.principal === userId
        && cancelReview.generation === getSessionGeneration() && !confirmationOpen && (
        <ModalSurface open title="Confirm Spot cancellation" onClose={() => setCancelReview(null)}>
          <div className="w-full max-w-md rounded-2xl border border-violet-300/15 bg-[#100A18] p-5 shadow-2xl">
            <h2 className="text-xl font-semibold">Cancel remaining order?</h2>
            <p className="mt-3 break-words text-sm text-[#C3BBD0]">
              Cancel the unfilled portion of this {cancelReview.pair} order. Completed fills will not change.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setCancelReview(null)} className="min-h-12 rounded-xl border border-violet-300/15">Keep order</button>
              <button type="button" onClick={() => void handleCancelSpotOrder()} className="min-h-12 rounded-xl border border-amber-300/40 text-amber-100">Confirm cancellation</button>
            </div>
          </div>
        </ModalSurface>
      )}

      {confirmationOpen && <SpotOrderReview
        displayPair={displayPair} side={side} orderType={orderType} amount={amount} baseSymbol={executionBase} quoteSymbol={executionQuote} price={price}
        stopPrice={stopPrice} total={total} ready={ready} currentPrice={currentPrice} onClose={() => setConfirmationOpen(false)}
        submitOrder={submitOrder} orderState={orderState}
      />}
    </>
  );
}


export default function SpotPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { activePair, setActivePair } = useActivePair();
  const querySymbol = searchParams.get('symbol');
  const symbol = querySymbol || activePair;
  const normalizedSymbol = normalizePair(symbol);
  const selectedAsset = findAsset(symbol);
  const displayPair = selectedAsset?.pair ?? (normalizedSymbol.endsWith('USDT') ? `${normalizedSymbol.slice(0, -4)}/USDT` : symbol);
  const pairParts = displayPair.split('/');
  const baseSymbol = (pairParts.length > 1 ? pairParts[0] : selectedAsset?.baseAsset ?? (normalizedSymbol.endsWith('USDT') ? normalizedSymbol.slice(0, -4) : normalizedSymbol)).trim().toUpperCase();
  const backendConfigured = Boolean(apiBaseUrl);

  useEffect(() => {
    if (querySymbol) setActivePair(querySymbol);
  }, [querySymbol, setActivePair]);

  const handleSelectSymbol = (next: string) => {
    setActivePair(next);
    router.push(`/dashboard/spot?symbol=${next}`);
  };

  return (
    <SpotPageBody
      key={normalizedSymbol}
      normalizedSymbol={normalizedSymbol}
      baseSymbol={baseSymbol}
      displayPair={displayPair}
      backendConfigured={backendConfigured}
      onSelectSymbol={handleSelectSymbol}
    />
  );
}
