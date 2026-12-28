'use client';

import { useEffect, useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import AssetIcon from '../../../components/AssetIcon';
import { findAsset } from '../../../lib/asset-registry';
import WalletChoiceSheet from './WalletChoiceSheet';
import type { FinancialOperationsControllerWalletTransferCapabilitiesResponse } from '../../../../../shared/contracts/generated';
import { displaySpendableAmount, displayWalletAmount } from './wallet-display-amount';
import ModalSurface from '../../../components/ModalSurface';
import { ArrowDownUp, X } from 'lucide-react';
import { toast } from 'sonner';
import { hapticFeedback } from '../../../lib/haptics';
import api from '../../../lib/api';
import { financialRejectionMessage } from '../../../lib/financial-rejection';
import { sessionPrincipalId } from '../../../lib/wallet-auth';
import { getSessionGeneration } from '../../../lib/auth-session';
import { getIntentKey, type PendingIntentKey } from '../../../lib/intent-key';
import { clearPendingEconomicIntent, persistPendingEconomicIntent, readPendingEconomicIntent } from '../../../lib/pending-economic-intent';
import { decimalLessThanOrEqual, positiveDecimalAmount } from '../../../lib/trading-states';

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  currencies: Array<{ symbol: string }>;
  selectedCurrency: string;
  onSelectCurrency: (symbol: string) => void;
  onCompleted?: () => void | Promise<void>;
  availableByScope: Partial<Record<WalletScope, Record<string, string>>>;
  walletReadReady: boolean;
  initialSourceScope: WalletScope;
  onViewReceipt: (reference: string) => void;
  onViewHistory: () => void;
  concealed: boolean;
  initialDestinationScope?: 'BINARY';
}

type WalletScope = 'MAIN' | 'SPOT' | 'MARGIN' | 'BINARY' | 'FINANCE';
const walletScopes: Array<{ value: WalletScope; label: string }> = [
  { value: 'MAIN', label: 'Funding' },
  { value: 'SPOT', label: 'Spot' },
  { value: 'MARGIN', label: 'Margin' },
  { value: 'BINARY', label: 'Options' },
  { value: 'FINANCE', label: 'Finance' },
];
const validAmount = positiveDecimalAmount;
const validRecipientCode = (value: string) => /^[1-9]\d{5}$/.test(value);
const sameAmount = (left: unknown, right: unknown) =>
  positiveDecimalAmount(left) && positiveDecimalAmount(right)
  && decimalLessThanOrEqual(left, right) && decimalLessThanOrEqual(right, left);

