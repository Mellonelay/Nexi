import test from 'node:test';
import assert from 'node:assert/strict';
import { financialRejectionMessage } from "../../frontend/app/lib/financial-rejection.ts";
test('financial rejection maps known business reasons without exposing internal payloads', () => {
  assert.match(financialRejectionMessage('transfer', {response:{status:400,data:{message:'Insufficient available funds'}}}), /Insufficient available balance in the source account/);
  assert.doesNotMatch(financialRejectionMessage('spot', {response:{status:400,data:{message:'internal diagnostic 1234'}}}), /internal diagnostic/);
});
