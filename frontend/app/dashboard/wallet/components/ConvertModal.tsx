'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import WalletChoiceSheet from './WalletChoiceSheet';
import { displayCompactWalletAmount, displaySpendableAmount, displayWalletAmount } from './wallet-display-amount';
import { findAsset } from '../../../lib/asset-registry';
import ModalSurface from '../../../components/ModalSurface';
import AssetIcon from '../../../components/AssetIcon';
import { ArrowDownUp, X } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/api';
import { hapticFeedback } from '../../../lib/haptics';
import { sessionPrincipalId } from '../../../lib/wallet-auth';
import { getSessionGeneration } from '../../../lib/auth-session';
import { getIntentKey, type PendingIntentKey } from '../../../lib/intent-key';
import { clearPendingEconomicIntent, persistPendingEconomicIntent, readPendingEconomicIntent } from '../../../lib/pending-economic-intent';
import { decimalAmountWithinBalance, decimalLessThanOrEqual } from '../../../lib/trading-states';

type ConversionScope = "MAIN" | "SPOT";

interface ConvertModalProps {
  isOpen: boolean;
  onClose: () => void;
  eligiblePairs: Array<{ from: string; to: string }>;
  balancesByScope: Record<ConversionScope, Array<{ asset: string; available: string }>>;
  walletReadState: 'LOADING' | 'LIVE' | 'UNAVAILABLE' | 'ERROR';
  walletReadReady: boolean;
  eligibilityStatus: 'IDLE' | 'LOADING' | 'READY' | 'ERROR';
  onRetryEligibility: () => void;
  selectedCurrency: string;
  initialScope?: ConversionScope;
  concealed?: boolean;
  onCompleted?: () => void | Promise<void>;
}

type Quote = { accountScope: ConversionScope; id: string; fromAsset: string; toAsset: string; inputAmount: string; outputAmount: string; rate: string; expiresAt: string };

function conversionFailureMessage(error: unknown, phase: 'quote' | 'accept') {
  const response = (error as { response?: { status?: number; data?: { message?: unknown } } } | null)?.response;
  const raw = response?.data?.message;
  const message = Array.isArray(raw) ? raw.join(' ') : typeof raw === 'string' ? raw : '';
  if (/insufficient (?:funds|balance)/i.test(message)) return 'The selected account has insufficient available source asset. Transfer holdings into this account or select another account before requesting a new quote. No conversion has been confirmed.';
  if (/quote expired|conversion quote expired/i.test(message)) return 'This quote expired. Request a fresh quote to continue.';
  if (response?.status === 503 || /conversion market (?:quote )?unavailable/i.test(message)) return 'Request a fresh quote to continue.';
  if (/unsupported/i.test(message)) return 'This pair is no longer eligible. Refresh the pair list and try again.';
  if (!response) return phase === 'accept'
    ? 'Conversion outcome is unknown. Check Wallet balances and activity before starting another conversion.'
    : 'Network connection failed. Check your connection before requesting a new quote.';
  return phase === 'quote' ? 'A quote could not be created for this pair. Review the amount and try again.' : 'The conversion could not be confirmed. Refresh wallet activity before retrying.';
}

