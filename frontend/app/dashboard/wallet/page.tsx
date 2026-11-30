'use client';

import { getSessionGeneration } from '../../lib/auth-session';
import { standardBinaryBalance } from './balance-partitions.mjs';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Clock3, History, RefreshCw, WalletCards } from 'lucide-react';
import api from '../../lib/api';
import type { WalletControllerGetActivityResponse } from '../../../../shared/contracts/generated';
import { authorizationFailure, authorizationFailureMessage } from '../../lib/query-error-state';
import { sessionPrincipalId } from '../../lib/wallet-auth';
import { invalidateWalletAuthority, walletOverviewQueryOptions, walletQueryKeys } from '../../lib/wallet-queries';
import { walletConversionPairsQueryOptions, walletDepositDestinationsQueryOptions } from '../../lib/wallet-reference-queries';
import { useMarketData } from '../../hooks/useMarketData';
import { authoritativeValue } from '../../lib/product-states';
import { ASSET_REGISTRY, findAsset, type AssetCategory } from '../../lib/asset-registry';
import AssetIcon from '../../components/AssetIcon';
import LocalDateTime from '../../components/LocalDateTime';
import WalletConnectControl from '../../components/WalletConnectControl';
import DepositModal from './components/DepositModal';
import TransferModal from './components/TransferModal';
import WithdrawModal from './components/WithdrawModal';
import ConvertModal from './components/ConvertModal';
import { DataStatePanel, PageShell, Panel, PanelHeading, SecondaryButton, StatusBadge, SegmentedButton } from '../../components/PagePrimitives';
import WalletDashboardLayout from './components/WalletDashboardLayout';
import walletAdaptive from './wallet-adaptive.module.css';

type Tab = 'Overview' | 'Funding' | 'Spot' | 'Margin' | 'Binary' | 'Finance';
type Action = 'Deposit' | 'Withdraw' | 'Transfer' | 'Convert';
type Category = 'All' | AssetCategory;
type WalletAsset = { name: string; displayName: string; iconUrl: string | null; available: unknown; locked: unknown; total: unknown; syntheticAvailable?: string | null; syntheticLocked?: string | null; accountExists: boolean; category?: AssetCategory; marketListed?: boolean; depositSupported?: boolean; depositNetworks?: string[] };
type Activity = { id: string; ledgerId?: string; type: unknown; asset: unknown; amount: unknown; status: unknown; createdAt: unknown; fundingProvenance?: 'STANDARD' | 'MIXED' | 'SYNTHETIC'; syntheticStake?: string; simulatedOutcome?: boolean; simulationMode?: string };

const tabs: Tab[] = ['Overview', 'Funding', 'Spot', 'Margin', 'Binary', 'Finance'];
const assetCategories: Category[] = ['All', 'Crypto', 'Stocks', 'Metals', 'Forex'];
const actionIcons: Record<Action, typeof ArrowDownToLine> = { Deposit: ArrowDownToLine, Withdraw: ArrowUpFromLine, Transfer: ArrowLeftRight, Convert: RefreshCw };

function record(value: unknown): Record<string, unknown> { return value && typeof value === 'object' ? value as Record<string, unknown> : {}; }
function text(value: unknown): string { return authoritativeValue(value); }

function formatWalletQuantity(value: unknown): string {
  const raw = text(value);
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) return raw;
  const [, sign, whole, fraction = ''] = match;
  const groupedWhole = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const preciseFraction = fraction.replace(/0+$/, '');
  return `${sign}${groupedWhole}${preciseFraction ? `.${preciseFraction}` : ''}`;
}

function formatWalletDisplayQuantity(value: unknown): string {
  const exact = formatWalletQuantity(value);
  const match = /^(-?)([\d,]+)(?:\.(\d+))?$/.exec(exact);
  if (!match) return exact;
  const sign = match[1];
  const whole = match[2];
  const fraction = match[3] ?? '';
  if (fraction.length <= 6) return exact;
  if (!sign && /^0+$/.test(whole.replaceAll(',', '')) && /^0{6}/.test(fraction) && /[1-9]/.test(fraction.slice(6))) return '<0.000001';
  return sign + whole + '.' + fraction.slice(0, 6) + '…';
}

function WalletQuantity({ value, unit, className = '' }: { value: unknown; unit?: string; className?: string }) {
  const exact = formatWalletQuantity(value);
  const display = formatWalletDisplayQuantity(value);
  const hasExactDetail = display !== exact && exact !== '—';
  return (
    <div className={'inline-flex min-w-0 max-w-full flex-wrap items-baseline gap-x-1 ' + className}>
      <bdi className="min-w-0 max-w-full break-words [overflow-wrap:anywhere] font-mono tabular-nums">{display}</bdi>
      {unit && <span className="shrink-0 font-mono tabular-nums">{unit}</span>}
      {hasExactDetail && (
        <details className={walletAdaptive.walletExact + " min-w-0"}>
          <summary aria-label={'View exact ' + (unit || 'asset') + ' amount'}>Exact</summary>
          <span className={walletAdaptive.walletExactValue}>Exact: <bdi>{exact}{unit ? ' ' + unit : ''}</bdi></span>
        </details>
      )}
    </div>
  );
}

function sumDecimalStrings(values: unknown[]): string {
  const parts = values.map((value) => String(value ?? '0')).map((value) => {
    const [whole = '0', fraction = ''] = value.split('.');
    return { whole: whole || '0', fraction };
  });
  const scale = Math.max(0, ...parts.map((part) => part.fraction.length));
  const total = parts.reduce((sum, part) => sum + BigInt(`${part.whole}${part.fraction.padEnd(scale, '0')}` || '0'), BigInt(0));
  const divisor = BigInt(10) ** BigInt(scale);
  const whole = total / divisor;
  const fraction = scale ? String(total % divisor).padStart(scale, '0').replace(/0+$/, '') : '';
  return fraction ? `${whole}.${fraction}` : String(whole);
}

