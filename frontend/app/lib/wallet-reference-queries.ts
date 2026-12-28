import { queryOptions } from '@tanstack/react-query';
import api from './api';
import { sessionPrincipalId } from './wallet-auth';
import { getSessionGeneration } from './auth-session';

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
  depositDestinations: (principalId: string | null | undefined) => ['wallet', 'reference', 'deposit-destinations', principalId ?? '', getSessionGeneration()] as const,
  conversionPairs: (principalId: string | null | undefined, refreshKey: number) => ['wallet', 'reference', 'conversion-pairs', principalId ?? '', getSessionGeneration(), refreshKey] as const,
};

export function parseDepositDestinations(value: unknown): DepositDestinationRead[] {
  if (!Array.isArray(value) || value.some(row => {
    if (!row || typeof row !== 'object') return true;
    const record = row as Record<string, unknown>;
    return !['asset', 'network', 'depositAddressId'].every(key => typeof record[key] === 'string' && (record[key] as string).trim()) ||
      typeof record.address !== 'string' ||
      typeof record.minDeposit !== 'string' || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(record.minDeposit) ||
      !['assetName', 'assetLogo', 'networkName', 'label', 'notice', 'instructions'].every(key => record[key] == null || typeof record[key] === 'string') ||
      !['confirmationCount', 'decimals'].every(key => record[key] == null || Number.isSafeInteger(record[key]));
  })) {
    throw new Error('Invalid deposit destinations response');
  }
  return value as DepositDestinationRead[];
}

export function walletDepositDestinationsQueryOptions(principalId: string | null, enabled: boolean) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: walletReferenceQueryKeys.depositDestinations(principalId),
    queryFn: async ({ signal }) => {
      if (!principalId || sessionPrincipalId() !== principalId || generation !== getSessionGeneration() || signal.aborted) throw new Error('An authenticated wallet session is required.');
      const response = await api.get<unknown>('/financial/deposit-destinations', { signal });
      if (signal.aborted || generation !== getSessionGeneration() || principalId !== sessionPrincipalId()) throw new Error('Wallet session changed');
      return parseDepositDestinations(response.data);
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 0,
    retry: false,
  });
}

export function walletConversionPairsQueryOptions(principalId: string | null, refreshKey: number, enabled: boolean) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: walletReferenceQueryKeys.conversionPairs(principalId, refreshKey),
    queryFn: async ({ signal }) => {
      if (!principalId || sessionPrincipalId() !== principalId || generation !== getSessionGeneration() || signal.aborted) throw new Error('An authenticated wallet session is required.');
      const response = await api.get<unknown>('/financial/conversion/pairs', { signal, timeout: 15_000 });
      if (signal.aborted || generation !== getSessionGeneration() || principalId !== sessionPrincipalId()) throw new Error('Wallet session changed');
      const payload = response.data as { pairs?: unknown } | null;
      if (!Array.isArray(payload?.pairs)) throw new Error('Invalid conversion pairs response');
      return payload.pairs.map((value): ConversionPairRead => {
        if (!value || typeof value !== 'object') throw new Error('Invalid conversion pair');
        const row = value as { from?: unknown; to?: unknown; source?: unknown };
        const from = typeof row.from === 'string' ? row.from.trim().toUpperCase() : '';
        const to = typeof row.to === 'string' ? row.to.trim().toUpperCase() : '';
        if (!from || !to || from === to || (row.source !== 'CONFIGURED' && row.source !== 'MARKET')) throw new Error('Invalid conversion pair');
        return { from, to };
      });
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 0,
    retry: false,
  });
}
