import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

// Execute the actual parser and read coordinator with controlled API responses.
const source = readFileSync(new URL("../../frontend/app/dashboard/wallet/page.tsx", import.meta.url), 'utf8');
const compiled = ts.transpileModule(source + '\nexport { readActivities, readAuthority };', {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
let get;
const sandbox = { exports: {}, require: (name) => name === '../../lib/api' ? { default: { get: (...args) => get(...args) } } : {} };
vm.runInNewContext(compiled, sandbox);
const { readActivities, readAuthority } = sandbox.exports;
// Exercise the current independently settled read boundaries with controlled responses.
async function loadWalletData(walletEndpoint, activityEndpoint) {
  const signal = new AbortController().signal;
  const results = await Promise.allSettled([
    readAuthority(walletEndpoint, (data) => data, signal),
    readAuthority(activityEndpoint, readActivities, signal),
  ]);
  return results.map((result) => result.status === 'fulfilled'
    ? { state: 'LIVE', data: result.value } : { state: 'ERROR', data: null });
}
const valid = { id: 'activity-1', ledgerCorrelationId: 'correlation-1', ledgerPostingId: 'posting-1', asset: 'ETH', amount: '1' };

test('successful explicit empty collection is empty', () => {
  assert.equal(readActivities([]).length, 0);
  assert.equal(readActivities({ activities: [] }).length, 0);
});

test('successful HTTP response without an activity collection is unavailable', () => {
  for (const payload of [null, undefined, {}, { data: [] }, { activities: null }, { activities: {} }]) {
    assert.throws(() => readActivities(payload), /Wallet activity/);
  }
});

test('nonempty invalid ledger rows never masquerade as an empty collection', () => {
  for (const payload of [[{}], [{ id: 'activity-1' }], [{ id: ' ', ledgerId: 'posting-1' }], [null]]) {
    assert.throws(() => readActivities(payload), /Wallet activity/);
  }
  assert.throws(() => readActivities([valid, {}]), /Activity identifier/);
  assert.throws(() => readActivities([{ id: 'activity-2', ledgerPostingId: null }]), /ledger identity/);
});

test('correlation-backed activity without a direct posting ID remains valid', () => {
  const result = readActivities([{ id: 'activity-correlation', ledgerCorrelationId: 'correlation-2', ledgerPostingId: null, relatedLedgerPostings: [] }]);
  assert.equal(result[0].ledgerId, 'correlation-2');
});

test('Binary settlement Activity preserves simulation disclosure from historical records', () => {
  const result = readActivities({ activities: [{
    id: 'binary-settlement-1',
    type: 'BINARY_SETTLEMENT',
    asset: 'USDT',
    amount: '1.4',
    details: JSON.stringify({
      fundingProvenance: 'SYNTHETIC',
      syntheticStake: '1',
      syntheticPayout: '1.4',
      simulatedOutcome: true,
      simulationMode: 'forced_win',
    }),
  }] });
  assert.equal(Object.hasOwn(result[0], 'fundingProvenance'), false);
  assert.equal(Object.hasOwn(result[0], 'syntheticStake'), false);
  assert.equal(result[0].simulatedOutcome, true);
  assert.equal(result[0].simulationMode, 'forced_win');
});

test('malformed metadata is ignored while recorded research outcomes do not depend on funding origin', () => {
  const rows = readActivities({ activities: [
    { id: 'malformed', type: 'BINARY_SETTLEMENT', details: '{' },
    { id: 'standard-research', type: 'BINARY_SETTLEMENT', details: JSON.stringify({ fundingProvenance: 'STANDARD', simulatedOutcome: true, simulationMode: 'forced_win' }) },
  ] });
  assert.equal(rows[0].simulatedOutcome, undefined);
  assert.equal(rows[1].simulatedOutcome, true);
  assert.equal(rows[1].simulationMode, 'forced_win');
  assert.equal(Object.hasOwn(rows[1], 'fundingProvenance'), false);
});

test('conversion Activity retains durable Funding or Spot scope and ignores invalid labels', () => {
  const create = (id, details) => ({ id, type: 'CONVERSION', asset: 'BTC', amount: '0.00001', details: JSON.stringify({ toAsset: 'USDT', outputAmount: '1', ...details }) });
  const rows = readActivities({ activities: [
    create('funding-old', {}),
    create('spot-convert', { accountScope: 'SPOT' }),
    create('unknown-convert', { accountScope: 'MARGIN' }),
  ] });
  assert.equal(rows[0].conversion.accountScope, 'MAIN');
  assert.equal(rows[1].conversion.accountScope, 'SPOT');
  assert.equal(rows[2].conversion.accountScope, undefined);
});

test('ledger-backed activity retains real identity and values', () => {
  const result = readActivities({ activities: [valid] });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'activity-1');
  assert.equal(result[0].ledgerId, 'posting-1');
  assert.equal(result[0].asset, 'ETH');
  assert.equal(result[0].amount, '1');
});


test('activity rejection preserves successful wallet authority', async () => {
  const balances = { ETH: { available: '2', locked: '1', total: '3' } };
  get = async (endpoint) => {
    if (endpoint === '/wallet/me') return { data: balances };
    throw new Error('Activity unavailable');
  };
  const [wallet, activity] = await loadWalletData('/wallet/me', '/wallet/activity');
  assert.equal(wallet.state, 'LIVE');
  assert.equal(wallet.data, balances);
  assert.equal(activity.state, 'ERROR');
  assert.equal(activity.data, null);
});

test('successful malformed activity does not clear balances or become EMPTY', async () => {
  const balances = { ETH: '3' };
  for (const payload of [{}, { activities: null }, [{}], [valid, {}]]) {
    get = async (endpoint) => ({ data: endpoint === '/wallet/me' ? balances : payload });
    const [wallet, activity] = await loadWalletData('/wallet/me', '/wallet/activity');
    assert.equal(wallet.state, 'LIVE');
    assert.equal(wallet.data, balances);
    assert.equal(activity.state, 'ERROR');
    assert.equal(activity.data, null);
  }
});

test('only successful explicit empty activity produces LIVE empty data', async () => {
  for (const payload of [[], { activities: [] }]) {
    get = async (endpoint) => ({ data: endpoint === '/wallet/me' ? { ETH: '3' } : payload });
    const [wallet, activity] = await loadWalletData('/wallet/me', '/wallet/activity');
    assert.equal(wallet.state, 'LIVE');
    assert.equal(activity.state, 'LIVE');
    assert.equal(activity.data.length, 0);
  }
});

test('wallet failure does not revoke successful ledger activity', async () => {
  get = async (endpoint) => {
    if (endpoint === '/wallet/activity') return { data: [valid] };
    throw new Error('Balances unavailable');
  };
  const [wallet, activity] = await loadWalletData('/wallet/me', '/wallet/activity');
  assert.equal(wallet.state, 'ERROR');
  assert.equal(wallet.data, null);
  assert.equal(activity.state, 'LIVE');
  assert.equal(activity.data[0].id, valid.id);
  assert.equal(activity.data[0].ledgerId, valid.ledgerPostingId);
});
