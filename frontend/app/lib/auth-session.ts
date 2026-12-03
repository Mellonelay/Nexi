export interface AuthSessionPayload {
  access_token: string;
  user?: unknown;
  profile?: unknown;
}

type SessionChangeKind =
  'login' | 'refresh' | 'profile' | 'logout';

const SESSION_EVENT = 'nexi:wallet-session';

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

export function accessTokenPrincipalId(token: string | null) {
  if (!token) return null;
  try {
    const encodedPayload = token.split('.')[1];
    if (!encodedPayload) return null;
    const json = atob(encodedPayload.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - encodedPayload.length % 4) % 4));
    const payload = JSON.parse(json) as { sub?: unknown };
    return typeof payload.sub === 'string' && payload.sub.length > 0 ? payload.sub : null;
  } catch {
    return null;
  }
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
