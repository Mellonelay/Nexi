'use client';

import { getSessionGeneration } from '../../lib/auth-session';
import { authorizationFailure } from '../../lib/query-error-state';
import { FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import LocalDateTime, { useLocalDateTime } from '../../components/LocalDateTime';
import {
  AlertTriangle,
  CalendarClock,
  FileText,
  History,
  RefreshCw,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
import api from '../../lib/api';
import { getIntentKey, type PendingIntentKey } from '../../lib/intent-key';
import { clearPendingEconomicIntent, persistPendingEconomicIntent, readPendingEconomicIntent } from '../../lib/pending-economic-intent';
import { finiteMarketNumber } from '../../lib/market-data';
import { decimalAmountWithinBalance, decimalLessThanOrEqual, decimalNonNegativeDifference, formatDecimalRatePercent, estimateLoanRepayment, positiveDecimalAmount } from '../../lib/trading-states';
import {
  authoritativeValue,
  LoanState,
  normalizeLoanState,
} from '../../lib/product-states';
import { sessionPrincipalId } from '../../lib/wallet-auth';
import {
  invalidateLoanHistory,
  loanPlansQueryOptions,
  loanRecordsQueryOptions,
  loanReadState,
  loanQueryKeys,
  type LoanPlanRead as LoanPlan,
  type LoanRecordRead as LoanRecord,
} from '../../lib/loans-queries';
import {
  DataStatePanel,
  Field,
  inputClass,
  Metric,
  PageHeader,
  PageShell,
  Panel,
  PanelHeading,
  PrimaryButton,  SecondaryButton,
  StatusBadge,
} from '../../components/PagePrimitives';

type LoadState = 'LOADING' | 'LIVE' | 'STALE' | 'UNAVAILABLE' | 'ERROR';

const positiveNumber = (value: string) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const positiveInteger = (value: string) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};
const loanKey = (loan: LoanRecord) => String(loan.id ?? [loan.createdAt, loan.amount, loan.currency, loan.dueDate].map((value) => authoritativeValue(value)).join(':'));

const loanStatusCopy = (state: LoanState | 'UNAVAILABLE') => {
  switch (state) {
    case 'PENDING': return 'Application is awaiting review.';
    case 'APPROVED': return 'Approved; activation details are not yet available.';
    case 'ACTIVE': return 'Loan is active. Repayment details are shown when available.';
    case 'PAID': return 'Loan is marked as paid.';
    case 'OVERDUE': return 'Repayment is overdue.';
    case 'REJECTED': return 'Application was not approved.';
    default: return 'Loan status is unavailable.';
  }
};

export default function LoansPage() {
  const queryClient = useQueryClient();
  const [selectedPlanId, setSelectedPlanId] = useState('');

  const [userId, setUserId] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const previousUserId = useRef<string | null | undefined>(undefined);
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const previousGeneration = useRef(-1);
  const [amount, setAmount] = useState('');
  const [duration, setDuration] = useState('');
  const [collateral, setCollateral] = useState('');
  const [collateralImg, setCollateralImg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [repaying, setRepaying] = useState(false);
  const [repaymentLoanId, setRepaymentLoanId] = useState<string | null>(null);
  const [repaymentAmount, setRepaymentAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const pendingApplication = useRef<PendingIntentKey | null>(null);
  const [unknownApplicationKey, setUnknownApplicationKey] = useState<string | null>(null);
  const pendingRepayment = useRef<PendingIntentKey | null>(null);
  const [unknownRepaymentKey, setUnknownRepaymentKey] = useState<string | null>(null);
  const backendConfigured = true;
  useEffect(() => {
    const sync = () => {
      const next = sessionPrincipalId();
      const generation = getSessionGeneration();
      if (previousUserId.current !== next || previousGeneration.current !== generation) {
        previousGeneration.current = generation;
        setSessionGeneration(generation);
        const priorPrincipal = previousUserId.current;
        if (priorPrincipal) {
          const priorScope = loanQueryKeys.account(priorPrincipal);
          void queryClient.cancelQueries({ queryKey: priorScope });
          queryClient.removeQueries({ queryKey: priorScope });
        }
        setSubmitting(false);
        setRepaying(false);
        setSelectedPlanId('');
        setAmount('');
        setDuration('');
        setCollateral('');
        setCollateralImg('');
        setRepaymentLoanId(null);
        setRepaymentAmount('');
        setMessage(null);
        const previous = next ? readPendingEconomicIntent('loan-application', next) : null;
        pendingApplication.current = previous?.intent ?? null;
        setUnknownApplicationKey(previous?.intent.key ?? null);
        const repayment = next ? readPendingEconomicIntent('loan-repayment', next) : null;
        pendingRepayment.current = repayment?.intent ?? null;
        setUnknownRepaymentKey(repayment?.intent.key ?? null);
        previousUserId.current = next;
      }
      setUserId(next);
      setSessionChecked(true);
    };
    sync();
    window.addEventListener('nexi:wallet-session', sync);
    return () => window.removeEventListener('nexi:wallet-session', sync);
  }, [queryClient]);

  const plansQuery = useQuery(loanPlansQueryOptions());
  const loansQuery = useQuery(loanRecordsQueryOptions(userId, sessionChecked && backendConfigured && Boolean(userId)));
  const loansDenied = sessionGeneration !== getSessionGeneration() || Boolean(authorizationFailure(loansQuery.error));
  const plansState = loanReadState(plansQuery.data, plansQuery.isPending, plansQuery.isError, false, plansQuery.isStale);
  const state: LoadState = !sessionChecked ? 'LOADING' : !backendConfigured || !userId ? 'UNAVAILABLE' : loansDenied ? 'ERROR' : loanReadState(loansQuery.data, loansQuery.isPending, loansQuery.isError, loansQuery.isFetching, loansQuery.isStale);
  const plans = plansState === 'LIVE' ? plansQuery.data ?? [] : [];
  const loans = !loansDenied && state === 'LIVE' ? loansQuery.data ?? [] : [];

  const load = async () => {
    await Promise.all([plansQuery.refetch(), ...(backendConfigured && userId ? [loansQuery.refetch()] : [])]);
  };
  const activeLoans = useMemo(
    () => loans.filter((loan) => ['ACTIVE', 'OVERDUE'].includes(normalizeLoanState(loan.status))),
    [loans],
  );
  const pendingLoans = loans.filter(loan => ['PENDING', 'APPROVED'].includes(normalizeLoanState(loan.status)));
  const historicalLoans = loans.filter(loan => !['PENDING', 'APPROVED'].includes(normalizeLoanState(loan.status)));
  const nextDueAt = useMemo(() => {
    const dates = activeLoans
      .map((loan) => typeof loan.dueDate === 'string' ? Date.parse(loan.dueDate) : Number.NaN)
      .filter(Number.isFinite)
      .sort((left, right) => left - right);
    return dates[0] ?? null;
  }, [activeLoans]);
  const nextDue = useLocalDateTime(nextDueAt, { dateStyle: 'medium' });

  const principal = positiveDecimalAmount(amount.trim()) ? amount.trim() : null;
  const durationDays = positiveInteger(duration);
  const selectedPlan = plans.find((plan) => String(plan.id) === selectedPlanId);
  const selectedRate = selectedPlan ? finiteMarketNumber(selectedPlan.interestRate) : null;
  const principalWithinPlan = Boolean(selectedPlan && decimalLessThanOrEqual(selectedPlan.minAmount, amount.trim())
    && decimalAmountWithinBalance(amount.trim(), selectedPlan.maxAmount));
  const durationMatchesPlan = selectedPlan !== undefined && durationDays !== null
    && durationDays === Number(selectedPlan.durationDays);
  const preview = principal !== null && selectedPlan ? estimateLoanRepayment(principal, selectedPlan.interestRate) : null;
  const interestPreview = preview?.interest ?? null;
  const totalPreview = preview?.total ?? null;
  const recheckLoanApplication = async (key: string) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    const principal = sessionPrincipalId();
    if (!principal || principal !== userId || pendingApplication.current?.key !== key) {
      setMessage('Verify the original loan applicant wallet session.');
      return;
    }
    try {
      const response = await api.get<LoanRecord | null>('/loans/applications/by-intent', {
        params: { idempotencyKey: key },
      });
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== principal || pendingApplication.current?.key !== key) return;
      if (!response.data || typeof response.data.id !== 'string') {
        setMessage('The original loan application is not yet confirmed. Do not resubmit it.');
        return;
      }
      if (!clearPendingEconomicIntent('loan-application', principal, key)) {
        setMessage('Your loan application is confirmed. Check its status before applying again.');
        return;
      }
      pendingApplication.current = null;
      setUnknownApplicationKey(null);
      setMessage('Your loan application is confirmed.');
      await invalidateLoanHistory(queryClient, principal);
      if (operationGeneration !== getSessionGeneration()) return;
    } catch {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() === principal && pendingApplication.current?.key === key)
        setMessage('We couldn’t confirm your loan application status. Check its status before applying again.');
    }
  };

  const reviewApplication = async (event: FormEvent) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    event.preventDefault();
    if (unknownApplicationKey || submitting) {
      setMessage('An original loan application is unresolved. Recheck it before submitting another.');
      return;
    }
    if (!userId || sessionPrincipalId() !== userId) {
      setMessage('Verify your wallet before submitting a loan application.');
      return;
    }
    if (plans.length === 0) {
      setMessage('No active loan products are available for application.');
      return;
    }
    const selectedPlan = plans.find((plan) => String(plan.id) === selectedPlanId);
    if (!selectedPlan) {
      setMessage('Select a loan product before applying.');
      return;
    }
    if (!principalWithinPlan || !durationMatchesPlan) {
      setMessage('Enter an amount within the plan limits and choose an available term.');
      return;
    }
    if (selectedRate === null || selectedRate < 0) {
      setMessage('Current loan interest terms could not be confirmed. Refresh the loan catalog.');
      return;
    }
    if (!collateral.trim() || !collateralImg.trim()) {
      setMessage('Provide collateral details and a supporting document reference.');
      return;
    }
    setSubmitting(true);
    setMessage(null);
    try {
      pendingApplication.current = getIntentKey(pendingApplication.current, JSON.stringify([userId, selectedPlanId, amount.trim(), durationDays, collateral.trim(), collateralImg.trim()]), 'loan:apply');
      const idempotencyKey = pendingApplication.current.key;
      if (!persistPendingEconomicIntent('loan-application', {
        principal: userId, intent: { key: idempotencyKey, fingerprint: 'redacted' }, context: { planId: selectedPlanId },
      })) {
        const saved = readPendingEconomicIntent('loan-application', userId);
        pendingApplication.current = saved?.intent ?? null;
        setUnknownApplicationKey(saved?.intent.key ?? 'unresolved');
        setMessage('A previous loan application may still be processing. Recheck it before applying again.');
        return;
      }
      setUnknownApplicationKey(idempotencyKey);
      const response = await api.post<LoanRecord>('/loans/apply', {
        planId: selectedPlanId,
        amount: amount.trim(),
        duration: durationDays,
        collateral: collateral.trim(),
        collateralImg: collateralImg.trim(),
        idempotencyKey,
      });
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== userId) return;
      if (typeof response.data?.id !== 'string' || !response.data.id || String(response.data.userId) !== userId) {
        setMessage('We couldn’t confirm your application details. Check Loan History before applying again.');
        return;
      }
      await recheckLoanApplication(idempotencyKey);
      if (operationGeneration !== getSessionGeneration()) return;
      if (pendingApplication.current?.key === idempotencyKey) return;
      await invalidateLoanHistory(queryClient, userId);
      if (operationGeneration !== getSessionGeneration()) return;
      setAmount('');
      setDuration('');
      setCollateral('');
      setCollateralImg('');
      setMessage('Application submitted for review.');
    } catch (error) {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== userId) return;
      const response = (error as { response?: { status?: number; data?: { message?: unknown; code?: unknown } } })?.response;
      const status = response?.status;
      const termsChanged = status === 409 && response?.data?.code === 'LOAN_TERMS_CHANGED';
      if ((termsChanged || [400, 401, 403, 404, 422].includes(status ?? -1)) && pendingApplication.current) {
        if (!clearPendingEconomicIntent('loan-application', userId, pendingApplication.current.key)) {
          setUnknownApplicationKey(pendingApplication.current.key);
          setMessage('Your application was rejected, but its status needs confirmation. Recheck it before applying again.');
          return;
        }
        pendingApplication.current = null;
        setUnknownApplicationKey(null);
        if (termsChanged) {
          setSelectedPlanId('');
          void queryClient.invalidateQueries({ queryKey: loanQueryKeys.plans(), exact: true });
          setMessage('Loan plan terms changed. Review the updated plan before applying again.');
        } else {
          setMessage('Loan application was rejected. Review eligibility before retrying.');
        }
      } else {
        setMessage('We couldn’t confirm your application status. Check Loan History before applying again.');
      }
    } finally {
      if (operationGeneration === getSessionGeneration()) {
      setSubmitting(false);

      }
}
  };
  const recheckLoanRepayment = async (key: string) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    const principal = sessionPrincipalId();
    const saved = principal ? readPendingEconomicIntent('loan-repayment', principal) : null;
    const loanId = saved?.context.loanId;
    if (!principal || principal !== userId || pendingRepayment.current?.key !== key || !loanId) {
      setMessage('Verify the original wallet session and repayment request.');
      return;
    }
    try {
      const response = await api.get<{ activities: Array<{
        type?: string; status?: string; idempotencyKey?: string; referenceId?: string; ledgerCorrelationId?: string;
        ledgerPostingId?: string;
        relatedLedgerPostings?: Array<{ id?: string; kind?: string; referenceId?: string; correlationId?: string }>;
      }> }>('/wallet/activity', {
        params: { type: 'LOAN_REPAYMENT', status: 'COMPLETED', referenceId: loanId, correlationId: key, limit: 1 },
      });
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== principal || pendingRepayment.current?.key !== key) return;
      if (!Array.isArray(response.data?.activities) || !response.data.activities.some((row) =>
        row.type === 'LOAN_REPAYMENT' && row.status === 'COMPLETED'
        && row.idempotencyKey === `loan-repayment:${loanId}:${key}`
        && row.referenceId === loanId && row.ledgerCorrelationId === key
        && Array.isArray(row.relatedLedgerPostings) && row.relatedLedgerPostings.some((posting) =>
          posting.id === row.ledgerPostingId && posting.kind === 'DEBIT'
          && posting.referenceId === loanId && posting.correlationId === key))) {
        setMessage('Your repayment is not yet confirmed. Do not submit it again; recheck its status.');
        return;
      }
      if (!clearPendingEconomicIntent('loan-repayment', principal, key)) {
        setUnknownRepaymentKey(key);
        setMessage('Your repayment is confirmed. Check its status before making another payment.');
        return;
      }
      pendingRepayment.current = null;
      setUnknownRepaymentKey(null);
      setRepaymentAmount('');
      setRepaymentLoanId(null);
      setMessage('Your loan repayment is confirmed.');
      await invalidateLoanHistory(queryClient, principal);
      if (operationGeneration !== getSessionGeneration()) return;
    } catch {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() === principal && pendingRepayment.current?.key === key)
        setMessage('We couldn’t confirm your repayment status. Check Loan History before paying again.');
    }
  };

  const selectedRepaymentLoan = activeLoans.find((loan) => String(loan.id) === repaymentLoanId);
  const selectedRepaymentOutstanding = selectedRepaymentLoan
    ? decimalNonNegativeDifference(selectedRepaymentLoan.totalRepaymentDecimal ?? selectedRepaymentLoan.totalRepayment, selectedRepaymentLoan.totalRepaidDecimal)
    : null;
  const repaymentAmountValid = selectedRepaymentOutstanding !== null
    && decimalAmountWithinBalance(repaymentAmount.trim(), selectedRepaymentOutstanding);

  const repayLoan = async () => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    if (!userId || sessionPrincipalId() !== userId || state !== 'LIVE' || !repaymentLoanId || !repaymentAmountValid || unknownRepaymentKey || repaying) return;
    setRepaying(true);
    setMessage(null);
    try {
      pendingRepayment.current = getIntentKey(null, JSON.stringify([userId, repaymentLoanId, repaymentAmount.trim()]), 'loan:repay');
      const intentKey = pendingRepayment.current.key;
      if (!persistPendingEconomicIntent('loan-repayment', {
        principal: userId, intent: pendingRepayment.current, context: { loanId: repaymentLoanId },
      })) {
        const saved = readPendingEconomicIntent('loan-repayment', userId);
        pendingRepayment.current = saved?.intent ?? null;
        setUnknownRepaymentKey(saved?.intent.key ?? 'unresolved');
        setMessage('A previous repayment may still be processing. Recheck it before trying again.');
        return;
      }
      setUnknownRepaymentKey(intentKey);
      const response = await api.post<LoanRecord>('/loans/repay', {
        loanId: repaymentLoanId,
        amount: repaymentAmount.trim(),
        idempotencyKey: intentKey,
      });
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== userId) return;
      if (String(response.data?.id ?? '') !== repaymentLoanId || String(response.data?.userId ?? '') !== userId) {
        setMessage('The repayment response is incomplete. Recheck the original payment.');
        return;
      }
      await recheckLoanRepayment(intentKey);
      if (operationGeneration !== getSessionGeneration()) return;
    } catch (error) {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== userId) return;
      const status = (error as { response?: { status?: number } } | null)?.response?.status;
      if ([400, 401, 403, 404, 422].includes(status ?? -1) && pendingRepayment.current) {
        if (!clearPendingEconomicIntent('loan-repayment', userId, pendingRepayment.current.key)) {
          setUnknownRepaymentKey(pendingRepayment.current.key);
          setMessage('The repayment was rejected, but its status needs confirmation. Recheck it before trying again.');
          return;
        }
        pendingRepayment.current = null;
        setUnknownRepaymentKey(null);
        setMessage('Repayment request was rejected. Review amount and loan status.');
      } else setMessage('Repayment status is not confirmed. Recheck the original payment before retrying.');
    } finally {
      if (operationGeneration === getSessionGeneration()) {
      setRepaying(false);

      }
}
  };
  return (
    <PageShell>
      <PageHeader
        eyebrow="Credit products"
        title="Loan"
        description="Review eligibility, available products, applications, repayments, and history."
        action={<SecondaryButton onClick={() => void load()}><RefreshCw size={16} className="mr-2 inline" />Refresh</SecondaryButton>}
      />

      {unknownRepaymentKey && <div role="alert" className="mx-auto mb-4 max-w-7xl rounded-xl border border-amber-300/30 p-4 text-sm text-amber-100">An earlier loan repayment outcome is unresolved. New repayments are paused while we confirm the original payment. <button type="button" onClick={() => void recheckLoanRepayment(unknownRepaymentKey)} className="ml-2 min-h-11 rounded-lg border border-amber-300/30 px-3 font-semibold">Recheck original repayment</button></div>}
      {unknownApplicationKey && <div role="alert" className="mx-auto mb-4 max-w-7xl rounded-xl border border-amber-300/30 p-4 text-sm text-amber-100">A previous loan application may still be processing. New applications are paused until its status is confirmed. <button type="button" onClick={() => void recheckLoanApplication(unknownApplicationKey)} className="ml-2 min-h-11 rounded-lg border border-amber-300/30 px-3 font-semibold">Check application status</button></div>}
      <section className="mx-auto min-w-0 max-w-7xl space-y-3 sm:space-y-4">
        <section className="grid min-w-0 gap-2 sm:gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 9rem), 1fr))" }} aria-label="Loan summary">
          <Metric label="Eligibility" value="Not assessed" hint="Applications are reviewed before approval" />
          <Metric label="Products" value={plansState === 'LIVE' ? authoritativeValue(plans.length) : '—'} hint="Available products" />
          <Metric label="Active loans" value={state === 'LIVE' ? authoritativeValue(activeLoans.length) : '—'} hint="Includes overdue records" />
          <Metric label="Next repayment" value={nextDue} hint="Available due date" />
        </section>

        <div className={activeLoans.length > 0 || state !== 'LIVE' ? 'block' : 'hidden'}>
            <LoanRepaymentCenter
              activeLoans={activeLoans}
              repaymentLoanId={repaymentLoanId}
              onRepaymentLoanIdChange={setRepaymentLoanId}
              repaymentAmount={repaymentAmount}
              repaymentAmountValid={repaymentAmountValid}
              onRepaymentAmountChange={setRepaymentAmount}
              onRepay={repayLoan}
              repaying={repaying}
              blocked={Boolean(unknownRepaymentKey) || state !== 'LIVE'}
              readState={state}
            />
        </div>
        {pendingLoans.length > 0 && <Panel>
          <PanelHeading title="Applications in progress" description="Review the current application status before making another request." />
          <div className="space-y-3">{pendingLoans.map(loan => <LoanRecordCard key={loanKey(loan)} loan={loan} />)}</div>
        </Panel>}
        <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:items-start lg:gap-5">
          <div className="min-w-0 space-y-3 sm:space-y-4">
            <LoanProductsPanel plans={plans} plansState={plansState} />
            <LoanHistoryPanel state={state} loans={historicalLoans} backendConfigured={backendConfigured} />
          </div>

          <aside className="min-w-0 space-y-3 sm:space-y-4 lg:sticky lg:top-5">
            <LoanApplicationPanel
              plans={plans}
              selectedPlanId={selectedPlanId}
              onSelectedPlanIdChange={setSelectedPlanId}
              amount={amount}
              onAmountChange={setAmount}
              duration={duration}
              onDurationChange={setDuration}
              collateral={collateral}
              onCollateralChange={setCollateral}
              collateralImg={collateralImg}
              onCollateralImgChange={setCollateralImg}
              principal={principal}
              durationDays={durationDays}
              interestPreview={interestPreview}
              totalPreview={totalPreview}
              message={message}
              submitting={submitting}
              blocked={Boolean(unknownApplicationKey)}
              readState={plansState}
              userId={userId}
              onSubmit={reviewApplication}
            />


          </aside>
        </div>
      </section>
    </PageShell>
  );
}

