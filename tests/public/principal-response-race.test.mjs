import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function loadLoanQueries(api, session) {
  const source = readFileSync(new URL("../../frontend/app/lib/loans-queries.ts", import.meta.url), 'utf8').replace(/^import .*;$/gm, '');
  const context = { exports: {}, api, queryOptions: (options) => options, getSessionGeneration: () => session.generation, sessionPrincipalId: () => session.principal };
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText, context);
  return context.exports;
}

test('Loan private reads reject a stale generation before sending a request', async () => {
  const session = { principal: 'user-a', generation: 1 };
  let requests = 0;
  const loans = loadLoanQueries({ get: async () => { requests++; return { data: [] }; } }, session);
  const original = loans.loanRecordsQueryOptions('user-a', true);
  session.generation++;
  const current = loans.loanRecordsQueryOptions('user-a', true);
  assert.notDeepEqual(Array.from(original.queryKey), Array.from(current.queryKey));
  await assert.rejects(original.queryFn({ signal: new AbortController().signal }), /authenticated|session/i);
  assert.equal(requests, 0);
  await current.queryFn({ signal: new AbortController().signal });
  assert.equal(requests, 1);
});

function loadMiningQueryModule(api) {
  const source = readFileSync(new URL("../../frontend/app/lib/mining-queries.ts", import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '');
  const context = { exports: {}, api, queryOptions: (options) => options, getSessionGeneration: () => 1, sessionPrincipalId: () => 'user-a' };
  const output = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(output, context);
  return context.exports;
}

function miningSyncCallbackSource() {
  const source = ts.createSourceFile('mining.tsx', readFileSync(new URL("../../frontend/app/dashboard/mining/page.tsx", import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let callback;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'sync') callback = node.initializer.getText(source);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(callback, 'Mining wallet-session callback exists');
  return callback;
}

test('Mining Query keys isolate subscription, summary and rewards by principal', () => {
  const mining = loadMiningQueryModule({ get: async () => ({ data: [] }) });
  const a = mining.miningPositionsQueryOptions('user-a', '/mining/my/user-a', true);
  const b = mining.miningPositionsQueryOptions('user-b', '/mining/my/user-b', true);
  assert.deepEqual(Array.from(a.queryKey), ['mining', 'account', 'user-a', 'positions', '/mining/my/user-a', 1]);
  assert.deepEqual(Array.from(b.queryKey), ['mining', 'account', 'user-b', 'positions', '/mining/my/user-b', 1]);
  assert.notDeepEqual(Array.from(a.queryKey), Array.from(b.queryKey));
  assert.equal(mining.miningPositionsQueryOptions(null, null, false).enabled, false);
  assert.deepEqual(Array.from(mining.miningSummaryQueryOptions('user-a', true).queryKey), ['mining', 'account', 'user-a', 'summary', 1]);
  assert.deepEqual(Array.from(mining.miningRewardsQueryOptions('user-a', true).queryKey), ['mining', 'account', 'user-a', 'rewards', 1]);
});

test('Mining GET owners pass TanStack AbortSignal through to the API transport', async () => {
  let observed;
  const mining = loadMiningQueryModule({
    get: async (endpoint, options) => { observed = { endpoint, options }; return { data: [] }; },
  });
  const query = mining.miningPositionsQueryOptions('user-a', '/mining/my/user-a', true);
  const signal = new AbortController().signal;
  await query.queryFn({ signal });
  assert.equal(observed.endpoint, '/mining/my/user-a');
  assert.equal(observed.options.signal, signal);
  assert.equal(query.retry, false);
});

test('Mining keeps cached read values explicitly stale and disables financial actions', () => {
  const mining = loadMiningQueryModule({ get: async () => ({ data: [] }) });
  assert.equal(mining.miningReadState([{ id: 'last-read' }], false, true), 'STALE');
  assert.equal(mining.miningReadState(undefined, false, true), 'ERROR');
  assert.equal(mining.miningReadState(undefined, true, false), 'LOADING');
  assert.equal(mining.miningPositionActionsEnabled('STALE'), false);
  assert.equal(mining.miningPositionActionsEnabled('LIVE'), true);
});

test('Mining logout cancels and removes only the previous principal query scope', () => {
  const mining = loadMiningQueryModule({ get: async () => ({ data: [] }) });
  let cache = [
    mining.miningPositionsQueryOptions('user-a', '/mining/my/user-a', true).queryKey,
    mining.miningSummaryQueryOptions('user-a', true).queryKey,
    mining.miningRewardsQueryOptions('user-a', true).queryKey,
    mining.miningPositionsQueryOptions('user-b', '/mining/my/user-b', true).queryKey,
    mining.miningPlansQueryOptions('/mining/plans').queryKey,
  ];
  const cancelled = [];
  const removed = [];
  const queryClient = {
    cancelQueries: ({ queryKey }) => { cancelled.push(Array.from(queryKey)); },
    removeQueries: ({ queryKey }) => {
      removed.push(Array.from(queryKey));
      const prefix = Array.from(queryKey);
      cache = cache.filter((key) => !prefix.every((part, index) => key[index] === part));
    },
  };
  const setters = ['setSessionGeneration', 'setSelectedPlanId', 'setReviewedFingerprint', 'setAmount', 'setMessage', 'setStage', 'setUnknownSubscriptionKey', 'setUserId', 'setSessionChecked'];
  const context = {
    exports: {}, queryClient, miningQueryKeys: mining.miningQueryKeys, previousGeneration: { current: 1 }, getSessionGeneration: () => 2, previousUserId: { current: 'user-a' },
    sessionPrincipalId: () => null,
    readPendingEconomicIntent: () => null,
    pendingSubscription: { current: { key: 'unresolved' } },
  };
  for (const name of setters) context[name] = () => {};
  const output = ts.transpileModule('exports.sync = ' + miningSyncCallbackSource() + ';', {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(output, context);
  context.exports.sync();
  assert.deepEqual(cancelled, [['mining', 'account', 'user-a']]);
  assert.deepEqual(removed, [['mining', 'account', 'user-a']]);
  assert.equal(cache.some((key) => key[2] === 'user-a'), false);
  assert.equal(cache.some((key) => key[2] === 'user-b'), true);
  assert.equal(cache.some((key) => key[1] === 'plans'), true);
});

test('binary clears private snapshots when the wallet principal changes', () => {
  const source = ts.createSourceFile('binary.tsx', readFileSync(new URL("../../frontend/app/dashboard/binary/BinaryPageClient.tsx", import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let sync;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'sync') sync = node.initializer.getText(source);
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(sync, 'Binary session sync callback exists');

  let principal = 'user-b';
  const writes = [];
  const context = {
    exports: {},
    previousUserId: { current: 'user-a' }, previousGeneration: { current: 1 }, getSessionGeneration: () => 2,
    setSessionGeneration: () => {}, setReviewedTerms: () => {}, submissionLock: { current: false },
    queryClient: { cancelQueries: () => {}, removeQueries: () => {} },
    positionSnapshotRequest: { current: 0 }, positionSocketRevision: { reset: () => {} },
    acceptedTermsReadbackAttempts: { current: new Set(['user-a:ETH/USDT:60:4']) },
    latestPositionEventRevision: { current: new Map() }, terminalPositionIds: { current: new Set() },
    pendingBinaryIntent: { current: null }, readPendingEconomicIntent: () => null,
    sessionPrincipalId: () => principal,
  };
  for (const name of ['setActivePositions', 'setHistory', 'setSelectedResult', 'setSelectedChartTradeId', 'setSelectedLiveStatusPositionId', 'setConfirmationOpen', 'setReviewedTerms', 'setFundingOpen', 'setState', 'setTrackedPositionId', 'setUnknownBinaryIntentKey', 'setUserId']) {
    context[name] = (value) => writes.push({ name, value });
  }
  vm.runInNewContext(ts.transpileModule(`exports.sync = ${sync};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, context);

  context.exports.sync();
  assert.equal(context.acceptedTermsReadbackAttempts.current.size, 0, 'principal changes clear accepted-terms readback attempts');
  assert.ok(source.text.includes('walletOverviewQueryOptions('), 'Binary page uses the shared wallet Query owner');
  assert.deepEqual(writes.slice(0, 9).map(({ name, value }) => [name, Array.isArray(value) ? Array.from(value) : value]), [
    ['setActivePositions', []], ['setHistory', []], ['setSelectedResult', null],
    ['setSelectedChartTradeId', null], ['setSelectedLiveStatusPositionId', null],
    ['setConfirmationOpen', false], ['setReviewedTerms', null], ['setFundingOpen', false], ['setState', 'DRAFT'],
  ]);
  assert.deepEqual(writes.at(-1), { name: 'setUserId', value: 'user-b' });
});

test('Spot order owner restores the pending intent on mount and fences same-principal re-login', () => {
  const source = readFileSync(new URL("../../frontend/app/dashboard/spot/SpotPageClient.tsx", import.meta.url), 'utf8');
  const hook = source.slice(source.indexOf('function useSpotOrderState('), source.indexOf('// Joined fields supplied'));
  assert.match(hook, /setIntentOwner\(\{ userId, generation: sessionGeneration \}\)/);
  assert.match(hook, /readPendingEconomicIntent\('spot-order', userId\)/);
  assert.match(hook, /\[userId, sessionGeneration\]/);
  assert.match(hook, /getSessionGeneration\(\) === sessionGeneration/);
  assert.match(hook, /if \(!isCurrentSpotSession\(\)\) return;/);
  assert.match(hook, /if \(isCurrentSpotSession\(\)\) orderSubmissionLock.current = false/);
  assert.match(hook, /const ready = ownerReady &&/);
  assert.match(hook, /confirmationOpen: ownerReady && confirmationOpen/);
});
