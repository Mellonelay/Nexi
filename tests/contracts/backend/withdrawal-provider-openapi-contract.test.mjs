import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const source = readFileSync(resolve(root, 'backend/src/financial/financial-operations.controller.ts'), 'utf8');
const spec = JSON.parse(readFileSync(resolve(root, 'docs/contracts/openapi.json'), 'utf8'));
const generated = readFileSync(resolve(root, 'shared/contracts/generated/types.gen.ts'), 'utf8');

test('Withdrawal capability producer, OpenAPI and generated Public client expose explicit non-live provider status', () => {
  assert.match(source, /required: \[\"asset\", \"network\", \"networkName\", \"minWithdrawal\", \"maxWithdrawal\", \"withdrawalFee\", \"providerLive\"\]/);
  assert.match(source, /providerLive: \{ type: \"boolean\", enum: \[false\] \}/);
  const row = spec.paths['/financial/withdrawal-capabilities'].get.responses['200'].content['application/json'].schema.items;
  assert.ok(row.required.includes('providerLive'));
  assert.equal(row.properties.providerLive.type, 'boolean');
  assert.deepEqual(row.properties.providerLive.enum, [false]);
  assert.match(generated, /export type FinancialOperationsControllerWithdrawalCapabilitiesResponses[\s\S]{0,510}providerLive: false;/);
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
