import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const frontendRequire = createRequire(new URL('../../frontend/package.json', import.meta.url));
const ts = frontendRequire('typescript');
const file = new URL('../../frontend/app/hooks/useFavoriteAssets.ts', import.meta.url);
const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
});

function harness() {
  const session = { principal: null, generation: 0 };
  const calls = { get: 0, patch: 0, cache: [], success: [], error: [] };
  const queryState = { isSuccess: false, isError: false, data: undefined };
  let options;
  let read = async () => ({ data: { tradingSettings: { favoriteAssetSymbols: ['BTCUSDT'] } } });
  let write = async () => ({ data: { tradingSettings: { favoriteAssetSymbols: ['ETHUSDT'] } } });
  const box = { exports: {}, require(name) {
    if (name === 'react') return {
      useCallback: x => x, useMemo: fn => fn(), useRef: current => ({ current }),
      useState: value => [value, () => {}],
      useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
    };
    if (name === '@tanstack/react-query') return {
      useQuery: (opts) => { options=opts; return queryState; },
      useQueryClient: () => ({
        setQueryData: (...args) => calls.cache.push(args), invalidateQueries: async () => {},
      }),
    };
    if (name === 'axios') return { isAxiosError: e => Boolean(e?.response), CanceledError: Error };
    if (name === 'sonner') return { toast: { success: x => calls.success.push(x), error: x => calls.error.push(x) } };
    if (name === '../lib/auth-session') return { getSessionGeneration: () => session.generation };
    if (name === '../lib/wallet-auth') return { sessionPrincipalId: () => session.principal };
    if (name === '../state/active-instrument') return { normalizePair: x => x };
    if (name === '../lib/api') return {
      get: (...args) => { calls.get++; return read(...args); },
      patch: (...args) => { calls.patch++; return write(...args); },
    };
    throw new Error('Unexpected runtime dependency: '+name);
  }};
  runInNewContext(outputText, box);
  return { session, calls, queryState, hook: box.exports.useFavoriteAssets, opts: () => options,
    setRead: fn => { read=fn; }, setWrite: fn => { write=fn; } };
}

test('guest or logged-out dashboard never enables the private favorites request', async () => {
  const h=harness();
  const guest=h.hook();
  assert.equal(guest.status, 'SIGN_IN_REQUIRED');
  assert.equal(h.opts().enabled, false);
  await guest.toggleFavorite('BTCUSDT');
  assert.equal(h.calls.get, 0);
  assert.equal(h.calls.patch, 0);

  h.session.principal='wallet-a';
  h.session.generation=7;
  assert.equal(h.hook().status, 'LOADING');
  assert.equal(h.opts().enabled, true);
  assert.deepEqual(Array.from(h.opts().queryKey), ['settings','private','wallet-a','favorites',7]);
  const signal = new AbortController().signal;
  const data=await h.opts().queryFn({ signal });
  h.queryState.data=data;
  h.queryState.isSuccess=true;
  assert.equal(h.hook().isFavorite('BTCUSDT'), true);

  h.session.principal=null;
  h.session.generation=8;
  assert.equal(h.hook().isFavorite('BTCUSDT'), false);
  assert.equal(h.opts().enabled,false);
});

test('a favorites read and write from an earlier wallet generation cannot publish', async () => {
  const h=harness();
  h.session.principal='wallet-a'; h.session.generation=7;
  h.queryState.data={ tradingSettings: { favoriteAssetSymbols: ['BTCUSDT'] } };
  h.queryState.isSuccess=true;
  const current=h.hook();
  let resolveRead, resolveWrite;
  h.setRead(() => new Promise(r => { resolveRead=r; }));
  h.setWrite(() => new Promise(r => { resolveWrite=r; }));
  const inFlightRead=h.opts().queryFn({ signal: new AbortController().signal });
  const inFlightWrite=current.toggleFavorite('ETHUSDT');

  h.session.generation=8;
  resolveRead({data:h.queryState.data});
  resolveWrite({data:h.queryState.data});
  await assert.rejects(inFlightRead, /Wallet session changed/);
  await inFlightWrite;
  assert.equal(h.calls.patch, 1);
  assert.equal(h.calls.cache.length, 0);
  assert.equal(h.calls.success.length, 0);
  assert.equal(h.calls.error.length, 0);
});
