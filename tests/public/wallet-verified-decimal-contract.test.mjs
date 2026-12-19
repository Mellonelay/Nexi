import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const helper = resolve(import.meta.dirname, '../../frontend/app/lib/verified-wallet-balance.ts');
const page = readFileSync(resolve(import.meta.dirname, '../../frontend/app/dashboard/wallet/page.tsx'), 'utf8');

test('wallet decimal aggregation preserves exact financial quantities', async () => {
  const { sumVerifiedWalletBalances } = await import(helper);
  assert.equal(sumVerifiedWalletBalances(['0', '0.00000000']), '0');
  assert.equal(sumVerifiedWalletBalances(['1.234567890123456789', '0.000000000000000001']), '1.23456789012345679');
  assert.equal(sumVerifiedWalletBalances(['999999999999999999999.999', '0.001']), '1000000000000000000000');
  assert.equal(sumVerifiedWalletBalances(['001.000', '2.50']), '3.5');
});

test('missing, invalid and negative balances remain unknown rather than confirmed zero', async () => {
  const { sumVerifiedWalletBalances } = await import(helper);
  for (const inputs of [[], [null], [undefined], [''], ['—'], ['NaN'], ['Infinity'], ['-1'], ['0', null], [0], ['3', '0.1e1']]) {
    assert.equal(sumVerifiedWalletBalances(inputs), null, JSON.stringify(inputs));
  }
});

test('wallet account and conversion paths use validated balances without zero fallbacks', () => {
  assert.match(page, /sumVerifiedWalletBalances\(availableValues\)/);
  assert.match(page, /sumVerifiedWalletBalances\(lockedValues\)/);
  assert.match(page, /sumVerifiedWalletBalances\(\[\.\.\.availableValues, \.\.\.lockedValues\]\)/);
  assert.doesNotMatch(page, /String\(asset\.available \?\? ['"]0['"]\)/);
  assert.match(page, /asset\.accountExists && sumVerifiedWalletBalances\(\[asset\.available\]\) !== null/);
});

test('wallet renders no holdings only when the read verifies absence; refresh is not an error', () => {
  assert.doesNotMatch(page, /No holdings in this account scope/);
  assert.match(page, /balance\.state === 'NOT_OPENED' && balance\.accountExists === false/);
  assert.match(page, /ledgerOverview !== null && !ledgerOverview\.has\(symbol\) && market\.category === 'Crypto'/);
  assert.match(page, /activity\.isRefetchError \? 'STALE' : 'LIVE'/);
  assert.doesNotMatch(page, /activity\.isFetching \|\| activity\.isStale/);
  assert.match(page, /id="wallet-asset-search" name="wallet-asset-search"/);
  assert.match(page, /Estimated value unavailable until balances and prices are verified/);
});
