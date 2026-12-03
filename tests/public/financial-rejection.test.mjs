import test from 'node:test';
import assert from 'node:assert/strict';
import { financialRejectionMessage } from "../../frontend/app/lib/financial-rejection.ts";
test('financial rejection maps known business reasons without exposing internal payloads', () => {
  assert.match(financialRejectionMessage('transfer', {response:{status:400,data:{message:'Insufficient available funds'}}}), /Insufficient available balance in the source account/);
  assert.doesNotMatch(financialRejectionMessage('spot', {response:{status:400,data:{message:'internal diagnostic 1234'}}}), /internal diagnostic/);
});


test('withdrawal rejection distinguishes balance, limits and security without leaking internal messages', () => {
  const failure = (status, message) => ({ response: { status, data: { message } } });
  assert.match(financialRejectionMessage('withdrawal', failure(400, 'Insufficient available funds')), /amount and fee/);
  assert.match(financialRejectionMessage('withdrawal', failure(400, 'Withdrawal amount is outside configured limits')), /current withdrawal limits/);
  assert.match(financialRejectionMessage('withdrawal', failure(401, 'Sensitive action confirmation failed')), /security password/);
  assert.match(financialRejectionMessage('withdrawal', failure(401, 'Invalid MFA token')), /authenticator or recovery code/);
  assert.doesNotMatch(financialRejectionMessage('withdrawal', failure(400, 'internal diagnostic')), /internal diagnostic/);
});
