import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = (path) => readFileSync(resolve(import.meta.dirname, '../..', path), 'utf8');
const service = source('backend/src/financial/financial-operations.service.ts');
const modal = source('frontend/app/dashboard/wallet/components/WithdrawModal.tsx');

test('configured manual withdrawal remains available without an automated network provider', () => {
  assert.match(service, /async getWithdrawalCapabilities\(\)[\s\S]*?processingMode: 'MANUAL' as const,[\s\S]*?providerLive: false/);
  assert.match(modal, /processingMode\?:\s*'MANUAL'/);
  assert.match(modal, /selectedCapability.processingMode === 'MANUAL'/);
  assert.match(modal, /Withdrawals are reviewed and processed manually/);
  assert.doesNotMatch(modal, /External blockchain delivery is unavailable/);
});

test('existing internal withdrawal review and original-intent recovery remain available', () => {
  assert.match(modal, /const submit = async \(event: React\.FormEvent\)/);
  assert.match(modal, /persistPendingEconomicIntent\('withdrawal'/);
  assert.match(modal, /recheckUnknownWithdrawal\(unknownIntentKey\)/);
  assert.match(modal, /Review withdrawal request/);
  assert.match(modal, /No payment is sent by this action/);
});
