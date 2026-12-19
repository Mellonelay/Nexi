import { sessionPrincipalId } from './wallet-auth';
import { getSessionGeneration } from './auth-session';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import api, { preparePublicWalletRead } from './api';
import type { WalletControllerGetOverviewResponse } from '../../../shared/contracts/generated';

export const walletQueryKeys = {
  all: ['wallet'] as const,
  overview: (userId: string | null | undefined) => ['wallet', 'overview', userId, getSessionGeneration()] as const,
  activity: (userId: string | null | undefined) => ['wallet', 'activity', userId, getSessionGeneration()] as const,
};

export function walletOverviewQueryOptions(userId: string | null | undefined, enabled = Boolean(userId)) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: walletQueryKeys.overview(userId),
    queryFn: async ({ signal }) => {
      await preparePublicWalletRead(userId, generation, signal);
      if (generation !== getSessionGeneration() || sessionPrincipalId() !== userId) throw new Error('Session changed before private read');
      return (await api.get<WalletControllerGetOverviewResponse>('/wallet/overview', { signal })).data;
    },
    enabled: enabled && Boolean(userId),
    staleTime: 15_000,
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
    retry: false,
  });
}

export async function invalidateWalletAuthority(queryClient: QueryClient, userId: string | null | undefined) {
  if (!userId) return;
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: walletQueryKeys.overview(userId), exact: true }),
    queryClient.invalidateQueries({ queryKey: walletQueryKeys.activity(userId) }),
  ]);
}
