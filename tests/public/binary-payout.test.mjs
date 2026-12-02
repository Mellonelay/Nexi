import assert from 'node:assert/strict';
import { test } from 'node:test';
import { binaryPotentialReturn, binaryPayoutPercent } from "../../frontend/app/lib/binary-payout.ts";

test('Options payout uses exact integer-decimal money instead of IEEE754 stake multiplication', () => {
  assert.equal(binaryPotentialReturn('1', '3'), '4');
  assert.equal(binaryPotentialReturn('1000', '3'), '4000');
  assert.equal(binaryPotentialReturn('0.1', '0.2'), '0.12');
  assert.equal(binaryPotentialReturn('0.000000000000000001', '1'), '0.000000000000000002');
  assert.equal(binaryPotentialReturn('1', '0.333333333333333333'), '1.333333333333333333');
  assert.equal(binaryPotentialReturn('1', 0.333333333333333333), '1.3333333333333333');
});

test('Options payout rate display is percent of net-profit multiplier', () => {
  assert.equal(binaryPayoutPercent('3'), '300');
  assert.equal(binaryPayoutPercent('0.75'), '75');
  assert.equal(binaryPayoutPercent('0.12345678'), '12.345678');
});

test('Options preview rejects invalid and negative decimal input', () => {
  assert.equal(binaryPotentialReturn('NaN', '3'), null);
  assert.equal(binaryPotentialReturn('-1', '3'), null);
  assert.equal(binaryPotentialReturn('1', '0'), null);
  assert.equal(binaryPotentialReturn('1', '1e3'), null);
  assert.equal(binaryPotentialReturn('1.1234567890123456789', '3'), null);
});
