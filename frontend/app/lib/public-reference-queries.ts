import { queryOptions } from '@tanstack/react-query';
import { publicContentApi } from './api';
import { normalizePair } from '../state/active-instrument';

export type AssetDetails = {
  symbol: string;
  category: string;
  status: 'FRESH' | 'PARTIAL' | 'STALE';
  refreshedAt: string;
  expiresAt: string;
  sourceProvider?: string;
  provenance: Array<{ provider: string; url: string; checkedAt?: string; verifiedAt?: string }>;
  [key: string]: unknown;
};

export const publicReferenceQueryKeys = {
  announcements: (endpoint: string, locale: string) => ['public', 'reference', 'announcements', endpoint, locale] as const,
  supportContacts: ['public', 'reference', 'support-contacts'] as const,
  assetDetails: (symbol: string) => ['public', 'reference', 'asset-details', normalizePair(symbol)] as const,
  assetTradingCapabilities: (symbol: string) => ['public', 'market', 'asset-trading-capabilities', normalizePair(symbol)] as const,
};

export function announcementsQueryOptions(endpoint: string, locale: string) {
  return queryOptions({
    queryKey: publicReferenceQueryKeys.announcements(endpoint, locale),
    queryFn: async ({ signal }) => {
      const response = await publicContentApi.get<unknown>(endpoint, { params: { locale }, signal });
      return Array.isArray(response.data) ? response.data as Array<Record<string, unknown>> : [];
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function supportContactsQueryOptions() {
  return queryOptions({
    queryKey: publicReferenceQueryKeys.supportContacts,
    queryFn: async ({ signal }) => (await publicContentApi.get<unknown>('/public/config/support', { signal })).data,
    staleTime: 300_000,
    retry: false,
  });
}

export function assetTradingCapabilitiesQueryOptions(symbol: string) {
  return queryOptions({
    queryKey: publicReferenceQueryKeys.assetTradingCapabilities(symbol),
    queryFn: async ({ signal }) => {
      const response = await publicContentApi.get<{ spotAvailable?: unknown; marginAvailable?: unknown }>(
        `/market/assets/${encodeURIComponent(symbol)}`,
        { signal },
      );
      return {
        spotAvailable: response.data?.spotAvailable === true,
        marginAvailable: response.data?.marginAvailable === true,
      };
    },
    staleTime: 30_000,
    retry: false,
  });
}

export function assetDetailsQueryOptions(symbol: string) {
  return queryOptions({
    queryKey: publicReferenceQueryKeys.assetDetails(symbol),
    queryFn: async ({ signal }): Promise<AssetDetails | null> => {
      const response = await publicContentApi.get<{ details?: unknown }>(
        `/market/assets/${encodeURIComponent(symbol)}`,
        { signal },
      );
      const details = response.data?.details;
      if (!details || typeof details !== 'object') return null;
      const profile = details as AssetDetails;
      return normalizePair(profile.symbol) === normalizePair(symbol) ? profile : null;
    },
    staleTime: 60_000,
    retry: false,
  });
}

export type SpotExecutionPair = { symbol: string; baseAsset: string; quoteAsset: string; spotAvailable: boolean };

export function spotExecutionPairsQueryOptions(enabled: boolean) {
  return queryOptions({
    queryKey: ['public', 'market', 'spot-execution-pairs'] as const,
    enabled,
    staleTime: 30_000,
    refetchInterval: 15_000,
    retry: false,
    queryFn: async ({ signal }): Promise<SpotExecutionPair[]> => {
      const { data } = await publicContentApi.get<unknown>('/market/assets', { signal });
      if (!Array.isArray(data)) throw new Error('Spot trading pairs unavailable');
      const keys = new Set<string>();
      const token = (value: unknown) => typeof value === 'string' && /^[A-Z0-9._-]{1,32}$/i.test(value.trim()) ? value.trim().toUpperCase() : null;
      return data.map((value) => {
        if (!value || typeof value !== 'object') throw new Error('Invalid Spot pair');
        const row = value as Record<string, unknown>;
        const rawSymbol = token(row.symbol), baseAsset = token(row.baseAsset), quoteAsset = token(row.quoteAsset);
        const symbol = rawSymbol ? normalizePair(rawSymbol) : null;
        if (!symbol || !baseAsset || !quoteAsset || typeof row.spotAvailable !== 'boolean' || keys.has(symbol)) throw new Error('Invalid Spot pair details');
        keys.add(symbol);
        return { symbol, baseAsset, quoteAsset, spotAvailable: row.spotAvailable };
      });
    },
  });
}
