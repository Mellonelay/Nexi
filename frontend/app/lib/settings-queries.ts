import { getSessionGeneration } from './auth-session';
import { infiniteQueryOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import api from './api';
import { sessionPrincipalId } from './wallet-auth';

export type Preferences = { locale: string; timezone: string; theme: string; notificationSettings: Record<string, boolean> | null; tradingSettings: Record<string, unknown> | null };
export type SettingsSession = { id: string; createdAt: string; lastUsedAt: string; absoluteExpiresAt: string; idleExpiresAt: string; revokedAt?: string | null; revokeReason?: string | null };
export type SettingsSecurity = { passwordSet: boolean; mfa: { enabled: boolean; hasSecret: boolean; hasBackupCodes: boolean } };
export type ReferralAttributionHistoryItem = { referredUserCode: number; status: string; attributedAt: string | null };
export type ReferralRewardHistoryItem = { id: string; referredUserCode: number; amount: string; asset: string; status: string; rewardedAt: string };
export type ReferralHistoryPage<T> = { items: T[]; limit: number; offset: number; hasMore: boolean };
export type ReferralHistoryResponse = {
  referrals: ReferralHistoryPage<ReferralAttributionHistoryItem>;
  rewards: ReferralHistoryPage<ReferralRewardHistoryItem>;
};

export type SettingsRead = {
  profile: import('./wallet-auth').WalletProfile;
  preferences: Preferences;
  kyc: Record<string, unknown> | null;
  sessions: SettingsSession[];
  security: SettingsSecurity;
};

const REFERRAL_HISTORY_PAGE_SIZE = 25;

export const settingsQueryKeys = {
  all: ['settings'] as const,
  principal: (principalId: string | null | undefined) => ['settings', 'private', principalId ?? ''] as const,
  account: (principalId: string | null | undefined) => [...settingsQueryKeys.principal(principalId), 'account', getSessionGeneration()] as const,
  preferences: (principalId: string | null | undefined) => [...settingsQueryKeys.principal(principalId), 'preferences', getSessionGeneration()] as const,
  referralHistory: (principalId: string | null | undefined) => [...settingsQueryKeys.principal(principalId), 'referral-history', getSessionGeneration()] as const,
};

export function validPreferenceTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > 64) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }); return true; } catch { return false; }
}

export function preferencesQueryOptions(principalId: string | null) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: settingsQueryKeys.preferences(principalId),
    queryFn: async ({ signal }) => {
      if (!principalId || generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error('Wallet session changed before preferences read');
      const { data } = await api.get<Preferences>('/auth/preferences', { signal });
      if (signal.aborted || generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error('Wallet session changed during preferences read');
      return data;
    },
    enabled: Boolean(principalId),
    staleTime: 15_000,
    retry: false,
  });
}

export function settingsAccountQueryOptions(principalId: string | null, enabled: boolean, queryClient: QueryClient) {
  const generation = getSessionGeneration();
  return queryOptions({
    queryKey: settingsQueryKeys.account(principalId),
    queryFn: async ({ signal }): Promise<SettingsRead> => {
      if (generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error("Session changed before private read");
      if (!principalId || sessionPrincipalId() !== principalId) throw new Error('An authenticated account session is required.');
      const [profile, preferences, kyc, sessions, security] = await Promise.all([
        api.get<SettingsRead['profile']>('/auth/me', { signal }).then((response) => response.data),
        queryClient.fetchQuery(preferencesQueryOptions(principalId)),
        api.get<Record<string, unknown> | null>('/kyc/status', { signal }).then((response) => response.data),
        api.get<SettingsSession[]>('/auth/sessions', { signal }).then((response) => response.data),
        api.get<SettingsSecurity>('/auth/security/status', { signal }).then((response) => response.data),
      ]);
      return { profile, preferences, kyc, sessions: Array.isArray(sessions) ? sessions : [], security };
    },
    enabled: enabled && Boolean(principalId),
    staleTime: 15_000,
    retry: false,
  });
}

export function referralHistoryQueryOptions(principalId: string | null) {
  const generation = getSessionGeneration();
  return infiniteQueryOptions({
    queryKey: settingsQueryKeys.referralHistory(principalId),
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }): Promise<ReferralHistoryResponse> => {
      if (generation !== getSessionGeneration() || sessionPrincipalId() !== principalId) throw new Error("Session changed before private read");
      if (!principalId || sessionPrincipalId() !== principalId) throw new Error('An authenticated account session is required.');
      const response = await api.get<ReferralHistoryResponse>('/referral/history', {
        params: { limit: REFERRAL_HISTORY_PAGE_SIZE, offset: pageParam },
        signal,
      });
      return response.data;
    },
    getNextPageParam: (lastPage) => {
      if (!lastPage.referrals.hasMore && !lastPage.rewards.hasMore) return undefined;
      return lastPage.referrals.offset + lastPage.referrals.limit;
    },
    enabled: Boolean(principalId),
    staleTime: 15_000,
    retry: false,
  });
}
