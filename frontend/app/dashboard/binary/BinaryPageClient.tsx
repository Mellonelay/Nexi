'use client';

import { displaySpendableAmount } from '../wallet/components/wallet-display-amount';
import { authorizationFailure } from '../../lib/query-error-state';
import type { BinaryControllerGetConfigResponse } from '../../../../shared/contracts/generated';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Clock3, Maximize2, Minimize2 } from 'lucide-react';
import { io } from 'socket.io-client';
import { bindPublicSocketSessionRecovery } from '../../lib/socket-session-recovery';
import { useRouter, useSearchParams } from 'next/navigation';
import ModalSurface from '../../components/ModalSurface';
import OptionsLiveStatusTradingCard from './components/OptionsLiveStatusTradingCard';
import PositionReference from './components/PositionReference';
import AssetIcon from '../../components/AssetIcon';
import LocalDateTime from "../../components/LocalDateTime";
import { createPositionRevisionClock, acceptedPayoutRateForPosition, canEstimatePositionGrossReturn, mergeBinaryPositionEvent, normalizeAcceptedTerms, positionAwaitingSettlement, positionReferencePrice, preserveAcceptedTermsOnOmission, readPositionSettlementEvidence } from './options-live-status';
import SafeBackButton from '../../components/SafeBackButton';
import api, { apiBaseUrl, recoverPublicSession } from '../../lib/api';
import dynamic from 'next/dynamic';
import TradingChartLoading from '../../components/TradingChartLoading';
import SymbolSelector from '../../components/SymbolSelector';
import { marketChangeDisplay } from '../../lib/market-change-display';
import { formatMarketDecimal } from '../../lib/format-market-decimal';
import TimeframeSelector from '../../components/TimeframeSelector';
import { useFreshMarketData } from '../../hooks/useMarketData';
import { useActivePair } from '../../state/ActivePairProvider';
import { getAccessToken, getSessionGeneration } from '../../lib/auth-session';
import { sessionPrincipalId } from '../../lib/wallet-auth';
import { walletOverviewQueryOptions } from '../../lib/wallet-queries';
import { binaryPositionQueryKeys, binaryPositionQueryOptions, updateBinaryPositionSnapshot, type BinaryPositionSnapshot } from '../../lib/binary-position-queries';
import { binaryPotentialReturn, binaryPayoutPercent, normalizeBinaryPayoutRate, normalizeBinaryPositiveDecimal } from '../../lib/binary-payout';
import { normalizePair } from '../../state/active-instrument';
import { findAsset } from '../../lib/asset-registry';
import { finiteMarketNumber } from '../../lib/market-data';
import { getIntentKey, type PendingIntentKey } from '../../lib/intent-key';
import { clearPendingEconomicIntent, persistPendingEconomicIntent, readPendingEconomicIntent } from '../../lib/pending-economic-intent';
import {
  binaryOrderReady,
  decimalAmountWithinBalance,
  decimalLessThanOrEqual,
  BinaryPositionState,
  normalizeBinaryPositionState,
} from '../../lib/trading-states';

const RealtimeTradingChart = dynamic(() => import('../../components/RealtimeTradingChart'), {
  ssr: false,
  loading: TradingChartLoading,
});

type Direction = 'LONG' | 'SHORT';
type BinaryTab = 'TRADE' | 'ACTIVE' | 'HISTORY';
const BINARY_TABS: readonly BinaryTab[] = ['TRADE', 'ACTIVE', 'HISTORY'];

// Called only at a user-triggered review/submission boundary, not during render.
function optionsQuoteDeadlineCurrent(freshUntil?: string): boolean {
  return !!freshUntil && Date.parse(freshUntil) > Date.now();
}

type BinaryConfiguration = {
  pair: string;
  version: number;
  durationSeconds: number;
  payoutRate: number | string;
  minStake: number | string;
  maxStake: number | string;
  enabled: boolean;
};

type ReviewedBinaryTerms = {
  pair: string;
  direction: Direction;
  stake: string;
  durationSeconds: number;
  payoutRate: string;
  potentialReturn: string;
  configurationVersion: number;
  referencePrice: number;
};

type BinaryPosition = {
  id: string;
  symbol: string;
  direction: Direction | 'UNKNOWN';
  amount: string | null;
  entryPrice: string | null;
  closePrice: string | null;
  duration: number | null;
  payout: string | null;
  realizedProfit: string | null;
  openedAt: string | null;
  expiresAt: string | null;
  status: BinaryPositionState;
  referenceId: string | null;
  configurationVersion: number | null;
  acceptedTerms: ReturnType<typeof normalizeAcceptedTerms>;
  acceptedTermsState: 'AVAILABLE' | 'UNAVAILABLE' | 'OMITTED';
  side: 'CALL' | 'PUT' | 'UNKNOWN';
  settlementEvidence: ReturnType<typeof readPositionSettlementEvidence>;
};

const toPositive = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
};

const financialDecimal = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(text) ? text : null;
};

// Options durations are stored as seconds and shown as seconds everywhere.
const formatDuration = (seconds: number) => `${seconds}s`;

const formatStakeLimit = (value: string | null) => {
  const parts = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(value ?? '');
  if (!parts) return null;
  const digits = parts[1] + (parts[2] ?? '');
  const point = parts[1].length + Number(parts[3] ?? 0);
  if (!Number.isSafeInteger(point) || Math.abs(point) > 100) return value;
  const wholeValue = point <= 0 ? '0' : digits.slice(0, point).padEnd(point, '0');
  const fractionValue = point < 0 ? '0'.repeat(-point) + digits : digits.slice(point);
  const whole = (wholeValue.replace(/^0+(?=\d)/, '') || '0').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = fractionValue.replace(/0+$/, '');
  return fraction ? whole + '.' + fraction : whole;
};

const formatStakeDisplayLimit = (value: string | null) => {
  const exact = formatStakeLimit(value);
  if (exact === null) return null;
  const match = /^([\d,]+)(?:\.(\d+))?$/.exec(exact);
  if (!match || !match[2] || match[2].length <= 6) return exact;
  if (match[1].replaceAll(',', '') === '0' && /^0{6}/.test(match[2]) && /[1-9]/.test(match[2].slice(6))) return '<0.000001';
  return `${match[1]}.${match[2].slice(0, 6)}…`;
};
const formatStakeRange = (minimum: string | null, maximum: string | null) => {
  const lower = formatStakeDisplayLimit(minimum);
  const upper = formatStakeDisplayLimit(maximum);
  return lower !== null && upper !== null ? `${lower}–${upper} USDT` : null;
};

const normalizePosition = (value: unknown): BinaryPosition | null => {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const id = typeof row.id === 'string' ? row.id : '';
  if (!id) return null;
  // The persisted CALL/PUT side is authoritative; a display-only direction cannot override it.
  const rawSide = String(row.side ?? row.direction ?? '').toUpperCase();
  const configurationVersion = Number(row.configurationVersion);
  return {
    id,
    symbol: String(row.symbol ?? row.pair ?? '—'),
    direction: ['SHORT', 'PUT', 'DOWN'].includes(rawSide) ? 'SHORT' : ['LONG', 'CALL', 'UP'].includes(rawSide) ? 'LONG' : 'UNKNOWN',
    side: ['SHORT', 'PUT', 'DOWN'].includes(rawSide) ? 'PUT' : ['LONG', 'CALL', 'UP'].includes(rawSide) ? 'CALL' : 'UNKNOWN',
    settlementEvidence: readPositionSettlementEvidence(row),
    amount: financialDecimal(row.amount ?? row.stake),
    entryPrice: financialDecimal(row.entryPrice),
    closePrice: financialDecimal(row.closePrice ?? row.resultPrice ?? row.expiryPrice),
    duration: toPositive(row.duration ?? row.durationSeconds ?? row.timeframe),
    payout: financialDecimal(row.payout ?? row.payoutAmount ?? row.targetPayout),
    realizedProfit: financialDecimal(row.realizedProfit ?? row.profit),
    openedAt: typeof row.openedAt === 'string' ? row.openedAt : typeof row.createdAt === 'string' ? row.createdAt : null,
    expiresAt: typeof row.expiresAt === 'string' ? row.expiresAt : null,
    status: normalizeBinaryPositionState(row.state ?? row.status),
    referenceId: typeof row.referenceId === 'string' ? row.referenceId : id,
    configurationVersion: Number.isSafeInteger(configurationVersion) && configurationVersion > 0 ? configurationVersion : null,
    acceptedTerms: normalizeAcceptedTerms(row.acceptedTerms),
    acceptedTermsState: Object.prototype.hasOwnProperty.call(row, 'acceptedTerms')
      ? normalizeAcceptedTerms(row.acceptedTerms) ? 'AVAILABLE' : 'UNAVAILABLE'
      : 'OMITTED',
  };
};

// An HTTP snapshot may have started before the newest socket event reached us.
// Preserve observed terminal history that a delayed snapshot has not caught up with.
function reconcileTerminalPositions(snapshot: BinaryPosition[], previous: BinaryPosition[], knownTerminalIds: Set<string>, socketVersions: Map<string, number>, startedAtVersion: number) {
  const rows = new Map(snapshot.map((position) => [position.id, position]));
  for (const position of previous) {
    if (knownTerminalIds.has(position.id) && FINAL_BINARY_STATES.has(position.status)
      && (!rows.has(position.id) || (socketVersions.get(position.id) ?? 0) > startedAtVersion)) {
      // A newer socket result wins over a REST request started before that event.
      rows.set(position.id, position);
    }
  }
  return [...rows.values()];
}

function reconcileActivePositions(snapshot: BinaryPosition[], previous: BinaryPosition[], knownTerminalIds: Set<string>, socketVersions: Map<string, number>, startedAtVersion: number) {
  const rows = new Map(snapshot.filter((position) => !knownTerminalIds.has(position.id)).map((position) => [position.id, position]));
  for (const position of previous) {
    if (!knownTerminalIds.has(position.id) && (socketVersions.get(position.id) ?? 0) > startedAtVersion) {
      rows.set(position.id, position);
    }
  }
  return [...rows.values()];
}

type OptionWalletBalance =
  | { state: 'UNAUTHENTICATED' | 'LOADING' | 'UNSUPPORTED' | 'MISSING_ACCOUNT' | 'ERROR' }
  | { state: 'ZERO' | 'POSITIVE'; available: string };

function optionWalletBalanceLabel(balance: OptionWalletBalance): string {
  if (balance.state === 'UNAUTHENTICATED') return 'Sign in to trade';
  if (balance.state === 'LOADING') return 'Loading…';
  if (balance.state === 'UNSUPPORTED') return 'Unavailable for this account';
  if (balance.state === 'MISSING_ACCOUNT') return 'Options account not opened';
  if (balance.state === 'ERROR') return '—';
  if (balance.state === 'ZERO' || balance.state === 'POSITIVE') {
    return displaySpendableAmount(balance.available, 'USDT') + ' USDT';
  }
  return 'Balance unavailable';
}

function walletErrorStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object' || !('response' in error)) return undefined;
  const status = (error as { response?: { status?: unknown } }).response?.status;
  return typeof status === 'number' ? status : undefined;
}

function readOptionWalletBalance(payload: unknown): OptionWalletBalance {
  if (!payload || typeof payload !== 'object') return { state: 'ERROR' };
  const overview = payload as { currencies?: unknown; assets?: unknown };
  const currencies = Array.isArray(overview.currencies) ? overview.currencies : [];
  if (!currencies.some((currency) => String(currency).trim().toUpperCase() === 'USDT')) return { state: 'UNSUPPORTED' };
  const assets = Array.isArray(overview.assets) ? overview.assets : [];
  const usdt = assets.find((asset) => asset && typeof asset === 'object' && String((asset as { asset?: unknown }).asset).trim().toUpperCase() === 'USDT') as { scopes?: unknown } | undefined;
  if (!usdt?.scopes || typeof usdt.scopes !== 'object') return { state: 'MISSING_ACCOUNT' };
  const options = (usdt.scopes as Record<string, unknown>).BINARY;
  if (!options || typeof options !== 'object') return { state: 'MISSING_ACCOUNT' };
  const account = options as { accountExists?: unknown; state?: unknown; available?: unknown };
  if (account.accountExists !== true) return { state: 'MISSING_ACCOUNT' };
  if (String(account.state).toUpperCase() !== 'ACTIVE') return { state: 'UNSUPPORTED' };
  if (typeof account.available !== 'string' || !/^[0-9]+([.][0-9]+)?$/.test(account.available)) return { state: 'ERROR' };
  return /^0+([.]0+)?$/.test(account.available)
    ? { state: 'ZERO', available: account.available }
    : { state: 'POSITIVE', available: account.available };
}

const FINAL_BINARY_STATES = new Set<BinaryPositionState>(['WIN', 'LOSS', 'ERROR']);
const INTERRUPTIBLE_BINARY_STATES = new Set<BinaryPositionState>(['OPEN', 'SETTLING', 'SETTLEMENT_DELAYED']);

const binaryStateLabel = (state: BinaryPositionState) => {
  if (state === 'ERROR') return 'Result unavailable';
  if (state === 'UNKNOWN') return 'Status unconfirmed';
  return state
    .split('_')
    .map((word) => `${word.slice(0, 1)}${word.slice(1).toLowerCase()}`)
    .join(' ');
};

// Expiry ends the countdown, not the authoritative financial settlement.
// Preserve the persisted state until an authoritative WIN/LOSS outcome arrives.
const binaryPositionLabel = (position: BinaryPosition, now: number) => {
  const expiry = position.expiresAt ? Date.parse(position.expiresAt) : Number.NaN;
  if (position.status === 'OPEN' && Number.isFinite(expiry) && expiry <= now) return 'Settling';
  return binaryStateLabel(position.status);
};

