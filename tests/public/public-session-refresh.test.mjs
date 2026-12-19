import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import axios from 'axios';
import ts from 'typescript';

function token(sub, revision = 'original', exp) {
  return 'header.' + Buffer.from(JSON.stringify({ sub, exp })).toString('base64url') + '.' + revision;
}

const expired = token('user-a');
const renewed = token('user-a', 'renewed');

function client(adapter, { locks } = {}) {
  const context = vm.createContext({
    window: { location: { hostname: 'www.nexitrading.app' }, dispatchEvent() {} },
    CustomEvent,
    ...(locks ? { navigator: { locks } } : {}),
    atob,
    process: { env: { NODE_ENV: 'production' } },
  });
  function load(path, require) {
    context.exports = {};
    context.module = { exports: context.exports };
    context.require = require;
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    vm.runInContext(ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText, context);
    return context.exports;
  }
  const session = load('../../frontend/app/lib/auth-session.ts');
  const apiModule = load('../../frontend/app/lib/api.ts', (name) => name === './auth-session' ? session : {
    ...axios,
    create: (config) => axios.create({ ...config, adapter }),
  });
  return { api: apiModule.default, recover: apiModule.recoverPublicSession, prepare: apiModule.preparePublicWalletRead, session };
}

function response(config, data) {
  return { status: 200, statusText: 'OK', headers: {}, config, data };
}

function unauthorized(config) {
  return new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
    ...response(config, {}), status: 401,
  });
}

test('rejected access token refreshes through the cookie and retries the same intent once', async () => {
  let refreshes = 0;
  const attempts = [];
  const { api, session } = client(async (config) => {
    if (config.url === '/auth/refresh') {
      refreshes++;
      assert.equal(config.withCredentials, true);
      assert.equal(config.headers.get('Authorization'), undefined);
      return response(config, { access_token: renewed });
    }
    attempts.push({ token: config.headers.get('Authorization'), data: config.data });
    if (attempts.length === 1) throw unauthorized(config);
    return response(config, { accepted: true });
  });
  session.setAuthSession({ access_token: expired });
  const result = await api.post('/spot/order', { idempotencyKey: 'intent-1' });
  assert.equal(result.data.accepted, true);
  assert.equal(refreshes, 1);
  assert.deepEqual(attempts.map((attempt) => attempt.token), [`Bearer ${expired}`, `Bearer ${renewed}`]);
  assert.equal(attempts[0].data, attempts[1].data);
});

test('startup recovery keeps an existing session without rotating it', async () => {
  const { recover, session } = client(() => { throw new Error('Unexpected request'); });
  session.setAuthSession({ access_token: 'current' });
  assert.equal(await recover(), true);
  assert.equal(session.getAccessToken(), 'current');
});

test('concurrent and late rejected responses share the renewed session', async () => {
  let refreshes = 0;
  let finishRefresh;
  let rejectLate;
  const refreshStarted = Promise.withResolvers();
  const lateStarted = Promise.withResolvers();
  const { api, session } = client(async (config) => {
    if (config.url === '/auth/refresh') {
      refreshes++;
      refreshStarted.resolve();
      await new Promise((resolve) => { finishRefresh = resolve; });
      return response(config, { access_token: renewed });
    }
    if (config.headers.get('Authorization') === `Bearer ${expired}`) {
      if (config.url === '/late') {
        lateStarted.resolve();
        await new Promise((resolve) => { rejectLate = resolve; });
      }
      throw unauthorized(config);
    }
    return response(config, 'ok');
  });
  session.setAuthSession({ access_token: expired });
  const first = api.get('/first');
  const second = api.get('/second');
  const late = api.get('/late');
  await Promise.all([refreshStarted.promise, lateStarted.promise]);
  finishRefresh();
  await Promise.all([first, second]);
  rejectLate();
  assert.equal((await late).data, 'ok');
  assert.equal(refreshes, 1);
});

