import api, { publicContentApi } from '../../frontend/app/lib/api';
import { clearAuthSession, setAuthSession } from '../../frontend/app/lib/auth-session';
import { assetTradingCapabilitiesQueryOptions } from '../../frontend/app/lib/public-reference-queries';
import type { AxiosAdapter, AxiosResponse } from 'axios';

describe('public reference reads across wallet session changes', () => {
  it('keeps delayed guest reference data public while a delayed private read is fenced', async () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', { configurable: true, value: { dispatchEvent() {} } });
    const previousPublicAdapter = publicContentApi.defaults.adapter;
    const previousPrivateAdapter = api.defaults.adapter;
    let publicAuthHeader: unknown;
    const delayedAdapter = (data: unknown, inspect?: (config: { headers?: { Authorization?: unknown } }) => void): AxiosAdapter => async (config) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      inspect?.(config);
      return { data, status: 200, statusText: 'OK', headers: {} as AxiosResponse['headers'], config };
    };
    publicContentApi.defaults.adapter = delayedAdapter({ spotAvailable: true }, (config) => { publicAuthHeader = config.headers?.Authorization; });
    api.defaults.adapter = delayedAdapter({ private: true });
    try {
      setAuthSession({ access_token: 'guest-generation-token' });
      const publicOptions = assetTradingCapabilitiesQueryOptions('BTCUSDT');
      const publicRead = publicOptions.queryFn!({ signal: new AbortController().signal, queryKey: publicOptions.queryKey, meta: undefined, client: {} as never });
      const privateRead = api.get('/wallet/overview');
      setAuthSession({ access_token: 'next-generation-token' });
      await expect(publicRead).resolves.toEqual({ spotAvailable: true, marginAvailable: false });
      await expect(privateRead).rejects.toMatchObject({ name: 'CanceledError' });
      expect(publicAuthHeader).toBeUndefined();
      expect(publicContentApi.defaults.withCredentials).toBe(false);
    } finally {
      publicContentApi.defaults.adapter = previousPublicAdapter;
      api.defaults.adapter = previousPrivateAdapter;
      clearAuthSession();
      if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
      else Reflect.deleteProperty(globalThis, 'window');
    }
  });
});
