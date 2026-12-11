import assert from 'node:assert/strict';
import test from 'node:test';
import { sumVerifiedWalletBalances } from "../../frontend/app/lib/verified-wallet-balance.ts";

test('unified portfolio totals preserve exact decimal values', () => {
  assert.equal(sumVerifiedWalletBalances(['12.000000000000000001','4.25']), '16.250000000000000001');
});
test('missing account projections do not become confirmed zero', () => {
  assert.equal(sumVerifiedWalletBalances(['12', undefined]), null);
  assert.equal(sumVerifiedWalletBalances([]), null);
});
test('explicit zeros remain exact while invalid negative values fail closed', () => {
  assert.equal(sumVerifiedWalletBalances(['0','0.00']), '0');
  assert.equal(sumVerifiedWalletBalances(['2','-3']), null);
});