function optionalSubset(balances: Record<string, unknown>[], field: 'syntheticAvailable' | 'syntheticLocked'): string | null {
  if (!balances.length || balances.some((balance) => typeof balance[field] !== 'string' || !/^[0-9]+(?:\.[0-9]+)?$/.test(balance[field] as string))) return null;
  return sumDecimalStrings(balances.map((balance) => balance[field]));
}

function readAssets(payload: unknown, selectedTab: Tab): WalletAsset[] {
  const root = record(payload);
  const source = Array.isArray(root.assets) ? root.assets : [];
  const supported = new Set((Array.isArray(root.currencies) ? root.currencies : []).map((value) => String(value).trim().toUpperCase()).filter(Boolean));
  const targetScope = selectedTab === 'Overview' ? null : selectedTab === 'Funding' ? 'MAIN' : selectedTab === 'Binary' ? 'BINARY' : selectedTab.toUpperCase();
  return source.flatMap((value) => {
    const asset = record(value);
    const symbol = String(asset.asset ?? '').trim().toUpperCase();
    if (!symbol) return [];
    const scopes = record(asset.scopes);
    let scopedBalances = (targetScope ? [[targetScope, scopes[targetScope]] as const] : Object.entries(scopes))
      .filter((entry): entry is readonly [string, Record<string, unknown>] => Boolean(entry[1]))
      .map(([scope, balance]) => [scope, record(balance)] as const)
      .filter(([, balance]) => balance.accountExists === true);
    // Overview totals represent ordinary portfolio value. If an older API
    // projection cannot split the BINARY partition, exclude that scope instead
    // of accidentally valuing modeled research funds as withdrawable wealth.
    if (selectedTab === 'Overview') {
      scopedBalances = scopedBalances.filter(([scope, balance]) =>
        scope !== 'BINARY' || standardBinaryBalance(balance) !== null,
      );
    }
    const balances = scopedBalances.map(([, balance]) => balance);
    const currencyCatalogEntry = supported.has(symbol);
    if (!balances.length && !(selectedTab === 'Overview' && currencyCatalogEntry)) return [];
    const ordinaryAvailable = scopedBalances.map(([scope, balance]) =>
      selectedTab === 'Overview' && scope === 'BINARY'
        ? standardBinaryBalance(balance)!.available
        : balance.available,
    );
    const ordinaryLocked = scopedBalances.map(([scope, balance]) =>
      selectedTab === 'Overview' && scope === 'BINARY'
        ? standardBinaryBalance(balance)!.locked
        : balance.locked,
    );
    const available = balances.length ? sumDecimalStrings(ordinaryAvailable) : null;
    const locked = balances.length ? sumDecimalStrings(ordinaryLocked) : null;
    const total = balances.length ? sumDecimalStrings([...ordinaryAvailable, ...ordinaryLocked]) : null;
    const syntheticAvailable = targetScope === 'BINARY' ? optionalSubset(balances, 'syntheticAvailable') : null;
    const syntheticLocked = targetScope === 'BINARY' ? optionalSubset(balances, 'syntheticLocked') : null;
    return [{
      name: symbol,
      displayName: String(asset.name ?? symbol),
      iconUrl: typeof asset.logo === 'string' ? asset.logo : null,
      available, locked, total, syntheticAvailable, syntheticLocked, accountExists: balances.length > 0, category: assetMeta(symbol)?.category ?? (symbol === 'USDT' ? 'Crypto' : undefined),
    }];
  });
}
type PortfolioValuation = { available: string; locked: string; total: string; state: 'LIVE' | 'STALE' | 'UNAVAILABLE'; unpriced: number };
type WalletQuote = ReturnType<typeof useMarketData>['marketPairs'][number];
type DepositDestination = { asset?: unknown; network?: unknown; networkName?: unknown; depositAddressId?: unknown; address?: unknown };

function mergeMarketAssets(walletAssets: WalletAsset[], markets: WalletQuote[], includeUsdt: boolean): WalletAsset[] {
  const merged = new Map(walletAssets.map((asset) => [asset.name.toUpperCase(), asset]));
  for (const market of markets) {
    const symbol = market.displaySymbol.trim().toUpperCase();
    if (!symbol) continue;
    const current = merged.get(symbol);
    merged.set(symbol, current
      ? { ...current, category: market.category, marketListed: true }
      : {
          name: symbol,
          displayName: market.name || symbol,
          iconUrl: null,
          available: null,
          locked: null,
          total: null,
          accountExists: false,
          marketListed: true,
          category: market.category,
        });
  }
  if (includeUsdt && !merged.has('USDT')) {
    merged.set('USDT', {
      name: 'USDT',
      displayName: 'Tether',
      iconUrl: null,
      available: null,
      locked: null,
      total: null,
      accountExists: false,
      category: 'Crypto',
    });
  }
  return [...merged.values()];
}

function mergeDepositAssets(walletAssets: WalletAsset[], destinations: DepositDestination[]): WalletAsset[] {
  const merged = new Map(walletAssets.map((asset) => [asset.name.toUpperCase(), asset]));
  for (const destination of destinations) {
    const symbol = typeof destination.asset === 'string' ? destination.asset.trim().toUpperCase() : '';
    if (!symbol || typeof destination.network !== 'string' || !destination.network.trim()
      || typeof destination.depositAddressId !== 'string' || !destination.depositAddressId.trim()
      || typeof destination.address !== 'string' || !destination.address.trim()) continue;
    const current = merged.get(symbol);
    const networkLabel = typeof destination.networkName === 'string' && destination.networkName.trim()
      ? destination.networkName.trim()
      : destination.network.trim();
    if (current) {
      merged.set(symbol, {
        ...current,
        depositSupported: true,
        depositNetworks: [...new Set([...(current.depositNetworks ?? []), networkLabel])],
      });
      continue;
    }
    const asset = assetMeta(symbol);
    merged.set(symbol, {
      name: symbol,
      displayName: asset?.name ?? symbol,
      iconUrl: null,
      available: null,
      locked: null,
      total: null,
      accountExists: false,
      category: asset?.category ?? (symbol === 'USDT' ? 'Crypto' : undefined),
      depositSupported: true,
      depositNetworks: [networkLabel],
    });
  }
  return [...merged.values()];
}

