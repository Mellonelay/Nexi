import test from 'node:test';
import assert from 'node:assert/strict';
import {
  binaryOrderReady,
  decimalNonNegativeDifference,
  canTransitionBinary,
  canTransitionSpot,
  normalizeBinaryPositionState,
  normalizeSpotOrderState,
  spotOrderReady,
} from "../../../frontend/app/lib/trading-states.ts";

test('spot lifecycle permits only governed transitions', () => {
  assert.equal(canTransitionSpot('DRAFT', 'SUBMITTING'), true);
  assert.equal(canTransitionSpot('OPEN', 'CANCEL_PENDING'), true);
  assert.equal(canTransitionSpot('FILLED', 'OPEN'), false);
  assert.equal(normalizeSpotOrderState('CANCELED'), 'CANCELLED');
  assert.equal(normalizeSpotOrderState('unknown'), 'UNKNOWN');
  assert.equal(normalizeSpotOrderState('not-a-supported-order-state'), 'FAILED');
});

test('binary lifecycle exposes governed result and recovery states', () => {
  assert.equal(canTransitionBinary('CONFIRMATION', 'SUBMITTING'), true);
  assert.equal(canTransitionBinary('OPEN', 'SETTLING'), true);
  assert.equal(canTransitionBinary('SETTLING', 'SETTLEMENT_DELAYED'), true);
  assert.equal(canTransitionBinary('SETTLEMENT_DELAYED', 'WIN'), true);
  assert.equal(canTransitionBinary('LOSS', 'HISTORY'), true);
  assert.equal(canTransitionBinary('LOSS', 'OPEN'), false);
  assert.equal(normalizeBinaryPositionState('price_stale'), 'PRICE_STALE');
  assert.equal(normalizeBinaryPositionState('refund'), 'UNAVAILABLE');
  assert.equal(normalizeBinaryPositionState(undefined), 'UNAVAILABLE');
  assert.equal(normalizeBinaryPositionState('failed'), 'ERROR');
});

test('spot orders follow supported backend order-type inputs', () => {
  assert.equal(spotOrderReady({ authenticated: true, backendConfigured: true, amount: 1, orderType: 'LIMIT', price: 20 }), true);
  assert.equal(spotOrderReady({ authenticated: true, backendConfigured: true, amount: 1, orderType: 'MARKET', price: 20 }), true);
  assert.equal(spotOrderReady({ authenticated: true, backendConfigured: true, amount: 1, orderType: 'STOP', price: 20, stopPrice: 21 }), true);
  assert.equal(spotOrderReady({ authenticated: false, backendConfigured: true, amount: 1, orderType: 'LIMIT', price: 20 }), false);
});

test('binary orders require authoritative price, payout, duration and configured stake range', () => {
  const funded = { authenticated: true, backendConfigured: true, optionsAccountActive: true, optionsAvailableBalance: '10', amount: 10, currentPrice: 20, durationEnabled: true, payoutRate: 0.8, minimumAmount: 5, maximumAmount: 20 };
  assert.equal(binaryOrderReady(funded), true);
  assert.equal(binaryOrderReady({ ...funded, optionsAvailableBalance: '9.99' }), false);
  assert.equal(binaryOrderReady({ authenticated: true, backendConfigured: true, amount: 10, currentPrice: null, durationEnabled: true, payoutRate: 0.8 }), false);
  assert.equal(binaryOrderReady({ authenticated: false, backendConfigured: true, amount: 10, currentPrice: 20, durationEnabled: true, payoutRate: 0.8 }), false);
  assert.equal(binaryOrderReady({ authenticated: true, backendConfigured: true, amount: 4, currentPrice: 20, durationEnabled: true, payoutRate: 0.8, minimumAmount: 5 }), false);
  assert.equal(binaryOrderReady({ authenticated: true, backendConfigured: true, amount: 21, currentPrice: 20, durationEnabled: true, payoutRate: 0.8, maximumAmount: 20 }), false);
});

test('loan repayment remainder uses exact decimals without floating point rounding', () => {
  assert.equal(decimalNonNegativeDifference('1000.000000000000000009', '999.999999999999999999'), '0.00000000000000001');
  assert.equal(decimalNonNegativeDifference('10.50', '2.25'), '8.25');
  assert.equal(decimalNonNegativeDifference('100.000000001', '99.999999999'), '0.000000002');
  assert.equal(decimalNonNegativeDifference('1', '1'), '0');
  assert.equal(decimalNonNegativeDifference('0.000000000000000001', '0.000000000000000000'), '0.000000000000000001');
  assert.equal(decimalNonNegativeDifference('1', '2'), null);
  assert.equal(decimalNonNegativeDifference('unknown', '0'), null);
  // Missing authoritative paid amount must disable repayment instead of
  // silently treating a potentially repaid loan as never paid.
  assert.equal(decimalNonNegativeDifference('100', null), null);
  assert.equal(decimalNonNegativeDifference('100', undefined), null);
});
