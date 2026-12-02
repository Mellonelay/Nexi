import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validBinaryStakeBounds } from "../../Admin/src/admin/data/binary-global-terms.ts";

test('Options terms accept independent whole and fractional stake limits', () => {
  assert.equal(validBinaryStakeBounds('1', '1000'), true);
  assert.equal(validBinaryStakeBounds('1000', '10000'), true);
  assert.equal(validBinaryStakeBounds('0.000000000000000001', '10000'), true);
});

test('Options stake ranges reject negative, inverted and precision-overflow terms', () => {
  for (const [min, max] of [['0','1000'],['10000','1000'],['-1','100'],['1.1234567890123456789','2'],['1','NaN']]) {
    assert.equal(validBinaryStakeBounds(min, max), false, min + ':' + max);
  }
});
