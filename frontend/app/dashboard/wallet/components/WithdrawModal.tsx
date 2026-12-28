'use client';

import { useEffect, useState, useRef } from 'react';
import WalletChoiceSheet, { walletNetworkName } from './WalletChoiceSheet';
import { validNetworkAddress } from './network-input-format';
import { displaySpendableAmount, displayWalletAmount } from './wallet-display-amount';
import ModalSurface from '../../../components/ModalSurface';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/api';
import type { Gate2WithdrawalDto } from '../../../../../shared/contracts/generated';
import { getIntentKey, type PendingIntentKey } from '../../../lib/intent-key';
import { sessionPrincipalId } from '../../../lib/wallet-auth';
import { getSessionGeneration } from '../../../lib/auth-session';
import { financialRejectionMessage } from '../../../lib/financial-rejection';
import { clearPendingEconomicIntent, persistPendingEconomicIntent, readPendingEconomicIntent } from '../../../lib/pending-economic-intent';
import { decimalAmountWithinBalance, decimalLessThanOrEqual } from '../../../lib/trading-states';
import { hapticFeedback } from '../../../lib/haptics';

interface WithdrawModalProps {
  isOpen: boolean;
  onClose: () => void;
  currencies: Array<{ symbol: string }>;
  selectedCurrency: string;
  onSelectCurrency: (symbol: string) => void;
  availableByAsset?: Record<string, string>;
  walletReadReady: boolean;
  onCompleted?: () => void | Promise<void>;
}

type SecurityState = { passwordSet: boolean; mfa: { enabled: boolean } };
type WithdrawalReceipt = { requestKey?: string; userId?: string; amount?: string; fee?: string; reservedAmount?: string };

function withdrawalReceiptConsistent(row: WithdrawalReceipt): boolean {
  if (typeof row.amount !== 'string' || typeof row.fee !== 'string' || typeof row.reservedAmount !== 'string') return false;
  const expected = addUnsignedDecimals(row.amount, row.fee);
  return expected !== null && decimalLessThanOrEqual(expected, row.reservedAmount) && decimalLessThanOrEqual(row.reservedAmount, expected);
}
type WithdrawalCapability = {
  asset: string; network: string; networkName: string;
  minWithdrawal: string; maxWithdrawal: string; withdrawalFeePercent: string;
};

const withdrawalDecimal = /^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;

function isWithdrawalDecimal(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 80 && withdrawalDecimal.test(value);
}

function parseWithdrawalCapabilities(value: unknown): WithdrawalCapability[] {
  if (!Array.isArray(value) || value.some(row => {
    if (!row || typeof row !== 'object') return true;
    const entry = row as Record<string, unknown>;
    return !['asset', 'network', 'networkName'].every(key => typeof entry[key] === 'string' && (entry[key] as string).trim())
      || !isWithdrawalDecimal(entry.minWithdrawal) || !isWithdrawalDecimal(entry.maxWithdrawal)
      || !decimalAmountWithinBalance(entry.minWithdrawal, entry.maxWithdrawal)
      || !isWithdrawalDecimal(entry.withdrawalFeePercent)
      || !decimalLessThanOrEqual(entry.withdrawalFeePercent, '100');
  })) throw new Error('Invalid withdrawal capabilities response');
  return value as WithdrawalCapability[];
}

// Percentage points, not a ratio (2 means 2%). Mirror the authoritative
// fee's round-down to 18 fractional places with exact integer arithmetic.
function calculateWithdrawalFee(amount: string, percent: string): string | null {
  if (!isWithdrawalDecimal(amount) || !isWithdrawalDecimal(percent) ||
    !decimalLessThanOrEqual(percent, '100')) return null;
  const scale = 18;
  const multiplier = BigInt(10) ** BigInt(scale);
  const units = (value: string) => {
    const [whole, fraction = ''] = value.split('.');
    return BigInt(whole + fraction.padEnd(scale, '0'));
  };
  const fee = (units(amount) * units(percent)) / (BigInt(100) * multiplier);
  const digits = fee.toString().padStart(scale + 1, '0');
  const fraction = digits.slice(-scale).replace(/0+$/, '');
  return digits.slice(0, -scale) + (fraction ? '.' + fraction : '');
}

function sameUnsignedDecimal(a: unknown, b: unknown): boolean {
  return decimalLessThanOrEqual(a, b) && decimalLessThanOrEqual(b, a);
}

