'use client';

import { getSessionGeneration } from '../../lib/auth-session';
import { setDataAttributePresence } from '../../lib/data-attribute-presence';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, Clock3, Eye, EyeOff, History, RefreshCw, WalletCards } from 'lucide-react';
import api, { preparePublicWalletRead, recoverPublicSession } from '../../lib/api';
import type { WalletControllerGetActivityResponse } from '../../../../shared/contracts/generated';
import { authorizationFailure } from '../../lib/query-error-state';
import { readPendingEconomicIntent } from '../../lib/pending-economic-intent';
import { sessionPrincipalId } from '../../lib/wallet-auth';
import { invalidateWalletAuthority, walletOverviewQueryOptions, walletQueryKeys } from '../../lib/wallet-queries';
import { walletConversionPairsQueryOptions, walletDepositDestinationsQueryOptions } from '../../lib/wallet-reference-queries';
import { useFreshMarketData } from '../../hooks/useMarketData';
import { authoritativeValue } from '../../lib/product-states';
import { sumVerifiedWalletBalances } from '../../lib/verified-wallet-balance';
import { displaySpendableAmount } from './components/wallet-display-amount';
import { ASSET_REGISTRY, findAsset, type AssetCategory } from '../../lib/asset-registry';
import AssetIcon from '../../components/AssetIcon';
import LocalDateTime from '../../components/LocalDateTime';
import { useLocale } from '../../state/LocaleProvider';
import WalletConnectControl from '../../components/WalletConnectControl';
import ModalSurface from '../../components/ModalSurface';
import DepositModal from './components/DepositModal';
import TransferModal from './components/TransferModal';
import WithdrawModal from './components/WithdrawModal';
import ConvertModal from './components/ConvertModal';
import { toast } from 'sonner';
import { hapticFeedback } from '../../lib/haptics';
import WalletRecoveryCard, { type WalletRecoveryAction } from './components/WalletRecoveryCard';
import { DataStatePanel, PageShell, Panel, PanelHeading, StatusBadge, SegmentedButton } from '../../components/PagePrimitives';
import WalletDashboardLayout from './components/WalletDashboardLayout';
import walletAdaptive from './wallet-adaptive.module.css';

type Tab = 'Overview' | 'Funding' | 'Spot' | 'Margin' | 'Binary' | 'Finance';
type Action = WalletRecoveryAction;
const walletRecoveryDefinitions: Array<{ intentKind: string; action: Action }> = [
  { intentKind: 'deposit-claim', action: 'Deposit' },
  { intentKind: 'withdrawal', action: 'Withdraw' },
  { intentKind: 'transfer', action: 'Transfer' },
  { intentKind: 'conversion', action: 'Convert' },
];
type WalletRecoverySnapshot = { principal: string; generation: number; actions: Action[]; savedAtByAction?: Partial<Record<Action, string>> };

function visibleWalletRecoveryActions(snapshot: WalletRecoverySnapshot | null, principal: string | null, generation: number, currentPrincipal: string | null, currentGeneration: number): Action[] {
  return snapshot && principal !== null && snapshot.principal === principal && principal === currentPrincipal
    && snapshot.generation === generation && generation === currentGeneration ? snapshot.actions : [];
}

type Category = 'All' | AssetCategory;
type WalletAsset = { name: string; displayName: string; iconUrl: string | null; available: unknown; locked: unknown; total: unknown; accountExists: boolean; verifiedEmpty?: boolean; category?: AssetCategory; marketListed?: boolean; depositSupported?: boolean; depositNetworks?: string[] };
type ActivityPosting = { id: string; asset: string; kind: string; amount: string; availableDelta: string; lockedDelta: string; scope: string; referenceType: string; referenceId: string; idempotencyKey: string; correlationId: string; createdAt: unknown };
type ActivityTransferScopes = { sourceScope?: string; destinationScope?: string; sourceAccountId?: string; destinationAccountId?: string };
type WithdrawalSettlement = { provenance: 'MANUAL_PAYMENT_VERIFIED' | 'DETERMINISTIC_TEST_NON_LIVE' | 'UNKNOWN'; txHash?: string ; paidAmount?: string; fee?: string; reservedAmount?: string; network?: string };
type WithdrawalAccounting = { amount: string; fee: string; totalDebit: string };
type Activity = { withdrawalApprovedInternally?: boolean; withdrawalApprovalRecordedOnly?: boolean; withdrawalAccounting?: WithdrawalAccounting; withdrawalSettlement?: WithdrawalSettlement; id: string; ledgerId?: string; type: unknown; status: unknown; referenceType?: string; referenceId?: string; ledgerCorrelationId?: string; asset: unknown; amount: unknown; createdAt: unknown; relatedLedgerPostings?: ActivityPosting[]; transferScopes?: ActivityTransferScopes; simulatedOutcome?: boolean; simulationMode?: string; conversion?: { toAsset: string; outputAmount: string; accountScope?: 'MAIN' | 'SPOT' } };
type WalletActivityPage = { activities: Activity[]; hasMore: boolean; nextCursor: string | null };

const tabs: Tab[] = ['Overview', 'Funding', 'Spot', 'Margin', 'Binary', 'Finance'];
const actionIcons: Record<Action, typeof ArrowDownToLine> = { Deposit: ArrowDownToLine, Withdraw: ArrowUpFromLine, Transfer: ArrowLeftRight, Convert: RefreshCw };

function record(value: unknown): Record<string, unknown> { return value && typeof value === 'object' ? value as Record<string, unknown> : {}; }
function text(value: unknown): string { return authoritativeValue(value); }
function isVerifiedZero(value: unknown): boolean {
  const amount = text(value);
  return /^\+?0+(?:\.0+)?$/.test(amount);
}

function formatWalletQuantity(value: unknown): string {
  const raw = text(value);
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(raw);
  if (!match) return raw;
  const [, sign, whole, fraction = ''] = match;
  const groupedWhole = whole.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const preciseFraction = fraction.replace(/0+$/, '');
  return `${sign}${groupedWhole}${preciseFraction ? `.${preciseFraction}` : ''}`;
}

function formatWalletDisplayQuantity(value: unknown, asset: string | undefined, field: string): string {
  const exact = formatWalletQuantity(value);
  if (asset && field === "Available") return displaySpendableAmount(exact.replaceAll(",", ""), asset);
  const match = /^(-?)([\d,]+)(?:\.(\d+))?$/.exec(exact);
  if (!match) return exact;
  const sign = match[1];
  const whole = match[2];
  const fraction = match[3] ?? '';
  const decimals = asset === 'USDT' ? 2 : asset === 'BTC' || asset === 'ETH' ? 8 : 6;
  if (fraction.length <= decimals) return exact;
  if (/^0+$/.test(whole.replaceAll(',', '')) && /^0+$/.test(fraction.slice(0, decimals))) {
    // A negative movement must not look like a negative zero.
    return sign ? exact : '<0.' + '0'.repeat(decimals - 1) + '1';
  }
  const visible = fraction.slice(0, decimals).replace(/0+$/, '');
  return sign + whole + (visible ? '.' + visible : '');
}

function WalletQuantity({ value, unit, assetSymbol, fieldLabel, concealed = false, className = '' }: { value: unknown; unit?: string; assetSymbol?: string; fieldLabel: string; concealed?: boolean; className?: string }) {
  const exact = formatWalletQuantity(value);
  const display = concealed && exact !== '—' ? '••••••' : formatWalletDisplayQuantity(value, assetSymbol ?? unit, fieldLabel);
  const hasExactDetail = !concealed && display !== exact && exact !== '—';
  return (
    <div className={'inline-flex min-w-0 max-w-full flex-wrap items-baseline gap-x-1 ' + className}>
      <bdi className="min-w-0 max-w-full break-words [overflow-wrap:anywhere] font-mono tabular-nums">{display}</bdi>
      {unit && <span className="shrink-0 font-mono tabular-nums">{unit}</span>}
      {hasExactDetail && (
        <details className={walletAdaptive.walletExact + " min-w-0"}>
          <summary aria-label={'View full ' + fieldLabel + ' amount for ' + (assetSymbol || unit || 'asset')}>Full value</summary>
          <span className={walletAdaptive.walletExactValue}>{fieldLabel}: <bdi>{exact}{(unit || assetSymbol) ? ' ' + (unit || assetSymbol) : ''}</bdi></span>
          <button type="button" className="min-h-11 text-xs font-semibold text-violet-200 underline underline-offset-2" onClick={async () => {
            try { await navigator.clipboard.writeText(exact.replaceAll(',', '')); hapticFeedback('confirm'); toast.success('Exact amount copied'); }
            catch { toast.error('Copy unavailable. Select the exact amount instead.'); }
          }}>Copy exact amount</button>
        </details>
      )}
    </div>
  );
}

function isVerifiedUnopenedBalance(balance: Record<string, unknown>) {
  return balance.state === 'NOT_OPENED' && balance.accountExists === false &&
    balance.available === '0' && balance.locked === '0';
}

function readScopedWalletBalances(scopes: Record<string, unknown>, scope: string | null) {
  const entries = scope ? [scopes[scope]] : Object.values(scopes);
  return entries.map(record).filter(balance => balance.accountExists === true);
}

function walletAssetQuantities(balances: Record<string, unknown>[], verifiedEmpty: boolean) {
  if (verifiedEmpty) return { available: '0', locked: '0', total: '0' };
  const availableValues = balances.map(balance => balance.available);
  const lockedValues = balances.map(balance => balance.locked);
  return {
    available: sumVerifiedWalletBalances(availableValues),
    locked: sumVerifiedWalletBalances(lockedValues),
    total: sumVerifiedWalletBalances([...availableValues, ...lockedValues]),
  };
}

