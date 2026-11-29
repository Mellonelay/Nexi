import { queryOptions } from '@tanstack/react-query';
import api from './api';
import { sessionPrincipalId } from './wallet-auth';

export type DepositDestinationRead = {
  asset?: unknown;
  network?: unknown;
  networkName?: unknown;
  depositAddressId?: unknown;
  address?: unknown;
};

export type ConversionPairRead = { from: string; to: string };

export const walletReferenceQueryKeys = {
  all: ['wallet', 'reference'] as const,
  depositDestinations: (principalId: string | null | undefined) => ['wallet', 'reference', 'deposit-destinations', principalId ?? ''] as const,
  conversionPairs: (principalId: string | null | undefined, refreshKey: number) => ['wallet', 'reference', 'conversion-pairs', principalId ?? '', refreshKey] as const,
};

export function walletDepositDestinationsQueryOptions(principalId: string | null, enabled: boolean) {
  return queryOptions({
    queryKey: walletReferenceQueryKeys.depositDestinations(principalId),
    queryFn: async ({ signal }) => {
      if (!principalId || sessionPrincipalId() !== principalId) throw new Error('An authenticated wallet session is required.');
      const response = await api.get<unknown>('/financial/deposit-destinations', { signal });
      return Array.isArray(response.data) ? response.data as DepositDestinationRead[] : [];
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 0,
    retry: false,
  });
}

export function walletConversionPairsQueryOptions(principalId: string | null, refreshKey: number, enabled: boolean) {
  return queryOptions({
    queryKey: walletReferenceQueryKeys.conversionPairs(principalId, refreshKey),
    queryFn: async ({ signal }) => {
      if (!principalId || sessionPrincipalId() !== principalId) throw new Error('An authenticated wallet session is required.');
      const response = await api.get<unknown>('/financial/conversion/pairs', { signal, timeout: 15_000 });
      const payload = response.data as { pairs?: unknown } | null;
      if (!Array.isArray(payload?.pairs)) return [];
      return payload.pairs.flatMap((value): ConversionPairRead[] => {
        if (!value || typeof value !== 'object') return [];
        const row = value as { from?: unknown; to?: unknown };
        const from = typeof row.from === 'string' ? row.from.trim().toUpperCase() : '';
        const to = typeof row.to === 'string' ? row.to.trim().toUpperCase() : '';
        return from && to && from !== to ? [{ from, to }] : [];
      });
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 0,
    retry: false,
  });
}