export default function ConvertModal({ isOpen, onClose, eligiblePairs, balancesByScope, walletReadState, walletReadReady, eligibilityStatus, onRetryEligibility, selectedCurrency, initialScope = 'MAIN', concealed = false, onCompleted }: ConvertModalProps) {
  const [accountScope, setAccountScope] = useState<ConversionScope>('MAIN');
  const [fromAsset, setFromAsset] = useState('');
  const [toAsset, setToAsset] = useState('');
  const eligibleFrom = useMemo(() => [...new Set(eligiblePairs.map((pair) => pair.from))], [eligiblePairs]);
  const eligibleTargets = useMemo(() => [...new Set(eligiblePairs.filter((pair) => pair.from === fromAsset).map((pair) => pair.to))], [eligiblePairs, fromAsset]);
  const [amount, setAmount] = useState('');
  const selectedAvailable = balancesByScope[accountScope].find((balance) => balance.asset === fromAsset)?.available ?? null;
  const scopeReady = walletReadState === 'LIVE' && selectedAvailable !== null;
  const scopeSufficient = scopeReady && selectedAvailable !== null && decimalAmountWithinBalance(amount.trim(), selectedAvailable);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const submissionLock = useRef(false);
  const pendingQuoteIntent = useRef<PendingIntentKey | null>(null);
  const pendingAcceptIntent = useRef<PendingIntentKey | null>(null);
  const [unknownAcceptKey, setUnknownAcceptKey] = useState<string | null>(null);
  const pendingAcceptedQuoteId = useRef<string | null>(null);
  const pendingPrincipal = useRef<string | null>(null);
  const restoredSession = useRef<{ principal: string | null; generation: number } | null>(null);

  useEffect(() => {
    const restore = () => {
      const principal = sessionPrincipalId();
      const generation = getSessionGeneration();
      if (restoredSession.current?.principal === principal && restoredSession.current.generation === generation) return;
      restoredSession.current = { principal, generation };
      // A quote belongs to the principal and session that requested it.
      pendingQuoteIntent.current = null;
      // Previous session requests cannot retain this principal's submission lock.
      submissionLock.current = false;
      setBusy(false);
      setQuote(null);
      setAmount('');
      setFeedback(null);
      const stored = principal ? readPendingEconomicIntent('conversion', principal) : null;
      pendingAcceptIntent.current = stored?.intent ?? null;
      pendingAcceptedQuoteId.current = stored?.context.quoteId ?? null;
      setAccountScope(stored?.context.accountScope === 'SPOT' ? 'SPOT' : 'MAIN');
      pendingPrincipal.current = stored?.principal ?? null;
      setUnknownAcceptKey(stored?.intent.key ?? null);
    };
    restore();
    // Bootstrap can arrive as a refresh event with a previously absent principal.
    const onSessionChange = () => restore();
    window.addEventListener('nexi:wallet-session', onSessionChange);
    return () => window.removeEventListener('nexi:wallet-session', onSessionChange);
  }, []);

  useEffect(() => {
    if (!isOpen || pendingAcceptedQuoteId.current) return;
    setAccountScope(initialScope);
    setFromAsset('');
    setToAsset('');
    setQuote(null);
    setFeedback(null);
  }, [isOpen, initialScope, selectedCurrency]);

  useEffect(() => {
    if (!isOpen || eligibilityStatus !== 'READY' || pendingAcceptedQuoteId.current || busy || quote) return;
    const preferred = selectedCurrency.trim().toUpperCase();
    const source = eligibleFrom.includes(fromAsset) ? fromAsset
      : eligibleFrom.includes(preferred) ? preferred : (eligibleFrom[0] ?? '');
    const targets = eligiblePairs.filter((pair) => pair.from === source).map((pair) => pair.to);
    const target = targets.includes(toAsset) ? toAsset : targets[0] ?? '';
    if (source === fromAsset && target === toAsset) return;
    // A refreshed list can remove a pair, but it must not reset a valid draft or the chosen wallet.
    if (fromAsset || toAsset) setAmount('');
    pendingQuoteIntent.current = null;
    setFromAsset(source);
    setToAsset(target);
  }, [isOpen, eligibilityStatus, eligiblePairs, eligibleFrom, selectedCurrency, fromAsset, toAsset, busy, quote]);

  useEffect(() => {
    if (!quote) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [quote]);

  const quoteExpiry = quote ? Date.parse(quote.expiresAt) : Number.NaN;
  const quoteExpired = Boolean(quote) && (!Number.isFinite(quoteExpiry) || quoteExpiry <= now);
  const close = () => {
    if (submissionLock.current) return;
    if (!unknownAcceptKey) {
      pendingQuoteIntent.current = null;
      pendingAcceptIntent.current = null;
    }
    onClose();
  };

  const recheckUnknownConversion = async (key: string) => {
    const principal = sessionPrincipalId();
    const generation = getSessionGeneration();
    const quoteId = pendingAcceptedQuoteId.current;
    if (!principal || principal !== pendingPrincipal.current || !quoteId || pendingAcceptIntent.current?.key !== key) {
      setFeedback('Verify the original wallet session before checking this conversion.');
      return;
    }
    try {
      const correlationId = `gate2:conversion:${quoteId}`;
      const acceptedScope = readPendingEconomicIntent("conversion", principal)?.context.accountScope ?? "MAIN";
      // Both authoritative reads are independent: expiry can be proven even if
      // Activity is unavailable, and Activity can corroborate an actual acceptance.
      const status = await api.post<{ quoteId?: string; accountScope?: string; acceptanceKey?: string; state?: string }>('/financial/conversion/acceptance-status', { quoteId, accountScope: acceptedScope, acceptanceKey: key }).catch(() => null);
      if (getSessionGeneration() !== generation || sessionPrincipalId() !== principal || pendingAcceptIntent.current?.key !== key) return;
      if (status?.data?.quoteId === quoteId && status.data.accountScope === acceptedScope && status.data.acceptanceKey === key && status.data.state === 'EXPIRED_UNACCEPTED') {
        if (!clearPendingEconomicIntent('conversion', principal, key)) return;
        pendingAcceptIntent.current = null;
        pendingAcceptedQuoteId.current = null;
        pendingPrincipal.current = null;
        pendingQuoteIntent.current = null;
        setUnknownAcceptKey(null);
        setQuote(null);
        setFeedback('The original quote expired without acceptance. Request a new quote.');
        return;
      }
      const response = await api.get<{ activities: Array<{
        type?: string; status?: string; idempotencyKey?: string; referenceId?: string; ledgerCorrelationId?: string;
        details?: string; relatedLedgerPostings?: Array<{ id?: string; kind?: string; referenceId?: string; correlationId?: string }>;
      }> }>('/wallet/activity', { params: { limit: 1, type: 'CONVERSION', status: 'COMPLETED', referenceId: quoteId, correlationId } });
      if (getSessionGeneration() !== generation || sessionPrincipalId() !== principal || pendingAcceptIntent.current?.key !== key) return;
      const confirmed = Array.isArray(response.data?.activities) && response.data.activities.some((item) => {
        if (item?.type !== 'CONVERSION' || item.status !== 'COMPLETED'
          || item.idempotencyKey !== key || item.referenceId !== quoteId
          || item.ledgerCorrelationId !== correlationId) return false;
        let details: { debitPostingId?: string; creditPostingId?: string; accountScope?: string };
        try { details = JSON.parse(item.details ?? 'null') ?? {}; } catch { return false; }
        if (!details.debitPostingId || !details.creditPostingId || details.debitPostingId === details.creditPostingId) return false;
        if ((details.accountScope ?? "MAIN") !== acceptedScope) return false;
        const postings = item.relatedLedgerPostings ?? [];
        return postings.some((posting) =>
          posting.id === details.debitPostingId && posting.kind === 'DEBIT'
          && posting.referenceId === quoteId && posting.correlationId === correlationId)
          && postings.some((posting) =>
            posting.id === details.creditPostingId && posting.kind === 'CREDIT'
            && posting.referenceId === quoteId && posting.correlationId === correlationId);
      });
      if (!confirmed) {
        setFeedback('Conversion outcome is unresolved. Check the original acceptance again before accepting another quote.');
        return;
      }
      if (!clearPendingEconomicIntent('conversion', principal, key)) {
        setUnknownAcceptKey(key);
        setFeedback('Your conversion is confirmed. Check its status before accepting another quote.');
        return;
      }
      pendingAcceptIntent.current = null;
      pendingAcceptedQuoteId.current = null;
      pendingPrincipal.current = null;
      pendingQuoteIntent.current = null;
      setUnknownAcceptKey(null);
      setQuote(null);
      setFeedback('Your conversion is confirmed.');
      try { await onCompleted?.(); } catch { toast.warning('Conversion confirmed, but Wallet refresh failed.'); }
    } catch {
      if (getSessionGeneration() === generation && sessionPrincipalId() === principal && pendingAcceptIntent.current?.key === key)
        setFeedback('Conversion activity could not be checked. The original acceptance remains unresolved.');
    }
  };

  const requestQuote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submissionLock.current || unknownAcceptKey) return;
    if (!eligiblePairs.some((pair) => pair.from === fromAsset && pair.to === toAsset)) {
      setFeedback('This conversion pair is not currently supported. Refresh the pair list.');
      return;
    }
    if (fromAsset === toAsset || !decimalAmountWithinBalance(amount.trim(), amount.trim())) {
      setFeedback('Enter a valid amount greater than zero.');
      return;
    }
    if (!walletReadReady || !scopeReady) {
      setFeedback('Selected account balance is not confirmed. Try again.');
      return;
    }
    if (!scopeSufficient) {
      setFeedback(concealed
          ? 'Selected-account balance is hidden by privacy mode. Reveal Wallet amounts to review it, or enter a smaller amount.'
          : `Available selected-account balance is ${selectedAvailable} ${fromAsset}. Transfer holdings into the selected account before requesting this conversion.`);
      return;
    }
    const quotePrincipal = sessionPrincipalId();
    const quoteGeneration = getSessionGeneration();
    if (!quotePrincipal) { setFeedback('Verify your wallet session before requesting a conversion quote.'); return; }
    const intent = getIntentKey(pendingQuoteIntent.current, JSON.stringify([accountScope, fromAsset, toAsset, amount]), 'conversion-quote');
    pendingQuoteIntent.current = intent;
    submissionLock.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const response = await api.post<{ quote: Quote }>('/financial/conversion/quote', { fromAsset, toAsset, amount, accountScope, quoteKey: intent.key });
      if (getSessionGeneration() !== quoteGeneration || sessionPrincipalId() !== quotePrincipal) return;
      const received = response.data?.quote;
      if (!received || typeof received.id !== 'string' || !received.id.trim()
        || received.fromAsset !== fromAsset || received.toAsset !== toAsset
        || received.accountScope !== accountScope
        || !decimalAmountWithinBalance(received.inputAmount, received.inputAmount)
        || !decimalLessThanOrEqual(received.inputAmount, amount.trim())
        || !decimalLessThanOrEqual(amount.trim(), received.inputAmount)
        || !decimalAmountWithinBalance(received.outputAmount, received.outputAmount)
        || !decimalAmountWithinBalance(received.rate, received.rate)
        || !Number.isFinite(Date.parse(received.expiresAt))) {
        setFeedback('The conversion quote response is invalid. Recheck the original quote before requesting another.');
        return;
      }
      if (Date.parse(received.expiresAt) <= Date.now()) {
        // The persisted quote key resolves to this same expired receipt on
        // retries. A new non-economic quote needs a new key; acceptance keys
        // and unresolved economic intents remain untouched.
        pendingQuoteIntent.current = null;
        setFeedback('The conversion quote expired. Request a fresh quote.');
        return;
      }
      setQuote(received);
      setNow(Date.now());
    } catch (error) {
      if (getSessionGeneration() !== quoteGeneration || sessionPrincipalId() !== quotePrincipal) return;
      const message = conversionFailureMessage(error, 'quote');
      setFeedback(message);
    } finally {
      if (getSessionGeneration() === quoteGeneration && sessionPrincipalId() === quotePrincipal) {
        submissionLock.current = false;
        setBusy(false);
      }
    }
  };

  const accept = async () => {
    if (!quote || submissionLock.current || unknownAcceptKey) return;
    if (quoteExpired || !Number.isFinite(quoteExpiry) || quoteExpiry <= Date.now()) {
      setFeedback('This quote expired. Request a fresh quote to continue.');
      return;
    }
    const principal = sessionPrincipalId();
    const acceptGeneration = getSessionGeneration();
    if (!principal) { setFeedback('Verify your wallet session before accepting the quote.'); return; }
    const intent = getIntentKey(pendingAcceptIntent.current, `${principal}:${quote.id}`, 'conversion-accept');
    if (!persistPendingEconomicIntent('conversion', { principal, intent, context: { quoteId: quote.id, accountScope: quote.accountScope } })) {
      setUnknownAcceptKey(readPendingEconomicIntent('conversion', principal)?.intent.key ?? 'unresolved');
      setFeedback('A previous conversion may still be processing. Recheck it before accepting another quote.');
      return;
    }
    pendingAcceptIntent.current = intent;
    pendingAcceptedQuoteId.current = quote.id;
    pendingPrincipal.current = principal;
    submissionLock.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const accepted = await api.post<{ quote?: { id?: string; accountScope?: ConversionScope; acceptanceKey?: string; state?: string } }>('/financial/conversion/accept', { quoteId: quote.id, accountScope: quote.accountScope, acceptanceKey: intent.key });
      if (getSessionGeneration() !== acceptGeneration || sessionPrincipalId() !== principal) return;
      if (accepted.data?.quote?.id !== quote.id || accepted.data?.quote?.accountScope !== quote.accountScope || accepted.data?.quote?.acceptanceKey !== intent.key || accepted.data?.quote?.state !== 'ACCEPTED') {
        setUnknownAcceptKey(intent.key);
        setFeedback('Conversion response did not confirm the original acceptance. Recheck durable activity before another conversion.');
        void recheckUnknownConversion(intent.key);
        return;
      }
      if (!clearPendingEconomicIntent('conversion', principal, intent.key)) {
        setUnknownAcceptKey(intent.key);
        setFeedback('Your conversion was accepted. Check its status before accepting another quote.');
        return;
      }
      pendingAcceptIntent.current = null;
      pendingAcceptedQuoteId.current = null;
      pendingPrincipal.current = null;
      setUnknownAcceptKey(null);
      toast.success('Conversion completed.', { description: concealed ? undefined : `${displaySpendableAmount(quote.inputAmount, quote.fromAsset)} ${quote.fromAsset} to ${displaySpendableAmount(quote.outputAmount, quote.toAsset)} ${quote.toAsset}` });
      setQuote(null);
      pendingQuoteIntent.current = null;
      onClose();
      try {
        await onCompleted?.();
      } catch {
        toast.warning('Conversion completed, but Wallet could not refresh. Reload balances and activity before starting another conversion.');
      }
    } catch {
      if (getSessionGeneration() !== acceptGeneration || sessionPrincipalId() !== principal) return;
      // An HTTP error does not establish the outcome of a concurrent or earlier acceptance.
      setUnknownAcceptKey(intent.key);
      setFeedback('The original conversion outcome needs confirmation before requesting another quote.');
      void recheckUnknownConversion(intent.key);
    } finally {
      if (getSessionGeneration() === acceptGeneration && sessionPrincipalId() === principal) {
        submissionLock.current = false;
        setBusy(false);
      }
    }
  };

  const pickerDisabled = busy || Boolean(unknownAcceptKey) || eligibilityStatus !== 'READY';
  const canReverse = eligiblePairs.some((pair) => pair.from === toAsset && pair.to === fromAsset);
  const choices = (symbols: string[], showBalance = false) => symbols.map((symbol) => {
    const asset = findAsset(symbol);
    const balance = walletReadState === 'LIVE'
      ? balancesByScope[accountScope].find((entry) => entry.asset === symbol)?.available : undefined;
    return {
      value: symbol,
      label: symbol,
      description: asset?.name !== symbol ? asset?.name : undefined,
      icon: <AssetIcon item={{ assetId: asset?.id ?? symbol, symbol, displaySymbol: symbol, name: asset?.name ?? symbol }} size="sm" />,
      detail: showBalance ? concealed
        ? <span aria-label="Amount hidden by privacy mode">••••••</span>
        : balance === undefined ? 'Unavailable' : displaySpendableAmount(balance, symbol) : undefined,
    };
  });
  const clearDraft = () => {
    setAmount('');
    setFeedback(null);
    pendingQuoteIntent.current = null;
  };

  if (!isOpen) return null;
  const loadingPairs = eligibilityStatus === 'IDLE' || eligibilityStatus === 'LOADING';
  return <ModalSurface open={isOpen} onClose={close} title="Convert">
    <section className="relative flex min-h-0 w-full max-w-md flex-col rounded-2xl border border-violet-300/20 nexi-execution-surface shadow-2xl">
      <div className="flex items-center justify-between gap-2 border-b border-violet-300/10 px-4 py-2 sm:px-6"><h2 id="convert-title" className="text-xl font-bold text-white">Convert</h2><button type="button" onClick={close} disabled={busy} aria-label="Close conversion dialog" className="inline-flex h-11 w-11 items-center justify-center text-[#C3BBD0]"><X size={22} /></button></div>
      {unknownAcceptKey && <div role="alert" className="mx-4 mt-4 rounded-lg border border-amber-300/25 p-3 text-sm text-amber-100">
        Conversion acceptance outcome is unresolved. Further acceptance is disabled.
        <button type="button" onClick={() => void recheckUnknownConversion(unknownAcceptKey)} className="mt-2 block min-h-11 rounded-lg border border-amber-300/30 px-3 font-semibold">Recheck conversion</button>
      </div>}
      {quote ? <div className="min-w-0 shrink-0 space-y-3  p-3 sm:space-y-4 sm:p-6">
        {feedback && <p role="alert" className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-100">{feedback}</p>}
        <div className="min-w-0 space-y-2 rounded-xl border border-[#2B2037] bg-[#171022] p-4">
          <p className="text-xs text-[var(--nexi-text-secondary)]">{quote.accountScope === 'MAIN' ? 'Funding' : 'Spot'}</p>
          <dl className="grid min-w-0 grid-cols-2 gap-3 text-sm">
            <div className="min-w-0"><dt className="text-[var(--nexi-text-secondary)]">You convert</dt><dd className="break-words [overflow-wrap:anywhere] font-mono tabular-nums">{concealed ? '••••••' : displaySpendableAmount(quote.inputAmount, quote.fromAsset)} {quote.fromAsset}</dd></div>
            <div className="min-w-0"><dt className="text-[var(--nexi-text-secondary)]">You receive</dt><dd className="break-words [overflow-wrap:anywhere] font-mono font-semibold tabular-nums text-white">{concealed ? '••••••' : displaySpendableAmount(quote.outputAmount, quote.toAsset)} {quote.toAsset}</dd></div>
          </dl>
          <p className="break-words text-xs text-[var(--nexi-text-secondary)]">Rate {displayCompactWalletAmount(quote.rate, 8)} {quote.toAsset} per {quote.fromAsset} · expires {Number.isFinite(quoteExpiry) ? new Date(quoteExpiry).toLocaleTimeString() : 'unknown'}</p>
          <details className="text-xs text-[var(--nexi-text-secondary)]">
            <summary className="inline-flex min-h-11 cursor-pointer items-center">Exact quote terms</summary>
            {!concealed && <p className="break-all font-mono tabular-nums">{displayWalletAmount(quote.inputAmount)} {quote.fromAsset} → {displayWalletAmount(quote.outputAmount)} {quote.toAsset}</p>}
            <p className="break-all font-mono tabular-nums">{displayWalletAmount(quote.rate)} {quote.toAsset} per {quote.fromAsset}</p>
          </details>
        </div>
        <p className="break-words text-xs text-[var(--nexi-text-secondary)]">The quoted rate includes any applicable spread. No separate conversion commission is charged.</p>
                  {quoteExpired && <p role="status" className="text-sm text-amber-200">Quote expired. Request another quote to continue.</p>}
        <button type="button" disabled={busy || quoteExpired || Boolean(unknownAcceptKey)} onClick={() => void accept()} className="min-h-11 w-full rounded-xl bg-[#8B5CF6] px-4 font-semibold text-white disabled:opacity-50">{busy ? 'Converting…' : quoteExpired ? 'Quote expired' : 'Accept quote'}</button>
        <button type="button" disabled={busy || Boolean(unknownAcceptKey)} onClick={() => { pendingQuoteIntent.current = null; pendingAcceptIntent.current = null; setQuote(null); setFeedback(null); }} className="min-h-11 w-full rounded-xl border border-[#2B2037] text-[#C3BBD0] disabled:opacity-50">Request another quote</button>
      </div> : <form onSubmit={requestQuote} className="min-w-0 shrink-0 space-y-3  p-3 sm:space-y-4 sm:p-6">
        {feedback && <p role="alert" className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-100">{feedback}</p>}
        {loadingPairs && <p role="status" className="text-sm text-[#C3BBD0]">Loading eligible conversion pairs…</p>}
        {eligibilityStatus === 'ERROR' && <div role="alert" className="space-y-2 text-sm text-amber-100"><p>Eligible conversion pairs could not be loaded. No quote has been requested.</p><button type="button" onClick={onRetryEligibility} className="min-h-11 rounded-lg border border-amber-200/25 px-3 font-semibold">Retry pair list</button></div>}
        {eligibilityStatus === 'READY' && eligiblePairs.length === 0 && <p role="status" className="text-sm text-amber-200">No eligible conversion pairs are available right now.</p>}
        <WalletChoiceSheet label="Account" value={accountScope} choices={[{ value: 'MAIN', label: 'Funding' }, { value: 'SPOT', label: 'Spot' }]}
          disabled={pickerDisabled} onSelect={(value) => {
            if ((value !== 'MAIN' && value !== 'SPOT') || value === accountScope) return;
            hapticFeedback('selection');
            setAccountScope(value);
            clearDraft();
          }} />
        <div role="group" aria-label="Conversion assets" className="grid min-w-0 gap-1 rounded-2xl border border-violet-300/15 p-2">
          <WalletChoiceSheet label="From asset" value={fromAsset} choices={choices(eligibleFrom, true)} searchable
            context={accountScope === 'MAIN' ? 'Funding wallet' : 'Spot wallet'} detailLabel="Available"
            disabled={pickerDisabled || !eligibleFrom.length}
            onSelect={(next) => {
              if (next === fromAsset) return;
              hapticFeedback('selection');
              setFromAsset(next);
              setToAsset(eligiblePairs.find((pair) => pair.from === next)?.to ?? '');
              clearDraft();
            }} />
          <button type="button" aria-label="Reverse conversion assets" disabled={pickerDisabled || !canReverse}
            className="flex min-h-11 min-w-11 justify-self-center items-center gap-2 rounded-full border border-violet-300/25 px-3 text-xs font-semibold text-[var(--nexi-text-secondary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300 disabled:opacity-60"
            onClick={() => { hapticFeedback('selection'); setFromAsset(toAsset); setToAsset(fromAsset); clearDraft(); }}>
            <ArrowDownUp size={16} aria-hidden="true" /> Reverse
          </button>
          <WalletChoiceSheet label="To asset" value={toAsset} choices={choices(eligibleTargets)} searchable disabled={pickerDisabled || !eligibleTargets.length}
            onSelect={(next) => { if (next !== toAsset) { setToAsset(next); setFeedback(null); pendingQuoteIntent.current = null; } }} />
        </div>
        <p id="convert-available" className="text-xs tabular-nums text-[var(--nexi-text-secondary)]" role="status">
          Available: {!scopeReady ? 'Unavailable' : concealed ? <span aria-label="Amount hidden by privacy mode">••••••</span> : `${displaySpendableAmount(selectedAvailable, fromAsset)} ${fromAsset}`}
        </p>
        {scopeReady && !concealed && displaySpendableAmount(selectedAvailable, fromAsset) !== displayWalletAmount(selectedAvailable) &&
          <details className="text-xs"><summary className="inline-flex min-h-11 cursor-pointer items-center">Exact available</summary>
            <p className="break-words [overflow-wrap:anywhere] font-mono tabular-nums">{displayWalletAmount(selectedAvailable)} {fromAsset}</p>
          </details>}

        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1 text-xs text-[var(--nexi-text-secondary)]">Amount
            <input className="nexi-input mt-1 w-full text-right font-mono tabular-nums" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} disabled={pickerDisabled} aria-describedby="convert-available" required />
          </label>
          <button type="button" disabled={pickerDisabled || concealed || !walletReadReady || !scopeReady || selectedAvailable === null || !decimalAmountWithinBalance(selectedAvailable, selectedAvailable)}
            className="min-h-11 rounded-lg border border-violet-300/20 px-3 text-sm disabled:opacity-50"
            onClick={() => { if (selectedAvailable !== null) setAmount(selectedAvailable); }}>Max</button>
        </div>
        {amount.trim() && scopeReady && !scopeSufficient && <p role="alert" className="text-xs text-amber-200">
          Enter a positive amount within the available balance.
        </p>}
        <button type="submit" disabled={busy || Boolean(unknownAcceptKey) || eligibilityStatus !== 'READY' || !walletReadReady || !scopeSufficient || !fromAsset || !toAsset || fromAsset === toAsset || !eligiblePairs.some((pair) => pair.from === fromAsset && pair.to === toAsset)} className="min-h-11 w-full rounded-xl bg-[#8B5CF6] px-4 font-semibold text-white disabled:opacity-50">{busy ? 'Quoting…' : 'Get quote'}</button>
      </form>}
    </section>
  </ModalSurface>;
}
