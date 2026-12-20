import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const readSpot = (file) => readFile(new URL("../../frontend/app/dashboard/spot/" + file, import.meta.url), 'utf8');
const [page, panels, activity, types] = await Promise.all([
  'SpotPageClient.tsx', 'SpotMarketPanels.tsx', 'SpotActivityArea.tsx', 'spot-workspace-types.ts',
].map(readSpot));

test('Margin positions label quote-denominated collateral separately from borrowed debt', () => {
  assert.ok(page.includes("position.accountPair ?? position.pair ?? 'Pair unavailable'"));
  assert.ok(page.includes("position.collateral} {position.accountQuoteAsset ?? 'unit unavailable'"));
  assert.ok(page.includes("position.debtPrincipal ?? '—'} {position.debtAsset || ''"));
});

test('reference depth validates provider, symbol and REST snapshot sequence before applying updates', () => {
  assert.ok(page.includes("snapshotUpdateId = String(payload.lastUpdateId"));
  assert.ok(page.includes("lastUpdateId = BigInt(snapshotUpdateId)"));
  assert.match(page, /BigInt\(snapshotUpdateId\) < lastUpdateId\) \{ setBookStatus\('CONNECTION_LOST'\); return; \}/);
  assert.match(page, /normalizePair\(String\(payload\.pair \?\? payload\.symbol/);
  assert.match(page, /normalizePair\(String\(event\.providerInstrument/);
  assert.match(page, /updateId <= lastUpdateId/);
  assert.ok(page.includes("socket.on('market.reference.depth', handleDepth)"));
});

test('REST reference trades are bounded, symbol-isolated and merged without erasing newer socket rows', () => {
  const start = page.indexOf('const refreshTrades = (backfill = false) => {');
  const end = page.indexOf('const refreshBook = () => {', start);
  const refresh = page.slice(start, end);

  assert.ok(start >= 0 && end > start);
  assert.match(refresh, /if \(cancelled \|\| request !== tradeRequestSequence\) return;/);
  assert.match(refresh, /normalizePair\(String\(\(row as Record<string, unknown>\)\.pair/);
  assert.match(refresh, /setTrades\(\(current\) => \[\.\.\.current, \.\.\.ordered\]/);
  assert.match(refresh, /if \(revision === tradeRevision\)/);
  assert.match(refresh, /fromId: from\.toString\(\)/);
  assert.match(refresh, /tradeRecoveryAttempts >= 8/);
  assert.match(panels, /Recent trades incomplete/);
  assert.doesNotMatch(refresh, /setTrades\(\[\]\)/);
  assert.match(page, /seenTrades\.has\(trade\.id\)/);
  assert.match(panels, /\.slice\(0, 50\)/);
  assert.match(page, /tradeRevision\+\+/);
});

test('recent trade rows expose quote price, base amount, local time, and Binance maker-side semantics', () => {
  assert.match(panels, /Price \(\{quoteSymbol\}\)/);
  assert.match(panels, /Amount \(\{baseSymbol\}\)/);
  assert.match(panels, /LocalDateTime value=\{trade\.executedAt\} timeStyle="medium"/);
  assert.match(page, /Number\(item\.tradeTime\)/);
  assert.match(page, /item\.side === 'BUY' \|\| item\.maker === false/);
  assert.match(page, /item\.side === 'SELL' \|\| item\.maker === true/);
  assert.match(types, /'STALE' \| 'GAP' \| 'EMPTY' \| 'UNAVAILABLE' \| 'ERROR' \| 'CONNECTION_LOST'/);
  assert.match(panels, /status === 'EMPTY'/);
  assert.doesNotMatch(panels, /Quantity BTC|Bid · USDT|Ask · USDT/);
});

test('reference order-book price and amount share aligned grid tracks while prices retain raw click-to-fill values', () => {
  assert.match(panels, /function SpotOrderBook/);
  assert.match(panels, /nexi-depth-grid grid min-w-0/);
  assert.match(panels, /grid-cols-\[minmax\(0,1fr\)_minmax\(0,1fr\)\]/);
  assert.match(panels, /onClick=\{\(\) => setPrice\(row\.price\)\}/);
  assert.match(panels, /Quantity \{baseSymbol\}/);
  assert.match(panels, /max-w-full min-w-0 break-words text-right/);
});

test('spot order adapter matches the authoritative PlaceOrderDto boundary', () => {
  const start = page.indexOf("api.post('/spot/order'");
  const end = page.indexOf('});', start);
  const orderCall = page.slice(start, end + 3);

  assert.ok(start >= 0 && end > start);
  const prepareStart = page.indexOf('const prepareSpotSubmission =');
  const prepareEnd = page.indexOf('const intent =', prepareStart);
  const intent = page.slice(prepareEnd, page.indexOf(';', prepareEnd));
  assert.ok(prepareStart >= 0 && prepareEnd > prepareStart);
  assert.match(intent, /type: orderType,[\s\S]*amount: amount\.trim\(\),[\s\S]*price: price\.trim\(\)/);
  assert.match(page.slice(page.lastIndexOf('const prepared =', start), start), /prepareSpotSubmission\(userId\)/);
  assert.match(orderCall, /\.\.\.prepared\.intent, idempotencyKey: prepared\.submittedKey/);
  assert.doesNotMatch(orderCall, /userId,/);
  assert.doesNotMatch(orderCall, /amount: Number\(amount\)/);
});

test('owned Spot activity displays authenticated actual fees as exact amount-unit strings', () => {
  const service = readFileSync(new URL("../../backend/src/spot/spot.service.ts", import.meta.url), "utf8");
  const controller = readFileSync(new URL("../../backend/src/spot/spot.controller.ts", import.meta.url), "utf8");
  assert.match(service, /feePaid:\s*rawFee === null \|\| rawFee === undefined \? null : String\(rawFee\)/);
  assert.match(service, /\.\.\.this\.feeReadback\(order, execution\)/);
  assert.match(service, /const confirmedNoFills = !execution && filled\?\.eq\(0\)/);
  assert.match(service, /execution\.base\.eq\(filled\)/);
  assert.match(service, /listSpotOrdersWithExecutions\(userId, (?:true|false)\)/);
  assert.match(controller, /feePaid: \{ type: "string", nullable: true/);
  assert.match(activity, /const feePaid = row\.feePaid === null \|\| row\.feePaid === undefined \? null : String\(row\.feePaid\)/);
  assert.match(activity, /formatMarketDecimal\(feePaid\)/);
  assert.match(activity, /const feeLabel = historyTab === 'TRADES' \? 'Fee paid' : 'Fees paid'/);
  assert.doesNotMatch(activity, /Number\(feePaid\)/);
});

test('Spot cancellation uses its bound order work surface and authenticated readback', () => {
  assert.doesNotMatch(page, /window\.confirm\(/);
  assert.match(page, /title="Confirm Spot cancellation"/);
  assert.ok(page.includes("review.generation !== getSessionGeneration()"));
  assert.ok(page.includes("const row = getCancelableRow(orderId)"));
  assert.ok(page.includes("String(row.reserveScope ?? 'MAIN').toUpperCase() !== 'MARGIN'"));
  assert.ok(page.includes("response.data?.id !== orderId"));
  assert.ok(page.includes("void walletOverviewQuery.refetch()"));
});

test('Margin position and intent readbacks cannot settle into a newer login of the same wallet', () => {
  const margin = page.slice(page.indexOf('function useMarginReadback('), page.indexOf('sessionGeneration: orderSessionGeneration'));
  assert.ok(margin.includes('sessionPrincipalId() === userId'));
  assert.ok(margin.includes('getSessionGeneration() === sessionGeneration'));
  assert.ok(margin.includes('}, [userId, sessionGeneration]);'));
  assert.ok(margin.includes('marginSnapshotOwner.sessionGeneration === sessionGeneration'));
  assert.ok(margin.includes('Boolean(isMarginSnapshotOwnerCurrent && isCurrentMarginSession())'));
  assert.ok(margin.includes('isMarginSnapshotOwnerCurrent ? marginPositions : []'));
  assert.ok(margin.includes('if (!isCurrentMarginSnapshot()) return;'));
  assert.ok(margin.includes('requestUserId === userId && isCurrentMarginSnapshot()'));
  assert.ok(margin.includes('if (isCurrentMarginSnapshot()) {\n        marginSubmissionLock.current = false;'));
});