function estimatePortfolio(assets: WalletAsset[], currencies: unknown, quotes: WalletQuote[]): PortfolioValuation {
  const supported = Array.isArray(currencies) && currencies.some((value) => String(value).toUpperCase() === 'USDT');
  let available = 0; let locked = 0; let total = 0; let unpriced = 0; let stale = false;
  for (const asset of assets) {
    const nativeTotal = Number(asset.total ?? 0);
    if (!Number.isFinite(nativeTotal) || nativeTotal <= 0) continue;
    let price: number | null = null;
    if (asset.name.toUpperCase() === 'USDT' && supported) price = 1;
    else {
      const quote = quotes.find((item) => item.symbol.replaceAll('/', '').toUpperCase() === `${asset.name.toUpperCase()}USDT` || item.pair.replaceAll('/', '').toUpperCase() === `${asset.name.toUpperCase()}USDT`);
      if (quote?.dataState === 'LIVE' && quote.price !== null && Number.isFinite(quote.price) && quote.price > 0) price = quote.price;
      else if (quote?.dataState === 'STALE') stale = true;
    }
    if (price === null) { unpriced += 1; continue; }
    const availableAmount = Number(asset.available ?? 0);
    const lockedAmount = Number(asset.locked ?? 0);
    if (Number.isFinite(availableAmount)) available += availableAmount * price;
    if (Number.isFinite(lockedAmount)) locked += lockedAmount * price;
    total += nativeTotal * price;
  }
  const format = (amount: number) => `${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDT`;
  return { available: format(available), locked: format(locked), total: format(total), state: unpriced === 0 ? 'LIVE' : stale ? 'STALE' : 'UNAVAILABLE', unpriced };
}

