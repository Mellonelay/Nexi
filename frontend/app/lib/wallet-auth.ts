import axios from 'axios';
import api, { apiBaseUrl } from './api';
import {
  accessTokenPrincipalId,
  clearAuthSession,
  getAccessToken,
  getAccessTokenPrincipalId,
  getSessionGeneration,
  setAuthSession,
  setSessionUser,
  type AuthSessionPayload,
} from './auth-session';

export function sessionPrincipalId(): string | null {
  return getAccessTokenPrincipalId();
}

export interface ReferralProfile {
  referralCode: string;
  referralCount: number;
  totalEarnings: string;
  referredByUserCode: number | null;
}

export interface VipProfile {
  level: number;
  name: string;
  progress: string;
  threshold: string;
  benefits: unknown;
  evaluatedAt: string;
  qualifiedAt: string | null;
}

export interface WalletProfile {
  id: string;
  email: string | null;
  displayName: string | null;
  walletAddress: string | null;
  chainId: number | null;
  kycStatus: string;
  referral?: ReferralProfile | null;
  vip?: VipProfile | null;
}

export interface WalletChallenge {
  message: string;
  nonce: string;
  domain: string;
  uri: string;
  chainId: number;
  issuedAt: string;
  expirationTime: string;
}

const REFERRAL_STORAGE_KEY = 'nexi:referral-code';

export function captureReferralCode() {
  if (typeof window === 'undefined') return null;
  const fromUrl = new URLSearchParams(window.location.search).get('ref')?.trim();
  if (fromUrl) window.localStorage.setItem(REFERRAL_STORAGE_KEY, fromUrl);
  return fromUrl || window.localStorage.getItem(REFERRAL_STORAGE_KEY);
}

export function clearReferralCode() {
  if (typeof window !== 'undefined') window.localStorage.removeItem(REFERRAL_STORAGE_KEY);
}

export function setWalletSession(payload: AuthSessionPayload) {
  setAuthSession(payload, 'login');
}

export function clearWalletSession() {
  clearAuthSession();
}

export async function requestWalletChallenge(address: string, chainId: number) {
  const response = await api.post<WalletChallenge>('/auth/wallet/challenge', { address, chainId });
  return response.data;
}

export async function verifyWalletChallenge(message: string, signature: string, referralCode?: string | null) {
  const response = await api.post<AuthSessionPayload & { profile: WalletProfile }>('/auth/wallet/verify', {
    message,
    signature,
    ...(referralCode?.trim() ? { referralCode: referralCode.trim() } : {}),
  });
  return response.data;
}

export async function loadWalletSessionProfile(
  payload: AuthSessionPayload,
  address: string,
  chainId: number,
  signal?: AbortSignal,
): Promise<WalletProfile> {
  const principal = accessTokenPrincipalId(payload.access_token);
  if (!principal) throw new Error('The verified wallet session did not provide an account identity. Retry verification.');
  const response = await axios.get<WalletProfile>(`${apiBaseUrl}/auth/me`, {
    signal,
    timeout: 15_000,
    withCredentials: true,
    headers: {
      Authorization: `Bearer ${payload.access_token}`,
      'Cache-Control': 'no-cache',
    },
  });
  const profile = response.data;
  if (profile.id !== principal
    || profile.walletAddress?.toLowerCase() !== address.toLowerCase()
    || profile.chainId !== chainId) {
    throw new Error('The verified session readback did not match the connected wallet and network.');
  }
  return profile;
}

export async function loadCurrentUser(signal?: AbortSignal) {
  const generation = getSessionGeneration();
  const principal = sessionPrincipalId();
  const response = await api.get<WalletProfile>('/auth/me', { signal });
  if (signal?.aborted || generation !== getSessionGeneration() || principal !== sessionPrincipalId()) throw new Error('Session changed before profile read completed');
  setSessionUser(response.data);
  return response.data;
}

export async function logoutWallet() {
  const generation = getSessionGeneration();
  try { await api.post('/auth/logout'); } finally { if (generation === getSessionGeneration()) clearWalletSession(); }
}
