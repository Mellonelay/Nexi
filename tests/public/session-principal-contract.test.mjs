import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const adapter = await readFile(new URL("../../frontend/app/lib/wallet-auth.ts", import.meta.url), 'utf8');
const authSession = await readFile(new URL("../../frontend/app/lib/auth-session.ts", import.meta.url), 'utf8');
const ownershipConsumers = await Promise.all([
  'wallet',
  'mining',
  'loans',
  'settings',
  'messages',
].map((name) => readFile(new URL(`../app/dashboard/${name}/page.tsx`, new URL("../../frontend/tests/session-principal-contract.test.mjs", import.meta.url).href), 'utf8')));

test('ownership-guarded consumers derive transport identity from the JWT subject', () => {
  assert.match(adapter, /export function sessionPrincipalId\(\): string \| null/);
  assert.match(adapter, /return getAccessTokenPrincipalId\(\)/);
  assert.match(authSession, /export function getAccessTokenPrincipalId\(/);
  assert.match(authSession, /payload\.sub/);
  for (const source of ownershipConsumers) assert.match(source, /sessionPrincipalId/);
});