function LoanProductsPanel({ plans, plansState }: { plans: LoanPlan[]; plansState: LoadState }) {
  return (
    <Panel>
      <PanelHeading
        title="Eligibility and products"
        description="Loan terms appear when available products are returned."
        action={<ShieldCheck size={18} className="text-[#48C0CC]" />}
      />
      {plansState === 'LOADING' && <DataStatePanel state="LOADING" title="Loading loan products" />}
      {plansState === 'ERROR' && <DataStatePanel state="ERROR" title="Loan plans are unavailable" message="Loan products could not be loaded." />}
      {plansState === 'STALE' && <DataStatePanel state="ERROR" title="Loan products unavailable" message="Current loan terms could not be confirmed. Refresh to try again." />}
      {(plansState === 'LIVE') && plans.length === 0 && <DataStatePanel state="EMPTY" title="No active loan products" message="No active loan products are available." />}
      {(plansState === 'LIVE') && plans.length > 0 && (
        <div className="grid min-w-0 gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))" }}>
          {plans.map((plan) => (
            <article key={String(plan.id)} className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 sm:p-4">
              <div className="flex items-center justify-between gap-3"><h3 className="min-w-0 break-words font-semibold leading-5">{authoritativeValue(plan.name)}</h3><StatusBadge state="AVAILABLE" /></div>
              <dl className="mt-3 grid min-w-0 gap-3 text-sm" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 8rem), 1fr))" }}>
                <ReviewRow label="Asset" value={authoritativeValue(plan.currency)} stacked />
                <ReviewRow label="Term" value={`${authoritativeValue(plan.durationDays)} days`} stacked />
                <ReviewRow label="Term rate" value={formatDecimalRatePercent(plan.interestRate, '% per plan term')} stacked />
                <ReviewRow label="Limits" value={`${authoritativeValue(plan.minAmount)} – ${authoritativeValue(plan.maxAmount)}`} stacked />
              </dl>
            </article>
          ))}
        </div>
      )}
    </Panel>
  );
}

