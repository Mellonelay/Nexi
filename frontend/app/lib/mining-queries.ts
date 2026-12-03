import { sessionPrincipalId } from './wallet-auth';
import { getSessionGeneration } from './auth-session';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import api from './api';
import type { MiningControllerGetPlansResponse, MiningControllerGetSummaryResponse, MiningControllerGetRewardsResponse } from '../../../shared/contracts/generated';

export function miningReadState(data: unknown, pending: boolean, failed: boolean): 'LOADING' | 'LIVE' | 'STALE' | 'ERROR' {
  if (data !== undefined) return failed ? 'STALE' : 'LIVE';
  return pending ? 'LOADING' : 'ERROR';
}

export function miningPositionActionsEnabled(state: string): boolean {
  return state === 'LIVE';
}

export const miningQueryKeys = {
  all: ['mining'] as const,
  plans: (endpoint: string) => ['mining', 'plans', endpoint] as const,
  account: (principalId: string) => ['mining', 'account', principalId] as const,
  positions: (principalId: string, endpoint: string) => ['mining', 'account', principalId, 'positions', endpoint, getSessionGeneration()] as const,
  summary: (principalId: string) => ['mining', 'account', principalId, 'summary', getSessionGeneration()] as const,
  rewards: (principalId: string) => ['mining', 'account', principalId, 'rewards', getSessionGeneration()] as const,
};

function normalizePlan(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Mining plan catalog contains an invalid record.');
  }
  const plan = value as Record<string, unknown>;
  return {
    ...plan,
    isActive: plan.isActive === true || plan.isActive === 1,
    minDeposit: plan.minDepositDecimal ?? plan.minDeposit,
    maxDeposit: plan.maxDepositDecimal ?? plan.maxDeposit,
  };
}

export function miningPlansQueryOptions(endpoint: string) {
  return queryOptions({
    queryKey: miningQueryKeys.plans(endpoint),
    queryFn: async ({ signal }) => {
      const response = await api.get<MiningControllerGetPlansResponse>(endpoint, { signal });
      if (!Array.isArray(response.data)) throw new Error('Mining plan catalog returned an invalid shape.');
      return response.data.map(normalizePlan);
    },
    enabled: Boolean(endpoint),
    staleTime: 60_000,
    retry: false,
  });
}

export function miningPositionsQueryOptions(
  principalId: string | null,
  endpoint: string | null,
  enabled: boolean,
) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: miningQueryKeys.positions(principalId ?? '', endpoint ?? ''),
    queryFn: async ({ signal }) => {
      if (generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error("Session changed before private read");
      if (!principalId || !endpoint) throw new Error('An authenticated Mining account is required.');
      const response = await api.get<unknown>(endpoint, { signal });
      if (!Array.isArray(response.data)) throw new Error('Mining subscription history returned an invalid shape.');
      return response.data as Array<Record<string, unknown>>;
    },
    enabled: enabled && Boolean(principalId && endpoint),
    staleTime: 5_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function miningSummaryQueryOptions(principalId: string | null, enabled: boolean) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: miningQueryKeys.summary(principalId ?? ''),
    queryFn: async ({ signal }) => {
      if (generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error("Session changed before private read");
      if (!principalId) throw new Error('An authenticated Mining account is required.');
      const response = await api.get<MiningControllerGetSummaryResponse>('/mining/summary', { signal });
      if (!response.data || typeof response.data !== 'object' || Array.isArray(response.data)) {
        throw new Error('Mining summary returned an invalid shape.');
      }
      return response.data as Record<string, unknown>;
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 5_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export function miningRewardsQueryOptions(principalId: string | null, enabled: boolean) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: miningQueryKeys.rewards(principalId ?? ''),
    queryFn: async ({ signal }) => {
      if (generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error("Session changed before private read");
      if (!principalId) throw new Error('An authenticated Mining account is required.');
      const response = await api.get<MiningControllerGetRewardsResponse>(`/mining/rewards/${encodeURIComponent(principalId)}`, { signal });
      if (!Array.isArray(response.data)) throw new Error('Mining reward history returned an invalid shape.');
      return response.data as Array<Record<string, unknown>>;
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 5_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export async function invalidateMiningAccountReads(queryClient: QueryClient, principalId: string | null) {
  if (!principalId) return;
  await queryClient.invalidateQueries({ queryKey: miningQueryKeys.account(principalId) });
}

export async function invalidateMiningPageReads(
  queryClient: QueryClient,
  plansEndpoint: string,
  principalId: string | null,
) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: miningQueryKeys.plans(plansEndpoint), exact: true }),
    invalidateMiningAccountReads(queryClient, principalId),
  ]);
}