test('a delayed 401 from another principal is not replayed under the current wallet', async () => {
  let protectedAttempts = 0;
  let refreshes = 0;
  let rejectRequest;
  const started = Promise.withResolvers();
  const { api, session } = client(async (config) => {
    if (config.url === '/auth/refresh') {
      refreshes++;
      return response(config, { access_token: 'refreshed-user-b' });
    }
    protectedAttempts++;
    started.resolve();
    await new Promise((resolve) => { rejectRequest = resolve; });
    throw unauthorized(config);
  });
  const token = (sub) => `header.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.signature`;
  session.setAuthSession({ access_token: token('user-a'), user: { id: 'user-a' } });
  const request = api.post('/mining/subscribe', { idempotencyKey: 'intent-a' });
  await started.promise;
  session.setAuthSession({ access_token: token('user-b'), user: { id: 'user-b' } });
  rejectRequest();
  await assert.rejects(request, { code: "ERR_CANCELED" });
  assert.equal(protectedAttempts, 1);
  assert.equal(refreshes, 0);
});

test('a successful response from a previous principal is cancelled before it reaches callers', async () => {
  let complete;
  const started = Promise.withResolvers();
  const { api, session } = client((config) => new Promise((resolve) => {
    started.resolve();
    complete = () => resolve(response(config, { privateData: 'user-a' }));
  }));
  const token = (sub) => `header.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.signature`;
  session.setAuthSession({ access_token: token('user-a'), user: { id: 'user-a' } });
  const request = api.get('/wallet/overview');
  await started.promise;
  session.setAuthSession({ access_token: token('user-b'), user: { id: 'user-b' } });
  complete();
  await assert.rejects(request, { code: 'ERR_CANCELED' });
});

test('failed refresh clears the rejected session and does not replay the protected request', async () => {
  let protectedAttempts = 0;
  const { api, session } = client(async (config) => {
    if (config.url !== '/auth/refresh') protectedAttempts++;
    throw unauthorized(config);
  });
  session.setAuthSession({ access_token: expired, user: { id: 'user-1' } });
  await assert.rejects(api.get('/wallet/me'), { status: 401 });
  assert.equal(protectedAttempts, 1);
  assert.equal(session.getAccessToken(), null);
  assert.equal(session.getSessionUserId(), null);
});

test('a renewed token rejected again stops after one retry', async () => {
  let protectedAttempts = 0;
  let refreshes = 0;
  const { api, session } = client(async (config) => {
    if (config.url === '/auth/refresh') {
      refreshes++;
      return response(config, { access_token: renewed });
    }
    protectedAttempts++;
    throw unauthorized(config);
  });
  session.setAuthSession({ access_token: expired });
  await assert.rejects(api.get('/wallet/me'), { status: 401 });
  assert.equal(protectedAttempts, 2);
  assert.equal(refreshes, 1);
});

test('same-principal relogin cancels a delayed protected response', async () => {
  let finish;
  const started = Promise.withResolvers();
  const { api, session } = client((config) => {
    started.resolve();
    return new Promise((resolve) => { finish = () => resolve(response(config, { stale: true })); });
  });
  const token = 'header.' + Buffer.from(JSON.stringify({ sub: 'user-a' })).toString('base64url') + '.signature';
  session.setAuthSession({ access_token: token, user: { id: 'user-a' } });
  const request = api.get('/wallet/me');
  await started.promise;
  session.setAuthSession({ access_token: token, user: { id: 'user-a' } });
  finish();
  await assert.rejects(request, { code: 'ERR_CANCELED' });
});

test('a refresh queued behind a browser lock cannot rotate the cookie after a session change', async () => {
  let calls = 0;
  const queued = Promise.withResolvers();
  const release = Promise.withResolvers();
  const locks = { request: async (_name, _options, callback) => {
    queued.resolve();
    await release.promise;
    return callback();
  } };
  const { recover, session } = client(async (config) => {
    calls++;
    return response(config, { access_token: renewed });
  }, { locks });
  session.setAuthSession({ access_token: expired });
  const pending = recover(`Bearer ${expired}`);
  await queued.promise;
  const replacement = token('user-b');
  session.setAuthSession({ access_token: replacement });
  release.resolve();
  assert.equal(await pending, false);
  assert.equal(calls, 0);
  assert.equal(session.getAccessToken(), replacement);
});

test('an unchanged session can rotate its cookie after acquiring the browser lock', async () => {
  let calls = 0;
  const { recover, session } = client(async (config) => {
    calls++;
    assert.equal(config.url, '/auth/refresh');
    return response(config, { access_token: renewed });
  }, { locks: { request: async (_name, _options, callback) => callback() } });
  session.setAuthSession({ access_token: expired });
  assert.equal(await recover(`Bearer ${expired}`), true);
  assert.equal(calls, 1);
  assert.equal(session.getAccessToken(), renewed);
});