function LoanHistoryPanel({ state, loans, backendConfigured }: { state: LoadState; loans: LoanRecord[]; backendConfigured: boolean }) {
  return (
    <Panel>
      <PanelHeading title="Application and repayment history" action={<History size={18} className="text-[#8C8299]" />} />
      {state === 'LOADING' && <DataStatePanel state="LOADING" title="Loading loan history" />}
      {state === 'UNAVAILABLE' && (
        <DataStatePanel
          state="UNAVAILABLE"
          title={!backendConfigured ? 'Loan history unavailable' : 'Sign in to load loan history'}
          message={!backendConfigured ? 'Loan history is not available right now.' : undefined}
        />
      )}
      {state === 'ERROR' && <DataStatePanel state="ERROR" title="Loan history unavailable" />}
      {state === 'STALE' && <DataStatePanel state="ERROR" title="Loan history unavailable" message="Current loan records could not be confirmed. Refresh to try again." />}
      {(state === 'LIVE') && loans.length === 0 && <DataStatePanel state="EMPTY" title="No loan history yet" message="Loan activity will appear here when available." />}
      {(state === 'LIVE') && loans.length > 0 && <div className="space-y-3">{loans.map((loan) => <LoanRecordCard key={loanKey(loan)} loan={loan} />)}</div>}
    </Panel>
  );
}