function addUnsignedDecimals(a: string, b: string): string | null {
  if (!/^\d+(?:\.\d+)?$/.test(a) || !/^\d+(?:\.\d+)?$/.test(b)) return null;
  const [ai, af = ''] = a.split('.');
  const [bi, bf = ''] = b.split('.');
  const scale = Math.max(af.length, bf.length);
  const multiplier = BigInt(10) ** BigInt(scale);
  const total = (BigInt(ai) + BigInt(bi)) * multiplier
    + BigInt(af.padEnd(scale, '0') || '0') + BigInt(bf.padEnd(scale, '0') || '0');
  const digits = total.toString().padStart(scale + 1, '0');
  if (scale === 0) return digits;
  const fraction = digits.slice(-scale).replace(/0+$/, '');
  return digits.slice(0, -scale) + (fraction ? `.${fraction}` : '');
}

export default function WithdrawModal({ isOpen, onClose, currencies, selectedCurrency, onSelectCurrency, availableByAsset, walletReadReady, onCompleted }: WithdrawModalProps) {
  const [network, setNetwork] = useState('');
  const [address, setAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [securityPassword, setSecurityPassword] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [security, setSecurity] = useState<SecurityState | null>(null);
  const [securityError, setSecurityError] = useState(false);
  const [capabilities, setCapabilities] = useState<WithdrawalCapability[]>([]);
  const [capabilitiesLoading, setCapabilitiesLoading] = useState(false);
  const [capabilitiesError, setCapabilitiesError] = useState(false);
  const [capabilitiesRevision, setCapabilitiesRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [unknownIntentKey, setUnknownIntentKey] = useState<string | null>(null);
  const submissionLock = useRef(false);
  const pendingIntent = useRef<PendingIntentKey | null>(null);
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const previousGeneration = useRef(-1);
  const previousPrincipal = useRef<string | null>(null);

  useEffect(() => {
    const restore = () => {
      const generation = getSessionGeneration();
      const principal = sessionPrincipalId();
      if (previousGeneration.current === generation && previousPrincipal.current === principal) return;
      previousGeneration.current = generation;
      previousPrincipal.current = principal;
      submissionLock.current = false;
      setBusy(false);
      setSessionGeneration(generation);
      setAddress('');
      setAmount('');
      setSecurityPassword('');
      setMfaToken('');
      setSecurity(null);
      setCapabilities([]);
      setReviewOpen(false);
      const stored = principal ? readPendingEconomicIntent('withdrawal', principal) : null;
      pendingIntent.current = stored?.intent ?? null;
      setUnknownIntentKey(stored?.intent.key ?? null);
    };
    restore();
    window.addEventListener('nexi:wallet-session', restore);
    return () => window.removeEventListener('nexi:wallet-session', restore);
  }, []);

  useEffect(() => {
    if (!isOpen || !sessionPrincipalId()) return;
    let active = true;
    const current = () => active && getSessionGeneration() === sessionGeneration;
    setSecurity(null);
    setSecurityError(false);
    setReviewOpen(false);
    setCapabilities([]);
    setCapabilitiesLoading(true);
    setCapabilitiesError(false);
    void api.get<unknown>('/financial/withdrawal-capabilities')
      .then((response) => { if (current()) setCapabilities(parseWithdrawalCapabilities(response.data)); })
      .catch(() => { if (current()) setCapabilitiesError(true); })
      .finally(() => { if (current()) setCapabilitiesLoading(false); });
    void api.get<SecurityState>('/auth/security/status')
      .then((response) => { if (current()) setSecurity(response.data); })
      .catch(() => { if (current()) { setSecurity(null); setSecurityError(true); } });
    return () => { active = false; };
  }, [isOpen, sessionGeneration, capabilitiesRevision]);

  const availableCapabilities = capabilities.filter((entry) => entry.asset.toUpperCase() === selectedCurrency.toUpperCase());
  const selectedCapability = availableCapabilities.find((entry) => entry.network === network);
  const requestedAmount = amount.trim();
  const amountInRange = Boolean(selectedCapability && isWithdrawalDecimal(requestedAmount) &&
    decimalLessThanOrEqual(selectedCapability.minWithdrawal, requestedAmount)
    && decimalAmountWithinBalance(requestedAmount, selectedCapability.maxWithdrawal));
  const addressValid = Boolean(selectedCapability && validNetworkAddress(selectedCapability.network, address));
  const expectedFee = selectedCapability && amountInRange
    ? calculateWithdrawalFee(requestedAmount, selectedCapability.withdrawalFeePercent) : null;
  const expectedDebit = expectedFee !== null ? addUnsignedDecimals(requestedAmount, expectedFee) : null;
  const available = availableByAsset?.[selectedCurrency.toUpperCase()];
  const insufficient = expectedDebit !== null && available !== undefined &&
    !decimalLessThanOrEqual(expectedDebit, available);
  const securityReady = Boolean(security?.passwordSet && securityPassword.trim() &&
    (!security.mfa.enabled || mfaToken.trim()));
  const selectableAssets = [...new Set(capabilities.map((entry) => entry.asset))];
  useEffect(() => {
    setNetwork((current) => availableCapabilities.some((entry) => entry.network === current)
      ? current : (availableCapabilities[0]?.network ?? ''));
  }, [selectedCurrency, capabilities]);

  const close = () => {
    if (submissionLock.current) return;
    setReviewOpen(false);
    // Preserve an unresolved economic intent across closing/reopening this modal.
    if (!unknownIntentKey) pendingIntent.current = null;
    setSecurityPassword('');
    setMfaToken('');
    onClose();
  };

  const recheckUnknownWithdrawal = async (key: string) => {
    const principal = sessionPrincipalId();
    if (!principal || pendingIntent.current?.key !== key) return;
    const generation = getSessionGeneration();
    try {
      const response = await api.get<WithdrawalReceipt[]>('/financial/withdrawals', { params: { requestKey: key } });
      if (getSessionGeneration() !== generation || sessionPrincipalId() !== principal || pendingIntent.current?.key !== key) return;
      const receipt = Array.isArray(response.data) ? response.data.find(item => item?.requestKey === key) : undefined;
      if (!receipt) {
        toast.warning('Withdrawal outcome remains unconfirmed. Check withdrawal history or contact Support; do not submit another request.');
        return;
      }
      if (receipt.userId !== principal || !withdrawalReceiptConsistent(receipt)) {
        setUnknownIntentKey(key);
        toast.error('The original withdrawal reserve requires reconciliation. Contact Support; do not submit another withdrawal.');
        return;
      }
      if (!clearPendingEconomicIntent('withdrawal', principal, key)) {
        setUnknownIntentKey(key);
        toast.warning('Your withdrawal is confirmed. Check its status before submitting another withdrawal.');
        return;
      }
      pendingIntent.current = null;
      setUnknownIntentKey(null);
      setReviewOpen(false);
      setSecurityPassword('');
      setMfaToken('');
      setAddress('');
      setAmount('');
      toast.success('Your withdrawal request is confirmed.');
      try { await onCompleted?.(); }
      catch { toast.warning('Your withdrawal is confirmed, but Wallet could not refresh.'); }
    } catch {
      if (getSessionGeneration() === generation && sessionPrincipalId() === principal) toast.error('We couldn’t confirm your withdrawal status. Check Wallet activity before submitting another request.');
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submissionLock.current || unknownIntentKey) return;
    if (!walletReadReady || sessionGeneration !== getSessionGeneration() || !selectedCapability || capabilitiesLoading || capabilitiesError || !addressValid || !amountInRange || expectedFee === null || !expectedDebit || available === undefined || insufficient || !securityReady || !security) return;
    if (security.mfa.enabled && !mfaToken) return;
    if (!reviewOpen) { setReviewOpen(true); return; }
    const principal = sessionPrincipalId();
    const generation = getSessionGeneration();
    if (!principal) { toast.error('Verify the original wallet session before withdrawing.'); return; }
    const intent = getIntentKey(pendingIntent.current, JSON.stringify([principal, selectedCurrency, network.trim(), address.trim(), requestedAmount, expectedFee]), 'withdrawal');
    // No password, MFA token or destination address is persisted in recovery storage.
    if (!persistPendingEconomicIntent('withdrawal', { principal, intent: { key: intent.key, fingerprint: 'redacted' }, context: {} })) {
      setUnknownIntentKey(readPendingEconomicIntent('withdrawal', principal)?.intent.key ?? 'unresolved');
      toast.error('A previous withdrawal may still be processing. Recheck it before submitting another.');
      return;
    }
    pendingIntent.current = intent;
    submissionLock.current = true;
    setBusy(true);
    try {
      const accepted = await api.post<{ withdrawal?: WithdrawalReceipt }>('/financial/withdrawals', {
        asset: selectedCurrency,
        network: network.trim(),
        address: address.trim(),
        amount: requestedAmount,
        reviewedFee: expectedFee,
        idempotencyKey: intent.key,
        securityPassword,
        ...(security.mfa.enabled ? { mfaToken } : {}),
      } satisfies Gate2WithdrawalDto);
      if (getSessionGeneration() !== generation || sessionPrincipalId() !== principal) return;
      if (accepted.data?.withdrawal?.requestKey !== intent.key) {
        setUnknownIntentKey(intent.key);
        toast.warning('We couldn’t confirm your withdrawal status. Check Wallet activity before submitting another request.');
        void recheckUnknownWithdrawal(intent.key);
        return;
      }
      if (accepted.data.withdrawal.userId !== principal || !withdrawalReceiptConsistent(accepted.data.withdrawal)
        || !sameUnsignedDecimal(accepted.data.withdrawal.amount, requestedAmount)
        || !sameUnsignedDecimal(accepted.data.withdrawal.fee, expectedFee)
        || !sameUnsignedDecimal(accepted.data.withdrawal.reservedAmount, expectedDebit)) {
        setUnknownIntentKey(intent.key);
        toast.error('The original withdrawal reserve requires reconciliation. Contact Support; do not submit another withdrawal.');
        return;
      }
      if (!clearPendingEconomicIntent('withdrawal', principal, intent.key)) {
        setUnknownIntentKey(intent.key);
        toast.warning('Your withdrawal was accepted. Check its status before submitting another withdrawal.');
        return;
      }
      pendingIntent.current = null;
      setUnknownIntentKey(null);
      toast.success('Withdrawal submitted for review.');
      setReviewOpen(false);
      setSecurityPassword('');
      setMfaToken('');
      onClose();
      try {
        await onCompleted?.();
      } catch {
        toast.warning('Withdrawal request submitted, but Wallet refresh failed. Reload your withdrawal history before creating another request.');
      }
    } catch (error) {
      const response = (error as { response?: { status?: number; data?: { code?: string } } } | null)?.response;
      const status = response?.status;
      const termsChanged = status === 409 && response?.data?.code === 'WITHDRAWAL_TERMS_CHANGED';
      // A 5xx, timeout or conflict does not establish that the reserve was rolled back.
      if (getSessionGeneration() !== generation || sessionPrincipalId() !== principal) return;
      if (status === 409 && response?.data?.code === 'WITHDRAWAL_RECEIPT_RECONCILIATION_REQUIRED') {
        setUnknownIntentKey(intent.key);
        setSecurityPassword('');
        setMfaToken('');
        toast.error('The original withdrawal reserve requires reconciliation. Contact Support; do not submit another withdrawal.');
        return;
      }
      if (termsChanged || [400, 401, 403, 404, 422].includes(status ?? -1)) {
        if (!clearPendingEconomicIntent('withdrawal', principal, intent.key)) {
          setUnknownIntentKey(intent.key);
          toast.warning('Your withdrawal was rejected, but its status needs confirmation. Recheck before trying again.');
          return;
        }
        pendingIntent.current = null;
        setReviewOpen(false);
        setSecurityPassword('');
        setMfaToken('');
        if (termsChanged) {
          setCapabilitiesLoading(true);
          setCapabilitiesRevision((value) => value + 1);
          toast.warning('Withdrawal terms changed. Review the updated fees and limits before confirming again.');
        } else {
          toast.error(financialRejectionMessage('withdrawal', error));
        }
      } else {
        setUnknownIntentKey(intent.key);
        setSecurityPassword('');
        setMfaToken('');
        toast.warning('Withdrawal submission outcome is unknown. Recheck account history before another request.');
        void recheckUnknownWithdrawal(intent.key);
      }
    }
    finally {
      if (getSessionGeneration() === generation && sessionPrincipalId() === principal) {
        submissionLock.current = false;
        setBusy(false);
        setSecurityPassword('');
        setMfaToken('');
      }
    }
  };

  if (!isOpen) return null;
  return <ModalSurface open={isOpen} onClose={close} title="Withdraw from Funding">
    <section className="relative flex min-h-0 w-full max-w-md flex-col rounded-2xl border border-violet-300/20 nexi-execution-surface shadow-2xl">
      <div className="flex items-center justify-between border-b border-violet-300/10 p-4 sm:p-6">
        <h2 id="withdraw-title" className="text-xl font-bold text-white">Withdraw {selectedCurrency} from Funding</h2>
        <button type="button" onClick={close} disabled={busy} aria-label="Close withdrawal dialog" className="inline-flex h-11 w-11 items-center justify-center text-[#C3BBD0]"><X size={22} /></button>
      </div>
      <form onSubmit={submit} className="min-w-0 shrink-0 space-y-3  p-3 pb-4 sm:space-y-4 sm:p-6">
        {securityError && <p role="alert" className="text-sm text-amber-200">Withdrawal security verification is unavailable. Close and reopen Withdraw to retry before submitting a request.</p>}
        {security && !security.passwordSet && <p role="alert" className="text-sm text-amber-200">Set a security password in <a className="underline" href="/dashboard/settings?tab=security">Settings → Security</a> before requesting a withdrawal.</p>}
        {capabilitiesLoading && <p role="status" className="text-sm text-[#C3BBD0]">Loading withdrawal availability…</p>}
        {capabilitiesError && <p role="alert" className="text-sm text-amber-200">Withdrawal fees and limits are unavailable. Submission is disabled until configuration loads.</p>}
        {!capabilitiesLoading && !capabilitiesError && selectableAssets.length === 0 && <p role="status" className="text-sm text-amber-200">No withdrawal networks are currently enabled.</p>}
        <div className="flex gap-2 overflow-x-auto">
          {selectableAssets.map((symbol) => <button key={symbol} type="button" disabled={busy || Boolean(unknownIntentKey)} aria-pressed={selectedCurrency === symbol} data-haptic="selection" onClick={() => { setReviewOpen(false); onSelectCurrency(symbol); }}
            className={`min-h-11 shrink-0 rounded-lg border px-4 text-sm font-semibold ${selectedCurrency === symbol ? 'border-[#FF7A8A] bg-[#3A1821] text-white' : 'border-violet-300/15 bg-[#171022] text-[#C3BBD0]'}`}>{symbol}</button>)}
        </div>
        {availableCapabilities.length > 0 && <WalletChoiceSheet label="Network" disabled={busy || Boolean(unknownIntentKey)} value={network}
          choices={availableCapabilities.map((entry) => ({ value: entry.network, label: walletNetworkName(entry.networkName, entry.network) }))}
          onSelect={(next) => { hapticFeedback('selection'); setReviewOpen(false); setNetwork(next); }} />}
        {selectedCapability && <div className="rounded-xl border border-violet-300/15 bg-[#171022] p-3 text-xs text-[#C3BBD0]">
          <p>Minimum: <span className="font-mono text-white">{displaySpendableAmount(selectedCapability.minWithdrawal, selectedCurrency)} {selectedCurrency}</span></p>
          <p className="mt-1">Maximum: <span className="font-mono text-white">{displaySpendableAmount(selectedCapability.maxWithdrawal, selectedCurrency)} {selectedCurrency}</span></p>
          <p className="mt-1">Withdrawal fee: <span className="font-mono text-white">{displayWalletAmount(selectedCapability.withdrawalFeePercent)}%</span></p>
        </div>}
        {selectedCapability && [selectedCapability.minWithdrawal, selectedCapability.maxWithdrawal]
          .some((value) => displaySpendableAmount(value, selectedCurrency) !== displayWalletAmount(value)) && (
          <details className="text-xs text-[var(--nexi-text-secondary)]">
            <summary className="inline-flex min-h-11 cursor-pointer items-center">Exact withdrawal limits</summary>
            <p className="break-all font-mono tabular-nums">Limits: {displayWalletAmount(selectedCapability.minWithdrawal)}–{displayWalletAmount(selectedCapability.maxWithdrawal)} {selectedCurrency}</p>
          </details>
        )}
        <label className="block text-xs text-[#C3BBD0]">Destination address
          <input className="nexi-input mt-1 w-full font-mono" disabled={busy || Boolean(unknownIntentKey)} value={address} onChange={(event) => { setReviewOpen(false); setAddress(event.target.value); }} required />
        </label>
        {address.trim() && !addressValid && <p role="alert" className="text-xs text-amber-200">Enter a valid {selectedCurrency} address for the selected network.</p>}
        <label className="block text-xs text-[#C3BBD0]">Amount ({selectedCurrency})
          <input className="nexi-input mt-1 w-full" inputMode="decimal" disabled={busy || Boolean(unknownIntentKey)} value={amount} onChange={(event) => { setReviewOpen(false); setAmount(event.target.value); }}
            placeholder="Enter amount" required />
        </label>
        {selectedCapability && amount.trim() && !amountInRange &&
          <p role="alert" className="text-xs text-amber-200">Enter an amount within the withdrawal limits.</p>}
        {!reviewOpen && expectedFee !== null && expectedDebit !== null &&
          <dl className="space-y-1 rounded-xl border border-violet-300/15 bg-[#171022] p-3 text-xs text-[#C3BBD0]">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2"><dt>Fee</dt><dd className="min-w-0 break-all font-mono text-white">{displayWalletAmount(expectedFee)} {selectedCurrency}</dd></div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2"><dt>Total debit</dt><dd className="min-w-0 break-all font-mono font-semibold text-white">{displayWalletAmount(expectedDebit)} {selectedCurrency}</dd></div>
          </dl>}
        <label className="block text-xs text-[#C3BBD0]">Security password
          <input className="nexi-input mt-1 w-full" type="password" autoComplete="current-password" disabled={busy || Boolean(unknownIntentKey)} value={securityPassword} onChange={(event) => { setReviewOpen(false); setSecurityPassword(event.target.value); }} required />
        </label>
        {security?.passwordSet && !securityPassword.trim() && <p className="text-xs text-[var(--nexi-text-secondary)]">Enter your security password to review the withdrawal.</p>}
        {security?.mfa.enabled && <label className="block text-xs text-[#C3BBD0]">TOTP or recovery code
          <input className="nexi-input mt-1 w-full" inputMode="text" autoCapitalize="characters" autoComplete="one-time-code" maxLength={64} disabled={busy || Boolean(unknownIntentKey)} value={mfaToken} onChange={(event) => { setReviewOpen(false); setMfaToken(event.target.value); }} required />
        </label>}
        {selectedCapability && available === undefined && <p role="status" className="text-xs text-amber-200">Funding balance could not be confirmed.</p>}
        {insufficient && <p role="alert" className="text-xs text-amber-200">Your Funding balance does not cover the amount and fee.</p>}
        {reviewOpen && selectedCapability && <section role="group" aria-label="Review withdrawal" className="space-y-1 rounded-xl border border-amber-300/25 bg-amber-300/5 p-3 text-xs text-[#C3BBD0]">
          <p className="font-semibold text-white">Review withdrawal request</p>
          <p>Asset / network: {selectedCurrency} · {walletNetworkName(selectedCapability.networkName, selectedCapability.network)}</p>
          <p className="break-all">Destination: <span className="font-mono text-white">{address.trim()}</span></p>
          <p>Requested amount: <span className="font-mono text-white">{displayWalletAmount(amount)} {selectedCurrency}</span></p>
          <p>Fee: <span className="font-mono text-white">{displayWalletAmount(expectedFee)} {selectedCurrency}</span></p>
          <p>Expected amount plus fee: <span className="break-words font-mono text-white">{expectedDebit ? displayWalletAmount(expectedDebit) : 'Unavailable'} {selectedCurrency}</span></p>
          <p className="text-amber-100">Confirming reserves the amount plus fee for manual review. No payment is sent by this action.</p>
          <button type="button" className="mt-2 min-h-11 rounded-lg border border-violet-300/20 px-3" disabled={busy || Boolean(unknownIntentKey)} onClick={() => setReviewOpen(false)}>Edit request</button>
        </section>}
        {unknownIntentKey && <div role="alert" className="rounded-lg border border-amber-300/25 p-3 text-sm text-amber-100">
          We couldn’t confirm your withdrawal status. Check Wallet activity before submitting another request.
          <button type="button" onClick={() => void recheckUnknownWithdrawal(unknownIntentKey)} className="mt-2 block min-h-11 rounded-lg border border-amber-300/30 px-3 font-semibold">Recheck withdrawal</button>
        </div>}
        <button type="submit" disabled={Boolean(unknownIntentKey) || busy || !walletReadReady || sessionGeneration !== getSessionGeneration() || !securityReady || available === undefined || insufficient || !selectedCapability || !addressValid || capabilitiesLoading || capabilitiesError ||
          !amountInRange || expectedFee === null || !expectedDebit}
          className="min-h-11 w-full rounded-xl bg-[#FF4D5F] px-4 font-semibold text-white disabled:opacity-50">
          {busy ? 'Submitting…' : reviewOpen ? 'Confirm withdrawal request' : 'Review withdrawal'}
        </button>
      </form>
    </section>
  </ModalSurface>;
}
