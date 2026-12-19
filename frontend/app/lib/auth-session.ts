export interface AuthSessionPayload {
  access_token: string;
  user?: unknown;
  profile?: unknown;
}

type SessionChangeKind =
  'login' | 'refresh' | 'profile' | 'logout';

const SESSION_EVENT = 'nexi:wallet-session';
const REVERIFY_KEY = 'nexi:wallet-reverify';
let requireWalletVerification = false;

export function walletSessionRestoreBlocked() {
  try { return requireWalletVerification || (typeof window !== 'undefined' && window.sessionStorage?.getItem(REVERIFY_KEY) === '1'); }
  catch { return requireWalletVerification; }
}

export function setWalletSessionRestoreBlocked(blocked: boolean) {
  requireWalletVerification = blocked;
  try {
    if (typeof window === 'undefined') return;
    if (blocked) window.sessionStorage?.setItem(REVERIFY_KEY, '1');
    else window.sessionStorage?.removeItem(REVERIFY_KEY);
  } catch { /* The in-memory guard still applies in restricted wallet browsers. */ }
}

let accessToken: string | null = null;
let sessionGeneration = 0;
export function getSessionGeneration() { return sessionGeneration; }
let sessionUser: unknown = null;

function publishSessionChange(kind: SessionChangeKind) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<SessionChangeKind>(SESSION_EVENT, { detail: kind }));
  }
}

export function setAuthSession(payload: AuthSessionPayload, kind: 'login' | 'refresh' = 'login') {
  if (typeof payload?.access_token !== 'string' || payload.access_token.length === 0) {
    throw new Error('Authentication response did not include an access token');
  }
  if (kind === 'login') sessionGeneration++;
  accessToken = payload.access_token;
  sessionUser = payload.user ?? payload.profile ?? null;
  publishSessionChange(kind);
}

export function setSessionUser(user: unknown) {
  sessionUser = user ?? null;
  publishSessionChange('profile');
}

export function getAccessToken() {
  return accessToken;
}

export function getAccessTokenPrincipalId() {
  return accessTokenPrincipalId(accessToken);
}

function accessTokenClaims(token: string | null): { sub?: unknown; exp?: unknown } | null {
  if (!token) return null;
  try {
    const encodedPayload = token.split('.')[1];
    if (!encodedPayload) return null;
    const json = atob(encodedPayload.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - encodedPayload.length % 4) % 4));
    const payload: unknown = JSON.parse(json);
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}

export function accessTokenPrincipalId(token: string | null) {
  const sub = accessTokenClaims(token)?.sub;
  return typeof sub === 'string' && sub.length > 0 ? sub : null;
}

// Use the unverified expiry only as a renewal hint. The API still authenticates every read.
export function accessTokenExpiresAt(token: string | null) {
  const exp = accessTokenClaims(token)?.exp;
  return typeof exp === 'number' && Number.isSafeInteger(exp) && exp > 0
    && Number.isSafeInteger(exp * 1000) ? exp * 1000 : null;
}

export function hasAuthSession() {
  return Boolean(accessToken);
}

export function getSessionUserId() {
  if (!sessionUser || typeof sessionUser !== 'object') return null;
  const id = (sessionUser as { id?: unknown }).id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

export function clearAuthSession() {
  sessionGeneration++;
  accessToken = null;
  sessionUser = null;
  publishSessionChange('logout');
}
