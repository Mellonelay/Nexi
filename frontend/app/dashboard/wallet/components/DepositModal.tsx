'use client';

import { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import LocalDateTime from '../../../components/LocalDateTime';
import WalletChoiceSheet, { walletNetworkName } from './WalletChoiceSheet';
import { displaySpendableAmount, displayWalletAmount } from './wallet-display-amount';
import ModalSurface from '../../../components/ModalSurface';
import { ArrowLeft, Check, Copy, Image as ImageIcon, X } from 'lucide-react';
import { validNetworkAddress, validTransactionReference } from './network-input-format';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { hapticFeedback } from '../../../lib/haptics';
import api from '../../../lib/api';
import { sessionPrincipalId } from '../../../lib/wallet-auth';
import { getSessionGeneration } from '../../../lib/auth-session';
import { sameDepositClaim, uploadDepositProofObject, type PendingDepositClaim } from './deposit-proof-intent';
import { getIntentKey } from '../../../lib/intent-key';
import { clearPendingEconomicIntent, persistPendingEconomicIntent, readPendingEconomicIntent } from '../../../lib/pending-economic-intent';
import { findAsset } from '../../../lib/asset-registry';
import { parseDepositDestinations } from '../../../lib/wallet-reference-queries';
import { decimalAmountWithinBalance, decimalLessThanOrEqual, positiveDecimalAmount } from '../../../lib/trading-states';
import AssetIcon from '../../../components/AssetIcon';

interface DepositModalProps {
  isOpen: boolean;
  onClose: () => void;
  currencies: Array<{ symbol: string }>;
  selectedCurrency: string;
  onSelectCurrency: (symbol: string) => void;
  onCompleted?: () => void | Promise<void>;
  concealed?: boolean;
}

type Destination = {
  asset: string;
  assetName?: string;
  assetLogo?: string;
  network: string;
  networkName?: string;
  depositAddressId: string;
  address: string;
  label?: string;
  minDeposit?: string;
  maxDeposit?: string;
  notice?: string;
  instructions?: string;
  confirmationCount?: number;
  decimals?: number;
};

type Step = 'asset' | 'details' | 'history';
type DepositHistoryClaim = { id: string; userId: string; asset: string; network: string; claimedAmount: string; state: string; submittedAt: string };
function normalized(value: string) { return value.trim().toUpperCase(); }

export default function DepositModal({ isOpen, onClose, selectedCurrency, onSelectCurrency, onCompleted, concealed = false }: DepositModalProps) {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [step, setStep] = useState<Step>('asset');
  const [network, setNetwork] = useState('');
  const [amount, setAmount] = useState('');
  const [txHash, setTxHash] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const submissionLock = useRef(false);
  const pendingClaim = useRef<PendingDepositClaim | null>(null);
  const [unknownClaimKey, setUnknownClaimKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [copiedFor, setCopiedFor] = useState<string | null>(null);
  const copyAttempt = useRef(0);
  const copyReset = useRef<number | undefined>(undefined);
  const [retryNonce, setRetryNonce] = useState(0);
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const previousGeneration = useRef(-1);
  const principal = sessionPrincipalId();
  const claimHistory = useQuery({
    queryKey: ['wallet', 'deposit-claims', principal, sessionGeneration],
    enabled: isOpen && step === 'history' && Boolean(principal) && sessionGeneration === getSessionGeneration(),
    queryFn: async ({ signal }) => {
      const response = await api.get<DepositHistoryClaim[]>('/financial/deposit-claims', { signal });
      if (!principal || principal !== sessionPrincipalId() || sessionGeneration !== getSessionGeneration()) throw new Error('Wallet session changed');
      if (!Array.isArray(response.data) || response.data.some(claim => !claim || claim.userId !== principal || typeof claim.id !== 'string')) throw new Error('Invalid deposit history response');
      return response.data;
    },
    staleTime: 0,
    retry: false,
  });

  useEffect(() => {
    const restore = () => {
      const generation = getSessionGeneration();
      if (previousGeneration.current === generation) return;
      previousGeneration.current = generation;
      setSessionGeneration(generation);
      submissionLock.current = false;
      setBusy(false);
      pendingClaim.current = null;
      setProof(null);
      setTxHash('');
      setAmount('');
      setDestinations([]);
      const principal = sessionPrincipalId();
      const stored = principal ? readPendingEconomicIntent('deposit-claim', principal) : null;
      setUnknownClaimKey(stored?.intent.key ?? null);
    };
    restore();
    window.addEventListener('nexi:wallet-session', restore);
    return () => window.removeEventListener('nexi:wallet-session', restore);
  }, []);

  useEffect(() => {
    if (!isOpen || !sessionPrincipalId()) return;
    let cancelled = false;
    const current = () => !cancelled && getSessionGeneration() === sessionGeneration;
    // Keep an unresolved claim key across modal close/reopen.
    const owner = sessionPrincipalId();
    const unresolved = owner ? readPendingEconomicIntent('deposit-claim', owner) : null;
    setUnknownClaimKey(unresolved?.intent.key ?? null);
    if (!unresolved) pendingClaim.current = null;
    setStep('asset');
    setAmount('');
    setTxHash('');
    setProof(null);
    setCopiedFor(null);
    setLoading(true);
    setLoadFailed(false);
    api.get<Destination[]>('/financial/deposit-destinations')
      .then((response) => {
        if (!current()) return;
        parseDepositDestinations(response.data);
        setDestinations(response.data);
      })
      .catch(() => {
        if (!current()) return;
        setDestinations([]);
        setLoadFailed(true);
      })
      .finally(() => { if (current()) setLoading(false); });
    return () => { cancelled = true; };
  }, [isOpen, retryNonce, sessionGeneration]);

  const assetGroups = useMemo(() => {
    const groups = new Map<string, Destination[]>();
    for (const item of destinations) {
      const key = normalized(item.asset);
      if (!key || !item.address?.trim() || !item.depositAddressId?.trim() || !item.network?.trim()) continue;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    return Array.from(groups.entries()).map(([asset, rows]) => ({ asset, rows }));
  }, [destinations]);

  const assetDestinations = useMemo(
    () => destinations.filter((item) => normalized(item.asset) === normalized(selectedCurrency)),
    [destinations, selectedCurrency],
  );

  useEffect(() => {
    if (step !== 'details') return;
    setNetwork((current) => assetDestinations.some((item) => item.network === current) ? current : (assetDestinations[0]?.network ?? ''));
  }, [assetDestinations, step]);

  const destination = assetDestinations.find((item) => item.network === network) ?? assetDestinations[0];
  const destinationEnabled = Boolean(destination?.address && destination.depositAddressId);
  const usableAddress = Boolean(destination &&
    validNetworkAddress(destination.network, destination.address));
  const referenceValid = !txHash.trim() || Boolean(destination && validTransactionReference(destination.network, txHash));
  const copyIdentity = isOpen && step === 'details' && destination
    ? JSON.stringify([sessionGeneration, destination.depositAddressId, destination.network, destination.address])
    : null;
  const copied = copyIdentity !== null && copiedFor === copyIdentity;

  useLayoutEffect(() => () => {
    copyAttempt.current += 1;
    window.clearTimeout(copyReset.current);
  }, [copyIdentity]);
  const selectedMeta = findAsset(selectedCurrency);
  const claimAmount = amount.trim();
  const withinClaimLimits = /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(claimAmount)
    && positiveDecimalAmount(claimAmount)
    && (destination?.minDeposit == null || decimalLessThanOrEqual(destination.minDeposit, claimAmount))
    && (destination?.maxDeposit == null || decimalAmountWithinBalance(claimAmount, destination.maxDeposit));

  const chooseAsset = (asset: string) => {
    onSelectCurrency(asset);
    const rows = destinations.filter((item) => normalized(item.asset) === normalized(asset));
    setNetwork(rows[0]?.network ?? '');
    setAmount('');
    setTxHash('');
    setProof(null);
    setCopiedFor(null);
    setStep('details');
  };

  const copyAddress = async () => {
    if (!copyIdentity || !usableAddress || !destination?.address || getSessionGeneration() !== sessionGeneration) return;
    const attempt = ++copyAttempt.current;
    const current = () => attempt === copyAttempt.current && getSessionGeneration() === sessionGeneration;
    window.clearTimeout(copyReset.current);
    setCopiedFor(null);
    try {
      await navigator.clipboard.writeText(destination.address);
      if (!current()) return;
      hapticFeedback('confirm');
      setCopiedFor(copyIdentity);
      copyReset.current = window.setTimeout(() => { if (current()) setCopiedFor(null); }, 1800);
    } catch {
      if (current()) toast.error('Deposit address could not be copied.');
    }
  };

  const recheckUnknownClaim = async (key: string) => {
    const principal = sessionPrincipalId();
    const generation = getSessionGeneration();
    const current = () => getSessionGeneration() === generation && sessionPrincipalId() === principal;
    const stored = principal ? readPendingEconomicIntent('deposit-claim', principal) : null;
    if (!principal || (pendingClaim.current?.intent.key !== key && stored?.intent.key !== key)) return;
    try {
      const response = await api.get<Array<{ idempotencyKey?: string }>>('/financial/deposit-claims', { params: { idempotencyKey: key } });
      if (!current() || (pendingClaim.current?.intent.key !== key && readPendingEconomicIntent('deposit-claim', principal)?.intent.key !== key)) return;
      if (!Array.isArray(response.data) || !response.data.some((claim) => claim?.idempotencyKey === key)) {
        toast.warning('We couldn’t confirm your deposit claim. Check Deposit History before submitting another claim.');
        return;
      }
      if (!clearPendingEconomicIntent('deposit-claim', principal, key)) {
        setUnknownClaimKey(key);
        toast.warning('Your deposit claim is confirmed. Check its status before submitting another claim.');
        return;
      }
      pendingClaim.current = null;
      setUnknownClaimKey(null);
      toast.success('The deposit claim was found in account history.');
      setStep('history');
      void claimHistory.refetch();
      try { await onCompleted?.(); }
      catch { if (current()) toast.warning('Deposit claim was found, but Wallet did not refresh. Check Deposit History for the latest status.'); }
    } catch {
      if (current()) toast.error('We couldn’t confirm your claim because Deposit History could not be checked.');
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submissionLock.current || unknownClaimKey) return;
    if (busy || !destinationEnabled || !destination || !proof || !withinClaimLimits || !referenceValid) return;
    const principal = sessionPrincipalId();
    const generation = getSessionGeneration();
    if (!principal || generation !== sessionGeneration) return;
    const current = () => getSessionGeneration() === generation && sessionPrincipalId() === principal;
    submissionLock.current = true;
    setBusy(true);
    let claimPostAttempted = false;
    try {
      const fingerprint = JSON.stringify([destination.asset, destination.network, destination.depositAddressId, amount.trim(), txHash.trim(), proof.name, proof.size, proof.type, proof.lastModified]);
      let claim = pendingClaim.current;
      if (!sameDepositClaim(claim, proof, fingerprint)) {
        const objectKey = await uploadDepositProofObject(proof);
        if (!current()) return;
        claim = { proof, fingerprint, objectKey, intent: getIntentKey(null, fingerprint, 'deposit-claim') };
        pendingClaim.current = claim;
      }
      if (!current()) return;
      if (!persistPendingEconomicIntent('deposit-claim', { principal, intent: { key: claim.intent.key, fingerprint: 'redacted' }, context: {} })) {
        setUnknownClaimKey(readPendingEconomicIntent('deposit-claim', principal)?.intent.key ?? 'unresolved');
        toast.error('An earlier deposit claim may still be processing. Recheck it before submitting another claim.');
        return;
      }
      claimPostAttempted = true;
      const accepted = await api.post<{
        depositRequestId?: string;
        claim?: { id?: string; userId?: string; idempotencyKey?: string };
      }>('/financial/deposit-claims', {
        asset: destination.asset,
        network: destination.network,
        depositAddressId: destination.depositAddressId,
        claimedAmount: amount,
        proofObjectKey: claim.objectKey,
        ...(txHash.trim() ? { txHash: txHash.trim() } : {}),
        idempotencyKey: claim.intent.key,
      });
      if (!current()) return;
      if (!accepted.data?.depositRequestId || accepted.data.claim?.id !== accepted.data.depositRequestId
        || accepted.data.claim?.userId !== principal || accepted.data.claim?.idempotencyKey !== claim.intent.key) {
        setUnknownClaimKey(claim.intent.key);
        toast.warning('We couldn’t confirm your deposit claim. Check Deposit History before submitting another claim.');
        void recheckUnknownClaim(claim.intent.key);
        return;
      }
      if (!clearPendingEconomicIntent('deposit-claim', principal, claim.intent.key)) {
        setUnknownClaimKey(claim.intent.key);
        toast.warning('Your deposit claim was accepted. Check its status before submitting another claim.');
        return;
      }
      pendingClaim.current = null;
      setUnknownClaimKey(null);
      toast.success('Deposit claim submitted for review.');
      onClose();
      try {
        await onCompleted?.();
      } catch {
        if (current()) toast.warning('Deposit claim submitted, but Wallet did not refresh. Check Deposit History for its status before submitting another claim.');
      }
    } catch (error) {
      // A session switch cannot reclassify or clear another principal's submitted claim.
      if (!current()) return;
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      if (claimPostAttempted && ![400, 401, 403, 404, 422].includes(status ?? -1) && pendingClaim.current) {
        const key = pendingClaim.current.intent.key;
        setUnknownClaimKey(key);
        toast.warning('We couldn’t confirm whether your claim was received. Check Deposit History before submitting another claim.');
        void recheckUnknownClaim(key);
      } else {
        if (claimPostAttempted && pendingClaim.current) {
          const principal = sessionPrincipalId();
          if (!principal || !clearPendingEconomicIntent('deposit-claim', principal, pendingClaim.current.intent.key)) {
            setUnknownClaimKey(pendingClaim.current.intent.key);
            toast.warning('We couldn’t confirm whether your claim was received. Check Deposit History before submitting another claim.');
            return;
          }
          pendingClaim.current = null;
        }
        if (!claimPostAttempted) {
          toast.error('The screenshot could not be uploaded. Check your connection or select the image again. No claim was sent.');
        } else {
          const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
          toast.error(message === 'Invalid transaction reference for the selected network'
            ? 'Check the transaction reference for this network or leave it blank.'
            : 'Deposit claim could not be submitted. Check Deposit History before trying again.');
        }
      }
    } finally {
      if (current()) { submissionLock.current = false; setBusy(false); }
    }
  };

  const close = () => { if (!submissionLock.current) onClose(); };
  if (!isOpen) return null;

  return (
    <ModalSurface open={isOpen} onClose={close} title="Deposit to Funding"><section className="relative flex w-full max-w-lg flex-col rounded-t-3xl border border-violet-300/20 nexi-raised-panel shadow-2xl sm:rounded-3xl">
          <div className="flex items-center gap-3 border-b border-violet-300/10 px-4 py-4 sm:px-5">
            {step !== 'asset' && (
              <button type="button" onClick={() => setStep('asset')} disabled={busy} aria-label="Back to deposit assets" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#2B2037] bg-[#171022] text-[#C3BBD0]">
                <ArrowLeft size={19} />
              </button>
            )}
            <div className="min-w-0 flex-1">
              <h2 id="deposit-title" className="break-words text-lg font-semibold text-white sm:text-xl">{step === 'history' ? 'Deposit History' : step === 'asset' ? 'Deposit to Funding' : `Deposit ${selectedCurrency} to Funding`}</h2>
              <p className="mt-0.5 break-words text-xs leading-5 text-[#8C8299]">{step === 'history' ? 'Review your submitted deposit claims' : step === 'asset' ? 'Select an asset to deposit' : (destination ? walletNetworkName(destination.networkName, destination.network) : 'Select a configured network')}</p>
            </div>
            <button type="button" onClick={close} disabled={busy} aria-label="Close deposit dialog" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#C3BBD0] hover:bg-white/5"><X size={21} /></button>
          </div>

          <div className="min-w-0 shrink-0  px-4 pb-4 pt-4 sm:px-5 sm:pb-5">
            {unknownClaimKey && <div role="alert" className="mb-4 rounded-xl border border-amber-300/30 p-3 text-sm text-amber-100">
              Your deposit claim is still being confirmed. New submissions are unavailable until its status is clear.
              <button type="button" onClick={() => void recheckUnknownClaim(unknownClaimKey)} className="mt-2 block min-h-11 rounded-lg border border-amber-300/30 px-3 font-semibold">Recheck deposit claim</button>
            </div>}
            {step !== 'history' && <button type="button" onClick={() => setStep('history')} disabled={busy} className="mb-3 min-h-11 w-full rounded-xl border border-violet-300/20 px-3 text-sm font-semibold text-[#CFC4FF]">Deposit History</button>}
            {step === 'history' ? (
              <div className="space-y-3">
                {claimHistory.isPending && <p role="status">Loading deposit claims…</p>}
                {claimHistory.isError && <div role="alert" className="text-sm text-amber-100">Deposit History could not be loaded. <button type="button" onClick={() => void claimHistory.refetch()} className="min-h-11 underline">Retry</button></div>}
                {claimHistory.isSuccess && claimHistory.data.length === 0 && <p>No deposit claims recorded.</p>}
                {claimHistory.isSuccess && sessionGeneration === getSessionGeneration() && principal === sessionPrincipalId() && claimHistory.data.map(claim => <article key={claim.id} className="rounded-xl border border-violet-300/15 bg-[#151020] p-3 text-sm"><p className="font-semibold break-words">{concealed ? '••••••' : displayWalletAmount(claim.claimedAmount)} {claim.asset}</p><p className="text-xs text-[#C3BBD0]">{walletNetworkName(undefined, claim.network)} · {claim.state.replaceAll('_', ' ')}</p><p className="text-xs text-[#A99DB8]"><LocalDateTime value={claim.submittedAt} dateStyle="medium" timeStyle="short" /></p></article>)}
              </div>
            ) : step === 'asset' ? (
              <div className="space-y-3">
                {loading && <p className="rounded-2xl border border-[#2B2037] bg-[#171022] p-4 text-sm text-[#8C8299]">Loading deposit options…</p>}
                {!loading && loadFailed && (
                  <div className="rounded-2xl border border-[#2B2037] bg-[#171022] p-4 text-sm text-[#A99DB8]">
                    <p>Deposit assets are unavailable right now.</p>
                    <button type="button" onClick={() => setRetryNonce((value) => value + 1)} className="mt-3 min-h-11 font-semibold text-[#A995FF]">Retry</button>
                  </div>
                )}
                {!loading && !loadFailed && assetGroups.length === 0 && <p className="rounded-2xl border border-[#2B2037] bg-[#171022] p-4 text-sm text-[#8C8299]">No deposit asset is currently enabled by NEXI.</p>}
                {!loading && !loadFailed && assetGroups.map(({ asset, rows }) => {
                  const meta = findAsset(asset);
                  const name = rows[0]?.assetName || meta?.name || asset;
                  const networks = Array.from(new Set(rows.map((row: Destination) => walletNetworkName(row.networkName, row.network))));
                  const iconItem = { assetId: meta?.id ?? asset, symbol: meta?.symbol ?? asset, displaySymbol: meta?.displaySymbol ?? asset, name, iconUrl: rows[0]?.assetLogo };
                  return (
                    <button key={asset} type="button" aria-pressed={normalized(selectedCurrency) === normalized(asset)} data-haptic="selection" onClick={() => chooseAsset(asset)} className="flex min-h-20 w-full items-center gap-3 rounded-2xl border border-[#2B2037] bg-[#171022] px-4 py-3 text-left transition hover:border-violet-300/35 hover:bg-[#1B1229] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A995FF]">
                      <AssetIcon item={iconItem} size="md" />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold text-white">{name}</span>
                        <span className="mt-1 block break-words text-xs leading-5 text-[#8C8299]">Crypto · {networks.join(' · ')}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs font-semibold text-[#C3BBD0]">{asset}</span>
                    </button>
                  );
                })}
              </div>
            ) : destination ? (
              <form onSubmit={submit} className="space-y-4">
                <section className="rounded-2xl border border-violet-300/15 bg-[#151020] p-4">
                  <div className="flex items-center gap-3">
                    <AssetIcon item={{ assetId: selectedMeta?.id ?? destination.asset, symbol: selectedMeta?.symbol ?? destination.asset, displaySymbol: selectedMeta?.displaySymbol ?? destination.asset, name: destination.assetName || selectedMeta?.name || destination.asset, iconUrl: destination.assetLogo }} size="md" />
                    <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold text-white">{destination.assetName || selectedMeta?.name || destination.asset}</p><p className="mt-0.5 text-xs text-[#8C8299]">{destination.asset} deposit</p></div>
                  </div>
                  {assetDestinations.length > 1 ? (
                    <div className="mt-3"><WalletChoiceSheet label="Network" disabled={busy || Boolean(unknownClaimKey)} value={network}
                      choices={Array.from(new Map(assetDestinations.map((item) => [item.network, { value: item.network, label: walletNetworkName(item.networkName, item.network) }])).values())}
                      onSelect={(next) => { hapticFeedback('selection'); setNetwork(next); setCopiedFor(null); }} /></div>
                  ) : <div className="mt-4 flex flex-wrap items-start justify-between gap-2 rounded-xl border border-[#2B2037] bg-[#0B0912] px-3 py-2 text-xs"><span className="text-[#8C8299]">Network</span><span className="min-w-0 break-words font-semibold text-white">{walletNetworkName(destination.networkName, destination.network)}</span></div>}
                </section>

                {usableAddress ? (
                <section className="rounded-2xl border border-[#2B2037] bg-[#171022] p-4">
                  <div className="mx-auto w-fit rounded-2xl bg-white p-3"><QRCodeSVG value={destination.address} size={176} level="M" includeMargin={false} /></div>
                  <p className="mt-4 text-xs font-semibold uppercase tracking-[0.08em] text-[#8C8299]">Deposit address</p>
                  <p className="mt-1 break-all font-mono text-xs leading-5 text-white">{destination.address}</p>
                  <button type="button" onClick={() => void copyAddress()} className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-violet-300/20 bg-[#21152F] px-4 text-sm font-semibold text-[#D9D2E6]">
                    {copied ? <Check size={16} className="text-emerald-300" aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? 'Copied' : 'Copy address'}
                  </button>
                  <p role="status" className="sr-only">{copied ? "Deposit address copied." : ""}</p>
                </section>
                ) : (
                  <p role="status" className="rounded-2xl border border-amber-300/25 bg-amber-300/5 p-4 text-sm leading-6 text-amber-100">No usable payment address is available for this network. Do not send funds. Any submitted evidence is for manual review.</p>
                )}

                  <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
                    <div className="rounded-xl border border-[#2B2037] bg-[#0B0912] p-3"><p className="text-xs uppercase tracking-[0.08em] text-[#8C8299]">Minimum</p><p className="mt-1 break-words font-mono text-sm font-semibold text-white">{displaySpendableAmount(destination.minDeposit, destination.asset)} {destination.asset}</p></div>
                    <div className="rounded-xl border border-[#2B2037] bg-[#0B0912] p-3"><p className="text-xs uppercase tracking-[0.08em] text-[#8C8299]">Maximum</p><p className="mt-1 break-words font-mono text-sm font-semibold text-white">{displaySpendableAmount(destination.maxDeposit, destination.asset)} {destination.asset}</p></div>
                    <div className="min-[430px]:col-span-2 rounded-xl border border-[#2B2037] bg-[#0B0912] p-3"><p className="text-xs uppercase tracking-[0.08em] text-[#8C8299]">Required confirmations</p><p className="mt-1 font-mono text-xs font-semibold text-white">{destination.confirmationCount ?? '—'}</p></div>
                  </div>
                {(displaySpendableAmount(destination.minDeposit, destination.asset) !== displayWalletAmount(destination.minDeposit) ||
                  displaySpendableAmount(destination.maxDeposit, destination.asset) !== displayWalletAmount(destination.maxDeposit)) && (
                  <details className="text-xs text-[var(--nexi-text-secondary)]">
                    <summary className="inline-flex min-h-11 cursor-pointer items-center">Exact deposit limits</summary>
                    <p className="break-all font-mono tabular-nums">{displayWalletAmount(destination.minDeposit)}–{displayWalletAmount(destination.maxDeposit)} {destination.asset}</p>
                  </details>
                )}

                {destinationEnabled && (
                <section className="space-y-4 rounded-2xl border border-[#2B2037] bg-[#12101A] p-4">
                  <label className="block text-xs font-medium text-[#C3BBD0]">Recharge amount
                    <input className="nexi-input mt-1 w-full" inputMode="decimal" disabled={busy || Boolean(unknownClaimKey)} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={`Amount in ${destination.asset}`} required />
                  </label>
                  {amount.trim() && !withinClaimLimits && <p role="alert" className="text-xs text-amber-200">Enter an amount within the available deposit limits.</p>}
                  <label className="block text-xs font-medium text-[#C3BBD0]">Transaction hash <span className="font-normal text-[#8C8299]">(optional)</span>
                    <input className="nexi-input mt-1 w-full font-mono" disabled={busy || Boolean(unknownClaimKey)} value={txHash} onChange={(event) => setTxHash(event.target.value)} placeholder="TXID / transaction hash" aria-invalid={!referenceValid} aria-describedby={!referenceValid ? "deposit-hash-error" : undefined} />
                  </label>
                  {!referenceValid && <p id="deposit-hash-error" role="alert" className="text-xs text-amber-200">Enter a transaction reference for the selected network or leave it blank.</p>}
                  <label className="block text-xs font-medium text-[#C3BBD0]">Deposit screenshot
                    <span className="mt-1 flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-violet-300/25 bg-[#0B0912] px-3 py-4 text-center focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--nexi-focus)]">
                      <ImageIcon size={20} className="text-[#A995FF]" />
                      <span className="mt-2 text-xs text-[#C3BBD0]">{proof ? proof.name : 'Upload PNG, JPEG, WebP or GIF'}</span>
                      <input className="sr-only" type="file" disabled={busy || Boolean(unknownClaimKey)} accept="image/png,image/jpeg,image/webp,image/gif" onChange={(event) => setProof(event.target.files?.[0] ?? null)} required />
                    </span>
                  </label>
                  <button type="submit" disabled={busy || Boolean(unknownClaimKey) || !destinationEnabled || !proof || !withinClaimLimits || !referenceValid} className="min-h-12 w-full rounded-xl bg-[#8B5CF6] px-4 font-semibold text-white shadow-[0_0_24px_rgba(139,92,246,0.22)] disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Submitting…' : 'Submit deposit claim'}</button>
                </section>
                )}
              </form>
            ) : (
              <div className="rounded-2xl border border-[#2B2037] bg-[#171022] p-4 text-sm text-[#C3BBD0]">
                <p>Deposits are not available for this asset right now.</p>
                <button type="button" onClick={() => setStep('asset')} className="mt-3 min-h-11 font-semibold text-[#A995FF]">Choose another asset</button>
              </div>
            )}
          </div>
        </section></ModalSurface>
  );
}