export default function TransferModal({ isOpen, onClose, currencies, selectedCurrency, onSelectCurrency, onCompleted, availableByScope, walletReadReady, initialSourceScope, onViewReceipt, onViewHistory, concealed, initialDestinationScope }: TransferModalProps) {
  const [mode, setMode] = useState<'WALLETS' | 'USER'>('WALLETS');
  const [sourceScope, setSourceScope] = useState<WalletScope>('MAIN');
  const [destinationScope, setDestinationScope] = useState<WalletScope>('SPOT');
  const [internalAsset, setInternalAsset] = useState(selectedCurrency);
  const [recipientCode, setRecipientCode] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const submissionLock = useRef(false);
  const previousGeneration = useRef(-1);
  const previousPrincipal = useRef<string | null>(null);
  const pendingIntent = useRef<PendingIntentKey | null>(null);
  const [unknownIntentKey, setUnknownIntentKey] = useState<string | null>(null);
  const pendingMode = useRef<'WALLETS' | 'USER' | null>(null);
  const pendingPrincipal = useRef<string | null>(null);
  const [receipt, setReceipt] = useState<{ reference: string; message: string } | null>(null);
  const close = () => { if (submissionLock.current && !receipt) return; if (!unknownIntentKey) pendingIntent.current = null; onClose(); };

  useEffect(() => {
    const restore = () => {
      const generation = getSessionGeneration();
      const principal = sessionPrincipalId();
      if (previousGeneration.current === generation && previousPrincipal.current === principal) return;
      previousGeneration.current = generation;
      previousPrincipal.current = principal;
      submissionLock.current = false;
      setBusy(false);
      setReceipt(null);
      setAmount('');
      setRecipientCode('');
      const stored = principal ? readPendingEconomicIntent('transfer', principal) : null;
      pendingIntent.current = stored?.intent ?? null;
      pendingMode.current = stored?.context.mode === 'USER' ? 'USER' : stored ? 'WALLETS' : null;
      pendingPrincipal.current = stored?.principal ?? null;
      setUnknownIntentKey(stored?.intent.key ?? null);
    };
    restore();
    window.addEventListener('nexi:wallet-session', restore);
    return () => window.removeEventListener('nexi:wallet-session', restore);
  }, []);

  const recheckUnknownTransfer = async (key: string) => {
    const principal = sessionPrincipalId();
    const generation = getSessionGeneration();
    const current = () => getSessionGeneration() === generation && sessionPrincipalId() === principal;
    if (!principal || principal !== pendingPrincipal.current || pendingIntent.current?.key !== key) {
      toast.warning('Verify the original wallet session before checking this transfer.');
      return;
    }
    const modeToRecheck = pendingMode.current;
    try {
      let confirmed = false;
      if (modeToRecheck === 'WALLETS') {
        const response = await api.get<{ activities: Array<{
          type?: string; status?: string; idempotencyKey?: string; referenceId?: string; ledgerCorrelationId?: string;
          details?: string; relatedLedgerPostings?: Array<{ id?: string; kind?: string; referenceId?: string; correlationId?: string; scope?: string }>;
        }> }>('/wallet/activity', { params: { limit: 1, type: 'WALLET_ACCOUNT_TRANSFER', status: 'COMPLETED', correlationId: key, referenceId: key } });
        confirmed = Array.isArray(response.data?.activities) && response.data.activities.some((item) => {
          if (item?.type !== 'WALLET_ACCOUNT_TRANSFER' || item.status !== 'COMPLETED'
            || item.idempotencyKey !== key || item.ledgerCorrelationId !== key || item.referenceId !== key) return false;
          let details: { debitPostingId?: string; creditPostingId?: string; sourceScope?: string; destinationScope?: string };
          try { details = JSON.parse(item.details ?? 'null') ?? {}; } catch { return false; }
          if (!details.debitPostingId || !details.creditPostingId || details.debitPostingId === details.creditPostingId) return false;
          const postings = item.relatedLedgerPostings ?? [];
          return postings.some((posting) =>
            posting.id === details.debitPostingId && posting.kind === 'TRANSFER'
            && posting.referenceId === key && posting.correlationId === key && posting.scope === details.sourceScope)
            && postings.some((posting) =>
              posting.id === details.creditPostingId && posting.kind === 'TRANSFER'
              && posting.referenceId === key && posting.correlationId === key && posting.scope === details.destinationScope);
        });
      } else if (modeToRecheck === 'USER') {
        const response = await api.get<Array<{ idempotencyKey?: string; fromUserId?: string }>>('/financial/transfers', { params: { idempotencyKey: key } });
        confirmed = Array.isArray(response.data) && response.data.some((item) =>
          item?.idempotencyKey === key && item.fromUserId === principal);
      }
      if (!current() || pendingIntent.current?.key !== key) return;
      if (!confirmed) {
        toast.warning('Transfer outcome remains unknown. Do not send it again; review Wallet activity or contact Support.');
        return;
      }
      if (!clearPendingEconomicIntent('transfer', principal, key)) {
        setUnknownIntentKey(key);
        toast.warning('Your transfer is confirmed. Check its status before submitting another transfer.');
        return;
      }
      pendingIntent.current = null;
      pendingMode.current = null;
      pendingPrincipal.current = null;
      setUnknownIntentKey(null);
      setAmount('');
      setRecipientCode('');
      if (modeToRecheck === 'WALLETS') setReceipt({ reference: key, message: 'Transfer confirmed.' });
      else { toast.success('Transfer confirmed.'); onClose(); }
      try { await onCompleted?.(); } catch { if (current()) toast.warning('Transfer confirmed, but Wallet refresh failed.'); }
    } catch {
      if (current() && pendingIntent.current?.key === key)
        toast.error('We couldn’t confirm your transfer status. Check Wallet activity before transferring again.');
    }
  };

  const wasOpen = useRef(false);
  useEffect(() => {
    const opening = isOpen && !wasOpen.current;
    wasOpen.current = isOpen;
    if (!opening) return;
    const source = initialDestinationScope ? 'MAIN' : initialSourceScope;
    setMode('WALLETS');
    setSourceScope(source);
    setDestinationScope(initialDestinationScope ?? (source === 'MAIN' ? 'SPOT' : 'MAIN'));
    setInternalAsset(selectedCurrency);
    setAmount('');
    setReceipt(null);
  }, [isOpen, initialSourceScope, initialDestinationScope, selectedCurrency]);

  const principal = sessionPrincipalId();
  const generation = getSessionGeneration();
  const eligibility = useQuery({
    queryKey: ['wallet-transfer-capabilities', principal, generation],
    enabled: isOpen && mode === 'WALLETS' && Boolean(principal),
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await api.get<FinancialOperationsControllerWalletTransferCapabilitiesResponse>('/financial/wallet-transfer-capabilities', { signal });
      if (signal.aborted || getSessionGeneration() !== generation || sessionPrincipalId() !== principal) throw new Error('Wallet session changed');
      const rows = response.data;
      if (!Array.isArray(rows) || rows.length !== walletScopes.length
        || !walletScopes.every(({ value }) => rows.filter(row => row?.scope === value
          && Array.isArray(row.assets) && row.assets.every(asset => typeof asset === 'string')
          && (row.sourceAssets === undefined || (Array.isArray(row.sourceAssets) && row.sourceAssets.every(asset => typeof asset === 'string')))
          && (row.destinationAssets === undefined || (Array.isArray(row.destinationAssets) && row.destinationAssets.every(asset => typeof asset === 'string')))).length === 1)) {
        throw new Error('Transfer availability is unavailable');
      }
      return rows;
    },
  });
  const walletAsset = internalAsset.toUpperCase();
  const spendable = availableByScope[sourceScope]?.[walletAsset] ?? null;
  const requiresUsdt = [sourceScope, destinationScope].some(scope => scope === 'MARGIN' || scope === 'BINARY');
  const eligibleIn = (scope: WalletScope, asset: string, direction: 'source' | 'destination') => {
    const row = eligibility.data?.find(item => item.scope === scope);
    return (direction === 'source' ? row?.sourceAssets ?? row?.assets : row?.destinationAssets ?? row?.assets)?.includes(asset);
  };
  const routeUnsupported = (asset: string) => eligibleIn(sourceScope, asset, 'source') === false || eligibleIn(destinationScope, asset, 'destination') === false;
  const wrongAsset = (requiresUsdt && walletAsset !== 'USDT') || routeUnsupported(walletAsset);
  const eligibilityReady = eligibility.isSuccess && !eligibility.isFetching;
  const exceedsBalance = spendable !== null && validAmount(amount) && !decimalLessThanOrEqual(amount, spendable);
  const canMove = Boolean(walletAsset) && eligibilityReady && !wrongAsset && walletReadReady && spendable !== null && !exceedsBalance && sourceScope !== destinationScope;
  const userAsset = selectedCurrency.toUpperCase();
  const userSpendable = availableByScope.MAIN?.[userAsset] ?? null;
  const userExceedsBalance = userSpendable !== null && validAmount(amount) && !decimalLessThanOrEqual(amount, userSpendable);
  const canTransferToUser = Boolean(userAsset) && validRecipientCode(recipientCode) && walletReadReady && userSpendable !== null && !userExceedsBalance;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const principal = sessionPrincipalId();
    const generation = getSessionGeneration();
    const current = () => getSessionGeneration() === generation && sessionPrincipalId() === principal;
    if (submissionLock.current || unknownIntentKey || receipt || !principal || !validAmount(amount)) return;
    const asset = mode === 'WALLETS' ? internalAsset : selectedCurrency;
    if (!asset || !currencies.some((currency) => currency.symbol === asset)) return;
    if (mode === 'WALLETS') {
      if (sourceScope === destinationScope) {
        if (event.nativeEvent.isTrusted) hapticFeedback('warning');
        toast.error('Choose two different Wallet accounts.');
        return;
      }
      if (!canMove) {
        if (event.nativeEvent.isTrusted) hapticFeedback('warning');
        toast.error(wrongAsset ? 'This asset is not supported by both accounts.' : !eligibilityReady ? 'Transfer availability is not confirmed.' : spendable === null ? 'Source balance is unavailable. Refresh Wallet and try again.' : !walletReadReady ? 'Waiting for your Wallet balance to refresh.' : 'Amount exceeds the transferable balance.');
        return;
      }
    } else {
      if (!validRecipientCode(recipientCode)) {
        toast.error('Enter a six-digit NEXI user code beginning with 1–9.');
        return;
      }
      if (!canTransferToUser) {
        toast.error(!walletReadReady || userSpendable === null ? 'Funding balance is not confirmed. Refresh Wallet and try again.' : 'Amount exceeds the available Funding balance.');
        return;
      }
    }

    const intent = getIntentKey(pendingIntent.current, JSON.stringify([principal, mode, sourceScope, destinationScope, asset, mode === 'USER' ? Number(recipientCode) : null, amount]), mode === 'WALLETS' ? 'wallet-account-transfer' : 'transfer');
    if (!persistPendingEconomicIntent('transfer', { principal, intent: { key: intent.key, fingerprint: 'redacted' }, context: { mode } })) {
      setUnknownIntentKey(readPendingEconomicIntent('transfer', principal)?.intent.key ?? 'unresolved');
      toast.error('A previous transfer may still be processing. Recheck it before submitting another transfer.');
      return;
    }
    pendingIntent.current = intent;
    pendingMode.current = mode;
    pendingPrincipal.current = principal;
    submissionLock.current = true;
    setBusy(true);
    try {
      let confirmation: string;
      if (mode === 'WALLETS') {
        const response = await api.post<{ transfer?: { idempotencyKey?: string; asset?: string; amount?: string; sourceScope?: string; destinationScope?: string }; postings?: { debitPostingId?: string; creditPostingId?: string } }>('/financial/account-transfers', {
          sourceScope,
          destinationScope,
          asset,
          amount,
          idempotencyKey: intent.key,
        });
        if (response.data?.transfer?.idempotencyKey !== intent.key || response.data?.transfer?.asset !== asset ||
            response.data?.transfer?.sourceScope !== sourceScope || response.data?.transfer?.destinationScope !== destinationScope ||
            !sameAmount(response.data?.transfer?.amount, amount) ||
            !response.data?.postings?.debitPostingId || !response.data?.postings?.creditPostingId ||
            response.data.postings.debitPostingId === response.data.postings.creditPostingId)
          throw new Error('Original account transfer acknowledgement was not confirmed');
        confirmation = `${displayWalletAmount(amount)} ${asset} transferred from ${accountName(sourceScope)} to ${accountName(destinationScope)}.`;
      } else {
        const toUserCode = Number(recipientCode);
        const response = await api.post<{ transfer?: { idempotencyKey?: string; fromUserId?: string; asset?: string; amount?: string; debitPostingId?: string; creditPostingId?: string } }>('/financial/transfers', {
          toUserCode,
          asset,
          amount,
          idempotencyKey: intent.key,
        });
        if (response.data?.transfer?.idempotencyKey !== intent.key || response.data?.transfer?.fromUserId !== principal ||
            response.data?.transfer?.asset !== asset || !sameAmount(response.data?.transfer?.amount, amount) ||
            !response.data?.transfer?.debitPostingId || !response.data?.transfer?.creditPostingId ||
            response.data.transfer.debitPostingId === response.data.transfer.creditPostingId)
          throw new Error('Original user transfer acknowledgement was not confirmed');
        confirmation = `${displayWalletAmount(amount)} ${asset} transferred to NEXI user ${recipientCode}.`;
      }
      if (!current()) return;
      if (!clearPendingEconomicIntent('transfer', principal, intent.key)) {
        setUnknownIntentKey(intent.key);
        toast.warning('Your transfer was accepted. Check its status before submitting another transfer.');
        return;
      }
      pendingIntent.current = null;
      pendingMode.current = null;
      pendingPrincipal.current = null;
      setUnknownIntentKey(null);
      setAmount('');
      setRecipientCode('');
      // The committed reply already proves this receipt. Don't hold it behind
      // the independent balance and Activity refresh.
      if (mode === 'WALLETS') setReceipt({ reference: intent.key, message: confirmation });
      else { toast.success(concealed ? "Transfer completed." : confirmation); onClose(); }
      try { await onCompleted?.(); }
      catch { if (current()) toast.warning('Transfer completed, but balances could not be refreshed.'); }
    } catch (error) {
      if (!current()) return;
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      if ([400, 401, 403, 404, 422].includes(status ?? -1)) {
        if (!clearPendingEconomicIntent('transfer', principal, intent.key)) {
          setUnknownIntentKey(intent.key);
          toast.warning('Your transfer was rejected, but its status needs confirmation. Recheck before trying again.');
          return;
        }
        pendingIntent.current = null;
        pendingMode.current = null;
        pendingPrincipal.current = null;
        toast.error(financialRejectionMessage('transfer', error));
      } else {
        setUnknownIntentKey(intent.key);
        toast.warning('We couldn’t confirm your transfer. Check Wallet activity before trying again.');
        void recheckUnknownTransfer(intent.key);
      }
    } finally {
      if (current()) { submissionLock.current = false; setBusy(false); }
    }
  };

  if (!isOpen) return null;
  const accountName = (scope: WalletScope) => walletScopes.find((item) => item.value === scope)?.label ?? scope;
  const chooseSource = (value: WalletScope) => {
    if (value === destinationScope) setDestinationScope(sourceScope);
    setSourceScope(value);
    setAmount('');
  };
  const chooseDestination = (value: WalletScope) => {
    setDestinationScope(value);
    setAmount('');
  };
  const swapAccounts = () => {
    setSourceScope(destinationScope);
    setDestinationScope(sourceScope);
    setAmount('');
    hapticFeedback('selection');
  };

  return <ModalSurface open={isOpen} onClose={close} title="Transfer"><section className="relative flex min-h-0 w-full max-w-md flex-col rounded-2xl border border-violet-300/20 nexi-execution-surface shadow-2xl"><div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-violet-300/10 px-4 py-2 sm:px-5"><div><h2 id="transfer-title" className="text-xl font-bold text-white">Transfer</h2></div><div className="flex items-center gap-2"><button type="button" className="min-h-11 px-2 text-sm font-semibold text-[var(--nexi-text)]" disabled={busy} onClick={() => { onViewHistory(); close(); }}>History</button><button type="button" onClick={close} disabled={busy && !receipt} aria-label="Close transfer dialog" className="inline-flex h-11 w-11 items-center justify-center text-[#C3BBD0]"><X size={22}/></button></div></div><div className="grid grid-cols-2 gap-2 p-4 pb-0" role="group" aria-label="Transfer type"><button type="button" disabled={busy || Boolean(unknownIntentKey) || Boolean(receipt)} aria-pressed={mode === 'WALLETS'} onClick={() => { setMode('WALLETS'); setAmount(''); }} className={`min-h-11 rounded-lg border px-2 text-xs font-semibold ${mode === 'WALLETS' ? 'border-[#A995FF] bg-[#2A1742] text-white' : 'border-violet-300/15 bg-[#171022] text-[#C3BBD0]'}`}>Between My Wallets</button><button type="button" disabled={busy || Boolean(unknownIntentKey) || Boolean(receipt)} aria-pressed={mode === 'USER'} onClick={() => { setMode('USER'); setAmount(''); }} className={`min-h-11 rounded-lg border px-2 text-xs font-semibold ${mode === 'USER' ? 'border-[#A995FF] bg-[#2A1742] text-white' : 'border-violet-300/15 bg-[#171022] text-[#C3BBD0]'}`}>To Another NEXI User</button></div><form onSubmit={submit} className="min-w-0 shrink-0 space-y-3  p-3 pb-4 sm:space-y-4 sm:p-5">
    {receipt ? <div className="space-y-3"><p role="status" className="text-sm text-[#F5F7FB]">{concealed ? "Transfer completed." : receipt.message}</p><button type="button" className="min-h-11 rounded-lg px-3 text-sm font-semibold text-violet-200 underline" onClick={() => { onViewReceipt(receipt.reference); close(); }}>View transfer receipt</button></div> : <>
    {mode === 'WALLETS' ? <>
      <div className="space-y-1 rounded-2xl border border-violet-300/15 bg-[#151020] p-2">
        <WalletChoiceSheet label="From" value={sourceScope} choices={walletScopes} disabled={busy || Boolean(unknownIntentKey)}
          onSelect={(next) => { hapticFeedback('selection'); chooseSource(next as WalletScope); }} />
        <button type="button" disabled={busy || Boolean(unknownIntentKey)} onClick={swapAccounts} className="mx-auto flex min-h-11 min-w-11 items-center gap-2 rounded-full border border-violet-300/25 bg-[#151020] px-3 text-xs font-semibold text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:opacity-60"><ArrowDownUp size={16} aria-hidden="true" /> Swap accounts</button>
        <WalletChoiceSheet label="To" value={destinationScope} choices={walletScopes.filter(scope => scope.value !== sourceScope)} disabled={busy || Boolean(unknownIntentKey)}
          onSelect={(next) => { hapticFeedback('selection'); chooseDestination(next as WalletScope); }} />
      </div>
      <WalletChoiceSheet label="Asset" value={internalAsset} searchable disabled={busy || Boolean(unknownIntentKey)}
        context={accountName(sourceScope) + ' → ' + accountName(destinationScope)}
        detailLabel={'Available in ' + accountName(sourceScope)}
        onSelect={(next) => { hapticFeedback('selection'); setInternalAsset(next); setAmount(''); }}
        choices={currencies.map(({ symbol }) => {
          const asset = findAsset(symbol);
          const balance = availableByScope[sourceScope]?.[symbol];
          const name = asset?.name ?? (symbol === 'USDT' ? 'Tether' : symbol);
          return { value: symbol, label: symbol, description: name === symbol ? undefined : name,
            icon: <AssetIcon item={{ assetId: asset?.id ?? symbol, symbol, displaySymbol: symbol, name }} />,
            detail: !walletReadReady || balance === undefined ? 'Unavailable' : concealed ? <span aria-label="Balance hidden">••••••</span> : <><bdi>{displaySpendableAmount(balance, symbol)}</bdi> <span>{symbol}</span></>,
            disabledReason: requiresUsdt && symbol !== 'USDT' ? 'This route supports USDT only.' : routeUnsupported(symbol) ? 'Not supported by both accounts.' : undefined };
        })} />
      {wrongAsset && <p role="status" className="text-sm text-amber-100">{requiresUsdt && walletAsset !== 'USDT' ? 'This route supports USDT only. Choose USDT or a different account.' : 'This asset is not supported by both accounts.'}</p>}
      {eligibility.isError ? <p role="status" className="text-sm text-amber-100">Transfer availability couldn’t load. <button type="button" onClick={() => void eligibility.refetch()} className="min-h-11 px-2 underline">Retry</button></p> : !eligibilityReady && <p role="status" className="text-sm text-[#C3BBD0]">Checking available transfer routes…</p>}
      <div>
        <label htmlFor="transfer-amount" className="block text-xs text-[#C3BBD0]">Amount ({walletAsset})</label>
        <div className="relative mt-1">
          <input id="transfer-amount" name="amount" aria-describedby="transfer-available" aria-invalid={exceedsBalance} className="nexi-input min-h-12 w-full pr-16 !text-base" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={busy || Boolean(unknownIntentKey)} placeholder="0.00" required />
          <button type="button" disabled={busy || Boolean(unknownIntentKey) || !walletReadReady || !eligibilityReady || concealed || wrongAsset || !validAmount(spendable)} onClick={() => { if (spendable !== null) setAmount(spendable); }} className="absolute inset-y-0 right-1 rounded-lg px-3 text-sm font-semibold text-violet-200 disabled:opacity-50">Max</button>
        </div>
        <p id="transfer-available" className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-[var(--nexi-text)]">
          <span>Available in {accountName(sourceScope)}:</span>
          {!walletReadReady || spendable === null ? <span>not confirmed</span> : concealed ? <span aria-label="Amount hidden by privacy mode">••••••</span> : (
            <bdi className="min-w-0 tabular-nums [overflow-wrap:anywhere]">{displaySpendableAmount(spendable, walletAsset)}{'\u00a0'}{walletAsset}</bdi>
          )}
        </p>
        {walletReadReady && !concealed && spendable !== null && displaySpendableAmount(spendable, walletAsset) !== displayWalletAmount(spendable) &&
          <details className="text-xs"><summary className="inline-flex min-h-11 cursor-pointer items-center">Exact available</summary>
            <p className="break-words [overflow-wrap:anywhere] font-mono tabular-nums">{displayWalletAmount(spendable)} {walletAsset}</p>
          </details>}

      </div>
      {!walletReadReady && spendable !== null && <p role="status" className="text-sm text-[#C3BBD0]">Refreshing the Wallet balance before confirmation…</p>}
      {exceedsBalance && <p className="text-sm text-amber-100">Amount exceeds the available balance.</p>}
    </> : <>
      <p className="text-sm text-[var(--nexi-text)]">From: <strong>Funding wallet</strong></p>
      <WalletChoiceSheet label="Asset" value={selectedCurrency} searchable disabled={busy || Boolean(unknownIntentKey)} context="Funding wallet" detailLabel="Available in Funding" onSelect={(next) => { hapticFeedback('selection'); onSelectCurrency(next); setAmount(''); }} choices={currencies.map(({ symbol }) => {
        const asset = findAsset(symbol);
        const balance = availableByScope.MAIN?.[symbol];
        const name = asset?.name ?? (symbol === 'USDT' ? 'Tether' : symbol);
        return { value: symbol, label: symbol, description: name === symbol ? undefined : name, icon: <AssetIcon item={{ assetId: asset?.id ?? symbol, symbol, displaySymbol: symbol, name }} />, detail: !walletReadReady || balance === undefined ? 'Unavailable' : concealed ? <span aria-label="Balance hidden">••••••</span> : <><bdi>{displaySpendableAmount(balance, symbol)}</bdi> <span>{symbol}</span></> };
      })} />
      <label className="block text-xs text-[#C3BBD0]">Recipient code<input className="nexi-input mt-1 min-h-12 w-full font-mono !text-base" inputMode="numeric" pattern="[1-9][0-9]{5}" aria-describedby="transfer-recipient-help" aria-invalid={recipientCode.length === 6 && !validRecipientCode(recipientCode)} value={recipientCode} onChange={(event) => setRecipientCode(event.target.value.replace(/\D/g, '').slice(0, 6))} disabled={busy || Boolean(unknownIntentKey)} placeholder="123456" required /></label>
      <p id="transfer-recipient-help" className="text-xs text-[var(--nexi-text-secondary)]">Enter the recipient’s six-digit NEXI user code (first digit 1–9).</p>
      <label className="block text-xs text-[#C3BBD0]">Amount ({userAsset})<input className="nexi-input mt-1 min-h-12 w-full !text-base" inputMode="decimal" aria-describedby="user-transfer-available" aria-invalid={userExceedsBalance} value={amount} onChange={(event) => setAmount(event.target.value)} disabled={busy || Boolean(unknownIntentKey)} placeholder="0.00" required /></label>
      <p id="user-transfer-available" className="flex flex-wrap gap-x-2 text-sm text-[var(--nexi-text)]" role="status"><span>Available in Funding:</span>{!walletReadReady || userSpendable === null ? <span>not confirmed</span> : concealed ? <span aria-label="Amount hidden by privacy mode">••••••</span> : <bdi className="min-w-0 tabular-nums [overflow-wrap:anywhere]">{displaySpendableAmount(userSpendable, userAsset)}{'\u00a0'}{userAsset}</bdi>}</p>
      {walletReadReady && !concealed && userSpendable !== null && displaySpendableAmount(userSpendable, userAsset) !== displayWalletAmount(userSpendable) && <details className="text-xs"><summary className="inline-flex min-h-11 cursor-pointer items-center">Exact available</summary><p className="break-words [overflow-wrap:anywhere] font-mono tabular-nums">{displayWalletAmount(userSpendable)} {userAsset}</p></details>}
      {walletReadReady && userExceedsBalance && <p className="text-sm text-amber-100">Amount exceeds the available Funding balance.</p>}
    </>}
    {unknownIntentKey && <div role="alert" className="rounded-lg border border-amber-300/25 p-3 text-sm text-amber-100">
      Transfer outcome is unresolved. Do not submit another transfer.
      <button type="button" onClick={() => void recheckUnknownTransfer(unknownIntentKey)} className="mt-2 block min-h-11 rounded-lg border border-amber-300/30 px-3 font-semibold">Recheck transfer</button>
    </div>}
    <button type="submit" disabled={busy || Boolean(unknownIntentKey) || !validAmount(amount) || (mode === 'WALLETS' ? !canMove : !canTransferToUser)} className="min-h-11 w-full rounded-xl bg-[var(--nexi-cal-violet-bright)] px-4 font-semibold text-white disabled:opacity-50">{busy ? 'Sending…' : mode === 'WALLETS' ? 'Confirm wallet transfer' : 'Transfer to user'}</button>
    </>}
  </form></section></ModalSurface>;
}
