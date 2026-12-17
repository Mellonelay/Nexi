import { queryOptions } from '@tanstack/react-query';
import api from './api';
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
      const response = await api.get<unknown>(endpoint, { params: { locale }, signal });
      return Array.isArray(response.data) ? response.data as Array<Record<string, unknown>> : [];
    },
    staleTime: 60_000,
    retry: false,
  });
}

export function supportContactsQueryOptions() {
  return queryOptions({
    queryKey: publicReferenceQueryKeys.supportContacts,
    queryFn: async ({ signal }) => (await api.get<unknown>('/public/config/support', { signal })).data,
    staleTime: 300_000,
    retry: false,
  });
}

export function assetTradingCapabilitiesQueryOptions(symbol: string) {
  return queryOptions({
    queryKey: publicReferenceQueryKeys.assetTradingCapabilities(symbol),
    queryFn: async ({ signal }) => {
      const response = await api.get<{ spotAvailable?: unknown; marginAvailable?: unknown }>(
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
      const response = await api.get<{ details?: unknown }>(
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
