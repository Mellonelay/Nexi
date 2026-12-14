import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p) => readFileSync(resolve(import.meta.dirname, '../..', p), 'utf8');
const modal = read('frontend/app/dashboard/wallet/components/DepositModal.tsx');
const service = read('backend/src/financial/financial-operations.service.ts');

test('configured Deposit destinations are loaded without an automated-provider availability gate', () => {
  assert.match(service, /async getDepositDestinations\(\)/);
  assert.match(service, /listDepositDestinations\(\)/);
  assert.doesNotMatch(service.slice(service.indexOf('async getDepositDestinations'), service.indexOf('async getWithdrawalCapabilities')), /providerLive/);
});

test('manual Deposit retains QR, copy, amount, receipt and claim submission controls for configured test data', () => {
  for (const pattern of [/QRCodeSVG/, /navigator\.clipboard\.writeText/, /setAmount\(/, /setProof\(/, /submitDepositClaim/])
    assert.match(modal, pattern);
  assert.doesNotMatch(modal, /destinationOperational|providerLive|Deposit destination is not operational/);
});
