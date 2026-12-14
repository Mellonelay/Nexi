import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const source = readFileSync(resolve(root, 'backend/src/financial/financial-operations.controller.ts'), 'utf8');
const spec = JSON.parse(readFileSync(resolve(root, 'docs/contracts/openapi.json'), 'utf8'));
const generated = readFileSync(resolve(root, 'shared/contracts/generated/types.gen.ts'), 'utf8');

test('Withdrawal capability and generated client explicitly distinguish manual processing from provider integration', () => {
  const row = spec.paths['/financial/withdrawal-capabilities'].get.responses['200'].content['application/json'].schema.items;
  assert.ok(row.required.includes('processingMode'));
  assert.deepEqual(row.properties.processingMode.enum, ['MANUAL']);
  assert.ok(row.required.includes('providerLive'));
  assert.deepEqual(row.properties.providerLive.enum, [false]);
  assert.equal(row.properties.providerLive.deprecated, true);
  assert.match(source, /processingMode: \{ type: "string", enum: \["MANUAL"\] \}/);
  assert.match(generated, /export type FinancialOperationsControllerWithdrawalCapabilitiesResponses[\s\S]{0,900}processingMode: 'MANUAL';/);
});

test('Admin manual completion and unpaid failure require attributable evidence and original command identity', () => {
  const complete = spec.paths['/admin/withdrawals/{id}/complete'].post;
  const fail = spec.paths['/admin/withdrawals/{id}/fail'].post;
  const schema = operation => spec.components.schemas[operation.requestBody.content['application/json'].schema.$ref.split('/').at(-1)];
  const payment = schema(complete);
  for (const field of ['asset','network','address','amount','txHash','paymentVerified','reason','idempotencyKey'])
    assert.ok(payment.required.includes(field), field);
  assert.deepEqual(payment.properties.paymentVerified.enum, [true]);
  assert.deepEqual(schema(fail).properties.paymentNotSent.enum, [true]);
  assert.ok(schema(fail).required.includes('paymentNotSent'));
  assert.ok(complete.responses['201']);
  assert.ok(complete.responses['409']);
  assert.match(generated, /export type AdminWithdrawalCompletionDto/);
  assert.match(generated, /export type AdminWithdrawalFailureDto/);
});

test('Deposit configured-only destinations retain explicit OpenAPI and generated client fields', () => {
  assert.match(source, /@ApiOkResponse\(\{[\s\S]{0,1500}providerLive: \{ type: \"boolean\", enum: \[false\] \}/);
  const schema = spec.paths['/financial/deposit-destinations'].get.responses['200'].content['application/json'].schema.items;
  assert.ok(schema.required.includes('depositAddressId'));
  assert.ok(schema.required.includes('address'));
  assert.ok(schema.required.includes('providerLive'));
  assert.equal(schema.properties.providerLive.type, 'boolean');
  assert.deepEqual(schema.properties.providerLive.enum, [false]);
  assert.match(generated, /export type FinancialOperationsControllerGetDepositDestinationsResponses[\s\S]{0,900}providerLive: false;/);
});
