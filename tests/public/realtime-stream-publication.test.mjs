import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
const ts = require('typescript');
const source = readFileSync(new URL('../../frontend/app/hooks/useRealtimeMarket.ts', import.meta.url), 'utf8');

// Execute the actual hook with deterministic, delayed REST and worker boundaries.
function harness() {
  const slots = [];
  const effects = [];
  let cursor = 0;
  let effectCursor = 0;
  const pending = [];
  const requests = [];
  const workers = [];
  const immediateRetries = new Map();
  let retryId = 0;
  const empty = { status: 'UNAVAILABLE', candles: [], price: null, candleRevisions: {} };
  const react = {
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], update => { slots[i] = typeof update === 'function' ? update(slots[i]) : update; }];
    },
    useRef(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = { current: initial };
      return slots[i];
    },
    useCallback(callback, deps) {
      const i = cursor++;
      if (!slots[i]?.deps.every((value, index) => Object.is(value, deps[index]))) slots[i] = { callback, deps };
      return slots[i].callback;
    },
    useEffect(callback, deps) {
      const i = effectCursor++;
      if (effects[i]?.deps.every((value, index) => value === deps[index])) return;
      pending.push(() => {
        effects[i]?.cleanup?.();
        effects[i] = { deps, cleanup: callback() };
      });
    },
  };
  class Worker {
    constructor() { workers.push(this); }
    postMessage(message) { if (message.type === 'INIT') this.initial = message; }
    terminate() {}
    reply() { this.onmessage?.({ data: { generation: this.initial.generation, snapshot: this.initial.snapshot } }); }
  }
  const handlers = new Map();
  const socket = () => ({ connected: true, on(name, fn) { handlers.set(name, fn); },
    off(name) { handlers.delete(name); }, disconnect() {}, io: { on() {}, off() {} } });
  const modules = {
    react,
    'socket.io-client': { io: socket },
    '../lib/api': { apiBaseUrl: 'https://example.invalid' },
    '../lib/market-data': { normalizeCandle: row => row, readReferencePriceFormat: () => undefined },
    '../lib/market-stream': {
      EMPTY_STREAM_SNAPSHOT: empty,
      timeframeToSeconds: () => 60,
      sortRecoveryEvents: events => events,
      appendRecoveryEvent: (events, event) => [...events, event],
      applyMarketTick: (snapshot, tick) => ({ ...snapshot, price: tick.price, lastQuoteTimestamp: tick.timestamp }),
      applyMarketKline: (snapshot, event) => ({ ...snapshot, candles: [...snapshot.candles, event.candle], price: event.candle.close }),
      normalizeMarketTick: raw => raw,
      normalizeMarketKline: raw => raw,
      marketSnapshotForSymbol: raw => raw,
      streamStatusAt: snapshot => snapshot.status,
      reconnectRecoveryStatus: () => 'RECONNECTING',
      shouldApplyRecovery: (generation, current, disposed) => !disposed && generation === current,
    },
  };
  const module = { exports: {} };
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports: module.exports, module, require: name => modules[name],
    Worker, URLSearchParams, AbortController, AbortSignal, setInterval: () => 1, clearInterval() {},
    setTimeout(fn, ms) {
      if (ms !== 0) return setTimeout(fn, ms);
      const id = ++retryId;
      immediateRetries.set(id, fn);
      return id;
    },
    clearTimeout(id) {
      if (typeof id === 'number') immediateRetries.delete(id);
      else clearTimeout(id);
    },
    document: { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} },
    fetch: (_url, options) => new Promise((resolve, reject) => {
      const signal = options.signal;
      const abort = () => reject(new Error('aborted'));
      signal.addEventListener('abort', abort, { once: true });
      requests.push(Object.assign(response => {
        signal.removeEventListener('abort', abort);
        resolve(response);
      }, { signal }));
    }),
  });
  return {
    workers,
    requests,
    flushManualRetry() {
      for (const [id, callback] of [...immediateRetries]) {
        immediateRetries.delete(id);
        callback();
      }
    },
    dispose() { for (const effect of effects) effect?.cleanup?.(); },
    emit(name, payload) { handlers.get(name)?.(payload); },
    render(symbol, interval = '1m') {
      cursor = 0; effectCursor = 0;
      const value = module.exports.useRealtimeMarket(symbol, interval);
      for (const effect of pending.splice(0)) effect();
      return value;
    },
    async baseline(price) {
      requests.shift()({ ok: true, json: async () => ({ dataState: 'LIVE', candles: [{ time: 100, open: price, high: price, low: price, close: price, observedAt: 1000 }] }) });
      await new Promise(resolve => setImmediate(resolve));
    },
  };
}

test('a new instrument or timeframe cannot publish the previous worker snapshot', async () => {
  const h = harness();
  h.render('BTCUSDT');
  await h.baseline(100);
  h.workers[0].reply();
  assert.equal(h.render('BTCUSDT').price, 100);
  assert.equal(h.render('ETHUSDT').status, 'CONNECTING');
  await h.baseline(200);
  const pending = h.render('ETHUSDT');
  assert.equal(pending.status, 'CONNECTING');
  assert.equal(pending.candles.length, 0);
  h.workers[0].reply();
  assert.equal(h.render('ETHUSDT').candles.length, 0);
  h.workers[1].reply();
  assert.equal(h.render('ETHUSDT').price, 200);
  assert.equal(h.render('ETHUSDT', '5m').candles.length, 0);
  await h.baseline(300);
  assert.equal(h.render('ETHUSDT', '5m').candles.length, 0);
  h.workers[2].reply();
  assert.equal(h.render('ETHUSDT', '5m').price, 300);
});

test('startup sends the accepted buffered quotes in the same worker baseline', async () => {
  const h = harness();
  h.render('BTCUSDT');
  h.emit('market_tick', { symbol: 'BTCUSDT', price: 125, timestamp: 2000, sequence: 2 });
  await h.baseline(100);
  assert.equal(h.workers[0].initial.snapshot.price, 125);
  assert.equal(h.render('BTCUSDT').status, 'CONNECTING');
  h.workers[0].reply();
  assert.equal(h.render('BTCUSDT').price, 125);
});

test('instrument switch cancels the previous baseline request', () => {
  const h = harness();
  h.render('BTCUSDT');
  const first = h.requests[0].signal;
  assert.equal(first.aborted, false);
  h.render('ETHUSDT');
  assert.equal(first.aborted, true);
  assert.equal(h.requests[1].signal.aborted, false);
  h.dispose();
});

test('local chart retry requests one new baseline and cannot retry the previous instrument', async () => {
  const h = harness();
  try {
    h.render('BTCUSDT');
    await h.baseline(100);
    h.workers[0].reply();
    const btc = h.render('BTCUSDT');
    btc.retryCandles();
    btc.retryCandles();
    h.flushManualRetry();
    assert.equal(h.requests.length, 1, 'repeat presses share one baseline request');
    btc.retryCandles();
    h.flushManualRetry();
    assert.equal(h.requests.length, 1, 'do not interrupt an in-flight baseline');
    const previous = h.requests[0].signal;
    h.render('ETHUSDT');
    assert.equal(previous.aborted, true);
    const requestCount = h.requests.length;
    btc.retryCandles();
    h.flushManualRetry();
    assert.equal(h.requests.length, requestCount, 'a previous chart callback cannot retry the new chart');
  } finally {
    h.dispose();
  }
});