function readAssets(payload: unknown, selectedTab: Tab, includeVerifiedUnopenedMain = false): WalletAsset[] {
  const root = record(payload);
  if (!Array.isArray(root.assets) || !Array.isArray(root.currencies)) return [];
  const source = root.assets;
  const supported = new Set((Array.isArray(root.currencies) ? root.currencies : []).map((value) => String(value).trim().toUpperCase()).filter(Boolean));
  const targetScope = selectedTab === 'Overview' ? null : selectedTab === 'Funding' ? 'MAIN' : selectedTab === 'Binary' ? 'BINARY' : selectedTab.toUpperCase();
  return source.flatMap((value) => {
    const asset = record(value);
    const symbol = String(asset.asset ?? '').trim().toUpperCase();
    if (!symbol) return [];
    const scopes = record(asset.scopes);
    const balances = readScopedWalletBalances(scopes, targetScope);
    const currencyCatalogEntry = supported.has(symbol);
    const verifiedEmpty = balances.length === 0 && (targetScope && targetScope !== 'MAIN'
      ? isVerifiedUnopenedBalance(record(scopes[targetScope]))
      : (currencyCatalogEntry || (targetScope === 'MAIN' && includeVerifiedUnopenedMain)) && isVerifiedUnopenedBalance(record(scopes.MAIN)));
    if (!balances.length && !verifiedEmpty) return [];
    return [{
      name: symbol,
      displayName: String(asset.name ?? symbol),
      iconUrl: typeof asset.logo === 'string' ? asset.logo : null,
      ...walletAssetQuantities(balances, verifiedEmpty),
      accountExists: balances.length > 0,
      verifiedEmpty,
      category: assetMeta(symbol)?.category ?? (symbol === 'USDT' ? 'Crypto' : undefined),
    }];
  });
}
type PortfolioValuation = { available: string; locked: string; total: string; state: 'LIVE' | 'STALE' | 'UNAVAILABLE'; unpriced: number };
type WalletQuote = ReturnType<typeof useFreshMarketData>['marketPairs'][number];
type DepositDestination = { asset?: unknown; network?: unknown; networkName?: unknown; depositAddressId?: unknown; address?: unknown };

// The overview endpoint lists every LedgerAccount for the principal (no paging).
// Only this holdings projection uses absence as zero; action balances keep their own scoped evidence.
function completeHoldingsRows(payload: unknown): Record<string, unknown>[] | null {
  const { assets, currencies } = record(payload);
  if (!Array.isArray(assets) || !Array.isArray(currencies) ||
      !currencies.every((symbol) => typeof symbol === 'string' && symbol.trim())) return null;
  const rows = assets.map(record);
  return rows.every((row) => typeof row.asset === 'string' && row.asset.trim() &&
    row.scopes !== null && typeof row.scopes === 'object' && !Array.isArray(row.scopes) && Object.hasOwn(record(row.scopes), 'MAIN') &&
    Object.values(record(row.scopes)).every((scope) => {
      const entry = record(scope);
      return entry.accountExists === true || isVerifiedUnopenedBalance(entry);
    })) ? rows : null;
}

function mergeMarketAssets(walletAssets: WalletAsset[], tab: 'Overview' | 'Spot', payload: unknown): WalletAsset[] {
  const holdings = new Map<string, WalletAsset>();
  for (const asset of walletAssets) {
    const key = assetMeta(asset.name)?.displaySymbol ?? asset.name;
    if (!holdings.get(key)?.accountExists) holdings.set(key, asset);
  }
  const catalog = new Map(ASSET_REGISTRY.map((asset) => [asset.displaySymbol, asset]));
  const completeRows = completeHoldingsRows(payload);
  const existing = new Set(completeRows?.flatMap((row) => {
    const scopes = record(row.scopes);
    const entries = tab === 'Spot' ? [scopes.SPOT] : Object.values(scopes);
    return entries.some((entry) => record(entry).accountExists === true)
      ? [assetMeta(String(row.asset))?.displaySymbol ?? String(row.asset).trim().toUpperCase()] : [];
  }));
  const emptyQuantities = (symbol: string) => {
    const verifiedEmpty = completeRows !== null && !existing.has(symbol);
    const amount = verifiedEmpty ? '0' : null;
    return { available: amount, locked: amount, total: amount, verifiedEmpty };
  };
  const canonical = [...catalog].map(([symbol, market]): WalletAsset => {
    const current = holdings.get(symbol);
    if (current) return { ...current, category: market.category, marketListed: true };
    return { name: symbol, displayName: market.name, iconUrl: null, ...emptyQuantities(symbol),
      accountExists: false, marketListed: true, category: market.category };
  });
  const usdt = holdings.get('USDT');
  if (!catalog.has('USDT')) canonical.push(usdt ?? {
    name: 'USDT', displayName: 'Tether', iconUrl: null, ...emptyQuantities('USDT'), accountExists: false, category: 'Crypto',
  });
  if (tab === 'Overview') {
    const listed = new Set(canonical.map((item) => item.name));
    canonical.push(...walletAssets.filter((item) => item.accountExists && !listed.has(item.name)));
  }
  return canonical;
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
    if (!asset.accountExists) continue;
    if (sumVerifiedWalletBalances([asset.available, asset.locked]) === null || asset.total === null) {
      unpriced += 1;
      continue;
    }
    const nativeTotal = Number(asset.total);
    if (!Number.isFinite(nativeTotal)) { unpriced += 1; continue; }
    if (nativeTotal <= 0) continue;
    let price: number | null = null;
    if (asset.name.toUpperCase() === 'USDT' && supported) price = 1;
    else {
      const quote = quotes.find((item) => item.symbol.replaceAll('/', '').toUpperCase() === `${asset.name.toUpperCase()}USDT` || item.pair.replaceAll('/', '').toUpperCase() === `${asset.name.toUpperCase()}USDT`);
      // This is a display-only estimate, never an executable quote. Keep a
      // real last observation during routine freshness expiry, but not a
      // missing price, catalogue fallback or explicit authority revocation.
      const observedAt = quote?.observedAt ? Date.parse(quote.observedAt) : NaN;
      if (quote && !quote.authorityRevoked && quote.source !== 'fallback' &&
        quote.price !== null && Number.isFinite(quote.price) && quote.price > 0 &&
        (quote.dataState === 'LIVE' || (quote.dataState === 'STALE' &&
          Number.isFinite(observedAt) && observedAt > 0 && observedAt <= Date.now() + 5_000))) {
        price = quote.price;
        if (quote.dataState === 'STALE') stale = true;
      }
    }
    if (price === null) { unpriced += 1; continue; }
    const availableAmount = Number(asset.available ?? 0);
    const lockedAmount = Number(asset.locked ?? 0);
    if (Number.isFinite(availableAmount)) available += availableAmount * price;
    if (Number.isFinite(lockedAmount)) locked += lockedAmount * price;
    total += nativeTotal * price;
  }
  const format = (amount: number) => amount > 0 && amount < 0.01 ? '<0.01' : amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const hasVerifiedAccount = assets.some((asset) => asset.accountExists && sumVerifiedWalletBalances([asset.available, asset.locked]) !== null);
  return { available: format(available), locked: format(locked), total: format(total), state: !hasVerifiedAccount || unpriced > 0 ? 'UNAVAILABLE' : stale ? 'STALE' : 'LIVE', unpriced };
}

function isActivityIdentifier(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function conversionAsset(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z0-9]{2,24}$/.test(value);
}

function conversionAmount(value: unknown): value is string {
  return typeof value === 'string' && /^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value);
}

function readWithdrawalSettlement(item: Record<string, unknown>, details: Record<string, unknown>): WithdrawalSettlement | undefined {
  if (item.type !== 'WITHDRAWAL' || item.referenceType !== 'GATE2_WITHDRAWAL_SETTLEMENT') return undefined;
  const asOptionalString = (value: unknown) => typeof value === 'string' ? value : undefined;
  const txHash = asOptionalString(details.txHash);
  if (details.settlementProvenance === 'MANUAL_PAYMENT_VERIFIED' && txHash) {
    return {
      provenance: 'MANUAL_PAYMENT_VERIFIED', txHash,
      paidAmount: asOptionalString(details.withdrawalAmount),
      fee: asOptionalString(details.withdrawalFee),
      reservedAmount: asOptionalString(details.reservedAmount),
      network: asOptionalString(details.network),
    };
  }
  if (details.settlementProvenance === 'DETERMINISTIC_TEST_NON_LIVE' ||
    asOptionalString(details.providerReceipt)?.startsWith('deterministic:')) {
    return { provenance: 'DETERMINISTIC_TEST_NON_LIVE' };
  }
  return { provenance: 'UNKNOWN' };
}

function readActivityPostings(item: Record<string, unknown>) {
  return Array.isArray(item.relatedLedgerPostings) ? item.relatedLedgerPostings.flatMap((rawPosting) => { const posting = record(rawPosting); if (!isActivityIdentifier(posting.id)) return []; return [{ id: posting.id, asset: String(posting.asset ?? ''), kind: String(posting.kind ?? ''), amount: String(posting.amount ?? ''), availableDelta: String(posting.availableDelta ?? ''), lockedDelta: String(posting.lockedDelta ?? ''), scope: String(posting.scope ?? ''), referenceType: String(posting.referenceType ?? ''), referenceId: String(posting.referenceId ?? ''), idempotencyKey: String(posting.idempotencyKey ?? ''), correlationId: String(posting.correlationId ?? ''), createdAt: posting.createdAt }]; }) : [];
}

function readActivities(payload: unknown): Activity[] {
  const root = record(payload);
  const source = Array.isArray(payload) ? payload : root.activities;
  if (!Array.isArray(source)) throw new Error('Wallet activity collection is unavailable.');
  const activities = source.flatMap((value) => {
    const item = record(value);
    const id = item.id ?? item.activityId;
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
    const conversion = readConversionActivity(item, details);
    const scopeValue = (value: unknown) => ['MAIN', 'SPOT', 'MARGIN', 'BINARY', 'FINANCE'].includes(String(value)) ? String(value) : undefined;
    const transferScopes: ActivityTransferScopes = { sourceScope: scopeValue(details.sourceScope), destinationScope: scopeValue(details.destinationScope), sourceAccountId: isActivityIdentifier(details.sourceAccountId) ? details.sourceAccountId : undefined, destinationAccountId: isActivityIdentifier(details.destinationAccountId) ? details.destinationAccountId : undefined };
    const relatedLedgerPostings = readActivityPostings(item);
    const withdrawalApproval = readWithdrawalApproval(item, details, relatedLedgerPostings);
    const withdrawalSettlement = readWithdrawalSettlement(item, details);
    const isBinarySettlement = item.type === 'BINARY_SETTLEMENT' || item.type === 'BINARY_PAYOUT';
    const simulatedOutcome = isBinarySettlement && details.simulatedOutcome === true;
    const simulationMode = simulatedOutcome && typeof details.simulationMode === 'string'
      && ['normal', 'forced_win', 'forced_loss'].includes(details.simulationMode)
      ? details.simulationMode
      : undefined;
    return [{
      id, ...(ledgerId ? { ledgerId } : {}), type: item.type, status: item.status, referenceType: isActivityIdentifier(item.referenceType) ? item.referenceType : undefined, referenceId: isActivityIdentifier(item.referenceId) ? item.referenceId : undefined, ledgerCorrelationId: isActivityIdentifier(item.ledgerCorrelationId) ? item.ledgerCorrelationId : undefined, asset: item.asset, amount: item.amount, createdAt: item.createdAt,
      ...(simulatedOutcome ? { simulatedOutcome: true, ...(simulationMode ? { simulationMode } : {}) } : {}),
      ...(withdrawalSettlement ? { withdrawalSettlement } : {}),
      ...withdrawalApproval,
      ...(conversion ? { conversion } : {}),
      ...(transferScopes.sourceScope || transferScopes.destinationScope ? { transferScopes } : {}),
      ...(relatedLedgerPostings.length ? { relatedLedgerPostings } : {}),
    }];
  });
  if (activities.length !== source.length) throw new Error('Wallet activity rows are missing their Activity identifier.');
  return activities;
}