function isActivityIdentifier(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function readActivities(payload: unknown): Activity[] {
  const root = record(payload);
  const source = Array.isArray(payload) ? payload : root.activities;
  if (!Array.isArray(source)) throw new Error('Wallet activity collection is unavailable.');
  const activities = source.flatMap((value) => {
    const item = record(value);
    const id = item.activityId ?? item.id;
    if (!isActivityIdentifier(id)) return [];
    const ledgerId = isActivityIdentifier(item.ledgerPostingId) ? item.ledgerPostingId
      : isActivityIdentifier(item.ledgerCorrelationId) ? item.ledgerCorrelationId : undefined;
    if (!ledgerId && !isActivityIdentifier(item.type)) throw new Error('Wallet activity row lacks ledger identity or activity type.');
    let details: Record<string, unknown> = {};
    if (typeof item.details === 'string') {
      try { details = record(JSON.parse(item.details)); } catch { details = {}; }
    } else {
      details = record(item.details);
    }
    const isBinarySettlement = item.type === 'BINARY_SETTLEMENT' || item.type === 'BINARY_PAYOUT';
    const fundingProvenance = isBinarySettlement
      && ['STANDARD', 'MIXED', 'SYNTHETIC'].includes(String(details.fundingProvenance))
      ? details.fundingProvenance as Activity['fundingProvenance']
      : undefined;
    const simulatedOutcome = fundingProvenance === 'SYNTHETIC' && details.simulatedOutcome === true;
    const simulationMode = simulatedOutcome && typeof details.simulationMode === 'string'
      && ['normal', 'forced_win', 'forced_loss'].includes(details.simulationMode)
      ? details.simulationMode
      : undefined;
    return [{
      id, ...(ledgerId ? { ledgerId } : {}), type: item.type, asset: item.asset, amount: item.amount, status: item.status, createdAt: item.createdAt,
      ...(fundingProvenance ? { fundingProvenance, syntheticStake: typeof details.syntheticStake === 'string' ? details.syntheticStake : undefined } : {}),
      ...(simulatedOutcome ? { simulatedOutcome: true, ...(simulationMode ? { simulationMode } : {}) } : {}),
    }];
  });
  if (activities.length !== source.length) throw new Error('Wallet activity rows are missing their Activity identifier.');
  return activities;
}

type ReadState = 'LOADING' | 'LIVE' | 'STALE' | 'UNAVAILABLE' | 'ERROR';

async function readAuthority<T>(endpoint: string, parse: (data: unknown) => T, signal: AbortSignal): Promise<T> {
  const response = await api.get<WalletControllerGetActivityResponse>(endpoint, { signal });
  return parse(response.data);
}

function assetMeta(name: string) { return findAsset(name) ?? ASSET_REGISTRY.find((asset) => asset.symbol.toLowerCase() === name.toLowerCase()); }

function activityTypeLabel(value: unknown) {
  const type = String(value ?? '').toUpperCase();
  if (type.includes('BINARY_SETTLEMENT')) return 'Options settlement';
  if (type.includes('BINARY_PAYOUT')) return 'Options payout';
  if (type.includes('LOAN_REPAYMENT')) return 'Loan repayment';
  if (type.includes('LOAN_DISBURSEMENT')) return 'Loan disbursement';
  if (type.includes('DEPOSIT')) return 'Deposit';
  if (type.includes('WITHDRAW')) return 'Withdrawal';
  if (type.includes('WALLET_ACCOUNT_TRANSFER') || type.includes('INTERNAL_TRANSFER') || type.includes('TRANSFER')) return 'Transfer';
  if (type.includes('CONVERT') || type.includes('CONVERSION')) return 'Conversion';
  if (type.includes('GATE2_SPOT_ORDER') || type.includes('SPOT_ORDER')) return 'Spot order';
  if (type.includes('GATE2_SPOT_TRADE') || type.includes('SPOT_TRADE')) return 'Spot trade';
  if (type.includes('BINARY') || type.includes('OPTION')) return 'Options activity';
  if (type.includes('MINING')) return 'Mining activity';
  if (type.includes('LOAN') || type.includes('REPAY')) return 'Loan activity';
  return 'Wallet activity';
}

function activityTypeIcon(value: unknown) {
  const type = String(value ?? '').toUpperCase();
  if (type.includes('DEPOSIT')) return ArrowDownToLine;
  if (type.includes('WITHDRAW')) return ArrowUpFromLine;
  if (type.includes('TRANSFER')) return ArrowLeftRight;
  if (type.includes('CONVERT')) return RefreshCw;
  return WalletCards;
}

function activityStatus(value: unknown): string | null {
  const status = String(value ?? '').trim().toUpperCase();
  const known = new Set(['PENDING', 'PENDING_REVIEW', 'ACCEPTED', 'COMPLETED', 'CONFIRMED', 'FAILED', 'REJECTED', 'CANCELLED', 'CANCELED', 'PROCESSING', 'IN_PROGRESS', 'SUBMITTED', 'QUEUED', 'SETTLED']);
  return known.has(status) ? status : status ? 'STATUS_UPDATE' : null;
}

function activityTimestamp(value: unknown): string | null {
  const raw = text(value);
  const date = new Date(raw);
  if (!raw || raw === '—' || Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function WalletActivityHistory({ state, activities, error }: { state: ReadState; activities: Activity[]; error: string }) {
  return (
    <div id="wallet-activity">
      <Panel className="p-3 sm:p-4">
        <PanelHeading title="Recent activity" action={<History size={18} className="text-[#8C8299]" />} />
        {(state === 'LIVE' || state === 'STALE') && error && <p role="status" className="mb-2 text-xs text-amber-200">{error}</p>}
        {state !== 'LIVE' && state !== 'STALE' ? (
          <DataStatePanel state={state} title="Activity unavailable" message="Activity could not be loaded. Refresh to try again." />
        ) : activities.length === 0 ? (
          <DataStatePanel state="EMPTY" title="No wallet activity yet" message="Your wallet activity will appear here." />
        ) : (
          <div className="divide-y divide-[#2B2037]">
            {activities.map((item) => {
              const Icon = activityTypeIcon(item.type);
              const status = activityStatus(item.status);
              const timestamp = activityTimestamp(item.createdAt);
              return (
                <article key={item.id} className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3 py-3 first:pt-1 last:pb-1">
                  <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full border border-violet-300/15 bg-[#211535] text-[#A78BFA]"><Icon size={18} /></span>
                  <div className="grid min-w-0 gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="min-w-0 text-sm font-semibold text-[#F2ECFA]">{activityTypeLabel(item.type)} · {text(item.asset)}</h3>
                        {status ? <StatusBadge state={status} /> : <span className="rounded-full border border-slate-300/20 px-2 py-1 text-xs text-[#C3BBD0]">Status unavailable</span>}
                      </div>
                      <time dateTime={timestamp ?? undefined} className="mt-1 block text-xs text-[#8C8299]">
                        <LocalDateTime value={timestamp} format="activity" />
                      </time>
                      {(item.fundingProvenance || item.simulatedOutcome) && (
                        <p className="mt-1 text-xs text-[#CFC4FF]">
                          {item.simulatedOutcome
                            ? 'Simulated research outcome · synthetic funds'
                            : item.fundingProvenance === 'SYNTHETIC'
                              ? 'Synthetic research funds'
                              : item.fundingProvenance === 'MIXED'
                                ? 'Mixed funding · includes synthetic funds'
                                : 'Standard funds'}
                        </p>
                      )}
                    </div>
                    <WalletQuantity value={item.amount} unit={text(item.asset) === '—' ? undefined : text(item.asset)} className="break-normal text-sm font-semibold text-[#F2ECFA] sm:justify-self-end sm:text-right" />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}

function useWalletSession() {
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  useEffect(() => {
    const sync = () => {
      setUserId(sessionPrincipalId());
      setSessionGeneration(getSessionGeneration());
      setSessionChecked(true);
    };
    sync();
    window.addEventListener('nexi:wallet-session', sync);
    return () => window.removeEventListener('nexi:wallet-session', sync);
  }, []);

  return { userId, sessionChecked, sessionGeneration };
}

function useWalletAuthority() {
  const { userId, sessionChecked, sessionGeneration } = useWalletSession();
  const queryClient = useQueryClient();
  const enabled = sessionChecked && Boolean(userId);
  const wallet = useQuery(walletOverviewQueryOptions(userId, enabled));
  const activity = useQuery({
    queryKey: walletQueryKeys.activity(userId),
    queryFn: ({ signal }) => {
      if (sessionGeneration !== getSessionGeneration() || sessionPrincipalId() !== userId) throw new Error('Session changed before activity read');
      return readAuthority('/wallet/activity', readActivities, signal);
    },
    retry: false,
    enabled,
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const loadWallet = useCallback(() => {
    if (!userId) return;
    void invalidateWalletAuthority(queryClient, userId);
  }, [queryClient, userId]);
  const walletDenied = authorizationFailure(wallet.error);
  const activityDenied = authorizationFailure(activity.error);
  const sessionChanged = sessionGeneration !== getSessionGeneration();
  const state: ReadState = !sessionChecked || sessionChanged
    ? 'LOADING'
    : !userId
      ? 'UNAVAILABLE'
      : walletDenied ? 'ERROR' : wallet.data !== undefined
        ? wallet.isError || wallet.isFetching || wallet.isStale ? 'STALE' : 'LIVE'
        : wallet.isPending
          ? 'LOADING'
          : 'ERROR';
  const activityState: ReadState = !sessionChecked || sessionChanged
    ? 'LOADING'
    : !userId
      ? 'UNAVAILABLE'
      : activityDenied ? 'ERROR' : activity.data !== undefined
        ? activity.isError || activity.isFetching || activity.isStale ? 'STALE' : 'LIVE'
        : activity.isPending
          ? 'LOADING'
          : 'ERROR';

  return {
    userId,
    sessionChecked,
    state,
    payload: sessionChanged || walletDenied ? null : wallet.data ?? null,
    activities: sessionChanged || activityDenied ? [] : activity.data ?? [],
    activityState,
    activityError: authorizationFailureMessage(activity.error, 'Activity') ?? (activity.data !== undefined && activityState === 'STALE'
      ? activity.isFetching ? 'Activity is refreshing; showing the last available history.' : 'Activity data is stale; showing the last available history.'
      : ''),
    error: !userId
      ? 'Connect and verify a wallet to load private wallet data.'
      : walletDenied ? authorizationFailureMessage(wallet.error, 'Wallet') ?? 'Wallet access denied.'
      : state === 'STALE'
        ? 'Wallet data is stale; showing the last available account snapshot. Actions are paused until it refreshes.'
        : state === 'ERROR'
          ? 'Wallet data could not be loaded. Refresh to try again.'
          : '',
    loadWallet,
  };
}

function performanceValue(state: ReadState, value: unknown, percent: unknown) {
  if (state !== 'LIVE' && state !== 'STALE') return 'UNAVAILABLE';
  const suffix = percent !== undefined ? ` · ${text(percent)}` : '';
  return `${text(value)}${suffix}`;
}

function WalletPerformance({ root, state }: { root: Record<string, unknown>; state: ReadState }) {
  const metrics = [
    { label: 'P/L', value: root.pnl ?? root.profitLoss ?? root.profitAndLoss, percent: root.pnlPercent ?? root.profitLossPercent ?? root.profitAndLossPercent },
    { label: 'Total return', value: root.totalReturn ?? root.allTimeReturn, percent: root.totalReturnPercent ?? root.allTimeReturnPercent },
  ].filter((item) => item.value !== undefined);
  if (!metrics.length) return null;
  return (
    <dl className="mt-2 grid min-w-0 gap-x-4 gap-y-2 border-t border-violet-300/10 pt-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 8rem), 1fr))" }} aria-label="Portfolio performance">
      {metrics.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-xs text-[#C3BBD0]">{item.label}</dt>
          <dd className="mt-0.5 min-w-0 break-words font-mono text-sm leading-snug tabular-nums text-[#48C0CC]">{performanceValue(state, item.value, item.percent)}</dd>
        </div>
      ))}
    </dl>
  );
}
function WalletSummary({ root, state, valuation, authenticated, action, onSelect, freshnessNotice }: { root: Record<string, unknown>; state: ReadState; valuation: PortfolioValuation; authenticated: boolean; action: Action | null; onSelect: (action: Action) => void; freshnessNotice: string }) {
  const total = state === 'LIVE' || state === 'STALE' ? valuation.total : 'UNAVAILABLE';
  const available = state === 'LIVE' || state === 'STALE' ? valuation.available : 'UNAVAILABLE';
  const locked = state === 'LIVE' || state === 'STALE' ? valuation.locked : 'UNAVAILABLE';
  const actionsEnabled = authenticated && state === 'LIVE';
  return (
    <section aria-label="Wallet balance and actions">
      <Panel className="min-w-0 p-3 sm:p-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.10em] text-[#C3BBD0]">
            <WalletCards size={16} className="shrink-0 text-[#48C0CC]" /> Wallet balance
          </h2>
          {valuation.state !== 'LIVE' && <StatusBadge state={valuation.state} />}
        </div>
        <p className="mt-1 text-xs leading-5 text-[#8C8299]">Estimated value · USDT.</p>
        {freshnessNotice && <p role="status" className="mt-2 rounded-lg border border-amber-300/25 bg-amber-300/5 px-3 py-2 text-xs leading-5 text-amber-100">{freshnessNotice}</p>}
        {valuation.unpriced > 0 && <p className="text-xs leading-5 text-[#8C8299]">Excludes {valuation.unpriced} asset{valuation.unpriced === 1 ? '' : 's'} without a current price.</p>}
        <div className="mt-2 min-w-0" aria-label="Estimated wallet portfolio value in USDT">
          <p className="text-xs font-medium text-[#C3BBD0]">Total</p>
          <p className="mt-1 min-w-0 break-words [overflow-wrap:anywhere] font-mono text-[length:var(--nexi-balance-size)] font-semibold leading-snug tabular-nums text-[#48C0CC]">{total}</p>
          <dl className="mt-2 grid min-w-0 grid-cols-2 gap-x-3 gap-y-1 border-t border-violet-300/10 pt-2">
            <div className="min-w-0"><dt className="text-xs text-[#C3BBD0]">Available</dt><dd className="mt-0.5 min-w-0 break-words [overflow-wrap:anywhere] font-mono text-base leading-snug tabular-nums text-[#48C0CC]">{available}</dd></div>
            <div className="min-w-0"><dt className="text-xs text-[#C3BBD0]">Locked</dt><dd className="mt-0.5 min-w-0 break-words [overflow-wrap:anywhere] font-mono text-base leading-snug tabular-nums text-[#48C0CC]">{locked}</dd></div>
          </dl>
        </div>
        <WalletPerformance root={root} state={state} />
        <div className={`mt-3 border-t border-violet-300/10 pt-2 ${walletAdaptive.actionContainer}`}>
          <h3 className="mb-2 text-sm font-semibold text-[#F2ECFA]">Quick actions</h3>
          <div className={`grid min-w-0 gap-2 ${walletAdaptive.actionGrid}`}>
            {(['Deposit', 'Withdraw', 'Transfer', 'Convert'] as Action[]).map((item) => <WalletActionButton key={item} item={item} action={action} enabled={actionsEnabled} onSelect={onSelect} />)}
          </div>
          <button type="button" onClick={() => document.getElementById('wallet-activity')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })} className="mt-1 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-xs font-semibold text-[#C3BBD0] hover:bg-[#2A1742] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA]">
            <Clock3 size={16} className="shrink-0" /> View activity
          </button>
        </div>
      </Panel>
    </section>
  );
}

function assetLabel(asset: ReturnType<typeof assetMeta>, key: 'id' | 'symbol' | 'displaySymbol' | 'name', fallback: string) {
  return asset?.[key] ?? fallback;
}

function WalletAssetRow({ item, tab }: { item: WalletAsset; tab: Tab }) {
  const asset = assetMeta(item.name);
  const symbol = assetLabel(asset, 'displaySymbol', item.name);
  const iconItem = {
    assetId: assetLabel(asset, 'id', item.name),
    symbol: assetLabel(asset, 'symbol', item.name),
    displaySymbol: symbol,
    name: asset?.name ?? item.displayName,
    iconUrl: item.iconUrl,
  };
  const hasBalance = item.accountExists;

  return (
    <div className={'grid min-w-0 gap-x-3 gap-y-2 border-b border-[#2B2037] bg-transparent px-3 py-3 sm:px-4 last:border-b-0 ' + walletAdaptive.assetRow}>
      <div className={'flex min-w-0 items-center gap-2 ' + walletAdaptive.assetIdentity}>
        <AssetIcon item={iconItem} />
        <span className="min-w-0">
          <span className="block break-words text-sm font-semibold leading-5">{symbol}</span>
          <span className="block break-words text-xs text-[#8C8299]">{item.displayName}</span>
          {item.depositSupported && <span className="mt-0.5 block text-[11px] leading-4 text-[#48C0CC]">Deposit available</span>}
        </span>
      </div>
      <div className={'min-w-0 ' + walletAdaptive.assetAvailable}>
        <span className={walletAdaptive.assetLabel + " block text-[11px] leading-4 text-[#8C8299]"}>{tab === 'Binary' ? 'Available (aggregate)' : 'Available'}</span>
        {hasBalance ? <WalletQuantity value={item.available} className="text-sm text-[#D9D1E4]" /> : <span className="font-mono text-sm text-[#8C8299]">—</span>}
        {tab === 'Binary' && item.syntheticAvailable !== null && item.syntheticAvailable !== undefined && !/^0+([.]0+)?$/.test(item.syntheticAvailable) && <span className="mt-1 block text-xs text-[#48C0CC]">Synthetic research: {formatWalletDisplayQuantity(item.syntheticAvailable)} {item.name}</span>}
      </div>
      <div className={'min-w-0 ' + walletAdaptive.assetLocked}>
        <span className={walletAdaptive.assetLabel + " block text-[11px] leading-4 text-[#8C8299]"}>{tab === 'Finance' ? 'Committed' : tab === 'Binary' ? 'Locked (aggregate)' : 'Locked'}</span>
        {hasBalance ? <WalletQuantity value={item.locked} className="text-sm text-[#D9D1E4]" /> : <span className="font-mono text-sm text-[#8C8299]">—</span>}
        {tab === 'Binary' && item.syntheticLocked !== null && item.syntheticLocked !== undefined && !/^0+([.]0+)?$/.test(item.syntheticLocked) && <span className="mt-1 block text-xs text-[#48C0CC]">Synthetic research: {formatWalletDisplayQuantity(item.syntheticLocked)} {item.name}</span>}
      </div>
      <div className={'min-w-0 ' + walletAdaptive.assetTotal}>
        <span className={walletAdaptive.assetLabel + " block text-[11px] leading-4 text-[#8C8299]"}>{tab === 'Binary' ? 'Total (aggregate)' : 'Total'}</span>
        {hasBalance ? <WalletQuantity value={item.total} unit={symbol} className="text-sm font-semibold leading-5 text-[#F5F7FB]" /> : <span className="font-mono text-sm text-[#8C8299]">—</span>}
      </div>
    </div>
  );
}

function WalletActionButton({ item, action, enabled, onSelect }: { item: Action; action: Action | null; enabled: boolean; onSelect: (action: Action) => void }) {
  const Icon = actionIcons[item];
  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={() => onSelect(item)}
      aria-label={`${item}${enabled ? '' : ' unavailable'}`}
      className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 py-2 text-center text-xs font-semibold ${action === item ? 'border-[#8B5CF6] bg-[#2A1742]' : 'border-[#2B2037] bg-[#171022]'} disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <Icon size={18} className="shrink-0 text-[#48C0CC]" />
      <span className="min-w-0 break-words">{item}</span>
    </button>
  );
}


function WalletAccountTabs({ tab, onTabChange }: { tab: Tab; onTabChange: (tab: Tab) => void }) {
  const railRef = useRef<HTMLDivElement>(null);
  const previousTab = useRef(tab);

  useEffect(() => {
    if (previousTab.current === tab) return;
    previousTab.current = tab;
    const rail = railRef.current;
    const active = rail?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!rail || !active) return;
    const railBounds = rail.getBoundingClientRect();
    const selectedBounds = active.getBoundingClientRect();
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (selectedBounds.left < railBounds.left) {
      rail.scrollBy({ left: selectedBounds.left - railBounds.left - 8, behavior });
    } else if (selectedBounds.right > railBounds.right) {
      rail.scrollBy({ left: selectedBounds.right - railBounds.right + 8, behavior });
    }
  }, [tab]);

  return (
    <section aria-label="Wallet account scopes">
      <Panel className="p-1.5 sm:p-2">
        <div ref={railRef} className="nexi-scroll-rail flex min-w-0 gap-1.5 overflow-x-auto pb-1" role="group" aria-label="Wallet account scopes">
          {tabs.map((item) => <SegmentedButton key={item} active={tab === item} onClick={() => onTabChange(item)}>{item === 'Binary' ? 'Options' : item}</SegmentedButton>)}
        </div>
      </Panel>
    </section>
  );
}
function WalletAccountPanel({ tab }: { tab: Tab }) {
  if (tab !== 'Finance') return null;
  return <Panel className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4"><div><p className="text-sm font-semibold">Finance commitments and loans</p><p className="mt-1 text-xs text-[#8C8299]">Committed or locked funds are not available to transfer. Loan balances and repayment terms remain tied to loan records.</p></div><Link href="/dashboard/loans" className="inline-flex min-h-11 items-center rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-[#CFC4FF] hover:bg-[#2A1742]">Review loan obligations</Link></Panel>;
}

function WalletAssets({ tab, category, onCategoryChange, state, userId, error, visibleAssets, marketCatalogUnavailable, depositCatalogUnavailable, search, onSearchChange }: { tab: Tab; category: Category; onCategoryChange: (category: Category) => void; state: ReadState; userId: string | null; error: string; visibleAssets: WalletAsset[]; marketCatalogUnavailable: boolean; depositCatalogUnavailable: boolean; search: string; onSearchChange: (value: string) => void }) {
  const includesMarketOnly = tab === 'Overview' && visibleAssets.some((asset) => !asset.accountExists);
  return (
    <Panel className="p-3 sm:p-4">
      <PanelHeading title={tab === 'Overview' ? 'All account assets' : (tab === 'Binary' ? 'Options' : tab) + ' assets'} />
      <div className="flex min-w-0 flex-col gap-3">
        <div className="nexi-scroll-rail flex min-w-0 gap-2 overflow-x-auto pb-1" role="group" aria-label="Asset categories">
          {assetCategories.map((item) => (
            <button key={item} type="button" aria-pressed={category === item} onClick={() => onCategoryChange(item)} className={'min-h-11 shrink-0 rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA] ' + (category === item ? 'border-[#8B5CF6] bg-[#3A1B72] text-white' : 'border-[#2B2037] bg-[#171022] text-[#C3BBD0] hover:bg-[#2A1742]')}>
              {item}
            </button>
          ))}
        </div>
        <label className="block min-w-0 text-xs text-[#C3BBD0]">
          Search assets
          <input type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Name or symbol" className="nexi-input mt-1 min-h-[44px] w-full px-3 text-base sm:text-sm" />
        </label>
      </div>
      {includesMarketOnly && <p className="mt-2 text-xs leading-5 text-[#8C8299]">A dash means no balance is available.</p>}
      {tab === 'Overview' && marketCatalogUnavailable && (
        <p role="status" className="mt-2 text-xs text-amber-200">Market prices are unavailable; wallet balances are still shown.</p>
      )}
      {tab === 'Funding' && depositCatalogUnavailable && (
        <p role="status" className="mt-2 text-xs text-amber-200">Deposit options are unavailable right now.</p>
      )}
      {(state === 'LIVE' || state === 'STALE') && error && <p role="status" className="mt-2 text-xs text-amber-200">{error}</p>}
      {state !== 'LIVE' && state !== 'STALE' ? (
        <DataStatePanel state={state} title={userId ? 'Wallet data unavailable' : 'Wallet is locked'} message={error || 'No authenticated wallet session is available.'} />
      ) : visibleAssets.length === 0 ? (
        <DataStatePanel state="UNAVAILABLE" title="No asset data for this filter" message="No matching wallet assets are available right now." />
      ) : (
        <div className={walletAdaptive.assetContainer + " mt-3 min-w-0"}>
          <div className={walletAdaptive.assetHeader + " gap-3 bg-[#171022] px-4 py-2 text-xs uppercase tracking-[0.12em] text-[#8C8299]"}>
            <span>Asset</span><span className="text-right">{tab === 'Binary' ? 'Available (aggregate)' : 'Available'}</span><span className="text-right">{tab === 'Finance' ? 'Committed' : tab === 'Binary' ? 'Locked (aggregate)' : 'Locked'}</span><span className="text-right">{tab === 'Binary' ? 'Total (aggregate)' : 'Total'}</span>
          </div>
          <div className="mt-1.5 space-y-1.5">{visibleAssets.map((item) => <WalletAssetRow key={item.name} item={item} tab={tab} />)}</div>
        </div>
      )}
    </Panel>
  );
}

export default function WalletPage() {
  const [tab, setTab] = useState<Tab>('Overview');
  const [category, setCategory] = useState<Category>('All');
  const [assetSearch, setAssetSearch] = useState('');
  const { userId, sessionChecked, state, payload, activities, activityState, activityError, error, loadWallet } = useWalletAuthority();
  const { marketPairs, metal, shares, forex, loading: marketLoading, error: marketError } = useMarketData();
  const [action, setAction] = useState<Action | null>(null);
  const [currency, setCurrency] = useState('');
  const [optionsReturn, setOptionsReturn] = useState<string | null>(null);
  const fundingActionOpened = useRef(false);
  const depositDestinationsQuery = useQuery(walletDepositDestinationsQueryOptions(userId, tab === 'Funding' && sessionChecked && Boolean(userId)));
  const depositDestinations: DepositDestination[] = depositDestinationsQuery.isError || depositDestinationsQuery.isFetching ? [] : depositDestinationsQuery.data ?? [];
  const depositCatalogError = tab === 'Funding' && Boolean(userId) && depositDestinationsQuery.isError;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('from') !== 'options') return;
    const symbol = params.get('symbol');
    if (!symbol || !/^[A-Za-z0-9./_-]{1,30}$/.test(symbol)) return;
    const back = new URLSearchParams({ symbol });
    const stake = params.get('stake');
    const duration = Number(params.get('duration'));
    if (stake && /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(stake) && Number(stake) > 0) back.set('stake', stake);
    if (Number.isInteger(duration) && duration > 0 && duration <= 3600) back.set('duration', String(duration));
    back.set('side', params.get('side') === 'SHORT' ? 'SHORT' : 'LONG');
    setOptionsReturn(`/dashboard/binary?${back.toString()}`);
    setTab('Binary');
  }, []);

  useEffect(() => {
    if (!optionsReturn || !userId || state !== 'LIVE' || fundingActionOpened.current) return;
    fundingActionOpened.current = true;
    setCurrency('USDT');
    setAction('Transfer');
  }, [optionsReturn, userId, state]);

  const root = record(payload);
  const binaryStandardAvailableByAsset = useMemo(() => {
    const assets = Array.isArray(root.assets) ? root.assets : [];
    return Object.fromEntries(assets.flatMap((value) => {
      const asset = record(value);
      const symbol = typeof asset.asset === 'string' ? asset.asset.trim().toUpperCase() : '';
      if (!symbol) return [];
      const scopes = record(asset.scopes);
      const ordinary = standardBinaryBalance(record(scopes.BINARY));
      return [[symbol, ordinary?.available ?? null]];
    })) as Record<string, string | null>;
  }, [payload]);
  const allMarketPairs = useMemo(() => [...marketPairs, ...metal, ...shares, ...forex], [marketPairs, metal, shares, forex]);
  const marketCatalogRows = useMemo(() => !marketLoading && !marketError ? allMarketPairs.filter((item) => item.source !== 'fallback') : [], [allMarketPairs, marketLoading, marketError]);
  const supportedUsdt = Array.isArray(root.currencies) && root.currencies.some((value) => String(value).trim().toUpperCase() === 'USDT');
  const walletScopedAssets = useMemo(() => readAssets(payload, tab), [payload, tab]);
  const assets = useMemo(() => {
    if (tab === 'Funding') return mergeDepositAssets(walletScopedAssets, depositDestinations);
    return tab === 'Overview'
      ? mergeMarketAssets(walletScopedAssets, marketCatalogRows, supportedUsdt)
      : walletScopedAssets;
  }, [walletScopedAssets, tab, marketCatalogRows, supportedUsdt, depositDestinations]);
  const overviewAssets = useMemo(() => readAssets(payload, 'Overview'), [payload]);
  const fundingBalances = useMemo(() => readAssets(payload, 'Funding').filter((asset) => asset.accountExists).map((asset) => ({ asset: asset.name, available: String(asset.available ?? '0') })), [payload]);
  const valuation = useMemo(() => estimatePortfolio(overviewAssets, root.currencies, allMarketPairs), [overviewAssets, root.currencies, allMarketPairs]);
  const visibleAssets = useMemo(() => {
    const query = assetSearch.trim().toLowerCase();
    return assets.filter((item) => (category === 'All' || (item.category ?? assetMeta(item.name)?.category) === category)
      && (!query || `${item.name} ${item.displayName}`.toLowerCase().includes(query)));
  }, [assets, category, assetSearch]);
  const authenticated = Boolean(userId);
  const currencies = useMemo(() => walletScopedAssets.map((asset) => ({ symbol: asset.name })), [walletScopedAssets]);
  const transferCurrencies = useMemo(() => Array.isArray(root.currencies) ? root.currencies.map((symbol) => ({ symbol: String(symbol).toUpperCase() })) : currencies, [root.currencies, currencies]);
  const [conversionRefreshKey, setConversionRefreshKey] = useState(0);
  const conversionPairsQuery = useQuery(walletConversionPairsQueryOptions(
    userId,
    conversionRefreshKey,
    action === 'Convert' && authenticated && Boolean(userId),
  ));
  const conversionPairState: 'IDLE' | 'LOADING' | 'READY' | 'ERROR' = action !== 'Convert' || !authenticated || !userId
    ? 'IDLE'
    : conversionPairsQuery.isError
      ? 'ERROR'
      : conversionPairsQuery.isFetching || conversionPairsQuery.isPending
        ? 'LOADING'
        : conversionPairsQuery.data !== undefined ? 'READY' : 'LOADING';
  const conversionPairs = conversionPairState === 'READY' ? conversionPairsQuery.data ?? [] : [];

  const selectAction = (next: Action) => {
    setAction(next);
    if (next !== 'Convert') setCurrency(currencies[0]?.symbol ?? '');
  };


  if (sessionChecked && !authenticated) {
    return <PageShell><div className="mx-auto max-w-xl pt-8 sm:pt-14"><Panel className="p-5 text-center sm:p-7"><div className="mx-auto max-w-sm"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#48C0CC]">Protected wallet</p><h1 className="mt-2 text-xl font-semibold text-white">Verify your Ethereum wallet</h1><p className="mt-2 text-sm leading-6 text-[#8C8299]">Explore markets without signing in. Connect and verify your wallet to view balances and use wallet services.</p><div className="mx-auto mt-5 max-w-xs"><WalletConnectControl compact /></div></div></Panel></div></PageShell>;
  }

  return <PageShell>
    <header className="mx-auto mb-3 flex max-w-7xl items-center justify-between gap-3 pl-14 sm:pl-0">
      <div className="min-w-0"><h1 className="break-words text-xl font-semibold tracking-tight gradient-text sm:text-2xl">Wallet</h1></div>
      <div className="flex shrink-0 items-center gap-2">{optionsReturn && <Link href={optionsReturn} className="inline-flex min-h-11 items-center rounded-lg border border-violet-300/20 px-3 text-xs font-semibold text-[#CFC4FF]">Return to Options</Link>}<SecondaryButton onClick={() => void loadWallet()}><RefreshCw size={15} className="sm:mr-2" /><span className="sr-only sm:not-sr-only">Refresh</span></SecondaryButton></div>
    </header>
    <WalletDashboardLayout>
      <WalletSummary root={root} state={state} valuation={valuation} authenticated={authenticated} action={action} onSelect={selectAction} freshnessNotice={state === 'STALE' ? error : ''} />
      <WalletAccountTabs tab={tab} onTabChange={setTab} />
      <section className="min-w-0"><div className="min-w-0 space-y-3">
        <WalletAccountPanel tab={tab} />
        <WalletAssets tab={tab} category={category} onCategoryChange={setCategory} state={state} userId={userId} error={error} visibleAssets={visibleAssets} marketCatalogUnavailable={marketError} depositCatalogUnavailable={depositCatalogError} search={assetSearch} onSearchChange={setAssetSearch} />
        <WalletActivityHistory state={activityState} activities={activities} error={activityError} />
      </div></section>
      <DepositModal isOpen={action === 'Deposit'} onClose={() => setAction(null)} currencies={currencies} selectedCurrency={currency} onSelectCurrency={setCurrency} onCompleted={loadWallet} />
      <WithdrawModal isOpen={action === 'Withdraw'} onClose={() => setAction(null)} currencies={currencies} selectedCurrency={currency} onSelectCurrency={setCurrency} onCompleted={loadWallet} />
      <TransferModal isOpen={action === 'Transfer'} onClose={() => setAction(null)} currencies={transferCurrencies} selectedCurrency={currency} onSelectCurrency={setCurrency} binaryStandardAvailableByAsset={binaryStandardAvailableByAsset} initialDestinationScope={optionsReturn ? 'BINARY' : undefined} onCompleted={loadWallet} />
      <ConvertModal isOpen={action === 'Convert'} onClose={() => setAction(null)} eligiblePairs={conversionPairs} fundingBalances={fundingBalances} walletReadState={state === 'STALE' ? 'ERROR' : state} eligibilityStatus={conversionPairState} onRetryEligibility={() => setConversionRefreshKey((current) => current + 1)} selectedCurrency={currency} onCompleted={loadWallet} />
    </WalletDashboardLayout>
  </PageShell>;
}