function LoanApplicationPanel({
  plans,
  selectedPlanId,
  onSelectedPlanIdChange,
  amount,
  onAmountChange,
  duration,
  onDurationChange,
  collateral,
  onCollateralChange,
  collateralImg,
  onCollateralImgChange,
  principal,
  durationDays,
  interestPreview,
  totalPreview,
  message,
  submitting,
  blocked,
  readState,
  userId,
  onSubmit,
}: {
  plans: LoanPlan[];
  selectedPlanId: string;
  onSelectedPlanIdChange: (value: string) => void;
  amount: string;
  onAmountChange: (value: string) => void;
  duration: string;
  onDurationChange: (value: string) => void;
  collateral: string;
  onCollateralChange: (value: string) => void;
  collateralImg: string;
  onCollateralImgChange: (value: string) => void;
  principal: string | null;
  durationDays: number | null;
  interestPreview: string | null;
  totalPreview: string | null;
  message: string | null;
  submitting: boolean;
  blocked: boolean;
  readState: LoadState;
  userId: string | null;
  onSubmit: (event: FormEvent) => Promise<void>;
}) {
  const selectedPlan = plans.find((item) => String(item.id) === selectedPlanId);
  const withinLimits = Boolean(selectedPlan && decimalLessThanOrEqual(selectedPlan.minAmount, amount.trim())
    && decimalAmountWithinBalance(amount.trim(), selectedPlan.maxAmount));
  const matchesDuration = selectedPlan !== undefined && durationDays !== null && durationDays === Number(selectedPlan.durationDays);
  const rate = selectedPlan ? finiteMarketNumber(selectedPlan.interestRate) : null;
  const canApply = Boolean(readState === 'LIVE' && userId && selectedPlan && withinLimits && matchesDuration && rate !== null && rate >= 0 && collateral.trim() && collateralImg.trim());
  const selectPlan = (planId: string) => {
    onSelectedPlanIdChange(planId);
    const plan = plans.find((item) => String(item.id) === planId);
    if (plan) onDurationChange(String(plan.durationDays ?? ''));
  };
  return (
    <Panel>
      <PanelHeading
        title="Application review"
        description="Submit collateral details and a supporting document reference."
        action={<FileText size={18} className="text-[#48C0CC]" />}
      />
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Loan product" hint="Terms are based on the selected loan product.">
          <select aria-label="Loan product" className={inputClass} value={selectedPlanId} onChange={(event) => selectPlan(event.target.value)}>
            <option value="">Select a product</option>
            {plans.map((plan) => <option key={String(plan.id)} value={String(plan.id)}>{authoritativeValue(plan.name)} · {authoritativeValue(plan.currency)} · {authoritativeValue(plan.durationDays)} days</option>)}
          </select>
        </Field>
        <Field label="Requested principal" hint="Limits appear when a product is available.">
          <div className="relative">
            <input aria-label="Requested principal" className={`${inputClass} pr-16 text-right font-mono`} value={amount} onChange={(event) => onAmountChange(event.target.value)} inputMode="decimal" placeholder="0.00" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#8C8299]">{authoritativeValue(selectedPlan?.currency)}</span>
          </div>
        </Field>
        <Field label="Duration (days)" hint="Choose a duration when product terms are available.">
          <input aria-label="Duration in days" className={`${inputClass} text-right font-mono`} value={duration} onChange={(event) => onDurationChange(event.target.value)} inputMode="numeric" placeholder="—" />
        </Field>
        <Field label="Collateral document">
          <input aria-label="Collateral document reference" className={inputClass} value={collateralImg} onChange={(event) => onCollateralImgChange(event.target.value)} aria-describedby="collateral-help" placeholder="Supporting document link or reference" />
          <span id="collateral-help" className="mt-2 block text-xs leading-5 text-[#8C8299]">Enter a document link or reference; files cannot be uploaded here.</span>
        </Field>
        <Field label="Collateral details">
          <textarea aria-label="Collateral details" className={`${inputClass} min-h-24 resize-y`} value={collateral} onChange={(event) => onCollateralChange(event.target.value)} placeholder="Describe the collateral supporting this application." />
        </Field>
        <div className="rounded-xl border border-[#49335E] bg-[#0B0711] p-3 text-sm text-[#C3BBD0]">
          <div className="flex items-center gap-2 font-semibold"><WalletCards size={16} className="text-[#48C0CC]" />Repayment preview</div>
          <dl className="mt-3 grid grid-cols-1 gap-3 text-xs min-[430px]:grid-cols-2">
            <ProductFact label="Principal" value={principal === null || !selectedPlan ? '—' : `${principal} ${authoritativeValue(selectedPlan.currency)}`} compact />
            <ProductFact label="Duration" value={durationDays === null ? '—' : `${durationDays} days`} compact />
            <ProductFact label="Estimated total repayment" value={totalPreview === null || !selectedPlan ? '—' : `${totalPreview} ${authoritativeValue(selectedPlan.currency)}`} compact />
            <ProductFact label="Estimated interest" value={interestPreview === null || !selectedPlan ? '—' : `${interestPreview} ${authoritativeValue(selectedPlan.currency)}`} compact />
          </dl>
        </div>
        <p className="text-xs text-[#8C8299]">Estimate only. Your approved loan agreement contains the final repayment terms.</p>
        {message && (
          <div className="rounded-xl border border-[#F2C94C]/30 bg-[#3D3110]/40 p-4 text-sm leading-6 text-[#FDE68A]" role="status">
            <AlertTriangle size={16} className="mr-2 inline" />{message}
          </div>
        )}
        {selectedPlan && !withinLimits && <p role="status" className="text-xs text-amber-200">
          Enter a principal from {authoritativeValue(selectedPlan.minAmount)} to {authoritativeValue(selectedPlan.maxAmount)} {authoritativeValue(selectedPlan.currency)}.
        </p>}
        {selectedPlan && !matchesDuration && <p role="status" className="text-xs text-amber-200">Use the selected plan’s {authoritativeValue(selectedPlan.durationDays)}-day term.</p>}
        <p className="text-xs text-[#8C8299]">Provide collateral details and a document link or reference. Applications are reviewed before funds are disbursed.</p>
        <PrimaryButton type="submit" disabled={submitting || blocked || !canApply}>
          {blocked ? 'Application status unconfirmed' : readState !== 'LIVE' ? 'Refresh loan products' : submitting ? 'Submitting…' : plans.length === 0 ? 'No active products' : 'Submit application'}
        </PrimaryButton>
      </form>
    </Panel>
  );
}

