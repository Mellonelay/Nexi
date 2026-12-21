import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL("../../frontend/app/dashboard/binary/BinaryPageClient.tsx", import.meta.url), 'utf8');
const walletQueries = readFileSync(new URL("../../frontend/app/lib/wallet-queries.ts", import.meta.url), 'utf8');

test('Binary submission is bound to the reviewed configuration version', () => {
  assert.match(source, /configurationVersion:\s*terms\.configurationVersion/);
  assert.match(source, /setReviewedTerms\(\{/);
  assert.match(source, /potentialReturn:\s*potentialReturn/);
  assert.match(source, /configurationVersion:\s*selectedConfigurationVersion/);
  assert.match(source, /configurationVersion:\s*terms\.configurationVersion/);
  assert.match(source, /selectedConfiguration\?\.version/);
});

test('periodic configuration refresh does not invalidate a still-fresh reviewed term snapshot', () => {
  const readinessStart = source.indexOf('const binaryConfigurationAvailable =');
  const readinessEnd = source.indexOf('const binaryConfigurations =', readinessStart);
  const readiness = source.slice(readinessStart, readinessEnd);
  assert.doesNotMatch(readiness, /isFetching/);
  assert.ok(source.includes('staleTime: 30_000'));
  assert.ok(source.includes('refetchInterval: 15_000'));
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
  const labelStart = source.indexOf('function optionWalletBalanceLabel(');
  const labelEnd = source.indexOf('function walletErrorStatus(', labelStart);
  const optionBalanceLabel = source.slice(labelStart, labelEnd);
  assert.ok(optionBalanceLabel.includes("return displaySpendableAmount(balance.available, 'USDT') + ' USDT'"));
  assert.match(source, />Options available<\/dt>/);
  assert.doesNotMatch(optionBalanceLabel, /provenance/i);
  assert.match(source, /visibilitychange/);
  assert.match(source, /if \(!disposed && document.visibilityState === 'visible'\) handleReconnect\(false\)/);
  assert.match(source, /walletOverviewQueryOptions\(/);
  assert.ok(walletQueries.includes("overview: (userId: string | null | undefined) => ['wallet', 'overview', userId, getSessionGeneration()]"));
  assert.match(source, /refreshBinaryConfiguration\(\)/);
});

test('Options result shows unsettled amounts as not settled and scales to dialog width', () => {
  assert.match(source, /label="Realized P\/L" value=\{publicResult \?/);
  assert.match(source, /label="Gross return" value=\{publicResult \?/);
  assert.equal((source.match(/'Not settled'/g) ?? []).length, 2);
  assert.ok(source.includes('grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))]'));
});

test('Options does not depend on unused funding-origin position fields and preserves settlement evidence without the removed result banner', () => {
  assert.doesNotMatch(source, /fundingProvenance|syntheticStake/);
  assert.doesNotMatch(source, /Simulated outcome — not a market-price settlement/);
  assert.match(source, /settlementEvidence: readPositionSettlementEvidence\(row\)/);
});

test('Wallet Activity refreshes after Binary financial lifecycle events', () => {
  const wallet = readFileSync(new URL("../../frontend/app/dashboard/wallet/page.tsx", import.meta.url), 'utf8');
  const providers = readFileSync(new URL("../../frontend/app/providers.tsx", import.meta.url), 'utf8');
  assert.match(providers, /nexi:wallet-authority-changed/);
  assert.match(source, /dispatchEvent\(new Event\('nexi:wallet-authority-changed'\)\)/);
  assert.match(providers, /invalidateWalletAuthority\(queryClient, principal\)/);
  assert.match(walletQueries, /queryKey: walletQueryKeys\.overview\(userId\), exact: true/);
  assert.match(walletQueries, /invalidateQueries\(\{ queryKey: walletQueryKeys\.activity\(userId\) \}\)/);
  assert.match(wallet, /walletQueryKeys.activity\(userId\)/);
});

test('Wallet displays one complete Options balance while retaining historical provenance internally', () => {
  const wallet = readFileSync(new URL("../../frontend/app/dashboard/wallet/page.tsx", import.meta.url), 'utf8');
  assert.match(wallet, /const balances = readScopedWalletBalances\(scopes, targetScope\)/);
  assert.match(wallet, /if \(!balances\.length && !verifiedEmpty\) return \[\]/);
  assert.match(wallet, /\.\.\.walletAssetQuantities\(balances, verifiedEmpty\)/);
  assert.match(wallet, /available: sumVerifiedWalletBalances\(availableValues\)/);
  assert.match(wallet, /locked: sumVerifiedWalletBalances\(lockedValues\)/);
  assert.match(wallet, /total: sumVerifiedWalletBalances\(\[\.\.\.availableValues, \.\.\.lockedValues\]\)/);
  assert.doesNotMatch(wallet, /standardBinaryBalance|Available \(aggregate\)|Synthetic research:/);
});

test('Unused balance subsets are not projected by Public and Admin position views', () => {
  const wallet = readFileSync(new URL("../../frontend/app/dashboard/wallet/page.tsx", import.meta.url), 'utf8');
  const provider = readFileSync(new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url), 'utf8');
  const types = readFileSync(new URL("../../Admin/src/admin/types/index.ts", import.meta.url), 'utf8');
  assert.doesNotMatch(wallet, /optionalSubset|syntheticAvailable|syntheticLocked/);
  assert.doesNotMatch(provider, /fundingProvenance|syntheticStake/);
  assert.doesNotMatch(types, /fundingProvenance|syntheticStake/);
  // Historical journal records remain untouched; no active funding partition is projected.
  assert.doesNotMatch(wallet, /fundingProvenance|syntheticStake/);
  assert.match(wallet, /details\.simulatedOutcome === true/);
});

test('only typed stale configuration conflict releases a Binary intent key', () => {
  assert.match(source, /BINARY_CONFIGURATION_STALE/);
  assert.match(source, /const staleConfiguration = status === 409/);
  assert.match(source, /const rejected = \[400, 401, 403, 404, 422\][^;]*\|\| staleConfiguration/);
  assert.match(source, /if \(key\) void reconcileUnknownSubmission\(key\)/);
});

test('Options uses bounded foreground REST convergence even when a connected socket misses settlement', () => {
  const query = readFileSync(new URL("../../frontend/app/lib/binary-position-queries.ts", import.meta.url), 'utf8');
  const client = source;
  assert.match(query, /refetchInterval: recoverInForeground \? 15_000 : false/);
  assert.match(query, /refetchIntervalInBackground: false/);
  assert.match(client, /awaitingTerminal\(renderTrackedPositionId\)/);
  assert.equal((client.match(/recoverPositionsInForeground,/g) ?? []).length, 2);
});
