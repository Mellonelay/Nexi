import test from 'node:test';
import assert from 'node:assert/strict';
import { readReferencePriceFormat, compareMarketPrices, normalizeCandle, marketChartDisplayStatus, marketDataStatusLabel, marketDisplayStatus } from "../../../frontend/app/lib/market-data.ts";

test('normalizes only finite OHLCV candles', () => {
  assert.deepEqual(normalizeCandle({ time: 10, open: '1', high: '2', low: '0.5', close: '1.5', volume: '4' }), {
    time: 10, open: 1, high: 2, low: 0.5, close: 1.5, volume: 4,
  });
  assert.equal(normalizeCandle({ time: 'bad', open: 1, high: 2, low: 0, close: 1 }), null);
});

test('keeps internal market states out of user-facing labels', () => {
  assert.equal(marketDataStatusLabel('UNAVAILABLE'), 'Market data');
  assert.equal(marketDataStatusLabel('STALE'), 'Market data');
  assert.equal(marketDataStatusLabel('DISABLED'), 'Market data');
  assert.equal(marketDataStatusLabel('ERROR'), 'Market data');
  assert.equal(marketDataStatusLabel('CONNECTION_LOST'), 'Market data');
  assert.equal(marketDataStatusLabel('CLOSED'), 'Closed');
  assert.equal(marketDataStatusLabel('LOADING'), 'Loading market data');
});

test('exposes only Live, Error, or Closed as market display status', () => {
  assert.equal(marketDisplayStatus('LIVE', 'OPEN'), 'Live');
  assert.equal(marketDisplayStatus('UNAVAILABLE', 'CLOSED'), 'Closed');
  assert.equal(marketDisplayStatus('STALE', 'OPEN'), 'Error');
});

test('preserves stale and reconnecting chart states while mapping unavailable data to error', () => {
  assert.equal(marketChartDisplayStatus('LIVE'), 'LIVE');
  assert.equal(marketChartDisplayStatus('LOADING'), 'LOADING');
  assert.equal(marketChartDisplayStatus('CLOSED'), 'CLOSED');
  assert.equal(marketChartDisplayStatus('STALE'), 'STALE');
  assert.equal(marketChartDisplayStatus('CONNECTION_LOST'), 'CONNECTION_LOST');
  for (const status of ['UNAVAILABLE', 'DISABLED', 'ERROR']) {
    assert.equal(marketChartDisplayStatus(status), 'ERROR');
  }
});

test('compares and deduplicates exact order book prices without Number collisions', () => {
  assert.equal(Number('1.00000000000000001'), Number('1.00000000000000002'));
  assert.ok(compareMarketPrices('1.00000000000000001', '1.00000000000000002') < 0);
  assert.equal(compareMarketPrices('1.200000', '1.2'), 0);
  assert.ok(compareMarketPrices('0.000000000000000001', '0.000000000000000002') < 0);
  assert.ok(compareMarketPrices('100000000000000000001', '100000000000000000000') > 0);
});

test('invalid optional volume never erases valid price or fabricates zero volume', () => {
  const price = { time: 10, open: 1, high: 2, low: 0.5, close: 1.5 };
  for (const volume of [undefined, null, 'bad', NaN, Infinity, -1]) {
    assert.deepEqual(normalizeCandle({ ...price, volume }), price);
  }
  assert.deepEqual(normalizeCandle({ ...price, volume: 0 }), { ...price, volume: 0 });
  assert.equal(normalizeCandle({ ...price, high: 0.8, volume: 1 }), null);
});

test('reference tick metadata binds symbol and provider and expires fail-closed', () => {
  const now = Date.parse('2026-12-12T00:00:00Z');
  const raw = { symbol: 'BTCUSDT', provider: 'binance-spot', source: 'exchangeInfo:PRICE_FILTER', tickSize: '0.05000000',
    observedAt: new Date(now - 1000).toISOString(), expiresAt: new Date(now + 60_000).toISOString() };
  const result = readReferencePriceFormat(raw, 'BTC/USDT', 'binance-spot', now);
  assert.equal(result?.precision, 2);
  assert.equal(result?.minMove, 0.05);
  assert.equal(readReferencePriceFormat(raw, 'ETHUSDT', 'binance-spot', now), undefined);
  assert.equal(readReferencePriceFormat(raw, 'BTCUSDT', 'other', now), undefined);
  assert.equal(readReferencePriceFormat({ ...raw, tickSize: '0.000' }, 'BTCUSDT', 'binance-spot', now), undefined);
  assert.equal(readReferencePriceFormat(raw, 'BTCUSDT', 'binance-spot', now + 60_000), undefined);
});
