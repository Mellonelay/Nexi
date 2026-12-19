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
  const withdrawalCapabilities = service.slice(service.indexOf('async getWithdrawalCapabilities'), service.indexOf('private hasWithdrawalCapability'));
  assert.ok(withdrawalCapabilities.length > 0, 'withdrawal capability method has a valid source range');
  assert.doesNotMatch(withdrawalCapabilities, /processingMode|providerLive/);
  assert.doesNotMatch(service, /processingMode|completeWithdrawal|settleWithdrawal/);
  assert.match(modal, /aria-label="Review withdrawal"/);
  assert.match(modal, /reviewedFee: selectedCapability\.withdrawalFee/);
  assert.match(modal, /Confirming reserves the amount plus fee for manual review\. No payment is sent by this action\./);
  assert.doesNotMatch(modal, /processingMode|providerLive|External blockchain delivery is unavailable/);
});

test('Admin approval and rejection are the only active withdrawal actions', () => {
  assert.match(admin, /kind: "approve"/);
  assert.match(admin, /kind: "reject"/);
  assert.match(admin, /NEXI does not send an external blockchain payment/);
  assert.doesNotMatch(admin, /paymentVerified|paymentNotSent|completeWithdrawal|kind: "processing"/);
});

test('wallet receipt distinguishes posting-backed approval from approval-only historical activity', () => {
  const wallet = source('frontend/app/dashboard/wallet/page.tsx');
  assert.match(wallet, /function isWithdrawalApprovalPosting/);
  const helperStart = wallet.indexOf('function isWithdrawalApprovalPosting(');
  const helperEnd = wallet.indexOf('function readWithdrawalApproval(', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'posting helper has a valid source range');
  const helper = wallet.slice(helperStart, helperEnd);
  assert.match(helper, /item\.type === "WITHDRAWAL"/);
  assert.match(helper, /item\.referenceType === "GATE2_WITHDRAWAL_APPROVAL"/);
  assert.match(helper, /posting\.referenceId === item\.referenceId/);
  assert.match(helper, /posting\.referenceType === "GATE2_WITHDRAWAL_APPROVAL"/);
  assert.match(helper, /posting\.kind === "SETTLEMENT"/);
  assert.match(wallet, /postings\.find\(\(candidate\) => isWithdrawalApprovalPosting\(item, candidate\)\)/);
  assert.match(wallet, /totalDebit: posting\.amount/);
  assert.match(wallet, /available ledger records do not establish a final internal debit/);
  assert.match(wallet, /label: "Accepted amount"[\s\S]*label: "Configured fee"[\s\S]*label: "Total internal debit"/);
  assert.match(wallet, /\[\['PENDING','Pending'\],\['ACCEPTED'/);
  assert.match(wallet, /status === 'PENDING_REVIEW'\) return 'PENDING'/);
});