function conversionScope(value: unknown): 'MAIN' | 'SPOT' | undefined {
  if (value === 'SPOT') return 'SPOT';
  if (value === 'MAIN' || value == null) return 'MAIN';
  return undefined;
}

function readConversionActivity(item: Record<string, unknown>, details: Record<string, unknown>) {
  if (item.type !== 'CONVERSION') return undefined;
  if (!conversionAsset(details.toAsset)) return undefined;
  if (!conversionAmount(details.outputAmount)) return undefined;
  const accountScope = conversionScope(details.accountScope);
  return {
    toAsset: details.toAsset,
    outputAmount: details.outputAmount,
    ...(accountScope ? { accountScope } : {}),
  };
}

function isWithdrawalApprovalPosting(item: Record<string, unknown>, posting: ActivityPosting): boolean {
  return [
    item.type === "WITHDRAWAL",
    item.referenceType === "GATE2_WITHDRAWAL_APPROVAL",
    posting.referenceType === "GATE2_WITHDRAWAL_APPROVAL",
    posting.referenceId === item.referenceId,
    posting.kind === "SETTLEMENT",
  ].every(Boolean);
}

function readWithdrawalApproval(item: Record<string, unknown>, details: Record<string, unknown>, postings: ActivityPosting[]) {
  if (item.type !== "WITHDRAWAL" || item.referenceType !== "GATE2_WITHDRAWAL_APPROVAL") return {};
  const posting = postings.find((candidate) => isWithdrawalApprovalPosting(item, candidate));
  if (!posting) return { withdrawalApprovalRecordedOnly: true };
  const amount = details.amount;
  const fee = details.fee;
  return {
    withdrawalApprovedInternally: true,
    ...(typeof amount === "string" && typeof fee === "string"
      ? { withdrawalAccounting: { amount, fee, totalDebit: posting.amount } }
      : {}),
  };
}
function readActivityPage(payload: unknown): WalletActivityPage {
  const root = record(payload);
  return {
    activities: readActivities(payload),
    hasMore: root.hasMore === true,
    nextCursor: isActivityIdentifier(root.nextCursor) ? root.nextCursor : null,
  };
}

type ReadState = 'LOADING' | 'LIVE' | 'STALE' | 'UNAVAILABLE' | 'ERROR';

async function readAuthority<T>(endpoint: string, parse: (data: unknown) => T, signal: AbortSignal, params?: Record<string, unknown>): Promise<T> {
  const response = await api.get<WalletControllerGetActivityResponse>(endpoint, { signal, params });
  return parse(response.data);
}

function assetMeta(name: string) { return findAsset(name) ?? ASSET_REGISTRY.find((asset) => asset.symbol.toLowerCase() === name.toLowerCase()); }

