import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = (path) => readFileSync(resolve(import.meta.dirname, '../..', path), 'utf8');
const service = source('backend/src/financial/financial-operations.service.ts');
const modal = source('frontend/app/dashboard/wallet/components/WithdrawModal.tsx');
const admin = source('Admin/src/routes/withdrawals.tsx');

test('withdrawal submission reserves the accepted amount and configured fee for one Admin decision', () => {
  assert.match(service, /reserveWithdrawal\(/);
  assert.doesNotMatch(service, /processingMode|providerLive|completeWithdrawal|settleWithdrawal/);
  assert.match(modal, /No external blockchain payment is sent by NEXI/);
  assert.match(modal, /Admin review/);
  assert.doesNotMatch(modal, /processingMode|providerLive|External blockchain delivery is unavailable/);
});

test('Admin approval and rejection are the only active withdrawal actions', () => {
  assert.match(admin, /kind: "approve"/);
  assert.match(admin, /kind: "reject"/);
  assert.match(admin, /No external blockchain payment/);
  assert.doesNotMatch(admin, /paymentVerified|paymentNotSent|completeWithdrawal|kind: "processing"/);
});
