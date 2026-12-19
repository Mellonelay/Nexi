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
].map((name) => readFile(new URL(`../../frontend/app/dashboard/${name}/page.tsx`, import.meta.url), 'utf8')));

test('ownership-guarded consumers derive transport identity from the JWT subject', () => {
  assert.match(adapter, /export function sessionPrincipalId\(\): string \| null/);
  assert.match(adapter, /return getAccessTokenPrincipalId\(\)/);
  assert.match(authSession, /export function getAccessTokenPrincipalId\(/);
  assert.match(authSession, /accessTokenClaims\(token\)\?\.sub/);
  for (const source of ownershipConsumers) assert.match(source, /sessionPrincipalId/);
});

test('SIWE uses the Public account code for profile matching and the JWT subject for transport', async () => {
  const control = await readFile(new URL("../../frontend/app/components/WalletConnectControl.tsx", import.meta.url), 'utf8');
  const backend = await readFile(new URL("../../backend/src/auth/auth.service.ts", import.meta.url), 'utf8');
  assert.match(backend, /sub: user\.id/);
  assert.match(backend, /id: user\.publicId \?\? user\.id/);
  assert.match(adapter, /Authorization: `Bearer \$\{payload\.access_token\}`/);
  assert.match(adapter, /assertWalletProfileIdentity\(publicId, profile, address, chainId\)/);
  assert.doesNotMatch(control, /verifiedPrincipal !== profile\.id/);
  assert.match(control, /setQueryData\(\["user", "me", verifiedPrincipal, verifiedGeneration\]/);
});