function activityTypeLabel(value: unknown, referenceType?: string) {
  const type = String(value ?? '').toUpperCase();
  if (type === 'BINARY_RESERVE') return 'Options stake reserved';
  if (type.includes('BINARY_SETTLEMENT')) return 'Options settlement';
  if (type.includes('BINARY_PAYOUT')) return 'Options payout';
  if (type.includes('LOAN_REPAYMENT')) return 'Loan repayment';
  if (type.includes('LOAN_DISBURSEMENT')) return 'Loan disbursement';
  if (type.includes('DEPOSIT')) return 'Deposit';
  if (type.includes('WITHDRAW')) return 'Withdrawal';
  if (type.includes('WALLET_ACCOUNT_TRANSFER') || type.includes('INTERNAL_TRANSFER') || type.includes('TRANSFER')) return 'Transfer';
  if (type.includes('CONVERT') || type.includes('CONVERSION')) return 'Conversion';
  if (type === 'GATE2_SPOT_ORDER' && referenceType === 'SPOT_MARGIN_ORDER_RESERVE') return 'Margin entry reserve';
  if (type.includes('GATE2_SPOT_ORDER') || type.includes('SPOT_ORDER')) return 'Spot order';
  if (type.includes('GATE2_SPOT_TRADE') || type.includes('SPOT_TRADE')) return 'Spot trade';
  if (type.includes('BINARY') || type.includes('OPTION')) return 'Options activity';
  const marginActivityLabels: Record<string, string> = {
    MARGIN_POSITION_OPENED: 'Margin entry accepted',
    MARGIN_ENTRY_FILL: 'Margin entry fill',
    MARGIN_POSITION_CANCELED: 'Margin position canceled',
    SPOT_MARGIN_INTEREST: 'Margin interest',
    SPOT_MARGIN_ORPHAN_REPAYMENT: 'Margin borrow repayment',
    SPOT_MARGIN_PENDING_CANCEL_REPAYMENT: 'Margin canceled entry repayment',
    SPOT_MARGIN_SHORT_COLLATERAL: 'Short collateral held',
    SPOT_MARGIN_SHORT_COLLATERAL_APPLIED: 'Short collateral applied',
    SPOT_MARGIN_SHORT_COLLATERAL_RETURN: 'Short collateral returned to hold',
    SPOT_MARGIN_SHORT_COLLATERAL_RELEASE: 'Short collateral released',
    SPOT_MARGIN_REPAYMENT: 'Margin close repayment',
    SPOT_MARGIN_LIQUIDATION: 'Margin liquidation',
  };
  if (Object.hasOwn(marginActivityLabels, type)) return marginActivityLabels[type];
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

function activityStatus(value: unknown, type?: unknown): string | null {
  const status = String(value ?? '').trim().toUpperCase();
  if (String(type ?? '').toUpperCase() === 'WITHDRAWAL' && status === 'PENDING_REVIEW') return 'PENDING';
  const known = new Set(['PENDING', 'PENDING_REVIEW', 'ACCEPTED', 'APPROVED', 'COMPLETED', 'CONFIRMED', 'FAILED', 'REJECTED', 'CANCELLED', 'CANCELED', 'PROCESSING', 'IN_PROGRESS', 'SUBMITTED', 'QUEUED', 'SETTLED']);
  return known.has(status) ? status : status ? 'STATUS_UPDATE' : null;
}

function activityTimestamp(value: unknown): string | null {
  const raw = text(value);
  const date = new Date(raw);
  if (!raw || raw === '—' || Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

const activityTypeFilters = [
  ['BINARY_RESERVE', 'Options stake'],
  ['BINARY_SETTLEMENT', 'Options settlement'],
  ['BINARY_PAYOUT', 'Options payout'],
  ['GATE2_SPOT_ORDER', 'Spot / Margin order reserve'],
  ['GATE2_SPOT_TRADE', 'Spot fill'],
  ['MARGIN_POSITION_OPENED', 'Margin entry accepted'],
  ['MARGIN_ENTRY_FILL', 'Margin entry fill'],
  ['MARGIN_POSITION_CANCELED', 'Margin position canceled'],
  ['SPOT_MARGIN_INTEREST', 'Margin interest'],
  ['SPOT_MARGIN_ORPHAN_REPAYMENT', 'Margin borrow repayment'],
  ['SPOT_MARGIN_PENDING_CANCEL_REPAYMENT', 'Margin canceled entry repayment'],
  ['SPOT_MARGIN_SHORT_COLLATERAL', 'Short collateral held'],
  ['SPOT_MARGIN_SHORT_COLLATERAL_APPLIED', 'Short collateral applied'],
  ['SPOT_MARGIN_SHORT_COLLATERAL_RETURN', 'Short collateral returned to hold'],
  ['SPOT_MARGIN_SHORT_COLLATERAL_RELEASE', 'Short collateral released'],
  ['SPOT_MARGIN_REPAYMENT', 'Margin close repayment'],
  ['SPOT_MARGIN_LIQUIDATION', 'Margin liquidation'],
  ['MINING_SUBSCRIPTION', 'Mining subscription'],
  ['MINING_REWARD', 'Mining reward'],
  ['MINING_REDEMPTION', 'Mining maturity redemption'],
  ['LOAN_DISBURSEMENT', 'Loan disbursement'],
  ['LOAN_REPAYMENT', 'Loan repayment'],
  ['DEPOSIT', 'Deposit'],
  ['WITHDRAWAL', 'Withdrawal'],
  ['WALLET_ACCOUNT_TRANSFER', 'Account transfer'],
  ['GATE2_INTERNAL_TRANSFER_RECEIVED', 'Transfer received'],
  ['CONVERSION', 'Convert'],
] as const;

function walletScopeName(scope: string): string {
  return ({ MAIN: 'Funding', SPOT: 'Spot', MARGIN: 'Margin', BINARY: 'Options', FINANCE: 'Finance' } as Record<string, string>)[scope] ?? scope;
}

function activityTransferDirection(item: Activity, scope: string | null): string | null {
  if (item.type !== 'WALLET_ACCOUNT_TRANSFER' || !item.transferScopes?.sourceScope || !item.transferScopes.destinationScope) return null;
  const { sourceScope, destinationScope } = item.transferScopes;
  const direction = scope === sourceScope ? 'Outgoing' : scope === destinationScope ? 'Incoming' : 'Transfer';
  return `${direction} · ${walletScopeName(sourceScope)} → ${walletScopeName(destinationScope)}`;
}

function withdrawalSettlementLabel(settlement: WithdrawalSettlement): string {
  if (settlement.provenance === 'MANUAL_PAYMENT_VERIFIED') return 'Legacy payment metadata; not blockchain verification';
  if (settlement.provenance === 'DETERMINISTIC_TEST_NON_LIVE') return 'Non-live settlement — no external payment';
  return 'Legacy settlement record — external payment provenance unavailable';
}

function WithdrawalApprovalReceipt({ item, concealed }: { item: Activity; concealed: boolean }) {
  const approvalRows = [
    {
      visible: item.withdrawalApprovedInternally,
      label: "Approval",
      value: "Approved internally and recorded by the final ledger debit. No external blockchain payment was sent.",
    },
    {
      visible: item.withdrawalApprovalRecordedOnly,
      label: "Approval",
      value: "Approval was recorded, but the available ledger records do not establish a final internal debit. No external blockchain payment was sent.",
    },
  ].filter((row) => row.visible);
  const accounting = item.withdrawalAccounting;
  const accountingRows = [
    { label: "Accepted amount", value: accounting?.amount },
    { label: "Configured fee", value: accounting?.fee },
    { label: "Total internal debit", value: accounting?.totalDebit },
  ].filter((row): row is { label: string; value: string } => row.value !== undefined);
  return (
    <>
      {approvalRows.map(({ label, value }, index) => (
        <div key={`${label}-${index}`}><dt className="inline font-semibold">{label}: </dt><dd className="inline">{value}</dd></div>
      ))}
      {accountingRows.map(({ label, value }) => (
        <div key={label}><dt className="inline font-semibold">{label}: </dt><dd className="inline font-mono tabular-nums">{concealed ? "••••••" : value} {text(item.asset)}</dd></div>
      ))}
    </>
  );
}

function WalletLegacySettlementReceipt({ item, concealed }: { item: Activity; concealed: boolean }) {
  return (
    <>
        {item.withdrawalSettlement && <div><dt className="inline font-semibold">Legacy payment record: </dt><dd className="inline">{withdrawalSettlementLabel(item.withdrawalSettlement)}</dd></div>}
        {item.withdrawalSettlement?.txHash && <div><dt className="inline font-semibold">Legacy transaction reference: </dt><dd className="inline break-all font-mono">{item.withdrawalSettlement.txHash}</dd></div>}
        {item.withdrawalSettlement?.network && <div><dt className="inline font-semibold">Network: </dt><dd className="inline">{item.withdrawalSettlement.network}</dd></div>}
        {item.withdrawalSettlement?.paidAmount !== undefined && <div><dt className="inline font-semibold">Recipient amount: </dt><dd className="inline font-mono tabular-nums">{concealed ? '••••••' : item.withdrawalSettlement.paidAmount} {text(item.asset)}</dd></div>}
        {item.withdrawalSettlement?.fee !== undefined && <div><dt className="inline font-semibold">Fee: </dt><dd className="inline font-mono tabular-nums">{concealed ? '••••••' : item.withdrawalSettlement.fee} {text(item.asset)}</dd></div>}
        {item.withdrawalSettlement?.reservedAmount !== undefined && <div><dt className="inline font-semibold">Total debited: </dt><dd className="inline font-mono tabular-nums">{concealed ? '••••••' : item.withdrawalSettlement.reservedAmount} {text(item.asset)}</dd></div>}
    </>
  );
}

function WalletActivityReceipt({ item, concealed }: { item: Activity; concealed: boolean }) {
  const { timezone } = useLocale();
  const timestamp = activityTimestamp(item.createdAt);
  return (
    <details className="mt-1 text-xs text-[#B9A6FF]">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-2">View Wallet receipt</summary>
      <dl className="grid gap-1 rounded-lg border border-violet-300/15 bg-[#171022] p-3 text-[#C3BBD0]">
        {item.referenceId && <div><dt>Receipt reference</dt><dd className="font-mono">{item.referenceId.length > 13 ? item.referenceId.slice(0, 8) + '…' + item.referenceId.slice(-4) : item.referenceId}</dd></div>}
        <div><dt className="inline font-semibold">Status: </dt><dd className="inline">{text(item.status)}</dd></div>
        <WithdrawalApprovalReceipt item={item} concealed={concealed} />
        <WalletLegacySettlementReceipt item={item} concealed={concealed} />
        {timestamp && <div><dt className="inline font-semibold">Time: </dt><dd className="inline"><time dateTime={timestamp}><LocalDateTime value={timestamp} format="activity" timeZone={timezone} /></time></dd></div>}
        {item.transferScopes?.sourceScope && item.transferScopes.destinationScope && <div><dt className="inline font-semibold">Account scopes: </dt><dd className="inline">{walletScopeName(item.transferScopes.sourceScope)} → {walletScopeName(item.transferScopes.destinationScope)}</dd></div>}
      </dl>
    </details>
  );
}

function WalletActivityHistory({
  state,
  activityScope,
  activities,
  typeFilter,
  assetFilter,
  focusedAsset,
  statusFilter,
  referenceFilter,
  onTypeFilter,
  onAssetFilter,
  onStatusFilter,
  onReferenceFilter,
  onRetry,
  onLoadMore,
  hasMore,
  loadingMore,
  loadMoreError,
  concealed,
}: {
  state: ReadState;
  activityScope: string | null;
  activities: Activity[];
  typeFilter: string;
  assetFilter: string;
  focusedAsset?: string | null;
  statusFilter: string;
  referenceFilter: string;
  onTypeFilter: (value: string) => void;
  onAssetFilter: (value: string) => void;
  onStatusFilter: (value: string) => void;
  onReferenceFilter: (value: string) => void;
  onRetry: () => void;
  onLoadMore: () => void;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: boolean;
  concealed: boolean;
}) {
  const { timezone } = useLocale();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activityFilterHeading = useRef<HTMLHeadingElement>(null);
  const activeFilters = [typeFilter, assetFilter, statusFilter, referenceFilter].filter(Boolean).length;
  return (
    <div id="wallet-activity">
      <Panel className="p-3 sm:p-4">
        <PanelHeading title={focusedAsset ? focusedAsset + " activity" : "Wallet activity"} action={<History size={18} className="text-[#A99DB8]" />} />
        <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-2">
          <button type="button" aria-haspopup="dialog" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(true)} className="min-h-11 rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-[#CFC4FF]">Activity filters{activeFilters ? ' · ' + activeFilters + ' applied' : ''}</button>
          {activeFilters > 0 && <button type="button" className="min-h-11 px-2 text-xs text-[#C3BBD0]" onClick={() => { onReferenceFilter(''); onTypeFilter(''); onAssetFilter(''); onStatusFilter(''); }}>Clear filters</button>}
        </div>
        {filtersOpen && <ModalSurface open title="Wallet activity filters" onClose={() => setFiltersOpen(false)} initialFocus={() => activityFilterHeading.current}>
          <section className="w-full max-w-md rounded-2xl border border-violet-300/20 bg-[#100A18] p-3 sm:p-4">
            <h2 ref={activityFilterHeading} tabIndex={-1} className="mb-3 text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#B996FF]">Activity filters</h2>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label className="min-w-0 text-xs text-[#C3BBD0]">Receipt reference
            <input id="wallet-activity-reference" name="wallet-activity-reference" aria-label="Filter wallet activity by receipt reference" className="nexi-input mt-1 min-h-11 w-full px-3 text-base leading-[1.375] lg:text-sm lg:leading-5 font-mono" value={referenceFilter} onChange={(event) => onReferenceFilter(event.target.value)} maxLength={160} placeholder="All receipts" />
          </label>
          <label className="min-w-0 text-xs text-[#C3BBD0]">Operation
            <select id="wallet-activity-operation" name="wallet-activity-operation" aria-label="Filter wallet activity by operation" className="nexi-input mt-1 min-h-11 w-full px-3 text-base leading-[1.375] lg:text-sm lg:leading-5" value={typeFilter} onChange={(event) => onTypeFilter(event.target.value)}>
              <option value="">All operations</option>
              {activityTypeFilters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-xs text-[#C3BBD0]">Asset
            <input id="wallet-activity-asset" name="wallet-activity-asset" aria-label="Filter wallet activity by asset" className="nexi-input mt-1 min-h-11 w-full px-3 text-base leading-[1.375] lg:text-sm lg:leading-5" value={assetFilter} readOnly={Boolean(focusedAsset)} onChange={(event) => onAssetFilter(event.target.value)} maxLength={24} placeholder="All assets" />
          </label>
          <label className="min-w-0 text-xs text-[#C3BBD0]">Status
            <select id="wallet-activity-status" name="wallet-activity-status" aria-label="Filter wallet activity by exact status" className="nexi-input mt-1 min-h-11 w-full px-3 text-base leading-[1.375] lg:text-sm lg:leading-5" value={statusFilter} onChange={(event) => onStatusFilter(event.target.value)}>
              <option value="">All statuses</option>
              {([['PENDING','Pending'],['ACCEPTED','Accepted'],['APPROVED','Approved'],['COMPLETED','Completed'],['CONFIRMED','Confirmed'],['FAILED','Failed'],['REJECTED','Rejected'],['CANCELLED','Cancelled'],['CANCELED','Canceled'],['PROCESSING','Processing'],['IN_PROGRESS','In progress'],['SUBMITTED','Submitted'],['QUEUED','Queued'],['SETTLED','Settled']] as const).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
              {statusFilter && activityStatus(statusFilter) === 'STATUS_UPDATE' && <option value={statusFilter}>Current status filter</option>}
            </select>
          </label>
        </div>
        <button type="button" onClick={() => setFiltersOpen(false)} className="mt-4 min-h-11 w-full rounded-lg bg-[#6D41FF] px-3 text-sm font-semibold text-white">Done</button>
          </section>
        </ModalSurface>}
        {state === 'LOADING' && <DataStatePanel state="LOADING" title="Loading wallet activity" />}
        {state === 'UNAVAILABLE' && <DataStatePanel state="UNAVAILABLE" title="Wallet activity unavailable" message="Verify your wallet to load account activity." />}
        {state === 'ERROR' && <div><DataStatePanel state="ERROR" title="Wallet activity unavailable" message="The latest activity page could not be loaded." /><button type="button" onClick={onRetry} className="mt-2 min-h-11 rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-[#CFC4FF]">Retry activity</button></div>}
        {state === 'STALE' && <div role="status" className="mb-3 rounded-lg border border-amber-300/20 bg-amber-300/5 px-3 py-2 text-xs text-amber-100">
          <p>{activities.length === 0 ? 'The last activity read contained no matching records; current activity is not confirmed.' : 'Showing the last loaded activity. Refresh to check for newer records.'}</p>
          <button type="button" onClick={onRetry} className="mt-2 min-h-11 rounded-lg border border-violet-300/20 px-3 font-semibold text-[#CFC4FF]">Refresh activity</button>
        </div>}
        {state === 'LIVE' && activities.length === 0 && <DataStatePanel state="EMPTY" title={referenceFilter ? 'Receipt not found' : activeFilters ? 'No matching wallet activity' : 'No wallet activity yet'} message={referenceFilter ? 'No activity record matches this reference in the signed-in account.' : 'Matching wallet activity records will appear here.'} />}
        {(state === 'LIVE' || state === 'STALE') && activities.length > 0 && (
          <div className="divide-y divide-[#2B2037]">
            {activities.map((item) => {
              const Icon = activityTypeIcon(item.type);
              const status = activityStatus(item.status, item.type);
              const timestamp = activityTimestamp(item.createdAt);
              const transferDirection = activityTransferDirection(item, activityScope);
              const receivedConversion = focusedAsset && item.status === 'COMPLETED' && item.conversion?.toAsset === focusedAsset ? item.conversion : null;
              const activityAsset = receivedConversion?.toAsset ?? text(item.asset);
              const activityAmount = receivedConversion?.outputAmount ?? item.amount;
              const movementSign = item.status !== 'COMPLETED' ? '' : receivedConversion ? '+'
                : item.type === 'CONVERSION' && focusedAsset === item.asset ? '−'
                : transferDirection?.startsWith('Incoming') ? '+' : transferDirection?.startsWith('Outgoing') ? '−' : '';
              return (
                <article id={`wallet-activity-${encodeURIComponent(item.id)}`} key={item.id} className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-3 py-3 first:pt-1 last:pb-1">
                  <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full border border-violet-300/15 bg-[#211535] text-[#A78BFA]"><Icon size={24} /></span>
                  <div className="grid min-w-0 gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="min-w-0 text-sm font-semibold text-[#F2ECFA]">{activityTypeLabel(item.type, item.referenceType)} · {activityAsset}</h3>
                        {status && <StatusBadge state={status} />}
                      </div>
                      {item.conversion && !receivedConversion && <div className="mt-1 min-w-0 break-words text-xs text-[#C3BBD0]">Received <WalletQuantity value={item.conversion.outputAmount} unit={item.conversion.toAsset} fieldLabel="Received" concealed={concealed} />{item.conversion.accountScope && <span> · {item.conversion.accountScope === 'MAIN' ? 'Funding' : 'Spot'}</span>}</div>}
                      <time dateTime={timestamp ?? undefined} className="mt-1 block text-xs text-[#A99DB8]"><LocalDateTime value={timestamp} format="activity" timeZone={timezone} /></time>
                      {transferDirection && <p className="mt-1 text-xs font-semibold text-[#C3BBD0]">{transferDirection}</p>}
                      {item.withdrawalSettlement && <p className="mt-1 break-words text-xs font-semibold text-[#C3BBD0]">{withdrawalSettlementLabel(item.withdrawalSettlement)}</p>}
                      <WalletActivityReceipt item={item} concealed={concealed} />
                    </div>
                    <div className="flex min-w-0 items-baseline gap-1 sm:justify-self-end">{movementSign && !concealed && <span className="font-mono" aria-label={movementSign === "+" ? "Incoming" : "Outgoing"}>{movementSign}</span>}<WalletQuantity value={activityAmount} unit={activityAsset === '—' ? undefined : activityAsset} assetSymbol={activityAsset === '—' ? undefined : activityAsset} fieldLabel="Activity" concealed={concealed} className="break-normal text-sm font-semibold text-[#F2ECFA] sm:text-right" /></div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        {(state === 'LIVE' || state === 'STALE') && loadMoreError && <div role="alert" className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300/20 bg-amber-300/5 px-3 py-2 text-xs text-amber-100"><span>The next activity page could not be loaded. Your current records are still available.</span><button type="button" onClick={onLoadMore} className="min-h-11 rounded-lg border border-violet-300/20 px-3 font-semibold text-[#CFC4FF]">Retry this page</button></div>}
        {(state === 'LIVE' || state === 'STALE') && hasMore && <button type="button" disabled={loadingMore} onClick={onLoadMore} className="mt-3 min-h-11 w-full rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-[#CFC4FF] disabled:opacity-60">{loadingMore ? 'Loading more activity…' : 'Load more activity'}</button>}
      </Panel>
    </div>
  );
}

function useWalletSession() {
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  useEffect(() => {
    let disposed = false;
    const sync = () => {
      setUserId(sessionPrincipalId());
      setSessionGeneration(getSessionGeneration());
    };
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
  }, []);

  return { userId, sessionChecked, sessionGeneration };
}

function useWalletAuthority(filters: { type: string; asset: string; status: string; referenceId: string }, activityScope: string | null) {
  const { userId, sessionChecked, sessionGeneration } = useWalletSession();
  const queryClient = useQueryClient();
  const enabled = sessionChecked && Boolean(userId);
  const wallet = useQuery(walletOverviewQueryOptions(userId, enabled));
  const activity = useInfiniteQuery({
    queryKey: [...walletQueryKeys.activity(userId), filters, activityScope],
    initialPageParam: null as string | null,
    queryFn: async ({ signal, pageParam }) => {
      await preparePublicWalletRead(userId, sessionGeneration, signal);
      if (sessionGeneration !== getSessionGeneration() || sessionPrincipalId() !== userId) throw new Error('Session changed before activity read');
      return readAuthority('/wallet/activity', readActivityPage, signal, {
        limit: 50,
        ...(pageParam ? { cursor: pageParam } : {}),
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.asset.trim() ? { asset: filters.asset.trim().toUpperCase() } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.referenceId ? { referenceId: filters.referenceId } : {}),
        ...(activityScope ? { scope: activityScope } : {}),
      });
    },
    getNextPageParam: (lastPage) => lastPage.hasMore ? lastPage.nextCursor ?? undefined : undefined,
    retry: false,
    enabled,
    staleTime: 15_000,
  });

  const loadWallet = useCallback(() => {
    if (!userId) return;
    return invalidateWalletAuthority(queryClient, userId);
  }, [queryClient, userId]);
  const walletDenied = authorizationFailure(wallet.error);
  const activityDenied = authorizationFailure(activity.error);
  const sessionChanged = sessionGeneration !== getSessionGeneration() || (userId !== null && sessionPrincipalId() !== userId);
  const state: ReadState = !sessionChecked || sessionChanged
    ? 'LOADING'
    : !userId
      ? 'UNAVAILABLE'
      : walletDenied || wallet.isError ? 'ERROR' : wallet.data !== undefined
        ? 'LIVE'
        : wallet.isPending
          ? 'LOADING'
          : 'ERROR';
  const activityState: ReadState = !sessionChecked || sessionChanged
    ? 'LOADING'
    : !userId
      ? 'UNAVAILABLE'
      : activityDenied ? 'ERROR' : activity.data !== undefined
        ? activity.isRefetchError ? 'STALE' : 'LIVE'
        : activity.isPending
          ? 'LOADING'
          : 'ERROR';

  return {
    userId,
    sessionChecked,
    sessionGeneration,
    state,
    walletDenied,
    // Cache age and background fetching are scheduling signals, not a failed
    // account read. Keep the same-principal accepted snapshot visible; preserve
    // separate freshness guards for economic submission.
    withdrawalReadReady: state === 'LIVE' && !wallet.isStale,
    actionsReady: state === 'LIVE' && !wallet.isFetching && !wallet.isStale,
    payload: state !== 'LIVE' ? null : wallet.data ?? null,
    activities: activityState === 'LIVE' || activityState === 'STALE' ? activity.data?.pages.flatMap((page) => page.activities) ?? [] : [],
    activityState,
    loadWallet,
    retryActivity: () => void activity.refetch(),
    loadMoreActivity: () => void activity.fetchNextPage(),
    activityNextPageError: activity.isFetchNextPageError,
    activityHasMore: activity.hasNextPage === true,
    loadingMoreActivity: activity.isFetchingNextPage,
  };
}

function performanceValue(state: ReadState, value: unknown, percent: unknown, concealed: boolean) {
  if (state !== 'LIVE') return '—';
  if (concealed) return '••••••';
  const suffix = percent !== undefined ? ` · ${text(percent)}` : '';
  return `${text(value)}${suffix}`;
}

function WalletPerformance({ root, state, concealed }: { root: Record<string, unknown>; state: ReadState; concealed: boolean }) {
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
          <dd className="mt-0.5 min-w-0 break-words font-mono text-sm leading-snug tabular-nums text-[#48C0CC]">{performanceValue(state, item.value, item.percent, concealed)}</dd>
        </div>
      ))}
    </dl>
  );
}
function WalletSummary({ root, state, valuation, action, concealed, onTogglePrivacy, onSelect }: { root: Record<string, unknown>; state: ReadState; valuation: PortfolioValuation; action: Action | null; concealed: boolean; onTogglePrivacy: () => void; onSelect: (action: Action) => void }) {
  // Complete last-observed estimates stay visible while the actual wallet
  // balances are verified. Incomplete estimates and wallet failures remain
  // unavailable; action admission is governed separately by actionsReady.
  const balancesAvailable = state === 'LIVE' && valuation.state !== 'UNAVAILABLE';
  const total = balancesAvailable ? (concealed ? '••••••' : valuation.total) : '—';
  const available = balancesAvailable ? (concealed ? '••••••' : valuation.available) : '—';
  const locked = balancesAvailable ? (concealed ? '••••••' : valuation.locked) : '—';
  const actionsGridRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = actionsGridRef.current;
    if (!grid) return;
    let frame = 0;
    let disposed = false;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    const measure = () => {
      frame = 0;
      if (disposed || grid.clientWidth <= 0) return;
      const labels = Array.from(grid.querySelectorAll<HTMLElement>('[data-wallet-action-label]'));
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
      const widthPerCell = (grid.clientWidth - gap * 3) / 4;
      const fits = context !== null && labels.length === 4 && labels.every(label => {
        const button = label.closest('button');
        if (!button) return false;
        const textStyle = getComputedStyle(label);
        const buttonStyle = getComputedStyle(button);
        context.font = textStyle.fontWeight + ' ' + textStyle.fontSize + ' ' + textStyle.fontFamily;
        const text = label.textContent ?? '';
        const spacing = parseFloat(textStyle.letterSpacing) || 0;
        const padding = (parseFloat(buttonStyle.paddingLeft) || 0) + (parseFloat(buttonStyle.paddingRight) || 0);
        const border = (parseFloat(buttonStyle.borderLeftWidth) || 0) + (parseFloat(buttonStyle.borderRightWidth) || 0);
        return Math.max(44, context.measureText(text).width + Math.max(0, text.length - 1) * spacing + padding + border + 2) <= widthPerCell;
      });
      setDataAttributePresence(grid, 'data-four-actions-fit', fits);
    };
    const schedule = () => { if (!disposed && !frame) frame = requestAnimationFrame(measure); };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    observer?.observe(grid);
    grid.querySelectorAll('[data-wallet-action-label]').forEach(label => observer?.observe(label));
    document.fonts?.ready.then(schedule);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      disposed = true;
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <section aria-label="Wallet balance and actions">
      <Panel className="nexi-wallet-summary min-w-0 p-3 sm:p-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
          <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.10em] text-[#C3BBD0]">
            <WalletCards size={16} className="shrink-0 text-[#48C0CC]" /> Wallet balance
          </h2>
          <button type="button" aria-pressed={concealed} aria-label={concealed ? 'Show wallet amounts' : 'Hide wallet amounts'} onClick={onTogglePrivacy} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-violet-300/15 px-2 text-xs font-semibold text-[#CFC4FF] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF]">
            {concealed ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}<span>{concealed ? 'Show amounts' : 'Hide amounts'}</span>
          </button>
        </div>
        <p className="text-xs leading-4 text-[#A99DB8]">Estimated value · USDT.</p>
        <div className="mt-1.5 min-w-0" aria-label="Estimated wallet portfolio value in USDT">
          <p className="text-xs font-medium text-[#C3BBD0]">Total</p>
          <p className="mt-1 min-w-0 break-words [overflow-wrap:anywhere] font-mono text-[length:var(--nexi-balance-size)] font-semibold leading-[1.22] tabular-nums text-[#F5F7FB]">{total}{balancesAvailable && <span className="ml-1 font-sans text-xs font-medium text-[#C3BBD0]">USDT</span>}</p>
          <dl className="mt-2 grid min-w-0 grid-cols-2 gap-2 border-t border-violet-300/10 pt-2">
            <div className="min-w-0"><dt className="text-xs text-[#C3BBD0]">Available</dt><dd className="mt-1 break-words [overflow-wrap:anywhere] font-mono text-base font-semibold leading-snug tabular-nums text-[#F5F7FB]">{available}{balancesAvailable && <span className="ml-1 font-sans text-xs font-medium text-[#C3BBD0]">USDT</span>}</dd></div>
            <div className="min-w-0"><dt className="text-xs text-[#C3BBD0]">Locked</dt><dd className="mt-1 break-words [overflow-wrap:anywhere] font-mono text-base font-semibold leading-snug tabular-nums text-[#F5F7FB]">{locked}{balancesAvailable && <span className="ml-1 font-sans text-xs font-medium text-[#C3BBD0]">USDT</span>}</dd></div>
          </dl>
        </div>
        <WalletPerformance root={root} state={state} concealed={concealed} />
        <div className={`mt-2 border-t border-violet-300/10 pt-1 ${walletAdaptive.actionContainer}`}>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2">
            <h3 className="text-sm font-semibold text-[#F2ECFA]">Quick actions</h3>
            <button type="button" onClick={() => document.getElementById('wallet-activity')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })} className="inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-[#C3BBD0] hover:bg-[#2A1742] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA]">
              <Clock3 size={16} className="shrink-0" aria-hidden="true" /> View activity
            </button>
          </div>
          <div ref={actionsGridRef} className={`grid min-w-0 gap-2 ${walletAdaptive.actionGrid}`}>
            {(['Deposit', 'Withdraw', 'Transfer', 'Convert'] as Action[]).map((item) => <WalletActionButton key={item} item={item} action={action} enabled={state === 'LIVE'} onSelect={onSelect} />)}
          </div>
        </div>
      </Panel>
    </section>
  );
}

function assetLabel(asset: ReturnType<typeof assetMeta>, key: 'id' | 'symbol' | 'displaySymbol' | 'name', fallback: string) {
  return asset?.[key] ?? fallback;
}

function WalletAssetRow({ item, tab, concealed, onOpen }: { item: WalletAsset; tab: Tab; concealed: boolean; onOpen?: (asset: string) => void }) {
  const asset = assetMeta(item.name);
  const symbol = assetLabel(asset, 'displaySymbol', item.name);
  const iconItem = {
    assetId: assetLabel(asset, 'id', item.name),
    symbol: assetLabel(asset, 'symbol', item.name),
    displaySymbol: symbol,
    name: asset?.name ?? item.displayName,
    iconUrl: item.iconUrl,
  };
  const hasBalance = item.accountExists || item.verifiedEmpty === true;

  return (
    <div className={'grid min-w-0 gap-x-3 gap-y-2 border-b border-[#2B2037] bg-transparent px-3 sm:px-4 last:border-b-0 ' + (hasBalance ? 'py-2 ' + walletAdaptive.assetRow : 'grid-cols-1 py-2')}>
      <div className={'flex min-w-0 flex-wrap items-center gap-x-2 ' + (hasBalance ? walletAdaptive.assetIdentity : '')}>
        {onOpen ? <button type="button" id={"wallet-asset-" + encodeURIComponent(item.name)} aria-label={"View " + symbol + " holdings and activity"} onClick={() => onOpen(item.name)} className="flex min-h-11 min-w-0 items-center gap-2 rounded text-left focus-visible:outline focus-visible:outline-2"><AssetIcon item={iconItem} /><span className="break-words text-sm font-semibold">{symbol}<span className="block text-xs font-normal text-[#A99DB8]">{item.displayName}</span></span></button> : <AssetIcon item={iconItem} />}
        <span className="min-w-0">
          {!onOpen && <><span className="block break-words text-sm font-semibold leading-5">{symbol}</span>
          <span className="block break-words text-xs text-[#A99DB8]">{item.displayName}</span></>}
          {item.depositSupported && <span className="mt-0.5 block text-xs leading-4 text-[#48C0CC]">Deposit available</span>}
          {!hasBalance && <span className="mt-0.5 block text-xs leading-4 text-[#A99DB8]">{item.marketListed ? "Balance not confirmed for this account" : "Balance unavailable"}</span>}
        </span>
      </div>
      {hasBalance && <>
      <div className={'min-w-0 ' + walletAdaptive.assetAvailable}>
        <span className={walletAdaptive.assetLabel + " block text-xs leading-4 text-[#A99DB8]"}>Available</span>
        <WalletQuantity value={item.available} assetSymbol={symbol} fieldLabel="Available" concealed={concealed} className="text-sm text-[#D9D1E4]" />

      </div>
      <div className={'min-w-0 ' + walletAdaptive.assetLocked}>
        <span className={walletAdaptive.assetLabel + " block text-xs leading-4 text-[#A99DB8]"}>{tab === 'Finance' ? 'Committed' : 'Locked'}</span>
        <WalletQuantity value={item.locked} assetSymbol={symbol} fieldLabel={tab === 'Finance' ? 'Committed' : 'Locked'} concealed={concealed} className="text-sm text-[#D9D1E4]" />

      </div>
      <div className={'min-w-0 ' + walletAdaptive.assetTotal}>
        <span className={walletAdaptive.assetLabel + " block text-xs leading-4 text-[#A99DB8]"}>Total</span>
        <WalletQuantity value={item.total} unit={symbol} assetSymbol={symbol} fieldLabel="Total" concealed={concealed} className="text-sm font-semibold leading-5 text-[#F5F7FB]" />
      </div>
      </>}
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
      className={`${walletAdaptive.quickAction} flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1 text-center text-xs font-semibold`}
      data-selected={action === item || undefined}
    >
      <Icon size={18} className="shrink-0" aria-hidden="true" />
      <span data-wallet-action-label className="max-w-full break-words">{item}</span>
    </button>
  );
}


function WalletAccountTabs({ tab, onTabChange }: { tab: Tab; onTabChange: (tab: Tab) => void }) {

  return (
    <section aria-label="Wallet account scopes">
      <Panel className={walletAdaptive.accountContainer + " p-1 sm:p-2"}>
        <div className={walletAdaptive.accountGrid + " grid min-w-0 gap-1 overflow-x-auto"} role="group" aria-label="Wallet account scopes">
          {tabs.map((item) => <SegmentedButton key={item} active={tab === item} onClick={() => onTabChange(item)}>{item === 'Binary' ? 'Options' : item}</SegmentedButton>)}
        </div>
      </Panel>
    </section>
  );
}
function WalletAccountPanel({ tab }: { tab: Tab }) {
  if (tab !== 'Finance') return null;
  return <Panel className="flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4"><div><p className="text-sm font-semibold">Finance commitments and loans</p><p className="mt-1 text-xs text-[#A99DB8]">Committed or locked funds are not available to transfer. Loan balances and repayment terms remain tied to loan records.</p></div><Link href="/dashboard/loans" className="inline-flex min-h-11 items-center rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-[#CFC4FF] hover:bg-[#2A1742]">Review loan obligations</Link></Panel>;
}

const holdingsReadCopy = {
  LOADING: { title: 'Loading wallet holdings', message: undefined },
  STALE: { title: 'Wallet holdings unavailable', message: 'The latest balances could not be loaded.' },
  UNAVAILABLE: { title: 'Wallet holdings unavailable', message: 'Verify your wallet to load account balances.' },
  ERROR: { title: 'Wallet holdings unavailable', message: 'The latest balances could not be loaded.' },
} satisfies Record<Exclude<ReadState, 'LIVE'>, { title: string; message: string | undefined }>;

function WalletHoldingsReadState({ state, denied, onRetry }: { state: Exclude<ReadState, 'LIVE'>; denied: boolean; onRetry: () => void }) {
  const copy = denied
    ? { title: 'Wallet holdings access unavailable', message: 'Verify your wallet session or access permission.' }
    : holdingsReadCopy[state];
  const canRetry = state === 'STALE' || (state === 'ERROR' && !denied);
  return (
    <div className="mt-3">
      <DataStatePanel state={state} title={copy.title} message={copy.message} />
      {canRetry && <button type="button" onClick={onRetry} className="mt-2 min-h-11 rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-[#CFC4FF]">Retry holdings</button>}
    </div>
  );
}

function WalletAssets({ tab, category, categories, onCategoryChange, state, denied, onRetry, visibleAssets, search, onSearchChange, hideZero, onHideZeroChange, concealed, onOpenAsset }: { onOpenAsset: (asset: string) => void; denied: boolean; onRetry: () => void; tab: Tab; category: Category; categories: Category[]; onCategoryChange: (category: Category) => void; state: ReadState; visibleAssets: WalletAsset[]; search: string; onSearchChange: (value: string) => void; hideZero: boolean; onHideZeroChange: (value: boolean) => void; concealed: boolean }) {
  return (
    <Panel className="p-3 sm:p-4">
      <PanelHeading title={tab === 'Overview' ? 'All account assets' : (tab === 'Binary' ? 'Options' : tab) + ' assets'} />
      {tab !== 'Binary' && tab !== 'Finance' && <div className="flex min-w-0 flex-col gap-1.5 sm:gap-3">
        {categories.length > 2 && <div className="nexi-scroll-rail flex min-w-0 gap-2 overflow-x-auto pb-1" role="group" aria-label="Asset categories">
          {categories.map((item) => (
            <button key={item} type="button" aria-pressed={category === item} data-haptic="selection" onClick={() => onCategoryChange(item)} className={'min-h-11 shrink-0 rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA] ' + (category === item ? 'border-[#B996FF] bg-[#2A1742] text-white' : 'border-transparent bg-transparent text-[#C3BBD0] hover:bg-white/[0.05]')}>
              {item}
            </button>
          ))}
        </div>}
        <div className="flex min-w-0 flex-wrap items-end gap-2">
          <label className="block min-w-0 flex-[1_1_10rem] text-xs text-[#C3BBD0]">
            Search assets
            <input id="wallet-asset-search" name="wallet-asset-search" type="search" value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Name or symbol" className="nexi-input mt-1 min-h-[44px] w-full px-3 text-base leading-[1.375] lg:text-sm lg:leading-5" />
          </label>
          <button type="button" aria-pressed={hideZero} onClick={() => onHideZeroChange(!hideZero)} className={'min-h-11 min-w-11 rounded-lg border px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA] ' + (hideZero ? 'border-[#B996FF] bg-[#2A1742] text-white' : 'border-[#A99DB8] bg-transparent text-[#C3BBD0]')}>
            {hideZero ? 'Show 0' : 'Hide 0'}
          </button>
        </div>
      </div>}
      {state !== 'LIVE' ? (
        <WalletHoldingsReadState state={state} denied={denied} onRetry={onRetry} />
      ) : visibleAssets.length === 0 ? (
        <DataStatePanel state="EMPTY" title="No matching wallet assets" message="Change the search or category, or show zero balances." />
      ) : (
        <div className={walletAdaptive.assetContainer + " mt-3 min-w-0"}>
          <div className={walletAdaptive.assetHeader + " gap-3 bg-[#171022] px-4 py-2 text-xs uppercase tracking-[0.12em] text-[#A99DB8]"}>
            <span>Asset</span><span className="text-right">Available</span><span className="text-right">{tab === 'Finance' ? 'Committed' : 'Locked'}</span><span className="text-right">Total</span>
          </div>
          <div className={walletAdaptive.assetList + " mt-1 space-y-0.5"} aria-label="Wallet assets">
            {visibleAssets.map((item) => <WalletAssetRow key={item.name} item={item} tab={tab} concealed={concealed} onOpen={onOpenAsset} />)}
          </div>
        </div>
      )}
    </Panel>
  );
}


export default function WalletPage() {
  const [tab, setTab] = useState<Tab>('Overview');
  const [category, setCategory] = useState<Category>('All');
  const [assetSearch, setAssetSearch] = useState('');
  const [focusedAsset, setFocusedAsset] = useState<string | null>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (focusedAsset) detailHeading.current?.focus(); }, [focusedAsset]);
  const [hideZero, setHideZero] = useState(false);
  const [walletAmountsHidden, setWalletAmountsHidden] = useState(false);
  const [walletRecoverySnapshot, setWalletRecoverySnapshot] = useState<WalletRecoverySnapshot | null>(null);
  const [activityTypeFilter, setActivityTypeFilter] = useState('');
  const [activityAssetFilter, setActivityAssetFilter] = useState('');
  const [activityStatusFilter, setActivityStatusFilter] = useState('');
  const [activityReferenceFilter, setActivityReferenceFilter] = useState('');
  useEffect(() => {
    const applyReference = (value: unknown) => {
      if (typeof value === 'string' && /^[A-Za-z0-9._:-]{1,160}$/.test(value)) {
        // A receipt link is user-scoped, not scoped to the currently selected account tab.
        setTab('Overview');
        setFocusedAsset(null);
        setActivityReferenceFilter(value);
      }
    };
    applyReference(new URLSearchParams(window.location.search).get('activityReferenceId'));
    const receiveReceipt = (event: Event) => {
      setActivityTypeFilter('');
      setActivityAssetFilter('');
      setActivityStatusFilter('');
      applyReference((event as CustomEvent<unknown>).detail);
    };
    window.addEventListener('nexi-wallet-activity-reference', receiveReceipt);
    return () => window.removeEventListener('nexi-wallet-activity-reference', receiveReceipt);
  }, []);
  const activityFilters = useMemo(() => ({ type: activityTypeFilter, asset: focusedAsset ?? activityAssetFilter, status: activityStatusFilter, referenceId: activityReferenceFilter }), [activityTypeFilter, activityAssetFilter, activityStatusFilter, activityReferenceFilter, focusedAsset]);
  const activityScope = tab === 'Overview' ? null : tab === 'Funding' ? 'MAIN' : tab === 'Binary' ? 'BINARY' : tab.toUpperCase();
  const { userId, sessionChecked, sessionGeneration, state, walletDenied, actionsReady, withdrawalReadReady, payload, activities, activityState, loadWallet, retryActivity, loadMoreActivity, activityNextPageError, activityHasMore, loadingMoreActivity } = useWalletAuthority(activityFilters, activityScope);
  const pendingWalletRecoveries = visibleWalletRecoveryActions(walletRecoverySnapshot, userId, sessionGeneration, sessionPrincipalId(), getSessionGeneration());
  const refreshWalletRecoveries = useCallback(() => {
    const principal = sessionPrincipalId();
    const generation = getSessionGeneration();
    if (!sessionChecked || !userId || principal !== userId || generation !== sessionGeneration) { setWalletRecoverySnapshot(null); return; }
    const actions: Action[] = [];
    const savedAtByAction: Partial<Record<Action, string>> = {};
    for (const { intentKind, action } of walletRecoveryDefinitions) {
      const saved = readPendingEconomicIntent(intentKind, principal);
      if (!saved) continue;
      actions.push(action);
      if (saved.savedAt) savedAtByAction[action] = saved.savedAt;
    }
    setWalletRecoverySnapshot({ principal, generation, actions, savedAtByAction });
  }, [userId, sessionChecked, sessionGeneration]);
  useEffect(() => {
    refreshWalletRecoveries();
    window.addEventListener('nexi:wallet-session', refreshWalletRecoveries);
    window.addEventListener('nexi:wallet-authority-changed', refreshWalletRecoveries);
    document.addEventListener('visibilitychange', refreshWalletRecoveries);
    return () => {
      window.removeEventListener('nexi:wallet-session', refreshWalletRecoveries);
      window.removeEventListener('nexi:wallet-authority-changed', refreshWalletRecoveries);
      document.removeEventListener('visibilitychange', refreshWalletRecoveries);
    };
  }, [refreshWalletRecoveries]);
  const activeWalletAction = useRef<Action | null>(null);
  const closeWalletAction = (expected: Action) => {
    if (activeWalletAction.current === expected) {
      activeWalletAction.current = null;
      setAction(null);
      setOptionsFundingDraft(false);
    }
    refreshWalletRecoveries();
  };
  const refreshWalletAfterOperation = async () => { await loadWallet(); refreshWalletRecoveries(); };
  const { marketPairs, metal, shares, forex } = useFreshMarketData();
  const [action, setAction] = useState<Action | null>(null);
  const [currency, setCurrency] = useState('');
  const [optionsReturn, setOptionsReturn] = useState<string | null>(null);
  const [optionsFundingDraft, setOptionsFundingDraft] = useState(false);
  const fundingActionOpened = useRef(false);
  const depositDestinationsQuery = useQuery(walletDepositDestinationsQueryOptions(userId, tab === 'Funding' && sessionChecked && Boolean(userId)));
  const { data: destinationData, isError: destinationError } = depositDestinationsQuery;
  const depositDestinations = useMemo<DepositDestination[]>(
    () => destinationError ? [] : destinationData ?? [],
    [destinationError, destinationData],
  );
  const holdingsState: ReadState = tab === 'Funding' && state === 'LIVE'
    ? destinationError ? 'ERROR' : !destinationData ? 'LOADING' : 'LIVE'
    : state;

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
    if (!optionsReturn || !userId || !actionsReady || fundingActionOpened.current) return;
    fundingActionOpened.current = true;
    setOptionsFundingDraft(true);
    setCurrency('USDT');
    activeWalletAction.current = 'Transfer';
    setAction('Transfer');
  }, [optionsReturn, userId, actionsReady]);

  const root = record(payload);
  const transferBalances = useMemo<Partial<Record<string, Record<string, string>>>>(() => {
    if (state !== 'LIVE') return {};
    return Object.fromEntries(([
      ['MAIN', 'Funding'], ['SPOT', 'Spot'], ['MARGIN', 'Margin'], ['BINARY', 'Binary'], ['FINANCE', 'Finance'],
    ] as const).map(([scope, account]) => [scope, Object.fromEntries(readAssets(payload, account)
      .filter(asset => (asset.accountExists || asset.verifiedEmpty) && sumVerifiedWalletBalances([asset.available]) !== null)
      .map(asset => [asset.name.toUpperCase(), String(asset.available)]))]));
  }, [state, payload]);
  const allMarketPairs = useMemo(() => [...marketPairs, ...metal, ...shares, ...forex], [marketPairs, metal, shares, forex]);
  const walletScopedAssets = useMemo(() => readAssets(payload, tab), [payload, tab]);
  const assets = useMemo(() => {
    if (tab === 'Funding') {
      const configured = new Set(depositDestinations.map((row) => String(row.asset ?? '').trim().toUpperCase()));
      return mergeDepositAssets(walletScopedAssets.filter((asset) => configured.has(asset.name)), depositDestinations);
    }
    if (tab === 'Overview' || tab === 'Spot') return mergeMarketAssets(walletScopedAssets, tab, state === 'LIVE' ? payload : null);
    if (tab === 'Binary') return walletScopedAssets.filter((asset) => asset.name === 'USDT');
    if (tab === 'Finance') return walletScopedAssets.filter((asset) => asset.name === 'USDT' || asset.accountExists);
    return walletScopedAssets;
  }, [walletScopedAssets, tab, depositDestinations, payload, state]);
  const categories: Category[] = ['All', ...new Set(assets.flatMap((asset) => asset.category ? [asset.category] : []))];
  const assetCategory = categories.includes(category) ? category : 'All';
  const overviewAssets = useMemo(() => readAssets(payload, 'Overview'), [payload]);
  const conversionBalancesByScope = useMemo(() => ({
    MAIN: readAssets(payload, 'Funding', true).filter((asset) => (asset.accountExists || asset.verifiedEmpty) && sumVerifiedWalletBalances([asset.available]) !== null).map((asset) => ({ asset: asset.name, available: String(asset.available) })),
    SPOT: readAssets(payload, 'Spot').filter((asset) => (asset.accountExists || asset.verifiedEmpty) && sumVerifiedWalletBalances([asset.available]) !== null).map((asset) => ({ asset: asset.name, available: String(asset.available) })),
  }), [payload]);
  const valuation = useMemo(() => estimatePortfolio(overviewAssets, root.currencies, allMarketPairs), [overviewAssets, root.currencies, allMarketPairs]);
  const visibleAssets = useMemo(() => {
    const query = assetSearch.trim().toLowerCase();
    return assets.filter((item) => (tab === 'Binary' || tab === 'Finance' || assetCategory === 'All' || item.category === assetCategory)
      && (tab === 'Binary' || tab === 'Finance' || !query || `${item.name} ${item.displayName}`.toLowerCase().includes(query))
      && (tab === 'Binary' || tab === 'Finance' || !hideZero || (!item.accountExists && !item.verifiedEmpty) || !isVerifiedZero(item.total)));
  }, [assets, assetCategory, assetSearch, hideZero, tab]);
  const authenticated = Boolean(userId);
  const currencies = useMemo(() => walletScopedAssets.map((asset) => ({ symbol: asset.name })), [walletScopedAssets]);
  const fundingCurrencies = useMemo(() => readAssets(payload, 'Funding').map((asset) => ({ symbol: asset.name })), [payload]);
  const transferCurrencies = useMemo(() => {
    const catalog = Array.isArray(root.currencies) ? root.currencies.map(symbol => String(symbol).toUpperCase()) : currencies.map(item => item.symbol);
    const ownedFinance = readAssets(payload, 'Finance').filter(asset => asset.accountExists).map(asset => asset.name);
    return [...new Set([...catalog, ...ownedFinance])].map(symbol => ({ symbol }));
  }, [root.currencies, currencies, payload]);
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
    setOptionsFundingDraft(false);
    activeWalletAction.current = next;
    setAction(next);
    if (next === 'Deposit' || next === 'Withdraw') {
      setCurrency(fundingCurrencies[0]?.symbol ?? '');
      return;
    }
    if (next !== 'Convert') setCurrency(next === 'Transfer' && focusedAsset ? focusedAsset : next === 'Transfer' ? currencies.find(c => c.symbol === 'USDT')?.symbol ?? currencies[0]?.symbol ?? '' : currencies[0]?.symbol ?? '');
  };


  const selectRecoveryAction = (next: Action) => {
    const definition = walletRecoveryDefinitions.find(item => item.action === next);
    const principal = sessionPrincipalId();
    if (!definition || !principal || principal !== userId || sessionGeneration !== getSessionGeneration()
      || !pendingWalletRecoveries.includes(next) || !readPendingEconomicIntent(definition.intentKind, principal)) {
      refreshWalletRecoveries();
      return;
    }
    selectAction(next);
  };

  const detailedAsset = focusedAsset ? assets.find(asset => asset.name === focusedAsset) : null;
  const closeAsset = () => {
    const restoredAsset = focusedAsset;
    setFocusedAsset(null);
    requestAnimationFrame(() => {
      const row = restoredAsset ? document.getElementById('wallet-asset-' + encodeURIComponent(restoredAsset)) : null;
      (row ?? document.getElementById('wallet-page-title'))?.focus();
    });
  };
  const openAsset = (asset: string) => {
    setFocusedAsset(asset);
    setActivityTypeFilter('');
    setActivityStatusFilter('');
    setActivityReferenceFilter('');
  };
  const showTransferHistory = () => {
    setFocusedAsset(null);
    setTab('Overview');
    setActivityTypeFilter('WALLET_ACCOUNT_TRANSFER');
    setActivityAssetFilter('');
    setActivityStatusFilter('');
    setActivityReferenceFilter('');
    requestAnimationFrame(() => document.getElementById('wallet-activity')?.scrollIntoView({ block: 'start' }));
  };
  const showTransferReceipt = (reference: string) => {
    setFocusedAsset(null);
    setTab('Overview');
    setActivityTypeFilter('');
    setActivityAssetFilter('');
    setActivityStatusFilter('');
    setActivityReferenceFilter(reference);
    requestAnimationFrame(() => document.getElementById('wallet-activity')?.scrollIntoView({ block: 'start' }));
  };

  if (sessionChecked && !authenticated) {
    return <PageShell><div className="mx-auto max-w-xl pt-8 sm:pt-14"><Panel className="p-5 text-center sm:p-7"><div className="mx-auto max-w-sm"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#48C0CC]">Protected wallet</p><h1 className="mt-2 text-xl font-semibold text-white">Verify your Ethereum wallet</h1><p className="mt-2 text-sm leading-6 text-[#A99DB8]">Explore markets without signing in. Connect and verify your wallet to view balances and use wallet services.</p><div className="mx-auto mt-5 max-w-xs"><WalletConnectControl compact /></div></div></Panel></div></PageShell>;
  }

  return <PageShell>
    <header className="nexi-wallet-heading mx-auto mb-2 flex min-w-0 max-w-7xl flex-wrap items-center justify-between gap-2">
      <div className="min-w-0"><h1 id="wallet-page-title" tabIndex={-1} className="break-words text-[length:var(--nexi-page-heading-size)] leading-[1.25] font-semibold tracking-tight text-[#F5F7FB]">{focusedAsset ? focusedAsset + " wallet" : "Wallet"}</h1></div>
      {optionsReturn && <Link href={optionsReturn} className="inline-flex min-h-11 items-center rounded-lg border border-violet-300/20 px-3 text-xs font-semibold text-[#CFC4FF]">Return to Options</Link>}
    </header>
    <WalletDashboardLayout>
      {!focusedAsset && <>
      <WalletSummary root={root} state={state} valuation={valuation} action={action} concealed={walletAmountsHidden} onTogglePrivacy={() => setWalletAmountsHidden((hidden) => !hidden)} onSelect={selectAction} />
      {pendingWalletRecoveries.length > 0 && <WalletRecoveryCard actions={pendingWalletRecoveries} savedAtByAction={walletRecoverySnapshot?.savedAtByAction} onSelect={selectRecoveryAction} />}
      <WalletAccountTabs tab={tab} onTabChange={setTab} />
      </>}
      <section className="min-w-0"><div className="min-w-0 space-y-3">
        {!focusedAsset && <WalletAccountPanel tab={tab} />}
        {focusedAsset ? <Panel className="space-y-3 p-3 sm:p-4">
          <button type="button" className="min-h-11 text-sm font-semibold text-violet-200 underline underline-offset-2" onClick={closeAsset}>Back to assets</button>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h2 ref={detailHeading} tabIndex={-1} className="text-lg font-semibold">{focusedAsset} holdings</h2><p className="text-sm text-[#C3BBD0]">{activityScope ? walletScopeName(activityScope) : 'All accounts'}</p></div>
            <button type="button" aria-pressed={walletAmountsHidden} onClick={() => setWalletAmountsHidden(hidden => !hidden)} className="min-h-11 px-2 text-sm text-violet-200">{walletAmountsHidden ? 'Show balances' : 'Hide balances'}</button>
          </div>
          <dl className="grid grid-cols-2 gap-3 border-y border-violet-300/15 py-3">
            {([{ label: 'Total', value: detailedAsset?.total }, { label: 'Available', value: detailedAsset?.available }, { label: 'Locked', value: detailedAsset?.locked }] as const).map(({ label, value }, index) => <div key={label} className={index === 0 ? 'col-span-2 min-w-0' : 'min-w-0'}><dt className="text-xs text-[#C3BBD0]">{label}</dt><dd className={index === 0 ? 'text-xl font-semibold' : 'text-sm font-semibold'}><WalletQuantity value={state === 'LIVE' ? value : undefined} unit={focusedAsset} fieldLabel={label} concealed={walletAmountsHidden} /></dd></div>)}
          </dl>
          <button type="button" disabled={state !== 'LIVE'} className="min-h-11 rounded-lg border border-violet-300/20 px-3 text-sm font-semibold text-violet-200 disabled:opacity-50" onClick={() => selectAction('Transfer')}>Transfer {focusedAsset}</button>
        </Panel> : <WalletAssets tab={tab} category={assetCategory} categories={categories} onCategoryChange={setCategory} state={holdingsState} denied={Boolean(walletDenied)} onRetry={() => { void loadWallet(); if (tab === 'Funding') void depositDestinationsQuery.refetch(); }} visibleAssets={visibleAssets} search={assetSearch} onSearchChange={setAssetSearch} hideZero={hideZero} onHideZeroChange={setHideZero} concealed={walletAmountsHidden} onOpenAsset={openAsset} />}
        <WalletActivityHistory state={activityState} activityScope={activityScope} activities={activities} typeFilter={activityTypeFilter} assetFilter={focusedAsset ?? activityAssetFilter} focusedAsset={focusedAsset} statusFilter={activityStatusFilter} referenceFilter={activityReferenceFilter} onTypeFilter={setActivityTypeFilter} onAssetFilter={setActivityAssetFilter} onStatusFilter={setActivityStatusFilter} onReferenceFilter={(value) => { setActivityTypeFilter(''); setActivityAssetFilter(''); setActivityStatusFilter(''); setActivityReferenceFilter(value); }} concealed={walletAmountsHidden} onRetry={retryActivity} onLoadMore={loadMoreActivity} hasMore={activityHasMore} loadingMore={loadingMoreActivity} loadMoreError={activityNextPageError} />
      </div></section>
      <DepositModal isOpen={action === 'Deposit'} onClose={() => closeWalletAction('Deposit')} currencies={fundingCurrencies} selectedCurrency={currency} onSelectCurrency={setCurrency} onCompleted={refreshWalletAfterOperation} concealed={walletAmountsHidden} />
      <WithdrawModal isOpen={action === 'Withdraw'} availableByAsset={transferBalances.MAIN} walletReadReady={withdrawalReadReady} onClose={() => closeWalletAction('Withdraw')} currencies={fundingCurrencies} selectedCurrency={currency} onSelectCurrency={setCurrency} onCompleted={refreshWalletAfterOperation} />
      <TransferModal isOpen={action === 'Transfer'} onClose={() => closeWalletAction('Transfer')} currencies={transferCurrencies} selectedCurrency={currency} onSelectCurrency={setCurrency} availableByScope={transferBalances} walletReadReady={actionsReady} initialSourceScope={activityScope === 'SPOT' || activityScope === 'MARGIN' || activityScope === 'BINARY' || activityScope === 'FINANCE' ? activityScope : 'MAIN'} onViewReceipt={showTransferReceipt} onViewHistory={showTransferHistory} concealed={walletAmountsHidden} initialDestinationScope={optionsFundingDraft ? 'BINARY' : undefined} onCompleted={refreshWalletAfterOperation} />
      <ConvertModal isOpen={action === 'Convert'} onClose={() => closeWalletAction('Convert')} eligiblePairs={conversionPairs} balancesByScope={conversionBalancesByScope} walletReadState={state} walletReadReady={actionsReady} eligibilityStatus={conversionPairState} onRetryEligibility={() => setConversionRefreshKey((current) => current + 1)} selectedCurrency={currency} initialScope={activityScope === 'SPOT' ? 'SPOT' : 'MAIN'} concealed={walletAmountsHidden} onCompleted={refreshWalletAfterOperation} />
    </WalletDashboardLayout>
  </PageShell>;
}
