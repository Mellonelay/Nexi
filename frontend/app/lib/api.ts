import axios, { type InternalAxiosRequestConfig } from 'axios';
import {
  accessTokenPrincipalId,
  clearAuthSession,
  getAccessToken,
  getAccessTokenPrincipalId,
  getSessionGeneration,
  setAuthSession,
  type AuthSessionPayload,
} from './auth-session';

// Local wallet-auth verification uses a local NestJS API instance.
// Keep explicit deployment configuration authoritative, but do not
// route a local production build's wallet challenge back to the frontend's
// own `/api` path.
const isLocalBrowser = typeof window !== 'undefined'
  && ['localhost', '127.0.0.1'].includes(window.location.hostname);
const defaultApiBase = isLocalBrowser || process.env.NODE_ENV !== 'production'
  ? 'http://127.0.0.1:3200'
  : 'https://api.nexitrading.app';

export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || defaultApiBase;

const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  // Bound API latency so reference panels and authenticated reloads can report failures.
  timeout: 15_000,
});

const refreshClient = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 15_000,
});

type RetriableRequestConfig = InternalAxiosRequestConfig & {
  _nexiAuthRetry?: boolean;
  _nexiPrincipalId?: string | null;
  _nexiSessionGeneration?: number;
};

let refreshPromise: Promise<boolean> | null = null;
let refreshGeneration = -1;

async function recoverPublicSession(rejectedAuthorization?: string) {
  const token = getAccessToken();
  const principal = getAccessTokenPrincipalId();
  const generation = getSessionGeneration();
  // A late 401 may belong to the token another request already renewed.
  if (token && `Bearer ${token}` !== rejectedAuthorization) return true;
  if (!refreshPromise || refreshGeneration !== generation) {
    refreshGeneration = generation;
    const rotateRefreshToken = async () => {
      // A Web Lock may wait behind another tab's refresh. Recheck the
      // captured identity before sending a request that rotates the cookie.
      if (getSessionGeneration() !== generation || getAccessTokenPrincipalId() !== principal || getAccessToken() !== token)
        throw new axios.CanceledError('The session changed before refresh could start.');
      return refreshClient.post<AuthSessionPayload>('/auth/refresh');
    };
    // Refresh tokens rotate on every success. Serialize rotations across Public tabs,
    // otherwise concurrent tabs can replay the old cookie and revoke the session family.
    const refreshRequest = typeof navigator !== 'undefined' && navigator.locks
      ? navigator.locks.request('nexi-public-auth-refresh', { mode: 'exclusive' }, rotateRefreshToken)
      : rotateRefreshToken();
    refreshPromise = refreshRequest
      .then(async (response) => {
        const resolvedResponse = await response;
        // An earlier refresh must never install credentials after account switch or logout.
        if (getSessionGeneration() !== generation || getAccessTokenPrincipalId() !== principal || getAccessToken() !== token) return false;
        // A different tab may have replaced the shared refresh cookie.
        // Never adopt that tab's identity into a known authenticated principal.
        const returnedPrincipal = accessTokenPrincipalId(resolvedResponse.data.access_token);
        if (!returnedPrincipal || (principal !== null && returnedPrincipal !== principal)) {
          if (principal !== null) clearAuthSession();
          return false;
        }
        setAuthSession(resolvedResponse.data, 'refresh');
        return true;
      })
      .catch((error: unknown) => {
        // A disconnected network or timeout does not revoke an authenticated session.
        // Only a definitive server-side refresh rejection invalidates the stored token.
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        if ((status === 400 || status === 401 || status === 403)
            && getSessionGeneration() === generation && getAccessTokenPrincipalId() === principal && getAccessToken() === token) clearAuthSession();
        return false;
      })
      .finally(() => { if (refreshGeneration === generation) refreshPromise = null; });
  }
  return refreshPromise;
}

export { recoverPublicSession };

// Public access tokens are held only by the in-memory session boundary.
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = getAccessToken();
    (config as RetriableRequestConfig)._nexiPrincipalId = getAccessTokenPrincipalId();
    (config as RetriableRequestConfig)._nexiSessionGeneration = getSessionGeneration();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
      config.headers['Cache-Control'] = 'no-cache';
    }
  }
  return config;
}, undefined, { synchronous: true });

api.interceptors.response.use((response) => {
  const config = response.config as RetriableRequestConfig;
  if (config._nexiSessionGeneration !== undefined && config._nexiSessionGeneration !== getSessionGeneration() ||
      config._nexiPrincipalId && config._nexiPrincipalId !== getAccessTokenPrincipalId()) {
    return Promise.reject(new axios.CanceledError('The session principal changed before the response arrived.'));
  }
  return response;
}, async (error: unknown) => {
  if (!axios.isAxiosError(error)) return Promise.reject(error);
  const config = error.config as RetriableRequestConfig | undefined;
  if (config?._nexiSessionGeneration !== undefined && config._nexiSessionGeneration !== getSessionGeneration()) {
    return Promise.reject(new axios.CanceledError('The session changed before the request failed.'));
  }
  const requestPath = config?.url ?? '';
  const rejection = (error.response?.data as { message?: unknown } | undefined)?.message;
  const sensitiveRejection = typeof rejection === 'string' && [
    'Sensitive action confirmation failed', 'MFA token is required',
    'MFA confirmation is unavailable', 'Invalid MFA token',
  ].includes(rejection);
  const isPublicAuthEndpoint = /^\/auth\/(login|signup|refresh|wallet(?:\/|$))/.test(requestPath);
  if (
    error.response?.status !== 401
    || !config
    || config._nexiAuthRetry
    || config._nexiSessionGeneration !== getSessionGeneration()
    || isPublicAuthEndpoint
    || sensitiveRejection
    || (config._nexiPrincipalId && config._nexiPrincipalId !== getAccessTokenPrincipalId())
  ) {
    return Promise.reject(error);
  }

  const recovered = await recoverPublicSession(config.headers.get('Authorization')?.toString());
  const token = getAccessToken();
  if (!recovered || !token || config._nexiSessionGeneration !== getSessionGeneration() || config._nexiPrincipalId !== getAccessTokenPrincipalId()) return Promise.reject(error);
  config._nexiAuthRetry = true;
  config.headers.Authorization = `Bearer ${token}`;
  return api(config);
});

export default api;