test('a shared cookie for another principal cannot refresh or replay the original private intent', async () => {
  let refreshes = 0;
  let requests = 0;
  const { api, session } = client(async (config) => {
    if (config.url === '/auth/refresh') {
      refreshes++;
      return response(config, { access_token: token('user-b') });
    }
    requests++;
    throw unauthorized(config);
  });
  session.setAuthSession({ access_token: expired, user: { id: 'user-a' } });
  await assert.rejects(api.post('/wallet/transfer', { idempotencyKey: 'old-intent' }), { status: 401 });
  assert.equal(requests, 1);
  assert.equal(refreshes, 1);
  assert.equal(session.getAccessToken(), null);
});


test('a definitive sensitive-action rejection does not rotate the session or replay the withdrawal', async () => {
  let refreshes = 0;
  let attempts = 0;
  const { api, session } = client(async (config) => {
    if (config.url === '/auth/refresh') { refreshes++; return response(config, { access_token: renewed }); }
    attempts++;
    throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
      ...response(config, { message: 'Sensitive action confirmation failed' }), status: 401,
    });
  });
  session.setAuthSession({ access_token: expired });
  await assert.rejects(api.post('/financial/withdrawals', { idempotencyKey: 'withdrawal-intent' }), { status: 401 });
  assert.equal(attempts, 1);
  assert.equal(refreshes, 0);
  assert.equal(session.getAccessToken(), expired);
});

test('Wallet overview and Activity share one pre-expiry refresh and send only the renewed token', async () => {
  const initial = token('user-a', 'nearly-expired', Math.floor(Date.now() / 1000) + 4);
  const fresh = token('user-a', 'fresh', Math.floor(Date.now() / 1000) + 900);
  const calls = [];
  const { api, prepare, session } = client(async (config) => {
    calls.push([config.url, config.headers.get('Authorization')]);
    return response(config, config.url === '/auth/refresh' ? { access_token: fresh } : {});
  });
  session.setAuthSession({ access_token: initial });
  const generation = session.getSessionGeneration();
  const signal = new AbortController().signal;
  await Promise.all(['/wallet/overview', '/wallet/activity'].map(async (path) => {
    await prepare('user-a', generation, signal);
    return api.get(path, { signal });
  }));
  assert.deepEqual(calls, [
    ['/auth/refresh', undefined],
    ['/wallet/overview', 'Bearer ' + fresh],
    ['/wallet/activity', 'Bearer ' + fresh],
  ]);
});

test('Wallet reads fail closed on auth rejection and do not send a known expired token on network failure', async () => {
  for (const denied of [false, true]) {
    const calls = [];
    const stale = token('user-a', 'expired', Math.floor(Date.now() / 1000) - 5);
    const { prepare, session } = client(async (config) => {
      calls.push(config.url);
      throw denied ? unauthorized(config) : new axios.AxiosError('Network error', 'ERR_NETWORK', config);
    });
    session.setAuthSession({ access_token: stale });
    await assert.rejects(prepare('user-a', session.getSessionGeneration(), new AbortController().signal),
      denied ? { code: 'ERR_CANCELED' } : /could not be renewed/);
    assert.deepEqual(calls, ['/auth/refresh']);
    assert.equal(session.getAccessToken(), denied ? null : stale);
  }
});

test('ordinary Wallet polls neither rotate a fresh token nor adopt a changed principal', async () => {
  const { prepare, session } = client(() => { throw new Error('No request expected'); });
  session.setAuthSession({ access_token: token('user-a', 'fresh', Math.floor(Date.now() / 1000) + 900) });
  const generation = session.getSessionGeneration();
  const signal = new AbortController().signal;
  await prepare('user-a', generation, signal);
  session.setAuthSession({ access_token: token('user-b', 'fresh', Math.floor(Date.now() / 1000) + 900) });
  await assert.rejects(prepare('user-a', generation, signal), { code: 'ERR_CANCELED' });
});

test('a tab requiring wallet re-verification cannot keep or restore a stale refresh response', async () => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  let refreshes = 0;
  const { recover, session } = client(async (config) => {
    refreshes++;
    started.resolve();
    await finish.promise;
    return response(config, { access_token: renewed });
  });
  const pending = recover();
  await started.promise;
  session.setWalletSessionRestoreBlocked(true);
  finish.resolve();
  assert.equal(await pending, false);
  assert.equal(await recover(), false);
  assert.equal(session.getAccessToken(), null);
  assert.equal(refreshes, 1);
});
