import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const source = readFileSync(resolve(root, 'backend/src/financial/financial-operations.controller.ts'), 'utf8');
const service = readFileSync(resolve(root, 'backend/src/financial/financial-operations.service.ts'), 'utf8');
const adminController = readFileSync(resolve(root, 'backend/src/admin/admin.controller.ts'), 'utf8');
const gateway = readFileSync(resolve(root, 'backend/src/sqlite/sqlite-financial-command.gateway.ts'), 'utf8');
const spec = JSON.parse(readFileSync(resolve(root, 'docs/contracts/openapi.json'), 'utf8'));
const generated = readFileSync(resolve(root, 'shared/contracts/generated/types.gen.ts'), 'utf8');

test('Withdrawal exposes request, capability and final Admin approve/reject operations only', () => {
  assert.equal(spec.paths['/admin/withdrawals/{id}/complete'], undefined);
  assert.equal(spec.paths['/admin/withdrawals/{id}/fail'], undefined);
  assert.equal(spec.paths['/financial/admin/withdrawals/settle'], undefined);
  assert.ok(spec.paths['/admin/withdrawals/{id}/approve']);
  assert.ok(spec.paths['/admin/withdrawals/{id}/reject']);
  const adminRows = spec.paths['/admin/withdrawals'].get.responses['200'].content['application/json'].schema.items;
  assert.equal(adminRows.properties.approvalPostingExists.type, 'boolean');
  assert.match(adminRows.properties.approvalPostingExists.description, /final internal approval debit posting/);
  assert.doesNotMatch(source + service, /AdminWithdrawalCompletionDto|AdminWithdrawalFailureDto|Gate2WithdrawalSettleDto/);
  const capabilities = spec.paths['/financial/withdrawal-capabilities'].get.responses['200'].content['application/json'].schema.items;
  assert.equal(capabilities.properties.processingMode, undefined);
  assert.equal(capabilities.properties.providerLive, undefined);
  assert.match(source, /Approval records the final internal deduction/);
  for (const path of [
    '/admin/withdrawals/{id}/approve',
    '/admin/withdrawals/{id}/reject',
    '/financial/admin/withdrawals/approve',
    '/financial/admin/withdrawals/reject',
  ]) {
    const operation = spec.paths[path]?.post;
    assert.ok(operation, path);
    const success = operation.responses['201'];
    assert.ok(success?.description);
    const schema = success.content['application/json'].schema;
    assert.deepEqual(schema.required, ['withdrawal', 'replayed', 'auditId']);
    assert.equal(schema.properties.replayed.type, 'boolean');
    assert.equal(schema.properties.auditId.nullable, true);
  }
  assert.match(gateway, /approvalPostings\.results\.length !== 1/);
  assert.match(gateway, /withdrawal\.state !== "APPROVED"/);
  assert.match(adminController, /matching internal approval Ledger posting/);
});

test('Deposit destination and manual claim contracts have no automated-provider readiness requirement', () => {
  const schema = spec.paths['/financial/deposit-destinations'].get.responses['200'].content['application/json'].schema.items;
  assert.ok(schema.required.includes('depositAddressId'));
  assert.ok(schema.required.includes('address'));
  assert.equal(schema.properties.providerLive, undefined);

  assert.doesNotMatch(generated, /FinancialOperationsControllerGetDepositDestinationsResponses[\s\S]{0,900}providerLive/);
});
