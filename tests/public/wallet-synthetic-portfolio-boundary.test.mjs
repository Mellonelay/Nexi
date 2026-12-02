import assert from 'node:assert/strict';
import test from 'node:test';
import { standardBinaryBalance } from "../../frontend/app/dashboard/wallet/balance-partitions.mjs";

test('ordinary portfolio projection excludes synthetic Binary available and locked funds exactly', () => {
  assert.deepEqual(
    standardBinaryBalance({
      available: '12.000000000000000001',
      locked: '4.25',
      syntheticAvailable: '2.000000000000000001',
      syntheticLocked: '1.25',
    }),
    { available: '10', locked: '3' },
  );
});

test('unpartitioned legacy Binary balances are not treated as ordinary portfolio value', () => {
  assert.equal(standardBinaryBalance({ available: '12', locked: '0' }), null);
});

test('inconsistent synthetic partition fails closed', () => {
  assert.throws(
    () => standardBinaryBalance({
      available: '2',
      locked: '0',
      syntheticAvailable: '3',
      syntheticLocked: '0',
    }),
    /exceeds its aggregate balance/,
  );
});