function LoanRepaymentCenter({
  activeLoans,
  repaymentLoanId,
  onRepaymentLoanIdChange,
  repaymentAmount,
  repaymentAmountValid,
  onRepaymentAmountChange,
  onRepay,
  repaying,
  blocked,
  readState,
}: {
  activeLoans: LoanRecord[];
  repaymentLoanId: string | null;
  onRepaymentLoanIdChange: (value: string | null) => void;
  repaymentAmount: string;
  repaymentAmountValid: boolean;
  onRepaymentAmountChange: (value: string) => void;
  onRepay: () => Promise<void>;
  repaying: boolean;
  blocked: boolean;
  readState: LoadState;
}) {
  return (
    <Panel>
      <PanelHeading title="Repayment center" description="Due dates, payment amounts, and completion details appear for active loans." action={<CalendarClock size={18} className="text-[#A995FF]" />} />
      {readState !== 'LIVE' ? (
        <DataStatePanel state={readState} title={readState === 'LOADING' ? "Loading repayment records" : "Current repayment records unavailable"} message={readState === 'LOADING' ? undefined : "Refresh loan history or verify your wallet before making a repayment."} />
      ) : activeLoans.length === 0 ? (
        <DataStatePanel state="EMPTY" title="No active repayment available" message="No active or overdue loan is available for repayment." />
      ) : (
        <div className="space-y-3">
          {activeLoans.map((loan) => (
            <div key={loanKey(loan)} className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 sm:p-4">
              <div className="flex items-center justify-between gap-3"><p className="font-semibold">Loan repayment</p><StatusBadge state={normalizeLoanState(loan.status)} /></div>
              <div className="mt-3">
                <p className="text-xs text-[#C3BBD0]">Outstanding obligation</p>
                <p className="nexi-financial-value text-[length:var(--nexi-balance-size)] font-semibold leading-tight tabular-nums">{authoritativeValue(decimalNonNegativeDifference(loan.totalRepaymentDecimal ?? loan.totalRepayment, loan.totalRepaidDecimal))} {authoritativeValue(loan.currency)}</p>
              </div>
              <dl className="mt-3 space-y-2 text-sm">
                <ReviewRow label="Due date" value={<LocalDateTime value={typeof loan.dueDate === 'string' ? loan.dueDate : null} dateStyle="medium" timeStyle="short" />} />
                <ReviewRow label="Total repayment" value={authoritativeValue(loan.totalRepaymentDecimal ?? loan.totalRepayment) + ' ' + authoritativeValue(loan.currency)} />
              </dl>
              {normalizeLoanState(loan.status) === 'OVERDUE' && <p className="mt-2 text-xs leading-5 text-[#FFB8C5]">Repayment is overdue. Review the outstanding amount before making a payment.</p>}
              <div className="mt-3 flex flex-col gap-2 min-[430px]:flex-row">
                <input aria-label="Repayment amount" className={`${inputClass} min-w-0`} value={repaymentLoanId === String(loan.id) ? repaymentAmount : ''} onChange={(event) => { onRepaymentLoanIdChange(String(loan.id)); onRepaymentAmountChange(event.target.value); }} inputMode="decimal" placeholder="Payment amount" />
                <SecondaryButton onClick={() => void onRepay()} disabled={readState !== 'LIVE' || repaying || blocked || repaymentLoanId !== String(loan.id) || !repaymentAmountValid}>{readState !== 'LIVE' ? 'Refresh loan history' : blocked ? 'Recheck prior repayment' : repaying && repaymentLoanId === String(loan.id) ? 'Paying…' : 'Repay'}</SecondaryButton>
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function ProductFact({ label, value, compact = false }: { label: string; value: string; compact?: boolean }) {
  return <div className={`min-w-0 rounded-xl border border-[#2B2037] bg-[#171022] ${compact ? 'p-3' : 'p-4'}`}><dt className="text-xs uppercase tracking-[0.06em] text-[#8C8299]">{label}</dt><dd className="mt-2 break-words font-mono text-sm text-[#F8F6FF]">{value}</dd></div>;
}
function LoanRecordCard({ loan }: { loan: LoanRecord }) {
  const status = normalizeLoanState(loan.status);
  return (
    <article className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h3 className="font-semibold">{status === "PAID" ? "Repaid loan" : status === "ACTIVE" || status === "OVERDUE" ? "Loan record" : "Loan application"}</h3><p className="mt-1 text-xs leading-5 text-[#8C8299]">{loanStatusCopy(status)}</p></div>
        <StatusBadge state={status} />
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
        <ReviewRow label="Principal" value={`${authoritativeValue(loan.amountDecimal ?? loan.amount)} ${authoritativeValue(loan.currency)}`} stacked />
        <ReviewRow label="Term" value={`${authoritativeValue(loan.durationDays ?? loan.term)} days`} stacked />
        <ReviewRow label="Total repayment" value={`${authoritativeValue(loan.totalRepaymentDecimal ?? loan.totalRepayment)} ${authoritativeValue(loan.currency)}`} stacked />
        <ReviewRow label="Repaid" value={`${authoritativeValue(loan.totalRepaidDecimal)} ${authoritativeValue(loan.currency)}`} stacked />
        <ReviewRow label="Due date" value={<LocalDateTime value={typeof (loan.dueDate ?? loan.nextRepaymentAt) === 'string' ? String(loan.dueDate ?? loan.nextRepaymentAt) : null} dateStyle="medium" />} stacked />
      </dl>
    </article>
  );
}

function ReviewRow({ label, value, stacked = false }: { label: string; value: ReactNode; stacked?: boolean }) {
  if (stacked) {
    return <div className="min-w-0"><dt className="text-xs text-[#8C8299]">{label}</dt><dd className="mt-1 min-w-0 break-words [overflow-wrap:anywhere] font-mono text-sm text-[#F8F6FF]">{value}</dd></div>;
  }
  return <div className="flex min-w-0 items-start justify-between gap-4"><dt className="text-[#8C8299]">{label}</dt><dd className="min-w-0 break-words [overflow-wrap:anywhere] text-right font-mono text-[#F8F6FF]">{value}</dd></div>;
}
