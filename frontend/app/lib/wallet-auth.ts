import axios from 'axios';
import api, { apiBaseUrl } from './api';
import { assertWalletProfileIdentity } from './wallet-siwe';
import {
  accessTokenPrincipalId,
  clearAuthSession,
  getAccessToken,
  getAccessTokenPrincipalId,
  getSessionGeneration,
  setAuthSession,
  setSessionUser,
  setWalletSessionRestoreBlocked,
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
  try {
    if (fromUrl) window.localStorage.setItem(REFERRAL_STORAGE_KEY, fromUrl);
    return fromUrl || window.localStorage.getItem(REFERRAL_STORAGE_KEY);
  } catch { return fromUrl || null; }
}

export function clearReferralCode() {
  try { if (typeof window !== 'undefined') window.localStorage.removeItem(REFERRAL_STORAGE_KEY); }
  catch { /* Storage must not prevent completion of sign-in. */ }
}

export function setWalletSession(payload: AuthSessionPayload) {
  setWalletSessionRestoreBlocked(false);
  setAuthSession(payload, 'login');
}

export function clearWalletSession() {
  setWalletSessionRestoreBlocked(true);
  clearAuthSession();
}

export async function requestWalletChallenge(address: string, chainId: number) {
  const response = await api.post<WalletChallenge>('/auth/wallet/challenge', { address, chainId });
  return response.data;
}

export async function verifyWalletChallenge(message: string, signature: string, referralCode?: string | null) {
  // The response may set an HTTP-only cookie before local readback completes.
  // Do not restore that cookie after a canceled or incomplete sign-in in this tab.
  setWalletSessionRestoreBlocked(true);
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
  // The API profile exposes the public user code, not the JWT's internal UUID.
  // This read used only the candidate bearer token; bind its result to the
  // verification response's public identity and the selected wallet.
  const publicId = payload.user && typeof payload.user === 'object' ? (payload.user as { id?: unknown }).id : undefined;
  assertWalletProfileIdentity(publicId, profile, address, chainId);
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