export default function BinaryPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { activePair, setActivePair } = useActivePair();
  const initialSymbol = searchParams.get('symbol') || activePair;
  const [pair, setPair] = useState(initialSymbol);
  const normalizedPair = normalizePair(pair);
  const displayPair = findAsset(pair)?.pair ?? (normalizedPair.endsWith('USDT')
    ? `${normalizedPair.slice(0, -4)}/USDT`
    : pair);
  const submissionConfigured = Boolean(apiBaseUrl);

  const [interval, setInterval] = useState('1m');
  const [chartExpanded, setChartExpanded] = useState(false);
  const [duration, setDuration] = useState(() => {
    const requested = Number(searchParams.get('duration'));
    return Number.isSafeInteger(requested) && requested > 0 ? requested : 60;
  });
  const [amount, setAmount] = useState('');
  const [direction, setDirection] = useState<Direction>('LONG');
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const previousUserId = useRef<string | null | undefined>(undefined);
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const previousGeneration = useRef(-1);
  const [tab, setTab] = useState<BinaryTab>('TRADE');
  const selectedTabRef = useRef<BinaryTab>('TRADE');
  const optionTabRefs = useRef<Record<BinaryTab, HTMLButtonElement | null>>({ TRADE: null, ACTIVE: null, HISTORY: null });
  const optionPanelRefs = useRef<Record<BinaryTab, HTMLDivElement | null>>({ TRADE: null, ACTIVE: null, HISTORY: null });
  const selectTab = useCallback((next: BinaryTab) => {
    const current = selectedTabRef.current;
    if (next !== current && typeof document !== 'undefined'
      && optionPanelRefs.current[current]?.contains(document.activeElement)) {
      optionTabRefs.current[next]?.focus();
    }
    selectedTabRef.current = next;
    setTab(next);
  }, []);
  const [state, setState] = useState<BinaryPositionState>('DRAFT');
  const [confirmationOpen, setConfirmationOpen] = useState(false);
  const [fundingOpen, setFundingOpen] = useState(false);
  const [activePositions, setActivePositions] = useState<BinaryPosition[]>([]);
  const [history, setHistory] = useState<BinaryPosition[]>([]);
  const [selectedResult, setSelectedResult] = useState<BinaryPosition | null>(null);
  const [selectedChartTradeId, setSelectedChartTradeId] = useState<string | null>(null);
  const [selectedLiveStatusPositionId, setSelectedLiveStatusPositionId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [unknownBinaryIntentKey, setUnknownBinaryIntentKey] = useState<string | null>(null);
  const walletOverviewQuery = useQuery(walletOverviewQueryOptions(
    userId,
    sessionChecked && Boolean(userId) && Boolean(apiBaseUrl),
  ));
  const optionWalletBalance: OptionWalletBalance = !sessionChecked || sessionGeneration !== getSessionGeneration()
    ? { state: 'LOADING' }
    : !userId
      ? { state: 'UNAUTHENTICATED' }
      : !apiBaseUrl
        ? { state: 'UNSUPPORTED' }
        : walletOverviewQuery.isError && walletErrorStatus(walletOverviewQuery.error) === 401
          ? { state: 'UNAUTHENTICATED' }
          : walletOverviewQuery.isError
            ? { state: 'ERROR' }
            : walletOverviewQuery.isPending || walletOverviewQuery.isStale
              ? { state: 'LOADING' }
              : walletOverviewQuery.data !== undefined
                ? readOptionWalletBalance(walletOverviewQuery.data)
                : { state: 'LOADING' };
  const [now, setNow] = useState(Date.now);
  const binaryConfigurationQuery = useQuery({
    queryKey: ['public', 'binary', 'configuration', userId ?? 'anonymous', sessionGeneration],
    queryFn: async ({ signal }) => {
      if (sessionGeneration !== getSessionGeneration()) throw new Error('Session changed before configuration read');
      const response = await api.get<BinaryControllerGetConfigResponse>('/binary/config', { signal });
      const configurations = Array.isArray(response.data?.configurations)
        ? response.data.configurations.map((row): BinaryConfiguration => ({ ...row, enabled: row.enabled === true || row.enabled === 1 }))
        : [];
      const durations = Array.isArray(response.data?.durations)
        ? response.data.durations.map(Number).filter((value: number) => Number.isInteger(value) && value > 0)
        : [];
      return { configurations, durations };
    },
    enabled: Boolean(apiBaseUrl),
    staleTime: 30_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const binaryConfigurationAvailable = !binaryConfigurationQuery.isError
    && !binaryConfigurationQuery.isPending
    && !binaryConfigurationQuery.isStale;
  const binaryConfigurations = binaryConfigurationAvailable ? binaryConfigurationQuery.data?.configurations ?? [] : [];
  const binaryDurations = binaryConfigurationAvailable ? binaryConfigurationQuery.data?.durations ?? [] : [];
  const refreshBinaryConfiguration = useCallback(() => {
    void binaryConfigurationQuery.refetch();
  }, [binaryConfigurationQuery.refetch]);
  const [reviewedTerms, setReviewedTerms] = useState<ReviewedBinaryTerms | null>(null);
  const submissionLock = useRef(false);
  const pendingBinaryIntent = useRef<PendingIntentKey | null>(null);
  const [renderTrackedPositionId, setRenderTrackedPositionId] = useState<string | null>(null);
  const trackedPositionIdRef = useRef<string | null>(null);
  const setTrackedPositionId = (id: string | null) => {
    trackedPositionIdRef.current = id;
    setRenderTrackedPositionId(id);
    if (id) setSelectedLiveStatusPositionId(id);
  };
  const terminalPositionIds = useRef<Set<string>>(new Set());
  const positionSnapshotRequest = useRef(0);
  const [positionSocketRevision] = useState(createPositionRevisionClock);
  const latestPositionEventRevision = useRef<Map<string, number>>(new Map());
  const acceptedTermsReadbackAttempts = useRef<Set<string>>(new Set());
  const queryClient = useQueryClient();
  const positionQueriesEnabled = sessionChecked && Boolean(userId && apiBaseUrl);
  const awaitingTerminal = (id: string | null) =>
    Boolean(id && !history.some((position) => position.id === id && FINAL_BINARY_STATES.has(position.status)));
  const recoverPositionsInForeground = activePositions.length > 0
    || awaitingTerminal(renderTrackedPositionId)
    || Boolean(selectedResult && !FINAL_BINARY_STATES.has(selectedResult.status) && awaitingTerminal(selectedResult.id));
  const currentPositionsQuery = useQuery(binaryPositionQueryOptions(
    userId,
    'current',
    positionQueriesEnabled,
    positionSocketRevision.read,
    recoverPositionsInForeground,
  ));
  const historyPositionsQuery = useQuery(binaryPositionQueryOptions(
    userId,
    'history',
    positionQueriesEnabled,
    positionSocketRevision.read,
    recoverPositionsInForeground,
  ));
  const positionsDenied = sessionGeneration !== getSessionGeneration() || Boolean(authorizationFailure(currentPositionsQuery.error) || authorizationFailure(historyPositionsQuery.error));
  // The valid empty current response is authoritative even if History cannot load.
  // This only changes copy; the authorization gate for private records stays closed.
  const currentPositionsVerifiedEmpty = positionQueriesEnabled
    && sessionGeneration === getSessionGeneration() && sessionPrincipalId() === userId
    && currentPositionsQuery.isSuccess && currentPositionsQuery.data.rows.length === 0
    && activePositions.length === 0;
  useEffect(() => {
    if (!userId || sessionGeneration !== getSessionGeneration()) return;
    const rows = [...(currentPositionsQuery.data?.rows ?? []), ...(historyPositionsQuery.data?.rows ?? [])];
    let collection: 'current' | 'history' | null = null;
    for (const value of rows) {
      if (!value || typeof value !== 'object') continue;
      const row = value as Record<string, unknown>;
      if (Object.prototype.hasOwnProperty.call(row, 'acceptedTerms')) continue;
      const pair = String(row.pair ?? row.symbol ?? '');
      const duration = Number(row.durationSeconds ?? row.duration);
      const version = Number(row.configurationVersion);
      const id = String(row.id ?? '');
      if (!id || !pair || !Number.isSafeInteger(duration) || !Number.isSafeInteger(version)) continue;
      const key = JSON.stringify([sessionGeneration, userId, id, pair, duration, version]);
      if (acceptedTermsReadbackAttempts.current.has(key)) continue;
      acceptedTermsReadbackAttempts.current.add(key);
      collection = ['WIN', 'LOSS', 'ERROR'].includes(String(row.state)) ? 'history' : 'current';
      break;
    }
    if (collection === 'history') void historyPositionsQuery.refetch();
    else if (collection === 'current') void currentPositionsQuery.refetch();
  }, [userId, sessionGeneration, currentPositionsQuery.data, historyPositionsQuery.data]);
  const chartPairRef = useRef(normalizedPair);
  const { marketPairs, metal, shares, forex } = useFreshMarketData();

  useEffect(() => {
    setPair(initialSymbol);
    setActivePair(initialSymbol);
  }, [initialSymbol, setActivePair]);

  useEffect(() => {
    chartPairRef.current = normalizedPair;
    const requestedStake = searchParams.get('stake');
    setAmount(searchParams.get('symbol') && normalizePair(searchParams.get('symbol')!) === normalizedPair && requestedStake && /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(requestedStake) && Number(requestedStake) > 0 ? requestedStake : '');
    const requestedDuration = Number(searchParams.get('duration'));
    if (Number.isSafeInteger(requestedDuration) && requestedDuration > 0) setDuration(requestedDuration);
    setDirection(searchParams.get('side') === 'SHORT' ? 'SHORT' : 'LONG');
    selectTab('TRADE');
    setState('DRAFT');
    setConfirmationOpen(false);
    setReviewedTerms(null);
    setFundingOpen(false);
    // Position collections are principal-scoped, not route-scoped. Keep the loaded
    // history when pair or funding-return query parameters change.
    setSelectedResult(null);
    setSelectedChartTradeId(null);
    setSelectedLiveStatusPositionId(null);
    setFeedback(null);
  }, [normalizedPair, searchParams, selectTab]);

  useEffect(() => {
    const sync = () => {
      const next = sessionPrincipalId();
      const generation = getSessionGeneration();
      if (previousUserId.current !== next || previousGeneration.current !== generation) {
        previousGeneration.current = generation;
        setSessionGeneration(generation);
        const previousPrincipal = previousUserId.current;
        if (previousPrincipal) {
          void queryClient.cancelQueries({ queryKey: ['binary', 'positions', previousPrincipal] });
          queryClient.removeQueries({ queryKey: ['binary', 'positions', previousPrincipal] });
        }
        submissionLock.current = false;
        positionSnapshotRequest.current += 1;
        positionSocketRevision.reset();
        latestPositionEventRevision.current.clear();
        acceptedTermsReadbackAttempts.current.clear();
        terminalPositionIds.current.clear();
        setActivePositions([]);
        setHistory([]);
        setSelectedResult(null);
        setSelectedChartTradeId(null);
        setSelectedLiveStatusPositionId(null);
        setConfirmationOpen(false);
        setReviewedTerms(null);
        setFundingOpen(false);
        setState('DRAFT');
        const stored = next ? readPendingEconomicIntent('binary-position', next) : null;
        pendingBinaryIntent.current = stored?.intent ?? null;
        setTrackedPositionId(null);
        setUnknownBinaryIntentKey(stored?.intent.key ?? null);
        previousUserId.current = next;
      }
      setUserId(next);
    };
    let disposed = false;
    sync();
    void recoverPublicSession().finally(() => {
      if (disposed) return;
      sync();
      setSessionChecked(true);
    });
    window.addEventListener('nexi:wallet-session', sync);
    return () => {
      disposed = true;
      window.removeEventListener('nexi:wallet-session', sync);
    };
  }, [queryClient]);

  useEffect(() => {
    if (!userId || !apiBaseUrl) return;
    const token = getAccessToken();
    if (!token || sessionGeneration !== getSessionGeneration()) return;
    let disposed = false;
    const socket = io(apiBaseUrl, {
      auth: (callback) => callback({ token: getAccessToken() }),
      transports: ['websocket'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelayMax: 8_000,
    });
    const unbindSocketSession = bindPublicSocketSessionRecovery(socket, userId);
    const handleConfigurationChanged = () => {
      if (sessionGeneration !== getSessionGeneration() || sessionPrincipalId() !== userId) return;
      refreshBinaryConfiguration();
    };
    socket.on('binary.configuration.changed', handleConfigurationChanged);
    const handleReconnect = (refreshQueries = true) => {
      if (refreshQueries) {
          refreshBinaryConfiguration();
      }
      const snapshotRequest = ++positionSnapshotRequest.current;
      const startedAtEventRevision = positionSocketRevision.read();
      // Resnapshot even on first socket connect: REST may have completed
      // before the authenticated socket joined the user's event room.
      Promise.allSettled([
        currentPositionsQuery.refetch().then((result) => ({ data: authorizationFailure(result.error) ? undefined : result.data?.rows })),
        historyPositionsQuery.refetch().then((result) => ({ data: authorizationFailure(result.error) ? undefined : result.data?.rows })),
      ]).then(([currentResult, historyResult]) => {
        if (disposed || sessionGeneration !== getSessionGeneration() || sessionPrincipalId() !== userId || snapshotRequest !== positionSnapshotRequest.current) return;
        if (historyResult.status === 'fulfilled' && Array.isArray(historyResult.value.data)) {
          const settled = historyResult.value.data.map(normalizePosition).filter((item): item is BinaryPosition => Boolean(item));
          settled.filter((item) => FINAL_BINARY_STATES.has(item.status)).forEach((item) => terminalPositionIds.current.add(item.id));
          setHistory((previous) => reconcileTerminalPositions(settled, previous, terminalPositionIds.current, latestPositionEventRevision.current, startedAtEventRevision));
        }
        if (currentResult.status === 'fulfilled' && Array.isArray(currentResult.value.data)) {
          const snapshot = currentResult.value.data.map(normalizePosition).filter((item): item is BinaryPosition => Boolean(item));
          setActivePositions((previous) => reconcileActivePositions(snapshot, previous, terminalPositionIds.current, latestPositionEventRevision.current, startedAtEventRevision));
        }
        // A socket reconnection may miss the original acceptance event.
        // Reconcile the persisted intent against both authoritative read models.
        const key = pendingBinaryIntent.current?.key;
        if (key) {
          const rows = [currentResult, historyResult].flatMap((result) =>
            result.status === 'fulfilled' && Array.isArray(result.value.data)
              ? result.value.data as unknown[]
              : [],
          );
          const match = rows.find((row) => row !== null && typeof row === 'object'
            && (row as Record<string, unknown>).idempotencyKey === key);
          const recovered = normalizePosition(match);
          if (recovered && pendingBinaryIntent.current?.key === key) {
            if (!FINAL_BINARY_STATES.has(recovered.status) && !terminalPositionIds.current.has(recovered.id)) setTrackedPositionId(recovered.id);
            if (!clearPendingEconomicIntent('binary-position', userId, key)) {
              setUnknownBinaryIntentKey(key);
              setFeedback('Your position is confirmed. Check its status before placing another order.');
              return;
            }
            pendingBinaryIntent.current = null;
            setUnknownBinaryIntentKey(null);
            setState(recovered.status);
            setFeedback('The submitted position was recovered from account records.');
          }
        }
      });
    };
    const handlePositionUpdate = (raw: unknown) => {
      if (disposed || sessionGeneration !== getSessionGeneration() || sessionPrincipalId() !== userId) return;
      const payload = raw as { event: string; position: unknown };
      const currentSnapshot = queryClient.getQueryData<BinaryPositionSnapshot>(binaryPositionQueryKeys.current(userId));
      const historySnapshot = queryClient.getQueryData<BinaryPositionSnapshot>(binaryPositionQueryKeys.history(userId));
      const mergedPosition = mergeBinaryPositionEvent(payload.position, [currentSnapshot, historySnapshot]);
      const position = normalizePosition(mergedPosition);
      if (!position) return;
      // An older opened event cannot overturn an already observed terminal result.
      if (!FINAL_BINARY_STATES.has(position.status) && terminalPositionIds.current.has(position.id)) return;
      latestPositionEventRevision.current.set(position.id, positionSocketRevision.advance());
      const isTerminalPosition = FINAL_BINARY_STATES.has(position.status);
      queryClient.setQueryData<BinaryPositionSnapshot>(binaryPositionQueryKeys.current(userId), (snapshot) =>
        updateBinaryPositionSnapshot(snapshot, mergedPosition, 'current', isTerminalPosition, positionSocketRevision.read()),
      );
      queryClient.setQueryData<BinaryPositionSnapshot>(binaryPositionQueryKeys.history(userId), (snapshot) =>
        updateBinaryPositionSnapshot(snapshot, mergedPosition, 'history', isTerminalPosition, positionSocketRevision.read()),
      );
      const receivedIntentKey = mergedPosition && typeof mergedPosition === 'object'
        ? (mergedPosition as Record<string, unknown>).idempotencyKey : null;
      if (pendingBinaryIntent.current && receivedIntentKey === pendingBinaryIntent.current.key) {
        if (!FINAL_BINARY_STATES.has(position.status)) setTrackedPositionId(position.id);
        if (clearPendingEconomicIntent('binary-position', userId, pendingBinaryIntent.current.key)) {
          pendingBinaryIntent.current = null;
          setUnknownBinaryIntentKey(null);
          setFeedback('The submitted position was confirmed by the server.');
        } else {
          setUnknownBinaryIntentKey(pendingBinaryIntent.current.key);
          setFeedback('Your position is confirmed. Check its status before placing another order.');
        }
      }
      window.dispatchEvent(new Event('nexi:wallet-authority-changed'));
      const isTrackedPosition = trackedPositionIdRef.current === position.id;
      if (FINAL_BINARY_STATES.has(position.status)) {
        terminalPositionIds.current.add(position.id);
        setActivePositions((current) => current.filter((item) => item.id !== position.id));
        setHistory((current) => [position, ...current.filter((item) => item.id !== position.id)]);
        if (isTrackedPosition) {
          setSelectedResult(position);
          setSelectedChartTradeId((current) => current ?? (normalizePair(position.symbol) === chartPairRef.current ? position.id : null));
          selectTab('HISTORY');
          setTrackedPositionId(null);
        }
      } else {
        setActivePositions((current) => [position, ...current.filter((item) => item.id !== position.id)]);
      }
      if (isTrackedPosition) {
        setState((current) => current === 'UNKNOWN' && pendingBinaryIntent.current ? current : position.status);
      }
    };
    const handleConnectionLoss = () => {
      if (disposed || sessionGeneration !== getSessionGeneration() || sessionPrincipalId() !== userId) return;
      setState((current) => INTERRUPTIBLE_BINARY_STATES.has(current) ? 'CONNECTION_LOST' : current);
    };
    const handleVisible = () => {
      if (!disposed && document.visibilityState === 'visible') handleReconnect(false);
    };
    socket.on('connect', handleReconnect);
    socket.on('binary_position_update', handlePositionUpdate);
    window.addEventListener('focus', handleVisible);
    document.addEventListener('visibilitychange', handleVisible);
    socket.on('disconnect', handleConnectionLoss);
    socket.on('connect_error', handleConnectionLoss);
    return () => {
      disposed = true;
      socket.off('binary.configuration.changed', handleConfigurationChanged);
      unbindSocketSession();
      socket.off('connect', handleReconnect);
      socket.off('binary_position_update', handlePositionUpdate);
      window.removeEventListener('focus', handleVisible);
      document.removeEventListener('visibilitychange', handleVisible);
      socket.off('disconnect', handleConnectionLoss);
      socket.off('connect_error', handleConnectionLoss);
      socket.disconnect();
    };
  }, [userId, sessionGeneration, refreshBinaryConfiguration, currentPositionsQuery.refetch, historyPositionsQuery.refetch, queryClient]);

  useEffect(() => {
    if (authorizationFailure(currentPositionsQuery.error)) { setActivePositions([]); setSelectedResult(null); setSelectedChartTradeId(null); return; }
    const snapshot = currentPositionsQuery.data;
    if (!userId || !snapshot || sessionPrincipalId() !== userId) return;
    const positions = snapshot.rows.map(normalizePosition).filter((item): item is BinaryPosition => Boolean(item));
    setActivePositions((previous) => reconcileActivePositions(
      positions,
      previous,
      terminalPositionIds.current,
      latestPositionEventRevision.current,
      snapshot.startedAtSocketRevision,
    ));
  }, [currentPositionsQuery.data, currentPositionsQuery.error, userId, sessionGeneration]);

  useEffect(() => {
    if (authorizationFailure(historyPositionsQuery.error)) { setHistory([]); setSelectedResult(null); setSelectedChartTradeId(null); return; }
    const snapshot = historyPositionsQuery.data;
    if (!userId || !snapshot || sessionPrincipalId() !== userId) return;
    const positions = snapshot.rows.map(normalizePosition).filter((item): item is BinaryPosition => Boolean(item));
    positions.filter((item) => FINAL_BINARY_STATES.has(item.status)).forEach((item) => terminalPositionIds.current.add(item.id));
    setHistory((previous) => reconcileTerminalPositions(
      positions,
      previous,
      terminalPositionIds.current,
      latestPositionEventRevision.current,
      snapshot.startedAtSocketRevision,
    ));
  }, [historyPositionsQuery.data, historyPositionsQuery.error, userId, sessionGeneration]);

  useEffect(() => {
    // Keep the status dialog's accepted-expiry countdown moving even when its
    // position is temporarily absent from the current-positions snapshot.
    if (activePositions.length === 0 && (!selectedResult || FINAL_BINARY_STATES.has(selectedResult.status))) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [activePositions.length, selectedResult?.id, selectedResult?.status]);

  const allMarkets = useMemo(() => [...marketPairs, ...metal, ...shares, ...forex], [marketPairs, metal, shares, forex]);
  const market = allMarkets.find((item) => normalizePair(item.symbol) === normalizedPair);
  // The same usable quote gates the review and the visible current price.
  // Accepted position terms and authoritative Backend execution are unchanged.
  const marketStats = market?.dataState === 'LIVE' && market.sessionState !== 'CLOSED' && market.source !== 'fallback' ? market : null;
  const currentPrice = marketStats?.price != null && Number.isFinite(marketStats.price) && marketStats.price > 0 ? marketStats.price : null;
  const marketChange = marketStats?.change ?? null;
  const change = marketChangeDisplay(marketChange);
  const durationOptions = useMemo(() => {
    const configured = new Map(binaryConfigurations
      .filter((item) => normalizePair(item.pair) === normalizedPair)
      .map((item) => [item.durationSeconds, item] as const));
    return binaryDurations.filter((seconds) => configured.has(seconds)).map((seconds) => {
      const item = configured.get(seconds);
      const rate = normalizeBinaryPayoutRate(item?.payoutRate);
      const minimumAmount = normalizeBinaryPositiveDecimal(item?.minStake, 512);
      const maximumAmount = normalizeBinaryPositiveDecimal(item?.maxStake, 512);
      const validRange = decimalLessThanOrEqual(minimumAmount, maximumAmount);
      return { seconds, enabled: Boolean(item?.enabled && rate && validRange), rate, minimumAmount, maximumAmount };
    });
  }, [binaryConfigurations, binaryDurations, normalizedPair]);
  useEffect(() => {
    if (durationOptions.length > 0 && !durationOptions.some((item) => item.seconds === duration && item.enabled)) {
      const firstEnabled = durationOptions.find((item) => item.enabled);
      if (firstEnabled) setDuration(firstEnabled.seconds);
    }
  }, [durationOptions, duration]);

  const selectedDuration = durationOptions.find((item) => item.seconds === duration);
  const selectedConfiguration = binaryConfigurations.find((item) => normalizePair(item.pair) === normalizedPair && item.durationSeconds === duration);
  const selectedConfigurationVersion = Number(selectedConfiguration?.version);
  const hasSelectedConfigurationVersion = Number.isInteger(selectedConfigurationVersion) && selectedConfigurationVersion > 0;
  const payoutRate = selectedDuration?.rate ?? null;
  const minimumStake = selectedDuration?.minimumAmount ?? null;
  const maximumStake = selectedDuration?.maximumAmount ?? null;
  const minimumStakeDisplay = formatStakeDisplayLimit(minimumStake);
  const maximumStakeDisplay = formatStakeDisplayLimit(maximumStake);
  const selectedStakeRange = formatStakeRange(minimumStake, maximumStake);
  const stakeRangeWasShortened = (minimumStake !== null && minimumStakeDisplay !== null && formatStakeLimit(minimumStake) !== minimumStakeDisplay)
    || (maximumStake !== null && maximumStakeDisplay !== null && formatStakeLimit(maximumStake) !== maximumStakeDisplay);
  const stake = toPositive(amount);
  const potentialReturn = payoutRate !== null ? binaryPotentialReturn(amount, payoutRate) : null;
  const ready = binaryOrderReady({
    authenticated: Boolean(userId),
    backendConfigured: submissionConfigured,
    optionsAccountActive: optionWalletBalance.state === 'ZERO' || optionWalletBalance.state === 'POSITIVE',
    optionsAvailableBalance: optionWalletBalance.state === 'POSITIVE' ? optionWalletBalance.available : null,
    amount,
    currentPrice,
    durationEnabled: Boolean(selectedDuration?.enabled),
    payoutRate,
    minimumAmount: minimumStake,
    maximumAmount: maximumStake,
  });
  const fundingRequired = Boolean(userId) && submissionConfigured
    && currentPrice !== null && Boolean(selectedDuration?.enabled)
    && payoutRate !== null
    && minimumStake !== null && maximumStake !== null
    && decimalLessThanOrEqual(minimumStake, amount) && decimalAmountWithinBalance(amount, maximumStake)
    && (optionWalletBalance.state === 'MISSING_ACCOUNT'
      || optionWalletBalance.state === 'ZERO'
      || (optionWalletBalance.state === 'POSITIVE' && !decimalAmountWithinBalance(amount, optionWalletBalance.available)));
  // Permit an underfunded customer to request help, never an unfunded order.
  // Insufficient positive balance must open the funding dialog, not disable both trade actions.
  const reviewReady = !unknownBinaryIntentKey && (ready || fundingRequired);
  const trackedPosition = activePositions.find((position) => position.id === renderTrackedPositionId);
  const liveStatusPositionCandidate = !positionsDenied && (tab === 'TRADE' || tab === 'ACTIVE')
    ? activePositions.find((position) => position.id === selectedLiveStatusPositionId)
      ?? trackedPosition
      ?? activePositions.find((position) => normalizePair(position.symbol) === normalizedPair)
      ?? activePositions[0]
      ?? null
    : null;
  const inlineLivePosition = liveStatusPositionCandidate
    && INTERRUPTIBLE_BINARY_STATES.has(liveStatusPositionCandidate.status)
    ? liveStatusPositionCandidate : null;
  // Monitoring must not modify the order-entry draft or accepted review.
  const monitoredPosition = positionsDenied ? null
    : tab === 'ACTIVE' ? inlineLivePosition
    : tab === 'HISTORY' ? history.find(position => position.id === selectedChartTradeId) ?? null
    : inlineLivePosition && normalizePair(inlineLivePosition.symbol) === normalizedPair ? inlineLivePosition : null;
  const chartPair = monitoredPosition ? normalizePair(monitoredPosition.symbol) : normalizedPair;
  const chartMarket = allMarkets.find(item => normalizePair(item.symbol) === chartPair);
  const chartPositionContext = monitoredPosition && acceptedPayoutRateForPosition(monitoredPosition, normalizePair) !== null
    && monitoredPosition.entryPrice !== null && Number.isFinite(Number(monitoredPosition.entryPrice)) && Number(monitoredPosition.entryPrice) > 0
    ? { id: monitoredPosition.id, symbol: chartPair, entryPrice: monitoredPosition.entryPrice,
        expiresAt: monitoredPosition.expiresAt, simulated: monitoredPosition.settlementEvidence.simulated }
    : undefined;
  const inlinePendingSettlement = Boolean(inlineLivePosition && positionAwaitingSettlement(inlineLivePosition, now));
  const inlineLivePositionLabel = inlineLivePosition ? binaryPositionLabel(inlineLivePosition, now) : null;
  const inlinePositionPrice = inlineLivePosition ? positionReferencePrice(inlineLivePosition.symbol, allMarkets, normalizePair) : null;
  const inlinePositionQuoteAsset = inlineLivePosition ? findAsset(inlineLivePosition.symbol)?.quoteAsset : undefined;
  const inlineCurrentReference = inlinePositionPrice !== null && inlinePositionQuoteAsset
    ? `${formatMarketDecimal(String(inlinePositionPrice))} ${inlinePositionQuoteAsset}` : null;
  const inlineAcceptedPayoutRate = inlineLivePosition ? acceptedPayoutRateForPosition(inlineLivePosition,normalizePair) : null;
  const inlineAsset = inlineLivePosition ? findAsset(inlineLivePosition.symbol) : undefined;
  const inlineAssetIcon = inlineAsset ? <AssetIcon item={{assetId:inlineAsset.id,symbol:inlineAsset.symbol,displaySymbol:inlineAsset.displaySymbol,name:inlineAsset.name}} /> : null;
  const inlineAcceptedPercent = inlineAcceptedPayoutRate === null ? null : binaryPayoutPercent(inlineAcceptedPayoutRate);
  const inlineEstimatedGrossReturn = inlineLivePosition && canEstimatePositionGrossReturn(inlineLivePosition,now)
    && inlineLivePosition.amount && inlineAcceptedPayoutRate ? binaryPotentialReturn(inlineLivePosition.amount,inlineAcceptedPayoutRate) : null;
  const expiredOpenPosition = state === 'OPEN' && trackedPosition
    ? binaryPositionLabel(trackedPosition, now) === 'Settling'
    : false;
  const stateTone = (['WIN', 'OPEN'].includes(state) && !expiredOpenPosition)
    ? 'border-emerald-300/25 bg-emerald-400/5 text-[#98FCE4]'
    : ['LOSS', 'ERROR', 'CONNECTION_LOST'].includes(state)
      ? 'border-rose-300/25 bg-rose-400/5 text-[#FF9CB0]'
      : ['SETTLING', 'SETTLEMENT_DELAYED'].includes(state) || expiredOpenPosition
        ? 'border-[#48C0CC]/20 bg-[#48C0CC]/5 text-[#48C0CC]'
        : 'border-violet-300/20 bg-violet-400/5 text-[#CFC4FF]';
  const availabilityCopy = unknownBinaryIntentKey
    ? 'Check your previous position before starting another.'
    : binaryConfigurationQuery.isError
    ? 'Current Options terms are unavailable. Trading review is unavailable until they load.'
    : !submissionConfigured
    ? 'Options are unavailable right now.'
    : !sessionChecked
      ? 'Checking trading session…'
      : !userId
        ? 'Sign in to trade using the wallet control above.'
      : optionWalletBalance.state === 'MISSING_ACCOUNT'
        ? 'Options account is not open yet. Use Wallet → Transfer to open or fund Options before trading.'
        : optionWalletBalance.state === 'UNSUPPORTED'
          ? 'Options is not available for this currency or account.'
        : optionWalletBalance.state === 'ERROR'
          ? 'Options wallet availability could not be checked. Try again before trading.'
          : optionWalletBalance.state === 'LOADING' || optionWalletBalance.state === 'UNAUTHENTICATED'
            ? 'Checking Options wallet availability…'
          : optionWalletBalance.state === 'ZERO'
            ? 'Options wallet has no available USDT. Use Wallet → Transfer to add funds before trading.'
          : optionWalletBalance.state === 'POSITIVE' && stake !== null && !decimalAmountWithinBalance(amount, optionWalletBalance.available)
            ? 'Stake exceeds the available Options balance.'
      : currentPrice === null
        ? null
        : !selectedDuration?.enabled
          ? 'The selected duration is not currently available.'
          : minimumStake !== null && maximumStake !== null && stake !== null
              && (!decimalLessThanOrEqual(minimumStake, amount) || !decimalAmountWithinBalance(amount, maximumStake))
            ? 'Enter a stake within the selected duration’s range.'
            : ready ? 'Review your position before submitting.' : 'Enter a stake to review the position before submission.';

  const openReview = (nextDirection: Direction) => {
    setDirection(nextDirection);
    if (binaryConfigurationQuery.isError && !binaryConfigurationQuery.data) {
      setFeedback('Current Options terms could not be loaded. Please wait for a successful refresh before reviewing.');
      return;
    }
    setFeedback(null);
    if (fundingRequired) {
      setFundingOpen(true);
      return;
    }
    if (currentPrice === null || !optionsQuoteDeadlineCurrent(marketStats?.freshUntil)) {
      setState('PRICE_STALE');
      return;
    }
    if (ready && hasSelectedConfigurationVersion) {
      setReviewedTerms({ pair: normalizedPair, direction: nextDirection, stake: String(amount), durationSeconds: duration, payoutRate: payoutRate!, potentialReturn: potentialReturn!, configurationVersion: selectedConfigurationVersion, referencePrice: currentPrice! });
      setState('CONFIRMATION');
      setConfirmationOpen(true);
      return;
    }
    setState(currentPrice === null ? 'PRICE_STALE' : submissionConfigured ? 'DISABLED' : 'UNAVAILABLE');
    setFeedback(ready && !hasSelectedConfigurationVersion
      ? 'Current Options terms are still loading. Wait for the terms to refresh before reviewing.'
      : !submissionConfigured
      ? 'Options are unavailable right now.'
      : !userId
        ? 'Sign in to trade using the wallet control above.'
        : currentPrice === null
          ? null
          : 'Select an enabled duration and enter a valid stake.');
  };

  const reconcileUnknownSubmission = async (key: string) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    if (!userId) return;
    const snapshotRequest = ++positionSnapshotRequest.current;
    const startedAtEventRevision = positionSocketRevision.read();
    const [currentResult, historyResult] = await Promise.allSettled([
      currentPositionsQuery.refetch().then((result) => ({ data: authorizationFailure(result.error) ? undefined : result.data?.rows })),
      historyPositionsQuery.refetch().then((result) => ({ data: authorizationFailure(result.error) ? undefined : result.data?.rows })),
    ]);
      if (operationGeneration !== getSessionGeneration()) return;
    if (sessionPrincipalId() !== userId || pendingBinaryIntent.current?.key !== key || snapshotRequest !== positionSnapshotRequest.current) return;
    let recovered: BinaryPosition | null = null;
    if (historyResult.status === 'fulfilled' && Array.isArray(historyResult.value.data)) {
      const rows = historyResult.value.data as unknown[];
      const settled = rows.map(normalizePosition).filter((item): item is BinaryPosition => item !== null);
      settled.filter((item) => FINAL_BINARY_STATES.has(item.status)).forEach((item) => terminalPositionIds.current.add(item.id));
      setHistory((previous) => reconcileTerminalPositions(settled, previous, terminalPositionIds.current, latestPositionEventRevision.current, startedAtEventRevision));
      const match = rows.find((row) => row !== null && typeof row === 'object'
        && (row as Record<string, unknown>).idempotencyKey === key);
      if (match) recovered = normalizePosition(match);
    }
    if (currentResult.status === 'fulfilled' && Array.isArray(currentResult.value.data)) {
      const rows = currentResult.value.data as unknown[];
      const snapshot = rows.map(normalizePosition).filter((item): item is BinaryPosition => item !== null);
      setActivePositions((previous) => reconcileActivePositions(snapshot, previous, terminalPositionIds.current, latestPositionEventRevision.current, startedAtEventRevision));
      if (!recovered) {
        const match = rows.find((row) => row !== null && typeof row === 'object'
          && (row as Record<string, unknown>).idempotencyKey === key);
        if (match) recovered = normalizePosition(match);
      }
    }
    if (recovered) {
      const alreadySettled = terminalPositionIds.current.has(recovered.id);
      if (!alreadySettled && !FINAL_BINARY_STATES.has(recovered.status)) setTrackedPositionId(recovered.id);
      if (!clearPendingEconomicIntent('binary-position', userId, key)) {
        setUnknownBinaryIntentKey(key);
        setFeedback('Your position is confirmed. Keep this screen open and check your trade history before placing another order.');
        return;
      }
      pendingBinaryIntent.current = null;
      setUnknownBinaryIntentKey(null);
      if (FINAL_BINARY_STATES.has(recovered.status)) {
        terminalPositionIds.current.add(recovered.id);
        setSelectedResult(recovered);
        selectTab('HISTORY');
        setState(recovered.status);
      } else if (!alreadySettled) {
        setState(recovered.status);
      }
      window.dispatchEvent(new Event('nexi:wallet-authority-changed'));
      setFeedback('The submitted position was found in your account records.');
    }
  };

  useEffect(() => {
    const key = pendingBinaryIntent.current?.key;
    if (userId && key && sessionPrincipalId() === userId) void reconcileUnknownSubmission(key);
    // A restored immutable intent is read from the owned current/history models.
    // An unmatched read is inconclusive and never permits a new order.
  }, [userId, sessionGeneration]);

  const submitPosition = async () => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    const terms = reviewedTerms;
    if (submissionLock.current || !terms || !userId || unknownBinaryIntentKey) return;
    if (currentPrice === null || !optionsQuoteDeadlineCurrent(marketStats?.freshUntil)) {
      setConfirmationOpen(false);
      setReviewedTerms(null);
      setState('PRICE_STALE');
      setFeedback(null);
      return;
    }
    const currentVersion = Number(selectedConfiguration?.version);
    if (!Number.isInteger(currentVersion) || currentVersion !== terms.configurationVersion) {
      refreshBinaryConfiguration();
      setReviewedTerms(null); setConfirmationOpen(false); setState('DRAFT');
      setFeedback('Options terms changed. Review the updated payout and return before submitting again.');
      return;
    }
    submissionLock.current = true;
    setState('SUBMITTING');
    let submittedKey: string | null = null;
    try {
      const intent = { pair: terms.pair, stake: terms.stake, side: terms.direction === 'LONG' ? 'CALL' : 'PUT', durationSeconds: terms.durationSeconds, configurationVersion: terms.configurationVersion };
      pendingBinaryIntent.current = getIntentKey(pendingBinaryIntent.current, JSON.stringify([userId, intent]), 'binary');
      submittedKey = pendingBinaryIntent.current.key;
      if (!persistPendingEconomicIntent('binary-position', {
        principal: userId,
        intent: { key: submittedKey, fingerprint: 'redacted' },
        context: {},
      })) {
        const existing = readPendingEconomicIntent('binary-position', userId);
        pendingBinaryIntent.current = existing?.intent ?? null;
        setUnknownBinaryIntentKey(existing?.intent.key ?? 'unresolved');
        setState('UNKNOWN');
        setFeedback('A previous position may still be processing. No new order was submitted; recheck before trying again.');
        return;
      }
      const response = await api.post('/binary/position', {
        pair: terms.pair,
        stake: terms.stake,
        side: terms.direction === 'LONG' ? 'CALL' : 'PUT',
        durationSeconds: terms.durationSeconds,
        configurationVersion: terms.configurationVersion,
        idempotencyKey: pendingBinaryIntent.current.key,
      });
      if (operationGeneration !== getSessionGeneration()) return;
      const createdRow = response.data && typeof response.data === 'object' ? response.data as Record<string, unknown> : null;
      const priorRows = [
        ...(queryClient.getQueryData<BinaryPositionSnapshot>(binaryPositionQueryKeys.current(userId))?.rows ?? []),
        ...(queryClient.getQueryData<BinaryPositionSnapshot>(binaryPositionQueryKeys.history(userId))?.rows ?? []),
      ];
      const mergedResponse = createdRow ? preserveAcceptedTermsOnOmission(createdRow, priorRows) : response.data;
      const position = normalizePosition(mergedResponse);
      if (sessionPrincipalId() !== userId) return;
      if (!position || !response.data || (response.data as { idempotencyKey?: unknown }).idempotencyKey !== submittedKey) {
        setUnknownBinaryIntentKey(submittedKey);
        setState('UNKNOWN');
        setFeedback('We couldn’t confirm your trade status. Check Options History before placing another order.');
        if (submittedKey) void reconcileUnknownSubmission(submittedKey);
        return;
      }
      window.dispatchEvent(new Event('nexi:wallet-authority-changed'));
      const isTerminalPosition = FINAL_BINARY_STATES.has(position.status);
      queryClient.setQueryData<BinaryPositionSnapshot>(binaryPositionQueryKeys.current(userId), (snapshot) =>
        updateBinaryPositionSnapshot(snapshot, mergedResponse, 'current', isTerminalPosition, positionSocketRevision.read()),
      );
      queryClient.setQueryData<BinaryPositionSnapshot>(binaryPositionQueryKeys.history(userId), (snapshot) =>
        updateBinaryPositionSnapshot(snapshot, mergedResponse, 'history', isTerminalPosition, positionSocketRevision.read()),
      );
      const alreadySettled = terminalPositionIds.current.has(position.id);
      if (!alreadySettled && !FINAL_BINARY_STATES.has(position.status)) setTrackedPositionId(position.id);
      if (!clearPendingEconomicIntent('binary-position', userId, submittedKey!)) {
        setUnknownBinaryIntentKey(submittedKey);
        setFeedback('Your position was accepted. Check its status before placing another order.');
        return;
      }
      pendingBinaryIntent.current = null;
      setUnknownBinaryIntentKey(null);
      setConfirmationOpen(false);
      setAmount('');
      if (FINAL_BINARY_STATES.has(position.status)) {
        terminalPositionIds.current.add(position.id);
        setActivePositions((current) => current.filter((item) => item.id !== position.id));
        setHistory((current) => [position, ...current.filter((item) => item.id !== position.id)]);
        setSelectedResult(position);
        setState(position.status);
        selectTab('HISTORY');
      } else if (alreadySettled) {
        // A late HTTP acknowledgement cannot reopen a position already settled by socket.
        selectTab('HISTORY');
      } else {
        setActivePositions((current) => [position, ...current.filter((item) => item.id !== position.id)]);
        setState(position.status);
        selectTab('ACTIVE');
      }
      setFeedback(alreadySettled || FINAL_BINARY_STATES.has(position.status)
        ? 'Position confirmed. Review the final outcome in History.'
        : 'Position request accepted.');
    } catch (error) {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== userId) return;
      const failure = error as { response?: { status?: number; data?: { code?: unknown } } } | null;
      const status = failure?.response?.status;
      const staleConfiguration = status === 409
        && failure?.response?.data?.code === 'BINARY_CONFIGURATION_STALE';
      // Only a typed stale-review conflict proves no position was accepted. Other
      // conflicts can be ambiguous and keep the original economic intent key.
      const rejected = [400, 401, 403, 404, 422].includes(status ?? -1) || staleConfiguration;
      setConfirmationOpen(false);
      if (rejected) {
        if (submittedKey && !clearPendingEconomicIntent('binary-position', userId, submittedKey)) {
          setUnknownBinaryIntentKey(submittedKey);
          setState('UNKNOWN');
          setFeedback('The request was rejected, but its status needs confirmation. Recheck it before trying again.');
          return;
        }
        pendingBinaryIntent.current = null;
        setUnknownBinaryIntentKey(null);
        setState('DRAFT');
        if (status === 409) {
          refreshBinaryConfiguration();
          setReviewedTerms(null);
          setFeedback('Options terms changed. Review the updated payout and return before submitting again.');
        } else {
          setFeedback('The position request was rejected. Review your inputs before trying again.');
        }
      } else if (!pendingBinaryIntent.current && submittedKey) {
        // A matching server event already confirmed this intent while its HTTP response failed.
        setFeedback('The position was confirmed by the server. Review Active trades or History.');
      } else if (!pendingBinaryIntent.current) {
        // No idempotency key was prepared, so the economic request was never dispatched.
        setState('DRAFT');
        setFeedback('The request could not be prepared. No position was submitted.');
      } else {
        const key = pendingBinaryIntent.current.key;
        setState('UNKNOWN');
        setUnknownBinaryIntentKey(key);
        setFeedback('The position outcome is unknown. Check Active trades and History before another submission.');
        if (key) void reconcileUnknownSubmission(key);
      }
    } finally {
      if (operationGeneration === getSessionGeneration()) {
      submissionLock.current = false;

      }
}
  };

  const goToOptionsChart = () => {
    const chart = document.getElementById('options-market');
    chart?.focus({ preventScroll: true });
    chart?.scrollIntoView({ block: 'start' });
  };
  const chartShortcut = <button type="button" onClick={goToOptionsChart} className="inline-flex min-h-11 shrink-0 items-center rounded-md px-2 text-xs font-semibold text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">View chart <span aria-hidden="true" className="ml-1">↑</span></button>;
  const optionsMarketWorkspace = (
        <section key="options-market" id="options-market" tabIndex={-1} className="nexi-options-market min-w-0 scroll-mt-16 space-y-2 sm:space-y-3 rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300" aria-label="Options market">
          <div className="nexi-station-card min-w-0 rounded-2xl p-1 sm:p-2">
            <div className="flex min-w-0 items-center gap-1 border-b border-white/5">
              <div className="min-w-0 flex-1"><TimeframeSelector interval={interval} onChange={setInterval} /></div>
              <button type="button" aria-label={chartExpanded ? "Compact chart" : "Expand chart"} title={chartExpanded ? "Compact chart" : "Expand chart"} aria-expanded={chartExpanded} onClick={() => setChartExpanded(value => !value)} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px]">{chartExpanded ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}</button>
            </div>
            {monitoredPosition && chartPair !== normalizedPair && <p className="px-2 py-2 text-xs text-[#C3BBD0]">Order draft remains on {normalizedPair}.</p>}
            <div id="options-chart" tabIndex={-1} className="nexi-options-chart-frame scroll-mt-20" data-testid="options-chart-frame"><RealtimeTradingChart symbol={chartPair} type="binary" interval={interval} marketStatus={chartMarket?.sessionState === 'CLOSED' ? 'CLOSED' : undefined} positionContext={chartPositionContext} showIndicatorControls expanded={chartExpanded} /></div>
          </div>
          {tab === 'TRADE' && inlineLivePosition && <OptionsLiveStatusTradingCard position={inlineLivePosition} contextLabel="Live position" statusLabel={inlineLivePositionLabel ?? 'Unavailable'} pendingSettlement={inlinePendingSettlement} currentReference={inlineCurrentReference} estimatedGrossReturn={inlineEstimatedGrossReturn} acceptedRate={inlineAcceptedPercent} assetIcon={inlineAssetIcon} countdown={<PositionCountdown position={inlineLivePosition} now={now} />} />}

        </section>
  );
  const optionsViewTabs = (
          <div id="options-tablist" className="mx-3 mt-1.5 grid min-w-0 grid-cols-3 rounded-xl border border-violet-300/15 bg-white/[0.025] sm:mx-4" role="tablist" aria-label="Options views">
            {([
              ['TRADE', 'Trade', 'trade'],
              ['ACTIVE', 'Active', 'active'],
              ['HISTORY', 'History', 'history'],
            ] as const).map(([value, label, panel]) => <button
              key={value}
              ref={(element) => { optionTabRefs.current[value] = element; }}
              id={"options-tab-" + panel}
              type="button"
              role="tab"
              aria-selected={tab === value}
              aria-controls={"options-panel-" + panel}
              tabIndex={tab === value ? 0 : -1}
              onClick={() => selectTab(value)}
              onKeyDown={(event) => {
                const currentIndex = BINARY_TABS.indexOf(value);
                const nextIndex = event.key === 'ArrowRight'
                  ? (currentIndex + 1) % BINARY_TABS.length
                  : event.key === 'ArrowLeft'
                    ? (currentIndex + BINARY_TABS.length - 1) % BINARY_TABS.length
                    : event.key === 'Home' ? 0
                      : event.key === 'End' ? BINARY_TABS.length - 1 : -1;
                if (nextIndex < 0) return;
                event.preventDefault();
                const next = BINARY_TABS[nextIndex];
                optionTabRefs.current[next]?.focus();
                selectTab(next);
              }}
              className={"nexi-interactive min-h-11 min-w-0 px-1 text-xs sm:min-h-12 sm:px-2 sm:text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF] " + (tab === value ? 'border-b-2 border-[#6D41FF] text-white' : 'text-[#C3BBD0]')}
            >{label}</button>)}
          </div>
  );
  const optionsTicketWorkspace = (
        <aside key="options-ticket" className="nexi-station-card h-fit min-w-0 overflow-hidden rounded-2xl p-3 sm:p-5 nexi-options-ticket" aria-label="Options position workspace">
          <div ref={(element) => { optionPanelRefs.current.TRADE = element; }} id="options-panel-trade" data-ticket-ready={reviewReady ? "true" : "false"} data-wallet-state={optionWalletBalance.state} role="tabpanel" aria-labelledby="options-tab-trade" tabIndex={0} hidden={tab !== 'TRADE'}>
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div>
              <p className="hidden text-xs font-semibold uppercase tracking-[.12em] text-[#48C0CC] sm:block">Position ticket</p>
              <h2 id="binary-ticket-heading" className="text-sm font-semibold uppercase tracking-[.08em] text-[#CFC4FF] sm:mt-1 sm:text-xl sm:normal-case sm:tracking-normal sm:text-white">
                Duration
              </h2>
            </div>
            {chartShortcut}
          </div>
          <div className="mt-2 grid min-w-0 gap-1 sm:mt-4 sm:gap-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 4.5rem), 1fr))' }} role="group" aria-label="Expiry duration">
            {durationOptions.map((option) => <button key={option.seconds} type="button" aria-pressed={duration === option.seconds} data-haptic="selection" aria-label={`${formatDuration(option.seconds)} expiry, payout ${option.rate === null || binaryPayoutPercent(option.rate) === null ? 'unavailable' : `${binaryPayoutPercent(option.rate)}%`}`} disabled={!option.enabled} onClick={() => setDuration(option.seconds)} className={`nexi-interactive nexi-ripple group min-h-12 min-w-0 rounded-lg border px-1 py-1.5 text-center transition sm:px-2 ${duration === option.seconds ? 'border-[#6D41FF] bg-[#241640] text-white' : 'border-violet-300/10 bg-[#0B0711]/70 text-[#8C8299] hover:border-violet-300/25'} disabled:cursor-not-allowed disabled:opacity-55`}><span className="block min-w-0 text-center text-xs font-semibold tabular-nums [overflow-wrap:anywhere]">{formatDuration(option.seconds)}</span><span className="mt-1 block min-w-0 font-mono text-xs text-[#F5F7FB] [overflow-wrap:anywhere] sm:mt-2 sm:text-base">{option.rate === null ? '—' : `${(binaryPayoutPercent(option.rate) ?? '—')}%`}</span></button>)}
          </div>
          {availabilityCopy && <div className="mt-2 rounded-xl border border-violet-300/10 bg-[#0B0711]/75 px-3 py-2 text-xs leading-5 text-[#AFA4BC] sm:mt-3 sm:py-2.5" id="options-ticket-availability" role="status">{availabilityCopy}</div>}
          <label className="mt-3 block text-xs font-medium text-[#C3BBD0]">Stake
            <div className="relative mt-1"><input type="text" name="options-stake" aria-label="Stake in USDT" inputMode="decimal" autoComplete="off" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={'0.00'} aria-describedby="binary-stake-range" className="min-h-12 w-full rounded-xl border border-violet-300/15 bg-[#0B0711] px-3 pr-14 text-left font-mono text-base outline-none focus:border-[#8B5CF6]" /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C8299]">USDT</span></div>
            <span id="binary-stake-range" className="mt-1 block text-xs text-[#8C8299]">Stake range: <span className="font-mono tabular-nums text-[#C3BBD0]">{selectedStakeRange ?? 'Unavailable'}</span></span>
          </label>
          {stakeRangeWasShortened && minimumStake !== null && maximumStake !== null && <details className="mt-1 text-xs"><summary className="inline-flex min-h-11 cursor-pointer items-center text-violet-200 underline underline-offset-2">View full stake range</summary><span className="block max-w-full overflow-x-auto whitespace-nowrap py-1 font-mono tabular-nums text-[#C3BBD0]">{formatStakeLimit(minimumStake)}–{formatStakeLimit(maximumStake)} USDT</span></details>}
          <dl className="mt-3 grid min-w-0 grid-cols-2 gap-x-3 border-y border-violet-300/10 py-2 text-xs">
            <div className="min-w-0"><dt className="text-[#B7AAC6]">Options available</dt><dd className="mt-0.5 break-words [overflow-wrap:anywhere] font-mono tabular-nums text-white" aria-live="polite">{optionWalletBalanceLabel(optionWalletBalance)}
              {optionWalletBalance.state === 'POSITIVE' && displaySpendableAmount(optionWalletBalance.available, 'USDT').replaceAll(',', '') !== optionWalletBalance.available &&
                <details className="text-xs"><summary className="inline-flex min-h-11 cursor-pointer items-center">Exact available</summary><span className="block break-words [overflow-wrap:anywhere]">{optionWalletBalance.available} USDT</span></details>}
            </dd></div>
            <div className="min-w-0 text-right"><dt className="text-[#B7AAC6]">Estimated gross return</dt><dd className="mt-0.5 break-words [overflow-wrap:anywhere] font-mono tabular-nums text-white">{potentialReturn === null ? '—' : potentialReturn + ' USDT'}</dd></div>
          </dl>
          {state !== 'DRAFT' && state !== 'PRICE_STALE' && state !== 'CONNECTION_LOST' && <p className="mt-2"><span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${stateTone}`}>{expiredOpenPosition ? 'Settling' : binaryStateLabel(state)}</span></p>}
          {feedback && <p role="status" className="mt-3 text-sm text-[#C3BBD0]">{feedback}</p>}
          {unknownBinaryIntentKey && <button type="button" onClick={() => void reconcileUnknownSubmission(unknownBinaryIntentKey)} className="mt-3 min-h-11 w-full rounded-lg border border-amber-300/30 px-3 text-sm font-semibold text-amber-100">Recheck position status</button>}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => openReview('LONG')} disabled={!reviewReady} aria-describedby={reviewReady || !availabilityCopy ? undefined : "options-ticket-availability"} className="nexi-interactive nexi-ripple flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#159B78] font-semibold text-[#050508] disabled:cursor-not-allowed disabled:bg-[#17332E] disabled:text-[#6E9188]"><ArrowUp size={16} />Long</button>
            <button type="button" onClick={() => openReview('SHORT')} disabled={!reviewReady} aria-describedby={reviewReady || !availabilityCopy ? undefined : "options-ticket-availability"} className="nexi-interactive nexi-ripple flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#D9465F] font-semibold text-[#050508] disabled:cursor-not-allowed disabled:bg-[#3A1D25] disabled:text-[#99707A]"><ArrowDown size={16} />Short</button>
          </div>
          {fundingRequired && optionWalletBalance.state === 'POSITIVE' && <button type="button" onClick={() => setFundingOpen(true)} className="mt-3 min-h-11 w-full rounded-xl border border-violet-300/20 text-sm font-semibold text-[#CFC4FF]">Add funds</button>}
          </div>
          <div ref={(element) => { optionPanelRefs.current.ACTIVE = element; }} id="options-panel-active" role="tabpanel" aria-labelledby="options-tab-active" tabIndex={0} hidden={tab !== 'ACTIVE'}>
            {tab === 'ACTIVE' && inlineLivePosition && <OptionsLiveStatusTradingCard position={inlineLivePosition} contextLabel="Live position" chartShortcut={chartShortcut} statusLabel={inlineLivePositionLabel ?? 'Unavailable'} pendingSettlement={inlinePendingSettlement} currentReference={inlineCurrentReference} estimatedGrossReturn={inlineEstimatedGrossReturn} acceptedRate={inlineAcceptedPercent} assetIcon={inlineAssetIcon} countdown={<PositionCountdown position={inlineLivePosition} now={now} />} />}
            {tab === 'ACTIVE' && !inlineLivePosition && chartShortcut}
            {inlineLivePosition && activePositions.length > 1 ? <label className="mt-2 block text-sm text-[#C3BBD0]">Monitor a position
              <select className="nexi-input mt-1 min-h-11 w-full text-base" value={inlineLivePosition.id} onChange={event => setSelectedLiveStatusPositionId(event.target.value)}>
                {activePositions.map((position, index) => <option key={position.id} value={position.id}>{position.symbol} · {position.direction} · Position {index + 1}</option>)}
              </select>
            </label> : !inlineLivePosition && (<PositionList positions={positionsDenied ? [] : activePositions} now={now} empty={currentPositionsVerifiedEmpty ? "No active positions." : positionsDenied || currentPositionsQuery.isError ? "Position access unavailable." : currentPositionsQuery.isPending ? "Loading positions…" : "No active positions."} onSelect={(position) => { setSelectedLiveStatusPositionId(position.id); setSelectedChartTradeId(position.id); }} />)}
          </div>
          <div ref={(element) => { optionPanelRefs.current.HISTORY = element; }} id="options-panel-history" role="tabpanel" aria-labelledby="options-tab-history" tabIndex={0} hidden={tab !== 'HISTORY'}>
            <PositionList positions={positionsDenied ? [] : history} now={now} empty={positionsDenied || historyPositionsQuery.isError ? "Position history is unavailable." : historyPositionsQuery.isPending ? "Loading position history…" : "No historical positions."} onSelect={(position) => { setSelectedChartTradeId(position.id); setSelectedResult(position); }} />
          </div>
        </aside>
  );

  return (
    <>
      <header className="nexi-station-header nexi-options-header nexi-narrow-trading-heading sticky top-0 z-20 grid min-h-12 min-w-0 grid-cols-[auto_minmax(0,3fr)_minmax(0,2fr)] items-center gap-2 border-b px-3 py-1 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,auto)] sm:gap-3 sm:px-4">
        <SafeBackButton fallback="/dashboard" label="Back to Quotes Hub" />
        <div className="nexi-trading-header-identity min-w-0">
          <h1 id="binary-heading" className="nexi-market-identity-label">Options</h1>
          <SymbolSelector compact currentSymbol={pair} onSelect={(next) => { setPair(next); setActivePair(next); router.push('/dashboard/binary?symbol=' + next); }} />
        </div>
        {marketStats && currentPrice !== null && <div className="min-w-0 max-w-[9rem] text-right" aria-label="Current market price"><p className="break-words [overflow-wrap:anywhere] font-mono text-sm font-semibold tabular-nums text-white">{formatMarketDecimal(String(currentPrice))}</p>{marketChange !== null && <p className={"mt-0.5 font-mono text-xs tabular-nums " + (change.tone === 'neutral' ? 'text-[var(--nexi-text-secondary)]' : change.tone === 'positive' ? 'text-[var(--nexi-positive)]' : 'text-[var(--nexi-negative)]')}>{change.text} 24h</p>}</div>}
      </header>
      {marketStats && (marketStats.high != null || marketStats.low != null || marketStats.vol != null) && (
        <dl className="nexi-options-market-stats mx-3 mt-1.5 grid min-w-0 gap-x-2 gap-y-1 rounded-xl border border-violet-300/15 bg-white/[0.025] px-2 py-1 text-xs sm:mx-4 sm:px-3 sm:py-2">
          {([['24h high', marketStats.high], ['24h low', marketStats.low], ['24h volume', marketStats.volumeDecimal ?? marketStats.vol]] as const).map(([label, value]) => (
            <div key={label} className="min-w-0"><dt className="text-[#A99DB8]">{label}</dt><dd className="mt-0.5 font-mono tabular-nums text-white [overflow-wrap:anywhere]">{value == null ? '—' : formatMarketDecimal(String(value))}</dd></div>
          ))}
        </dl>
      )}
      {optionsViewTabs}
      <div className="nexi-trading-workspace nexi-options-workspace grid min-w-0 gap-3 p-3 sm:gap-4 sm:p-4">
        {optionsMarketWorkspace}
        {optionsTicketWorkspace}
      </div>

      {fundingOpen && <ModalSurface open onClose={() => setFundingOpen(false)} title="Open or fund Options">
        <div className="w-full max-w-md rounded-2xl border border-violet-300/15 bg-[#100A18] p-5">
          <h2 className="text-xl font-semibold">Open or fund Options</h2>
          <p className="mt-2 text-sm text-[#C3BBD0]">{optionWalletBalance.state === 'MISSING_ACCOUNT' ? 'Your Options account is not open yet.' : `Your stake is ${amount} USDT, but only ${optionWalletBalance.state === 'ZERO' || optionWalletBalance.state === 'POSITIVE' ? optionWalletBalance.available : '0'} USDT is available in Options.`}</p>
          <p className="mt-2 text-sm text-[#8C8299]">Transfer funds from Funding or deposit into your NEXI Wallet. No trade has been submitted.</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => setFundingOpen(false)} className="min-h-12 rounded-xl border border-violet-300/15">Not now</button>
            <button type="button" onClick={() => {
              setFundingOpen(false);
              const params = new URLSearchParams({ from: 'options', symbol: normalizedPair, stake: amount, duration: String(duration), side: direction });
              router.push(`/dashboard/wallet?${params.toString()}`);
            }} className="min-h-12 rounded-xl bg-[#7C3AED] font-semibold">Open Wallet</button>
          </div>
        </div>
      </ModalSurface>}

      {confirmationOpen && <ModalSurface open onClose={() => setConfirmationOpen(false)} title="Review Options position">
        <div className="w-full max-w-md rounded-2xl border border-violet-300/15 bg-[#100A18] p-5">
          <h2 id="binary-confirm-heading" className="text-xl font-semibold">Confirm {reviewedTerms?.direction ?? direction} position</h2>
          <p className="mt-1 text-sm text-[#8C8299]">{(reviewedTerms?.direction ?? direction) === 'LONG' ? 'Higher' : 'Lower'} at expiry.</p>
          <dl className="mt-4 space-y-2 text-sm">
            <Row label="Pair" value={reviewedTerms?.pair.replace(/USDT$/, '/USDT') ?? '—'} />
            <Row label="Stake" value={reviewedTerms ? reviewedTerms.stake + ' USDT' : '—'} />
            <Row label="Duration" value={reviewedTerms ? reviewedTerms.durationSeconds + 's' : '—'} />
            <Row label="Payout rate" value={reviewedTerms ? (binaryPayoutPercent(reviewedTerms.payoutRate) ?? '—') + '%' : '—'} />
            <Row label="Reference price at review" value={reviewedTerms ? new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 }).format(reviewedTerms.referencePrice) : '—'} />
            <Row label="Gross return" value={reviewedTerms ? reviewedTerms.potentialReturn + ' USDT' : '—'} />
          </dl>
          <div className="mt-5 grid grid-cols-2 gap-3"><button type="button" onClick={() => { setConfirmationOpen(false); setState('DRAFT'); }} className="min-h-12 rounded-xl border border-violet-300/15">Back</button><button type="button" onClick={submitPosition} disabled={state === 'SUBMITTING' || reviewedTerms === null} className="min-h-12 rounded-xl bg-[#7C3AED] font-semibold disabled:opacity-50">{state === 'SUBMITTING' ? 'Submitting…' : 'Confirm'}</button></div>
        </div>
      </ModalSurface>}

      {!positionsDenied && selectedResult && <ResultDialog position={
        history.find((position) => position.id === selectedResult.id)
        ?? activePositions.find((position) => position.id === selectedResult.id)
        ?? selectedResult
      } now={now} onClose={() => setSelectedResult(null)} />}
    </>
  );
}


function PositionList({ positions, now, empty, onSelect }: { positions: BinaryPosition[]; now: number; empty: string; onSelect: (position: BinaryPosition) => void }) {
  if (positions.length === 0) return <div className="flex min-h-44 items-center justify-center p-6 text-center text-sm text-[#8C8299]">{empty}</div>;
  return <ul className="divide-y divide-white/5">{positions.map((position) => {
    const openedAt = position.openedAt ? Date.parse(position.openedAt) : Number.NaN;
    const expiresAt = position.expiresAt ? Date.parse(position.expiresAt) : Number.NaN;
    const terminal = FINAL_BINARY_STATES.has(position.status);
    const durationMs = Number.isFinite(openedAt) && Number.isFinite(expiresAt) ? Math.max(0, expiresAt - openedAt) : 0;
    const remaining = !terminal && Number.isFinite(expiresAt) ? Math.max(0, Math.ceil((expiresAt - now) / 1_000)) : null;
    const progress = !terminal && durationMs > 0 ? Math.min(100, Math.max(0, ((now - openedAt) / durationMs) * 100)) : null;
    const pendingSettlement = positionAwaitingSettlement(position, now);
    const statusTone = position.status === 'WIN' ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100' : position.status === 'LOSS' ? 'border-rose-300/30 bg-rose-300/10 text-rose-100' : pendingSettlement ? 'border-cyan-300/25 bg-cyan-300/5 text-cyan-100' : terminal ? 'border-violet-300/20 bg-violet-300/5 text-[#C3BBD0]' : 'border-[#6D41FF]/40 bg-[#6D41FF]/15 text-[#E3D8FF]';
    return <li key={position.id}><button type="button" onClick={() => onSelect(position)} className="nexi-interactive block min-h-20 w-full px-4 py-3 text-left hover:bg-white/[.03]">
      <div className="grid min-w-0 grid-cols-2 items-start gap-3">
        <div className="min-w-0"><p className="break-words font-semibold">{position.symbol} · {position.direction}</p><p className="mt-1"><span className={"inline-flex rounded-full border px-2 py-1 text-xs font-medium " + statusTone}>{binaryPositionLabel(position, now)}</span></p></div>
        <div className="min-w-0 text-right font-mono text-xs tabular-nums [overflow-wrap:anywhere]"><p>{position.amount === null ? '—' : `${position.amount} USDT`}</p>{!terminal && <p role="timer" aria-live="off" aria-label={remaining === null ? "Position expiry unavailable" : remaining === 0 ? "Expiry reached; result pending" : `${remaining} seconds remaining`} className={"mt-1 flex items-center justify-end gap-1 rounded-full border px-2 py-1 " + (remaining === 0 ? "border-cyan-300/25 bg-cyan-300/5 text-cyan-100" : "border-violet-300/15 bg-violet-300/5 text-[#C3BBD0]")}><Clock3 size={12} aria-hidden="true" />{remaining === null ? '—' : remaining === 0 ? 'Result pending' : `${remaining}s`}</p>}</div>
      </div>
      {progress !== null && <div role="progressbar" aria-label="Position duration elapsed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)} className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/5"><div className={`h-full rounded-full ${pendingSettlement ? 'bg-cyan-300/70' : 'bg-[#6D41FF]'} transition-[width] duration-500 motion-reduce:transition-none`} style={{ width: `${progress}%` }} /></div>}
    </button></li>;
  })}</ul>;
}

function ResultDialog({ position, now, onClose }: { position: BinaryPosition; now: number; onClose: () => void }) {
  const publicResult = ['WIN', 'LOSS'].includes(position.status);
  const acceptedRate = acceptedPayoutRateForPosition(position, normalizePair);
  const acceptedPayoutPercent = acceptedRate === null ? null : binaryPayoutPercent(acceptedRate);
  const resultTone = position.status === 'WIN'
    ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100'
    : position.status === 'LOSS'
      ? 'border-rose-300/25 bg-rose-300/10 text-rose-100'
      : positionAwaitingSettlement(position, now) ? 'border-cyan-300/25 bg-cyan-300/5 text-cyan-100' : 'border-violet-300/20 bg-violet-300/10 text-violet-100';
  return <ModalSurface open onClose={onClose} title={publicResult ? "Options result" : "Options status"}>
    <div className="w-[min(100%,22rem)] rounded-2xl border border-violet-300/15 bg-[#100A18] p-4 shadow-2xl sm:p-5">
      <div className={`rounded-xl border p-3 ${resultTone}`}>
        <p className="text-xs font-semibold uppercase tracking-[.12em]">{publicResult ? 'Trade settled' : 'Trade status'}</p>
        <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="binary-result-heading" className="text-lg font-semibold leading-tight">{binaryPositionLabel(position, now)}</h2>
          <p className="font-mono text-sm tabular-nums">{findAsset(position.symbol)?.pair ?? position.symbol} · {position.direction}</p>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-4 gap-y-3 border-b border-violet-300/10 px-1 pb-3 text-sm">
        <SummaryValue label="Stake" value={position.amount === null ? '—' : `${position.amount} USDT`} />
        <SummaryValue label="Original duration" value={position.duration === null ? '—' : `${position.duration}s`} />
        <SummaryValue label="Accepted payout rate" value={acceptedPayoutPercent === null ? 'Unavailable' : `${acceptedPayoutPercent}%`} />
        <SummaryValue label="Realized P/L" value={publicResult ? (position.realizedProfit === null ? '—' : position.realizedProfit + ' USDT') : 'Not settled'} prominent />
        <SummaryValue label="Gross return" value={publicResult ? (position.payout === null ? '—' : `${position.payout} USDT`) : 'Not settled'} />
      </dl>
      <PositionCountdown position={position} now={now} />
      <details className="mt-1 min-w-0 px-1">
        <summary className="min-h-11 cursor-pointer content-center rounded-md text-sm font-medium text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Trade details</summary>
        <dl className="space-y-2 pb-2 pt-1 text-xs">
          <Row label="Entry price" value={position.entryPrice === null ? '—' : formatMarketDecimal(position.entryPrice, true)} />
          <Row label="Result price" value={position.closePrice === null ? '—' : formatMarketDecimal(position.closePrice, true)} />
          <PositionReference key={position.id} id={position.id} />
          <div className="flex justify-between gap-3"><dt>Opened</dt><dd><LocalDateTime value={position.openedAt} dateStyle="short" timeStyle="short" /></dd></div>
        </dl>
      </details>
      <button type="button" onClick={onClose} className="mt-3 min-h-11 w-full rounded-xl bg-[#7C3AED] font-semibold">Done</button>
    </div>
  </ModalSurface>;
}

function PositionCountdown({ position, now }: { position: BinaryPosition; now: number }) {
  if (!INTERRUPTIBLE_BINARY_STATES.has(position.status)) return null;
  const secondsRemaining = countdownSeconds(position.expiresAt, now);
  const elapsedPercent = countdownProgress(position.openedAt, position.expiresAt, now);
  const copy = countdownCopy(secondsRemaining);
  return <div className="mt-2 border-b border-violet-300/10 pb-2">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-sm">
      <span className="text-[#C3BBD0]">Time remaining</span>
      <span role="timer" aria-live="off" aria-label={copy.ariaLabel} className={secondsRemaining === 0 ? "text-sm font-semibold text-cyan-100" : secondsRemaining === null ? "text-sm font-semibold text-[#C3BBD0]" : "font-mono text-2xl leading-7 tabular-nums text-white"}>
        {copy.label}
      </span>
    </div>
    {elapsedPercent !== null && <div role="progressbar" aria-label="Accepted position duration elapsed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={elapsedPercent} className="mt-3 h-1 overflow-hidden rounded-full bg-white/5">
      <div className={`h-full rounded-full ${secondsRemaining === 0 ? 'bg-cyan-300/70' : 'bg-[#7C3AED]'} transition-[width] duration-500 motion-reduce:transition-none`} style={{ width: `${elapsedPercent}%` }} />
    </div>}
  </div>;
}

function countdownSeconds(expiresAtText: string | null, now: number): number | null {
  if (!expiresAtText) return null;
  const expiresAt = Date.parse(expiresAtText);
  if (!Number.isFinite(expiresAt)) return null;
  return Math.max(0, Math.ceil((expiresAt - now) / 1_000));
}

function countdownProgress(openedAtText: string | null, expiresAtText: string | null, now: number): number | null {
  if (!openedAtText || !expiresAtText) return null;
  const openedAt = Date.parse(openedAtText);
  const expiresAt = Date.parse(expiresAtText);
  if (!Number.isFinite(openedAt)) return null;
  if (!Number.isFinite(expiresAt)) return null;
  if (expiresAt <= openedAt) return null;
  return Math.min(100, Math.max(0, Math.round(((now - openedAt) / (expiresAt - openedAt)) * 100)));
}

function countdownCopy(secondsRemaining: number | null): { label: string; ariaLabel: string } {
  if (secondsRemaining === null) return { label: 'Unavailable', ariaLabel: 'Accepted expiry unavailable' };
  if (secondsRemaining === 0) return { label: 'Awaiting settlement', ariaLabel: 'Expiry reached; settlement pending' };
  return { label: `${secondsRemaining}s`, ariaLabel: `${secondsRemaining} seconds remaining` };
}

function SummaryValue({ label, value, prominent = false }: { label: string; value: string; prominent?: boolean }) {
  return <div className={prominent ? "col-span-full min-w-0" : "min-w-0"}><dt className="text-xs text-[#8C8299]">{label}</dt><dd className={"mt-1 break-words [overflow-wrap:anywhere] font-mono tabular-nums " + (prominent ? "text-[28px] leading-[34px] font-semibold" : "text-sm")}>{value}</dd></div>;
}

function Row({ label, value }: { label: string; value: string }) {
  return <div className="flex min-w-0 justify-between gap-4"><dt className="text-[#8C8299]">{label}</dt><dd className="min-w-0 break-words text-right font-mono">{value}</dd></div>;
}
