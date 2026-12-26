import { getSessionGeneration } from './auth-session';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import api from './api';
import { sessionPrincipalId } from './wallet-auth';
import type { LoansControllerGetPlansResponse, LoansControllerGetMyLoansResponse } from '../../../shared/contracts/generated';

export type LoanPlanRead = {
  id?: unknown;
  name?: unknown;
  currency?: unknown;
  durationDays?: unknown;
  interestRate?: unknown;
  minAmount?: unknown;
  maxAmount?: unknown;
};

export type LoanRecordRead = {
  id?: unknown;
  userId?: unknown;
  amount?: unknown;
  amountDecimal?: unknown;
  currency?: unknown;
  durationDays?: unknown;
  term?: unknown;
  interestRate?: unknown;
  totalRepayment?: unknown;
  totalRepaymentDecimal?: unknown;
  totalRepaidDecimal?: unknown;
  status?: unknown;
  createdAt?: unknown;
  approvedAt?: unknown;
  dueDate?: unknown;
  repaymentStatus?: unknown;
  nextRepaymentAt?: unknown;
  collateral?: unknown;
  repayments?: Array<{ amountDecimal?: unknown; amount?: unknown; paidAt?: unknown }>;
};

export const loanQueryKeys = {
  all: ['loans'] as const,
  plans: () => ['loans', 'plans'] as const,
  account: (principalId: string) => ['loans', 'account', principalId] as const,
  records: (principalId: string | null | undefined) => ['loans', 'account', principalId ?? '', 'records', getSessionGeneration()] as const,
};

export function loanPlansQueryOptions() {
  return queryOptions({
    queryKey: loanQueryKeys.plans(),
    queryFn: async ({ signal }) => {
      const response = await api.get<LoansControllerGetPlansResponse>('/loans/plans', { signal });
      if (!Array.isArray(response.data)) throw new Error('Loan plan catalog returned an invalid shape.');
      return response.data as LoanPlanRead[];
    },
    staleTime: 30_000,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function loanRecordsQueryOptions(principalId: string | null, enabled: boolean) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: loanQueryKeys.records(principalId),
    queryFn: async ({ signal }) => {
      if (generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error("Session changed before private read");
      if (!principalId || sessionPrincipalId() !== principalId) throw new Error('An authenticated loan account is required.');
      const response = await api.get<LoansControllerGetMyLoansResponse>(`/loans/my/${encodeURIComponent(principalId)}`, { signal });
      if (!Array.isArray(response.data)) throw new Error('Loan history returned an invalid shape.');
      return response.data as LoanRecordRead[];
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 30_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function loanReadState(data: unknown, pending: boolean, failed: boolean, fetching = false, stale = false): 'LOADING' | 'LIVE' | 'STALE' | 'ERROR' {
  if (data !== undefined) return failed || fetching || stale ? 'STALE' : 'LIVE';
  return pending ? 'LOADING' : 'ERROR';
}

export async function invalidateLoanHistory(queryClient: QueryClient, principalId: string | null | undefined) {
  if (!principalId) return;
  await queryClient.invalidateQueries({ queryKey: loanQueryKeys.records(principalId), exact: true });
}
