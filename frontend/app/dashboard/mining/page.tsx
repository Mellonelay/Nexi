'use client';

import { getSessionGeneration } from '../../lib/auth-session';
import { authorizationFailure } from '../../lib/query-error-state';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { History, RefreshCw } from 'lucide-react';
import LocalDateTime from '../../components/LocalDateTime';
import api from '../../lib/api';
import { getIntentKey, type PendingIntentKey } from '../../lib/intent-key';
import { clearPendingEconomicIntent, persistPendingEconomicIntent, readPendingEconomicIntent } from '../../lib/pending-economic-intent';
import { actionCanSubmit, authoritativeValue, EARN_STATES, normalizeProductState, resolveEndpointTemplate } from '../../lib/product-states';
import { hapticFeedback } from "../../lib/haptics";
import { sessionPrincipalId } from '../../lib/wallet-auth';
import { invalidateMiningAccountReads, invalidateMiningPageReads, miningPlansQueryOptions, miningPositionsQueryOptions, miningRewardsQueryOptions, miningSummaryQueryOptions, miningQueryKeys, miningReadState, miningPositionActionsEnabled } from '../../lib/mining-queries';
import { decimalAmountWithinBalance, decimalLessThanOrEqual, estimateDecimalProduct, formatDecimalRatePercent } from '../../lib/trading-states';
import { DataStatePanel, Field, inputClass, Metric, PageHeader, PageShell, Panel, PanelHeading, PrimaryButton, SecondaryButton, StatusBadge } from '../../components/PagePrimitives';

type RecordValue = Record<string, unknown>;
type FlowStage = 'IDLE' | 'REVIEW' | 'SUBMITTING' | 'PENDING_CONFIRMATION' | 'ERROR';
type ReadState = 'LOADING' | 'LIVE' | 'STALE' | 'UNAVAILABLE' | 'ERROR';

