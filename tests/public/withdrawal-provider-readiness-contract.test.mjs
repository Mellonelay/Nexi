import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const source = (path) => readFileSync(resolve(import.meta.dirname, '../..', path), 'utf8');
const service = source('backend/src/financial/financial-operations.service.ts');
const modal = source('frontend/app/dashboard/wallet/components/WithdrawModal.tsx');

test('configured withdrawal review does not advertise a live external network provider', () => {
  assert.match(service, /async getWithdrawalCapabilities\(\)[\s\S]*?withdrawalFee: String\(row\.withdrawalFee\),[\s\S]{0,180}providerLive: false/);
  assert.match(modal, /providerLive\?:\s*boolean/);
  assert.match(modal, /selectedCapability\?\.providerLive === true/);
  assert.match(modal, /External blockchain delivery is unavailable/);
});

test('existing internal withdrawal review and original-intent recovery remain available', () => {
  assert.match(modal, /const submit = async \(event: React\.FormEvent\)/);
  assert.match(modal, /persistPendingEconomicIntent\('withdrawal'/);
  assert.match(modal, /recheckUnknownWithdrawal\(unknownIntentKey\)/);
  assert.match(modal, /Review withdrawal request/);
  assert.match(modal, /not broadcast a blockchain transaction/);
});
