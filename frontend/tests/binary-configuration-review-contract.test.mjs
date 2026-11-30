import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../app/dashboard/binary/BinaryPageClient.tsx', import.meta.url), 'utf8');
const walletQueries = readFileSync(new URL('../app/lib/wallet-queries.ts', import.meta.url), 'utf8');

test('Binary submission is bound to the reviewed configuration version', () => {
  assert.match(source, /configurationVersion:\s*terms\.configurationVersion/);
  assert.match(source, /setReviewedTerms\(\{/);
  assert.match(source, /potentialReturn:\s*potentialReturn/);
  assert.match(source, /configurationVersion:\s*selectedConfigurationVersion/);
  assert.match(source, /configurationVersion:\s*terms\.configurationVersion/);
  assert.match(source, /selectedConfiguration\?\.version/);
});

test('stale configuration conflict requires a new review and never retries automatically', () => {
  assert.match(source, /status === 409/);
  assert.match(source, /configurationVersion: terms\.configurationVersion/);
  assert.match(source, /currentVersion !== terms\.configurationVersion/);
  assert.match(source, /configurationVersion: terms\.configurationVersion \}/);
  assert.match(source, /Options terms changed\. Review the updated payout and return before submitting again\./);
  assert.match(source, /refreshBinaryConfiguration\(\)/);
});

test('configuration and wallet projections recover on visibility and lifecycle events', () => {
  assert.match(source, /nexi:wallet-authority-changed/);
  assert.ok(source.includes("queryKey: ['public', 'binary', 'configuration', userId ?? 'anonymous', sessionGeneration]"));
  assert.ok(source.includes("api.get<BinaryControllerGetConfigResponse>('/binary/config', { signal })"));
  assert.match(source, /syntheticAvailable/);
  assert.match(source, /visibilitychange/);
  assert.match(source, /if \(!disposed && document.visibilityState === 'visible'\) handleReconnect\(false\)/);
  assert.match(source, /walletOverviewQueryOptions\(/);
  assert.ok(walletQueries.includes("overview: (userId: string | null | undefined) => ['wallet', 'overview', userId, getSessionGeneration()]"));
  assert.match(source, /refreshBinaryConfiguration\(\)/);
});

test('simulated outcome provenance is shown only with the canonical marker', () => {
  assert.match(source, /fundingProvenance === 'SYNTHETIC'/);
  assert.match(source, /Synthetic research position/);
  assert.match(source, /Synthetic research funds/);
  assert.match(source, /source === 'nexi-sandbox-simulation'/);
  assert.match(source, /Simulated research outcome/);
  assert.match(source, /planned \{position\.sandboxSimulation\.plannedResult\}/);
});

test('Wallet Activity refreshes after Binary financial lifecycle events', () => {
  const wallet = readFileSync(new URL('../app/dashboard/wallet/page.tsx', import.meta.url), 'utf8');
  const providers = readFileSync(new URL('../app/providers.tsx', import.meta.url), 'utf8');
  assert.match(providers, /nexi:wallet-authority-changed/);
  assert.match(providers, /invalidateQueries\(\{ queryKey: walletQueryKeys.all \}\)/);
  assert.match(wallet, /walletQueryKeys.activity\(userId\)/);
});

test('Wallet Binary tab separates synthetic subsets from aggregate account balances', () => {
  const wallet = readFileSync(new URL('../app/dashboard/wallet/page.tsx', import.meta.url), 'utf8');
  assert.match(wallet, /optionalSubset\(balances, 'syntheticAvailable'\)/);
  assert.match(wallet, /Available \(aggregate\)/);
  assert.match(wallet, /Synthetic research:/);
});

test('mixed-funded Binary positions retain their distinct provenance and synthetic portion', () => {
  assert.match(source, /'STANDARD' \| 'SYNTHETIC' \| 'MIXED'/);
  assert.match(source, /row\.fundingProvenance === 'MIXED' \? row\.fundingProvenance/);
  assert.match(source, /syntheticStake: financialDecimal\(row\.syntheticStake\)/);
  assert.match(source, /Mixed funding/);
  assert.match(source, /position\.syntheticStake !== null/);
  assert.match(source, /fundingProvenance === 'SYNTHETIC' && isSimulatedOutcome/);
});


test('only typed stale configuration conflict releases a Binary intent key', () => {
  assert.match(source, /BINARY_CONFIGURATION_STALE/);
  assert.match(source, /const staleConfiguration = status === 409/);
  assert.match(source, /const rejected = \[400, 401, 403, 404, 422\][^;]*\|\| staleConfiguration/);
  assert.match(source, /if \(key\) void reconcileUnknownSubmission\(key\)/);
});