export default function MiningPage() {
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [reviewedFingerprint, setReviewedFingerprint] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [stage, setStage] = useState<FlowStage>('IDLE');
  const [message, setMessage] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const previousUserId = useRef<string | null | undefined>(undefined);
  const [sessionGeneration, setSessionGeneration] = useState(getSessionGeneration);
  const previousGeneration = useRef(-1);
  const queryClient = useQueryClient();
  const pendingSubscription = useRef<PendingIntentKey | null>(null);
  const submissionLock = useRef<object | null>(null);
  const [unknownSubscriptionKey, setUnknownSubscriptionKey] = useState<string | null>(null);
  const plansEndpoint = process.env.NEXT_PUBLIC_MINING_PLANS_ENDPOINT || '/mining/plans';
  const positionsEndpoint = userId
    ? resolveEndpointTemplate(process.env.NEXT_PUBLIC_MINING_POSITIONS_ENDPOINT || '/mining/my/{userId}', { userId })
    : null;
  const subscribeEndpoint = process.env.NEXT_PUBLIC_MINING_SUBSCRIBE_ENDPOINT || '/mining/subscribe';
  const accountEnabled = sessionChecked && Boolean(userId);
  const plansQuery = useQuery(miningPlansQueryOptions(plansEndpoint));
  const positionsQuery = useQuery(miningPositionsQueryOptions(userId, positionsEndpoint, accountEnabled));
  const summaryQuery = useQuery(miningSummaryQueryOptions(userId, accountEnabled));
  const rewardsQuery = useQuery(miningRewardsQueryOptions(userId, accountEnabled));
  const positionsDenied = sessionGeneration !== getSessionGeneration() || Boolean(authorizationFailure(positionsQuery.error));
  const summaryDenied = sessionGeneration !== getSessionGeneration() || Boolean(authorizationFailure(summaryQuery.error));
  const rewardsDenied = sessionGeneration !== getSessionGeneration() || Boolean(authorizationFailure(rewardsQuery.error));
  const catalogState: ReadState = miningReadState(plansQuery.data, plansQuery.isPending, plansQuery.isError);
  const positionState: ReadState = !sessionChecked ? 'LOADING' : !userId ? 'UNAVAILABLE' : positionsDenied ? 'ERROR' : miningReadState(positionsQuery.data, positionsQuery.isPending, positionsQuery.isError);
  const summaryState: ReadState = !sessionChecked ? 'LOADING' : !userId ? 'UNAVAILABLE' : summaryDenied ? 'ERROR' : miningReadState(summaryQuery.data, summaryQuery.isPending, summaryQuery.isError);
  const rewardState: ReadState = !sessionChecked ? 'LOADING' : !userId ? 'UNAVAILABLE' : rewardsDenied ? 'ERROR' : miningReadState(rewardsQuery.data, rewardsQuery.isPending, rewardsQuery.isError);
  const plans = catalogState === 'LIVE' ? plansQuery.data ?? [] : [];
  const selectedPlan = plans.find(plan => String(plan.id) === selectedPlanId) ?? null;
  const positions = !positionsDenied && positionState === 'LIVE' ? positionsQuery.data ?? [] : [];
  const summary = !summaryDenied && summaryState === 'LIVE' ? summaryQuery.data ?? null : null;
  const rewards = !rewardsDenied && rewardState === 'LIVE' ? rewardsQuery.data ?? [] : [];
  const summaryAmounts = (field: 'lockedPrincipal' | 'postedRewards') => {
    const rows = summary?.assetTotals;
    if (summaryState !== 'LIVE' || !Array.isArray(rows) || !rows.length ||
        !rows.every(row => row && typeof row.asset === 'string' && typeof row[field] === 'string')) return '—';
    const unverified = Number(summary?.[field === 'lockedPrincipal' ? 'unverifiedPrincipalCount' : 'unverifiedRewardCount'] ?? 0);
    if (unverified > 0 && rows.every(row => /^0(?:\.0+)?$/.test(row[field]))) return '—';
    return rows.map(row => authoritativeValue(row[field]) + ' ' + row.asset).join(' · ');
  };
  const principalHint = Number(summary?.unverifiedPrincipalCount ?? 0) > 0 ? 'Some principal receipts unverified' : 'Active subscriptions';
  const rewardHint = Number(summary?.unverifiedRewardCount ?? 0) > 0 ? 'Some reward receipts unverified' : 'Posted rewards';
  const subscriptionAmountValid = Boolean(selectedPlan && decimalLessThanOrEqual(selectedPlan.minDepositDecimal ?? selectedPlan.minDeposit, amount.trim())
    && decimalAmountWithinBalance(amount.trim(), selectedPlan.maxDepositDecimal ?? selectedPlan.maxDeposit));
  const planDays = Number(selectedPlan?.lockupPeriod);
  const dailyRate = selectedPlan?.dailyYieldDecimal ?? selectedPlan?.dailyYield;
  const expectedTerms = selectedPlan ? JSON.stringify([
    selectedPlan.name, selectedPlan.currency, planDays, dailyRate,
    selectedPlan.minDepositDecimal ?? selectedPlan.minDeposit, selectedPlan.maxDepositDecimal ?? selectedPlan.maxDeposit,
  ]) : null;
  const reviewFingerprint = selectedPlan && subscriptionAmountValid && expectedTerms ? JSON.stringify([
    selectedPlan.id, amount.trim(), expectedTerms,
  ]) : null;
  const reviewedCurrentTerms = reviewFingerprint !== null && reviewedFingerprint === reviewFingerprint && stage === 'REVIEW';
  const estimatedPlanRewards = subscriptionAmountValid && Number.isSafeInteger(planDays) && planDays > 0
    ? estimateDecimalProduct(amount.trim(), dailyRate, planDays) : null;

  useEffect(() => {
    const sync = () => {
      const next = sessionPrincipalId();
      const generation = getSessionGeneration();
      if (previousUserId.current !== next || previousGeneration.current !== generation) {
        previousGeneration.current = generation;
        setSessionGeneration(generation);
        const priorPrincipal = previousUserId.current;
        if (priorPrincipal) {
          const oldScope = miningQueryKeys.account(priorPrincipal);
          void queryClient.cancelQueries({ queryKey: oldScope });
          queryClient.removeQueries({ queryKey: oldScope });
        }
        setSelectedPlanId(null);
        setReviewedFingerprint(null);
        setAmount('');
        setMessage('');
        setStage('IDLE');
        const stored = next ? readPendingEconomicIntent('mining-subscribe', next) : null;
        pendingSubscription.current = stored?.intent ?? null;
        submissionLock.current = null;
        setUnknownSubscriptionKey(stored?.intent.key ?? null);
        previousUserId.current = next;
      }
      setUserId(next);
      setSessionChecked(true);
    };
    sync();
    window.addEventListener('nexi:wallet-session', sync);
    return () => window.removeEventListener('nexi:wallet-session', sync);
  }, [queryClient]);

  const recheckUnknownSubscription = async (key: string) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    if (!userId || sessionPrincipalId() !== userId || pendingSubscription.current?.key !== key) return;
    // Negative outcomes are authoritative only from the persisted original-key rejection.
    // A failed status read must not prevent the independent reserve Activity check.
    try {
      const status = await api.get<{state?:string;idempotencyKey?:string;planId?:string;auditId?:string;message?:string}>('/mining/subscription-status',{params:{idempotencyKey:key}});
      if (operationGeneration !== getSessionGeneration() || sessionPrincipalId() !== userId || pendingSubscription.current?.key !== key) return;
      const stored = readPendingEconomicIntent('mining-subscribe',userId);
      if (status.data?.state === 'REJECTED' && status.data.idempotencyKey === key &&
          stored?.intent.key === key && status.data.planId === stored.context.planId &&
          typeof status.data.auditId === 'string' && status.data.auditId.length > 0) {
        if (!clearPendingEconomicIntent('mining-subscribe',userId,key)) return;
        pendingSubscription.current=null;
        setUnknownSubscriptionKey(null);
        setSelectedPlanId(null);
        setStage('IDLE');
        setMessage(status.data.message ?? 'Subscription was rejected before funds were reserved.');
        void queryClient.invalidateQueries({queryKey:miningQueryKeys.plans(plansEndpoint),exact:true});
        return;
      }
    } catch { /* The independent Activity receipt can still establish acceptance. */ }
    try {
      const response = await api.get<{ activities: Array<{
        type?: string; status?: string; idempotencyKey?: string; referenceId?: string; ledgerCorrelationId?: string;
        ledgerPostingId?: string; relatedLedgerPostings?: Array<{ id?: string; kind?: string; referenceId?: string; correlationId?: string }>;
      }> }>('/wallet/activity', { params: { limit: 1, type: 'MINING_SUBSCRIPTION', status: 'COMPLETED', correlationId: key } });
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== userId || pendingSubscription.current?.key !== key) return;
      const confirmed = Array.isArray(response.data?.activities) && response.data.activities.some((row) =>
        row?.type === 'MINING_SUBSCRIPTION' && row.status === 'COMPLETED' && row.idempotencyKey === key && row.ledgerCorrelationId === key
        && typeof row.referenceId === 'string' && row.referenceId.length > 0
        && Array.isArray(row.relatedLedgerPostings) && row.relatedLedgerPostings.some((posting) =>
          posting.id === row.ledgerPostingId && posting.kind === 'RESERVE'
          && posting.referenceId === row.referenceId && posting.correlationId === key));
      if (!confirmed) {
        setMessage('We couldn’t confirm your subscription. Check My subscriptions before subscribing again.');
        return;
      }
      if (!clearPendingEconomicIntent('mining-subscribe', userId, key)) {
        setMessage('Your subscription reserve is confirmed. Check its status before submitting another request.');
        return;
      }
      pendingSubscription.current = null;
      setUnknownSubscriptionKey(null);
      setStage('IDLE');
      setMessage('Your subscription is confirmed. See My subscriptions for its status and rewards.');
      await invalidateMiningAccountReads(queryClient, userId);
      if (operationGeneration !== getSessionGeneration()) return;
    } catch {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() === userId && pendingSubscription.current?.key === key)
        setMessage('Subscription activity could not be checked. The original submission remains unresolved.');
    }
  };

  const submit = async () => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    if (submissionLock.current || unknownSubscriptionKey || !reviewedCurrentTerms || !expectedTerms) return;
    if (!userId || sessionPrincipalId() !== userId || !selectedPlan || selectedPlan.isActive !== true || !subscribeEndpoint) return;
    if (!actionCanSubmit({ authenticated: true, valid: subscriptionAmountValid, backendAvailable: catalogState === 'LIVE' })) {
      setStage('ERROR');
      setMessage(`Enter an amount within the product limits: ${authoritativeValue(selectedPlan.minDepositDecimal ?? selectedPlan.minDeposit)} – ${authoritativeValue(selectedPlan.maxDepositDecimal ?? selectedPlan.maxDeposit)}.`);
      return;
    }
    const lock = {};
    submissionLock.current=lock;
    setStage('SUBMITTING');
    setMessage('');
    try {
      pendingSubscription.current = getIntentKey(pendingSubscription.current, JSON.stringify([userId, selectedPlan.id, amount.trim(), expectedTerms]), 'mining:subscribe');
      if (!persistPendingEconomicIntent('mining-subscribe', { principal: userId, intent: { key: pendingSubscription.current.key, fingerprint: 'redacted' }, context: { planId: String(selectedPlan.id), amount:amount.trim(), expectedTerms } })) {
        const stored = readPendingEconomicIntent('mining-subscribe', userId);
        pendingSubscription.current = stored?.intent ?? null;
        setUnknownSubscriptionKey(stored?.intent.key ?? 'unresolved');
        setStage('ERROR');
        setMessage('A previous subscription may still be processing. Recheck its status before submitting another.');
        return;
      }
      const response = await api.post<RecordValue>(subscribeEndpoint, {
        planId: selectedPlan.id,
        amount: amount.trim(),
        idempotencyKey: pendingSubscription.current.key,
        expectedTerms,
      });
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== userId) return;
      const submittedKey = pendingSubscription.current?.key;
      if (!submittedKey) return;
      setUnknownSubscriptionKey(submittedKey);
      setStage('ERROR');
      setMessage('Your subscription is being confirmed. Do not submit another request until its status is clear.');
      if (typeof response.data?.id !== 'string' || String(response.data.userId) !== userId) {
        setMessage('We couldn’t confirm your subscription status. Check My subscriptions before trying again.');
      }
      await recheckUnknownSubscription(submittedKey);
      if (operationGeneration !== getSessionGeneration()) return;
    } catch (error) {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== userId) return;
      const response = (error as { response?: { status?: number; data?: { code?: string; auditId?: string; message?: string } } } | null)?.response;
      if (response?.status === 409 && typeof response.data?.auditId === 'string' && response.data.auditId.length > 0 &&
          (response.data.code === 'MINING_PLAN_TERMS_CHANGED' || response.data.code === 'MINING_SUBSCRIPTION_REJECTED')) {
        const key = pendingSubscription.current?.key;
        if (key && userId && clearPendingEconomicIntent('mining-subscribe', userId, key)) {
          pendingSubscription.current = null;
          setUnknownSubscriptionKey(null);
          setSelectedPlanId(null);
          setStage('IDLE');
          setMessage(response.data.code === 'MINING_PLAN_TERMS_CHANGED'
            ? 'Plan terms changed before any funds were reserved. Review the latest plan terms and submit again.'
            : response.data.message ?? 'Subscription was rejected before any funds were reserved.');
          void queryClient.invalidateQueries({ queryKey: miningQueryKeys.plans(plansEndpoint), exact: true });
          return;
        }
      }
      if (pendingSubscription.current) {
        const key = pendingSubscription.current.key;
        setUnknownSubscriptionKey(key);
        setStage('ERROR');
        setMessage(response?.status
          ? 'We couldn’t confirm your subscription status. Check My subscriptions before trying again.'
          : 'We couldn’t confirm your subscription status. Check My subscriptions before trying again.');
        void recheckUnknownSubscription(key);
      }
    } finally {
      if (submissionLock.current === lock) submissionLock.current=null;
    }
  };

  const savedOriginal = userId && unknownSubscriptionKey ? readPendingEconomicIntent('mining-subscribe',userId) : null;
  const canRetryOriginal = Boolean(savedOriginal?.intent.key === unknownSubscriptionKey &&
    savedOriginal?.context.planId && savedOriginal.context.amount && savedOriginal.context.expectedTerms);
  const retryOriginalSubscription = async () => {
    const generation=sessionGeneration;
    if (generation !== getSessionGeneration() || submissionLock.current || !userId ||
        sessionPrincipalId() !== userId || !unknownSubscriptionKey || !subscribeEndpoint) return;
    const stored=readPendingEconomicIntent('mining-subscribe',userId);
    if (!stored || stored.intent.key !== unknownSubscriptionKey || pendingSubscription.current?.key !== unknownSubscriptionKey ||
        !stored.context.planId || !stored.context.amount || !stored.context.expectedTerms) return;
    const lock={};
    submissionLock.current=lock;
    setStage('SUBMITTING');
    try {
      // Explicit user action repeats only the saved immutable request.
      await api.post(subscribeEndpoint,{planId:stored.context.planId,amount:stored.context.amount,
        expectedTerms:stored.context.expectedTerms,idempotencyKey:stored.intent.key});
    } catch { /* status or Activity is the authoritative receipt; never replace the key */ }
    finally {
      if (generation === getSessionGeneration() && sessionPrincipalId() === userId && pendingSubscription.current?.key === stored.intent.key) {
        await recheckUnknownSubscription(stored.intent.key);
        if (generation === getSessionGeneration() && pendingSubscription.current?.key === stored.intent.key) setStage('ERROR');
      }
      if (submissionLock.current === lock) submissionLock.current=null;
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (submissionLock.current || unknownSubscriptionKey || stage === 'SUBMITTING' || stage === 'PENDING_CONFIRMATION') return;
    if (!reviewFingerprint || catalogState !== 'LIVE') {
      if (event.nativeEvent.isTrusted) hapticFeedback('warning');
      setMessage('Select a current product and enter an amount within its limits.');
      setStage('ERROR');
      return;
    }
    if (reviewedCurrentTerms) void submit();
    else {
      setReviewedFingerprint(reviewFingerprint);
      setStage('REVIEW');
      setMessage('');
    }
  };

  return <PageShell><PageHeader title="Mining" description="Review available plans and track your subscriptions." action={<SecondaryButton onClick={() => void invalidateMiningPageReads(queryClient, plansEndpoint, userId)}><RefreshCw size={16} className="mr-2 inline" />Refresh</SecondaryButton>} />{unknownSubscriptionKey && <div role="alert" className="mx-auto mb-4 max-w-7xl rounded-xl border border-amber-300/30 bg-amber-300/5 p-4 text-sm text-amber-100">Your previous subscription is still being confirmed. Check its status before starting another. <button type="button" onClick={() => void recheckUnknownSubscription(unknownSubscriptionKey)} disabled={stage === 'SUBMITTING'} className="ml-2 min-h-11 rounded-lg border border-amber-300/40 px-3 font-semibold disabled:opacity-50">Check subscription status</button>{canRetryOriginal && <button type="button" disabled={stage === 'SUBMITTING'} onClick={() => void retryOriginalSubscription()} className="ml-2 min-h-11 rounded-lg border border-amber-300/40 px-3 font-semibold disabled:opacity-50">Retry original subscription</button>}</div>}<section className="mx-auto mb-3 grid min-w-0 max-w-7xl grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2 sm:mb-4 sm:gap-3"><Metric label="Amount in active subscriptions" value={summaryAmounts('lockedPrincipal')} hint={summaryState === 'LIVE' ? principalHint : 'Summary unavailable'} /><Metric label="Subscriptions" value={summaryState === 'LIVE' ? authoritativeValue(summary?.totalSubscriptions) : '—'} hint={summaryState === 'LIVE' ? 'All subscriptions' : 'Summary unavailable'} /><Metric label="Rewards" value={summaryAmounts('postedRewards')} hint={summaryState === 'LIVE' ? rewardHint : 'Summary unavailable'} /><Metric label="Active products" value={catalogState === 'LIVE' ? authoritativeValue(plans.length) : '—'} hint="Available products" /></section><section className="mx-auto grid min-w-0 max-w-7xl gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(min(100%,18rem),0.6fr)] lg:gap-5"><div className="space-y-5"><Panel><PanelHeading title="Available plans" description="Review each plan’s term, yield and limits." />{catalogState === 'STALE' && <DataStatePanel state="ERROR" title="Mining catalog unavailable" message="Current plan terms could not be confirmed. Refresh to try again." />}{catalogState === 'LOADING' && <DataStatePanel state="LOADING" title="Loading plans" />}{catalogState === 'ERROR' && <DataStatePanel state="ERROR" title="Mining catalog unavailable" />}{(catalogState === 'LIVE') && plans.length === 0 && <DataStatePanel state="EMPTY" title="No plans are available right now." />}{(catalogState === 'LIVE') && plans.length > 0 && <div className="grid min-w-0 gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 17rem), 1fr))" }}>{plans.map((plan) => { const state = plan.isActive === true ? 'AVAILABLE' : 'UNAVAILABLE'; return <article key={String(plan.id)} className="rounded-xl border border-[#2B2037] bg-[#171022] p-3 sm:p-4"><div className="flex items-center justify-between gap-3"><h3 className="min-w-0 break-words font-semibold leading-5">{authoritativeValue(plan.name)}</h3><StatusBadge state={state} /></div><dl className="mt-3 space-y-2 text-sm leading-5 sm:mt-4 sm:space-y-2.5 sm:text-base sm:leading-6"><div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-x-3"><dt className="text-[#8C8299]">Asset</dt><dd className="min-w-0 break-words text-right">{authoritativeValue(plan.currency)}</dd></div><div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-x-3"><dt className="text-[#8C8299]">Term</dt><dd className="min-w-0 break-words [overflow-wrap:anywhere] text-right font-mono tabular-nums">{authoritativeValue(plan.lockupPeriod)} days</dd></div><div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-x-3"><dt className="text-[#8C8299]">Daily yield</dt><dd className="min-w-0 break-words [overflow-wrap:anywhere] text-right font-mono tabular-nums">{formatDecimalRatePercent(plan.dailyYieldDecimal ?? plan.dailyYield, '% / day')}</dd></div><div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-x-3"><dt className="text-[#8C8299]">Limits</dt><dd className="min-w-0 break-words [overflow-wrap:anywhere] text-right font-mono tabular-nums">{authoritativeValue(plan.minDepositDecimal ?? plan.minDeposit)} – {authoritativeValue(plan.maxDepositDecimal ?? plan.maxDeposit)}</dd></div></dl><div className="mt-4 flex justify-start"><PrimaryButton size="compact" className="min-h-11 w-full px-4 text-base sm:w-auto" onClick={() => { if (submissionLock.current || unknownSubscriptionKey) return; setSelectedPlanId(String(plan.id)); setStage('IDLE'); setAmount(''); setMessage(''); }} disabled={!userId || Boolean(unknownSubscriptionKey) || stage === 'SUBMITTING' || catalogState !== 'LIVE' || state !== 'AVAILABLE'}>Choose plan</PrimaryButton></div></article>; })}</div>}</Panel><Panel><PanelHeading title="Reward history" description="Recent rewards from your subscriptions." />{(rewardState === 'ERROR' || rewardState === 'STALE') ? <DataStatePanel state={rewardState} title="Reward history unavailable" message="Current reward records could not be confirmed. Refresh to try again." /> : rewardState === 'LOADING' ? <DataStatePanel state="LOADING" title="Loading reward history" /> : rewardState === 'UNAVAILABLE' ? <DataStatePanel state="UNAVAILABLE" title="Verify your wallet to load rewards" /> : rewards.length === 0 ? <DataStatePanel state="EMPTY" title="No rewards yet" /> : <div className="space-y-2">{rewards.slice(0, 8).map((reward) => <div key={String(reward.id)} className="flex min-w-0 flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-xl border border-[#2B2037] bg-[#171022] p-3 text-sm"><span className="min-w-0 break-words">{authoritativeValue(reward.rewardedAt)}</span><span className="min-w-0 break-words [overflow-wrap:anywhere] text-right font-mono tabular-nums text-[#98FCE4]">+{authoritativeValue(reward.amount)} {authoritativeValue(reward.currency)}</span></div>)}</div>}</Panel><Panel><PanelHeading title="My subscriptions" action={<History size={18} className="text-[#8C8299]" />} />{positionState === 'STALE' && <DataStatePanel state="ERROR" title="Subscription history unavailable" message="Current position details could not be confirmed. Refresh to try again." />}{positionState === 'LOADING' && <DataStatePanel state="LOADING" title="Loading positions" />}{positionState === 'ERROR' && <DataStatePanel state="ERROR" title="Position history unavailable" />}{(positionState === 'LIVE') && positions.length === 0 && <DataStatePanel state="EMPTY" title="No subscriptions yet" />}{(positionState === 'LIVE') && positions.length > 0 && <div className="space-y-3">{positions.map((position) => <MiningPosition key={String(position.id) + ":" + sessionGeneration} sessionGeneration={sessionGeneration} position={position} actionsEnabled={miningPositionActionsEnabled(positionState)} onChanged={() => void invalidateMiningAccountReads(queryClient, userId)} />)}</div>}</Panel></div><aside>{selectedPlan && catalogState === 'LIVE' ? <Panel><PanelHeading title={`Review ${authoritativeValue(selectedPlan.name)}`} description="Review your amount before confirming." /><form onSubmit={onSubmit} className="space-y-4"><Field label="Subscription amount"><input className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} disabled={Boolean(unknownSubscriptionKey) || stage === 'SUBMITTING'} inputMode="decimal" placeholder="Enter amount" aria-label="Subscription amount" /></Field><dl className="grid min-w-0 gap-3 rounded-xl border border-violet-300/15 p-3 text-sm">
        <MetricLike label="Requested principal" value={subscriptionAmountValid ? amount.trim() + ' ' + authoritativeValue(selectedPlan.currency) : '—'} />
        <MetricLike label="Daily yield" value={formatDecimalRatePercent(dailyRate, '% / day')} />
        <MetricLike label="Lockup term" value={Number.isSafeInteger(planDays) && planDays > 0 ? planDays + ' days' : '—'} />
        <MetricLike label="Estimated total maturity rewards" value={estimatedPlanRewards === null ? '—' : estimatedPlanRewards + ' ' + authoritativeValue(selectedPlan.currency)} />
      </dl><p className="text-xs leading-5 text-[#C3BBD0]">Estimate based on the current plan and requested principal. Actual rewards and terms are confirmed by the accepted subscription. Principal is locked until maturity.</p>{reviewedCurrentTerms && <p role="status" className="text-xs text-[#C3BBD0]">Review these terms, then confirm your subscription.</p>}{message && <div className={`rounded-xl border p-4 text-sm ${stage === 'ERROR' ? 'border-[#FF5C7C]/30 bg-[#561626]/50 text-[#FFD9E0]' : 'border-[#48C0CC]/30 bg-[#12373E]/40 text-[#C8FCFF]'}`} role={stage === 'ERROR' ? 'alert' : 'status'}>{message}</div>}{unknownSubscriptionKey && <div role="alert" className="rounded-lg border border-amber-300/30 p-3 text-xs text-amber-100">Your subscription is still being confirmed. <button type="button" onClick={() => void recheckUnknownSubscription(unknownSubscriptionKey)} className="ml-2 min-h-11 underline">Check subscription status</button></div>}<PrimaryButton type="submit" disabled={Boolean(unknownSubscriptionKey) || stage === 'SUBMITTING' || stage === 'PENDING_CONFIRMATION' || !userId || !subscriptionAmountValid}>{reviewedCurrentTerms ? 'Confirm subscription' : stage === 'SUBMITTING' ? 'Submitting…' : stage === 'PENDING_CONFIRMATION' ? 'Request sent' : 'Review subscription'}</PrimaryButton></form></Panel> : <DataStatePanel state="AVAILABLE" title="Select a product to review" message="Choose a product to see its terms." />}</aside></section></PageShell>;
}

function MiningPosition({ position, actionsEnabled, onChanged, sessionGeneration }: { position: RecordValue; actionsEnabled: boolean; onChanged: () => void; sessionGeneration: number }) {
  const subscriptionId = String(position.id);
  const kind = `mining-action:${subscriptionId}`;
  const active = position.status === 'ACTIVE';
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [releaseNotice, setReleaseNotice] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const maturityAt = Date.parse(String(position.endDate ?? ''));
  const isMatured = Number.isFinite(maturityAt) && maturityAt <= now;
  const remainingMinutes = Number.isFinite(maturityAt) ? Math.max(0, Math.ceil((maturityAt - now) / 60_000)) : null;
  const maturityCopy = !active || remainingMinutes === null ? null : isMatured ? 'Maturity reached; redemption not yet confirmed.'
    : remainingMinutes >= 1440 ? Math.floor(remainingMinutes / 1440) + 'd ' + Math.floor(remainingMinutes % 1440 / 60) + 'h remaining'
    : remainingMinutes >= 60 ? Math.floor(remainingMinutes / 60) + 'h ' + remainingMinutes % 60 + 'm remaining'
    : remainingMinutes + 'm remaining';
  const hasLockedTerms = typeof position.planSnapshot === 'string' && position.planSnapshot.length > 0;
  const acceptedDays = Number(position.planLockupPeriod);
  const estimatedMaturityReward = hasLockedTerms && Number.isSafeInteger(acceptedDays) && acceptedDays > 0
    ? estimateDecimalProduct(position.amountDecimal ?? position.amount, position.planDailyYieldDecimal, acceptedDays) : null;
  const currency = typeof position.planCurrency === 'string' ? position.planCurrency : '';
  const [unknown, setUnknown] = useState<{ key: string; operation: 'redeem' | null } | null>(null);
  const [continueOriginalKey, setContinueOriginalKey] = useState<string | null>(null);
  const original = useRef<PendingIntentKey | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const restore = () => {
      const principal = sessionPrincipalId();
      const saved = principal ? readPendingEconomicIntent(kind, principal) : null;
      original.current = saved?.intent ?? null;
      setContinueOriginalKey(null);
      if (saved?.context.subscriptionId === subscriptionId && saved.context.operation === 'cancel') {
        const cleared = clearPendingEconomicIntent(kind, principal!, saved.intent.key);
        original.current = cleared ? null : saved.intent;
        setUnknown(cleared ? null : { key: saved.intent.key, operation: null });
        if (cleared) setError('Mining cancellation is unavailable. Your principal remains locked until maturity.');
        return;
      }
      const operation = saved?.context.subscriptionId === subscriptionId && saved.context.operation === 'redeem' ? 'redeem' : null;
      setUnknown(saved ? { key: saved.intent.key, operation } : null);
    };
    restore();
    window.addEventListener('nexi:wallet-session', restore);
    return () => window.removeEventListener('nexi:wallet-session', restore);
  }, [kind, subscriptionId]);

  const recheck = async (key: string, operation: 'redeem' | null) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    const principal = sessionPrincipalId();
    if (!principal || !operation || original.current?.key !== key) {
      setError('Verify the original wallet session and mining action before checking it.');
      return;
    }
    setContinueOriginalKey(null);
    const stillCurrent = () => operationGeneration === getSessionGeneration()
      && sessionPrincipalId() === principal && original.current?.key === key;
    const hasReleaseReceipt = async (releaseKey: string) => {
      const correlationId = `mining-release:${subscriptionId}:${releaseKey}`;
      const result = await api.get<{ activities: Array<{
        type?: string; status?: string; idempotencyKey?: string; referenceId?: string; ledgerCorrelationId?: string;
        ledgerPostingId?: string; details?: unknown;
        relatedLedgerPostings?: Array<{ id?: string; kind?: string; referenceId?: string; correlationId?: string }>;
      }> }>('/wallet/activity', {
        params: { limit: 1, type: 'MINING_REDEMPTION', status: 'COMPLETED', correlationId, referenceId: subscriptionId },
      });
      return Array.isArray(result.data?.activities) && result.data.activities.some((item) => {
        let details: unknown = item.details;
        try { if (typeof details === 'string') details = JSON.parse(details); } catch { return false; }
        return item.type === 'MINING_REDEMPTION' && item.status === 'COMPLETED'
          && item.referenceId === subscriptionId && item.ledgerCorrelationId === correlationId
          && item.idempotencyKey === correlationId && !!item.ledgerPostingId
          && !!details && typeof details === 'object' && (details as { status?: unknown }).status === 'COMPLETED'
          && Array.isArray(item.relatedLedgerPostings) && item.relatedLedgerPostings.some((posting) =>
            posting.id === item.ledgerPostingId && posting.kind === 'RELEASE'
            && posting.referenceId === subscriptionId && posting.correlationId === releaseKey);
      });
    };
    try {
      const originalConfirmed = await hasReleaseReceipt(key);
      if (!stillCurrent()) return;
      // Automatic maturity can win the race with a manual redemption.
      // It is a distinct receipt and must never be attributed to the manual request.
      const maturedAutomatically = !originalConfirmed && await hasReleaseReceipt(`mature:${subscriptionId}`);
      if (!stillCurrent()) return;
      if (!originalConfirmed && !maturedAutomatically) {
        const response = await api.get<RecordValue[]>('/mining/my/' + encodeURIComponent(principal));
        if (!stillCurrent()) return;
        const owned = Array.isArray(response.data) ? response.data.find(row => String(row.id) === subscriptionId && String(row.userId) === principal) : undefined;
        let marked = owned?.planAccrualPolicy === 'completed-term-days-v1';
        if (!marked && typeof owned?.planSnapshot === 'string') {
          try { marked = JSON.parse(owned.planSnapshot)?.accrualPolicy === 'completed-term-days-v1'; } catch { /* No reliable prospective policy. */ }
        }
        if (marked && owned && String(owned.status) === 'ACTIVE' && Number.isFinite(Date.parse(String(owned.endDate))) && Date.parse(String(owned.endDate)) <= Date.now()) {
          setContinueOriginalKey(key);
          setError('This subscription is still active at maturity. Continue the original redemption to recover earned rewards.');
        } else setError('We couldn’t confirm this action. Check Mining History before trying again.');
        return;
      }
      if (!clearPendingEconomicIntent(kind, principal, key)) {
        setError('Your Mining release is confirmed. Check its status before making another request.');
        return;
      }
      original.current = null;
      setUnknown(null);
      setError('');
      setReleaseNotice(maturedAutomatically ? 'This subscription matured automatically and its locked amount was released.' : 'Your Mining redemption is confirmed.');
      onChanged();
    } catch {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() === principal && original.current?.key === key)
        setError('We couldn’t confirm your Mining action. Check Mining History before trying again.');
    }
  };

  const act = async (continuationKey?: string) => {
    const operationGeneration = sessionGeneration;
    if (operationGeneration !== getSessionGeneration()) return;
    const principal = sessionPrincipalId();
    if (!principal || busy || (unknown && (!continuationKey || continuationKey !== continueOriginalKey || continuationKey !== unknown.key))) return;
    const operation = 'redeem' as const;
    const savedContinuation = continuationKey ? readPendingEconomicIntent(kind, principal) : null;
    if (continuationKey && (!savedContinuation || savedContinuation.intent.key !== continuationKey ||
        savedContinuation.context.subscriptionId !== subscriptionId || savedContinuation.context.operation !== operation)) return;
    const intent = savedContinuation?.intent ?? getIntentKey(null, JSON.stringify([principal, subscriptionId, operation]), 'mining:action');
    setContinueOriginalKey(null);
    if (!continuationKey && !persistPendingEconomicIntent(kind, { principal, intent, context: { subscriptionId, operation } })) {
      const saved = readPendingEconomicIntent(kind, principal);
      original.current = saved?.intent ?? null;
      setUnknown(saved ? { key: saved.intent.key,
        operation: saved.context.operation === 'redeem' ? 'redeem' : null
      } : { key: 'unresolved', operation: null });
      setError('A previous action may still be processing. Recheck its status before trying again.');
      return;
    }
    original.current = intent;
    setUnknown({ key: intent.key, operation });
    setBusy('redeem');
    setError('');
    try {
      const response = await api.post<RecordValue>('/mining/redeem', { subscriptionId, idempotencyKey: intent.key });
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== principal) return;
      if (String(response.data?.status) !== 'COMPLETED')
        setError('Your Mining action has a different status than expected. Check Mining History.');
      await recheck(intent.key, operation);
      if (operationGeneration !== getSessionGeneration()) return;
    } catch {
      if (operationGeneration !== getSessionGeneration()) return;
      if (sessionPrincipalId() !== principal) return;
      // A failed response is not proof that the release did not commit.
      await recheck(intent.key, operation);
    } finally {
      if (operationGeneration === getSessionGeneration()) {
      setBusy(null);

      }
}
  };

  return <div className="min-w-0 rounded-xl border border-[#2B2037] bg-[#171022] p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="min-w-0 break-words font-semibold">{authoritativeValue(position.planName ?? (position.plan && typeof position.plan === 'object' ? (position.plan as RecordValue).name : undefined))}</span>
      <StatusBadge state={normalizeProductState(position.status, EARN_STATES)} />
    </div>
    <div className="mt-3 space-y-2">
      <div><p className="text-xs text-[#C3BBD0]">Committed principal</p><p className="nexi-financial-value break-words text-lg font-semibold tabular-nums">{authoritativeValue(position.amountDecimal ?? position.amount)} {currency}</p></div>
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2 text-sm">
        {estimatedMaturityReward !== null && active && <MetricLike label="Estimated total maturity rewards" value={estimatedMaturityReward + (currency ? " " + currency : "")} />}
        <MetricLike label="Recorded rewards" value={authoritativeValue(position.totalRewardsDecimal ?? position.totalRewards) + (currency ? ' ' + currency : '')} />
        <MetricLike label={hasLockedTerms ? 'Accepted daily yield' : 'Current plan daily yield'} value={formatDecimalRatePercent(position.planDailyYieldDecimal, '% / day')} />
        <div className="min-w-0"><p className="text-xs text-[#C3BBD0]">Maturity date</p><p className="mt-1 break-words text-sm text-[#F8F6FF]"><LocalDateTime value={typeof position.endDate === "string" ? position.endDate : null} dateStyle="medium" timeStyle="short" /></p></div>
      </div>
      {active && estimatedMaturityReward !== null && <p className="text-xs leading-5 text-[#C3BBD0]">Estimated from the accepted daily rate and term; recorded rewards remain authoritative.</p>}
      {maturityCopy && <p className="text-xs leading-5 text-[#C3BBD0]">{maturityCopy}</p>}
      {active && !isMatured && <p className="text-xs text-[#C3BBD0]">Principal remains locked until maturity.</p>}
    </div>
    {error && <p role="alert" className="mt-3 break-words text-sm text-[#FFB8C5]">{error}</p>}
    {releaseNotice && <p role="status" className="mt-3 break-words text-sm text-[#98FCE4]">{releaseNotice}</p>}
    {unknown && <div role="alert" className="mt-3 rounded-lg border border-amber-300/30 p-3 text-sm text-amber-100">
      A previous Mining action may still be processing. Check its status before trying again.
      <button type="button" onClick={() => void recheck(unknown.key, unknown.operation)}
        className="mt-2 block min-h-11 rounded-lg border border-amber-300/40 px-3 font-semibold">Check action status</button>
      {continueOriginalKey === unknown.key && <button type="button" disabled={!actionsEnabled || busy !== null}
        onClick={() => void act(unknown.key)} className="mt-2 block min-h-11 rounded-lg border border-amber-300/40 px-3 font-semibold">Continue original redemption</button>}
    </div>}
    {active && <div className="mt-3 flex flex-wrap gap-2">
      <SecondaryButton onClick={() => void act()} disabled={!actionsEnabled || !isMatured || busy !== null || Boolean(unknown)}>{busy === 'redeem' ? 'Redeeming…' : isMatured ? 'Redeem at maturity' : 'Locked until maturity'}</SecondaryButton>
    </div>}
  </div>;
}

function MetricLike({ label, value }: { label: string; value: string }) { return <div><p className="text-xs text-[#8C8299]">{label}</p><p className="mt-1 break-words font-mono text-[#F8F6FF]">{value}</p></div>; }
