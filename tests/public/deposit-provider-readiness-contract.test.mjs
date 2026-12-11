import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p) => readFileSync(resolve(import.meta.dirname, '../..', p), 'utf8');
const modal = read('frontend/app/dashboard/wallet/components/DepositModal.tsx');
const service = read('backend/src/financial/financial-operations.service.ts');

test('backend does not certify unverified configured destinations as operational', () => {
  assert.match(service, /async getDepositDestinations\(\)/);
  assert.match(service, /listDepositDestinations\(\)/);
  assert.match(service, /providerLive:\s*false/);
});

test('deposit QR, copy, and submissions require explicit operational provider capability', () => {
  assert.match(modal, /providerLive\?:\s*boolean/);
  assert.match(modal, /const destinationOperational = destination\?\.providerLive === true/);
  assert.match(modal, /if \(!destinationOperational \|\| !destination\?\.address\) return/);
  assert.match(modal, /if \(busy \|\| !destinationOperational \|\| !destination \|\| !proof \|\| !withinClaimLimits\) return/);
  assert.match(modal, /\{destinationOperational \? \(/);
  assert.match(modal, /\{destinationOperational && \(/);
  assert.match(modal, /disabled=\{busy \|\| !destinationOperational \|\| !proof \|\| !withinClaimLimits\}/);
  assert.match(modal, /Deposit destination is not operational/);
});
