import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { ASSET_REGISTRY, findAsset, assetIconPath } from "../../frontend/app/lib/asset-registry.ts";
import { applyMarketSnapshot, applyMarketTick, marketCatalog } from "../../frontend/app/lib/market-catalog.ts";
import { finiteMarketNumber, normalizeCandle, marketDisplayStatus } from "../../frontend/app/lib/market-data.ts";
import { simpleMovingAverage, exponentialMovingAverage, bollingerBands, relativeStrengthIndex, movingAverageConvergenceDivergence } from "../../frontend/app/lib/market-indicators.ts";
import { instrumentFromMarketPair, instrumentFromPair, normalizePair } from "../../frontend/app/state/active-instrument.ts";
import { binaryOrderReady } from "../../frontend/app/lib/trading-states.ts";

const read = (path) => readFileSync(new URL('../../frontend/app/' + path, import.meta.url), 'utf8');

test('all 53 assets remain discoverable without prices and share one route identity', () => {
  const catalog = marketCatalog();
  assert.equal(catalog.length, 53);
  assert.equal(new Set(catalog.map((row) => row.assetId)).size, 53);
  for (const row of catalog) {
    assert.equal(row.price, null);
    assert.equal(row.change, null);
    assert.equal(row.dataState, 'UNAVAILABLE');
    assert.equal(row.source, 'fallback');
    const asset = findAsset(row.assetId);
    assert.ok(existsSync(new URL('../../frontend/public' + assetIconPath(asset), import.meta.url)));
    const fromQuote = instrumentFromMarketPair(row);
    const fromRoute = instrumentFromPair(normalizePair(fromQuote.pair));
    assert.equal(fromRoute.assetId, row.assetId);
    assert.equal(fromRoute.pair, fromQuote.pair);
    assert.equal(fromQuote.precision, asset.precision);
  }
  for (const asset of ASSET_REGISTRY) assert.equal(findAsset(asset.pair)?.id, asset.id);
  assert.equal(normalizePair('AAPL.US/USDT'), 'AAPLUSDT');
  assert.equal(normalizePair('EURUSD/USDT'), 'EURUSD');
  assert.equal(normalizePair('XAUUSD/USDT'), 'XAUUSD');
});

test('quote/candle adapters never coerce missing observations into zero', () => {
  for (const value of [null, undefined, '', ' ', false, {}, Infinity]) assert.equal(finiteMarketNumber(value), null);
  assert.equal(finiteMarketNumber('0'), 0);
  const row = marketCatalog([{ symbol: 'BTCUSDT', lastPrice: '100', priceChangePercent: null, volume: null, high: null, low: null, marketCap: null }])[0];
  assert.equal(row.price, 100);
  for (const key of ['change', 'vol', 'high', 'low', 'marketCap']) assert.equal(row[key], null);
  assert.equal(normalizeCandle({ time: 1, open: null, high: 2, low: 0, close: 1 }), null);
  const stale = marketCatalog([{ symbol: 'ETHUSDT', lastPrice: '100', dataState: 'STALE' }]).find((item) => item.displaySymbol === 'ETH');
  assert.equal(instrumentFromMarketPair(stale).price, null);

  const closed = marketCatalog([{ symbol: 'EURUSD', lastPrice: '1.14859', state: 'UNAVAILABLE', sessionState: 'CLOSED', reason: 'MARKET_CLOSED' }]).find((item) => item.displaySymbol === 'EURUSD');
  assert.equal(closed.price, 1.14859);
  assert.equal(closed.sessionState, 'CLOSED');
  assert.equal(marketDisplayStatus(closed.dataState, closed.sessionState), 'Closed');
  assert.equal(instrumentFromMarketPair(closed).price, 1.14859);
});

test('MA EMA BOLL RSI MACD calculations preserve flat and rising-series semantics', () => {
  const candles = Array.from({ length: 60 }, (_, i) => ({ time: i + 1, open: 10, high: 10, low: 10, close: 10, volume: 1 }));
  assert.equal(simpleMovingAverage(candles, 20).at(-1).value, 10);
  assert.equal(exponentialMovingAverage(candles, 20).at(-1).value, 10);
  assert.equal(bollingerBands(candles).upper.at(-1).value, 10);
  assert.equal(relativeStrengthIndex(candles), 50);
  assert.equal(movingAverageConvergenceDivergence(candles).histogram, 0);
  assert.equal(relativeStrengthIndex(candles.map((c, i) => ({ ...c, close: i + 1 }))), 100);
  assert.match(read('components/TradingChart.tsx'), /\[activeIndicators, type\]/);
});

test('Options fail closed without both configured stake limits', () => {
  const input = { authenticated: true, backendConfigured: true, optionsAccountActive: true, optionsAvailableBalance: 10, amount: 10, currentPrice: 20, durationEnabled: true, payoutRate: 2 };
  assert.equal(binaryOrderReady(input), false);
  assert.equal(binaryOrderReady({ ...input, minimumAmount: 5, maximumAmount: 20 }), true);
  assert.equal(binaryOrderReady({ ...input, minimumAmount: 20, maximumAmount: 5 }), false);
  assert.equal(binaryOrderReady({ ...input, optionsAccountActive: false, minimumAmount: 5, maximumAmount: 20 }), false);
  assert.equal(binaryOrderReady({ ...input, optionsAvailableBalance: 0, minimumAmount: 5, maximumAmount: 20 }), false);
  assert.equal(binaryOrderReady({ ...input, optionsAvailableBalance: 9.99, minimumAmount: 5, maximumAmount: 20 }), false);
  assert.doesNotMatch(read('dashboard/binary/BinaryPageClient.tsx'), /raw > 1 \? raw \/ 100/);
});

test("Options live card consumes accepted readback and keeps lifecycle truthful", () => {
  const binary = read("dashboard/binary/BinaryPageClient.tsx");
  const helper = read("dashboard/binary/options-live-status.ts");
  const card = read("dashboard/binary/components/OptionsLiveStatusTradingCard.tsx");

  assert.ok(binary.includes("acceptedTerms: normalizeAcceptedTerms(row.acceptedTerms)"));
  assert.ok(binary.includes("acceptedPayoutRateForPosition(inlineLivePosition,normalizePair)"));
  assert.ok(binary.includes("positionReferencePrice(inlineLivePosition.symbol, allMarkets, normalizePair)"));
  assert.ok(binary.includes("tab === 'TRADE' && inlineLivePosition"));
  assert.ok(binary.includes("tab === 'ACTIVE' && inlineLivePosition"));
  assert.ok(helper.includes("t.configurationVersion !== p.configurationVersion"));
  assert.ok(helper.includes('m.dataState !== "LIVE"'));
  assert.ok(helper.includes("expiry <= now && !confirmed"));
  assert.ok(card.includes('label="Current reference"'));
  assert.ok(card.includes('label="Estimated gross return"'));
  assert.ok(card.includes('? "Not settled"'));
  const spec = read("../../tests/integration/public/options-tabs.spec.ts");
  assert.ok(spec.includes("options-chart-frame"));
  assert.ok(spec.includes("original === current"));
  assert.ok(spec.includes("ArrowRight"));
});

test('shared chart uses Lightweight Charts v5 APIs and preserves the interactive lifecycle', () => {
  const chart = read('components/TradingChart.tsx');
  assert.ok(chart.includes('CandlestickSeries,'));
  assert.ok(chart.includes('HistogramSeries,'));
  assert.ok(chart.includes('LineSeries,'));
  for (const series of ['CandlestickSeries', 'HistogramSeries', 'LineSeries']) {
    assert.ok(chart.includes('chart.addSeries(' + series + ','));
  }
  assert.doesNotMatch(chart, /add(?:Candlestick|Histogram|Line)Series/);
  assert.ok(chart.includes('attributionLogo: false'));
  assert.doesNotMatch(chart, /Charts by TradingView|Chart license/);
  assert.ok(read('open-source/page.tsx').includes('https://www.tradingview.com/'));
  assert.equal(chart.split('new ResizeObserver').length - 1, 1);
  assert.ok(chart.includes('resizeObserver.disconnect();'));
  assert.ok(chart.includes('chart.remove();'));
  assert.ok(chart.includes('role="region"'));
  assert.ok(chart.includes('candlestick chart; use arrow keys to inspect history'));
  assert.ok(chart.includes('market area chart; use arrow keys to inspect history'));
  assert.match(chart, /onKeyDown=/);
  assert.ok(!chart.includes('role="img"'));
  for (const invariant of [
    'slice(-500)',
    'candleSeries.update(',
    'candleSeries.setData(candleData)',
    'getVisibleRange()',
    'scrollPosition()',
    'scrollToPosition(rightOffset, false)',
    'setVisibleRange({ from: from as UTCTimestamp, to: to as UTCTimestamp })',
    'fittedKeyRef.current === key',
    'scale.applyOptions({ barSpacing: range.spacing, rightOffset })',
    'const INDICATORS: IndicatorKey[] = ["MA", "EMA", "BOLL", "RSI", "MACD", "VOL"]',
  ]) assert.ok(chart.includes(invariant), 'chart contract retains ' + invariant);
  const realtime = read('components/RealtimeTradingChart.tsx');
  assert.ok(realtime.includes('stream.status === "RECONNECTING"'));
  assert.doesNotMatch(realtime, /marketCandleLineageLabel/);
  assert.doesNotMatch(chart, /Candle data source/);
  assert.ok(chart.includes('historyViewKey === chartKey'));
  assert.ok(chart.includes('unsubscribeVisibleLogicalRangeChange(onVisibleRangeChange)'));
  for (const route of [
    'dashboard/spot/SpotMarketPanels.tsx',
    'dashboard/binary/BinaryPageClient.tsx',
    'dashboard/asset/[symbol]/page.tsx',
  ]) assert.ok(read(route).includes('RealtimeTradingChart'));
  assert.ok(chart.includes('aria-label="Candle open, high, low and close"'));
  for (const [label, field] of [['Open', 'open'], ['High', 'high'], ['Low', 'low'], ['Close', 'close']]) {
    assert.ok(chart.includes('["' + label + '", latest?.' + field + ']'));
  }
});

test('chart recreation and pair changes discard rendered history from the prior chart', () => {
  const chart = read('components/TradingChart.tsx');
  const stream = read('hooks/useRealtimeMarket.ts');
  const cleanup = chart.split('resizeObserver.disconnect();', 2)[1].split('}, [interval]);', 1)[0];
  assert.match(cleanup, /fittedKeyRef\.current = ""/);
  assert.match(cleanup, /renderedKeyRef\.current = ""/);
  assert.match(cleanup, /renderedCandlesRef\.current = \[\]/);
  assert.match(stream, /snapshotKey === streamKey \? snapshot : \{ \.\.\.EMPTY_STREAM_SNAPSHOT, status: "CONNECTING"/);
  assert.match(stream, /setStreamState\(\{ snapshotKey: streamKey, snapshot: status === next.status \? next : \{ \.\.\.next, status \} \}\)/);
  assert.match(stream, /current.snapshotKey !== streamKey/);
  assert.match(stream, /return next === current.snapshot \? current : \{ snapshotKey: streamKey, snapshot: next \}/);
});

test('chart controls follow the plot and Options keeps five config-driven duration boxes', () => {
  const chart = read('components/TradingChart.tsx');
  const spot = read('dashboard/spot/SpotPageClient.tsx');
  const binary = read('dashboard/binary/BinaryPageClient.tsx');
  assert.ok(chart.indexOf('ref={chartContainerRef}') < chart.indexOf('<ChartIndicatorRail activeIndicators={activeIndicators}'));
  assert.doesNotMatch(spot, /showIndicatorControls={false}/);
  assert.ok(chart.includes('showIndicatorControls = type === "spot"'));
  assert.ok(chart.includes('STALE: ["Market data unavailable", "Waiting for a current market update."]'));
  assert.ok(chart.includes('CONNECTION_LOST: ["Reconnecting", "Waiting for the market connection to recover."]'));
  assert.ok(chart.includes('if (!live && !hasHistoricalProvenance) return [];'), "non-live market data without final provider provenance stays hidden");
  const historyOwner = read('components/RealtimeTradingChart.tsx');
  assert.match(historyOwner, /historicalChartRead\(stream, status\)/);
  assert.match(chart, /lastValueVisible: live, priceLineVisible: live/);
  assert.match(chart, /Finalized historical candles only/);
  assert.doesNotMatch(chart, /Showing the last available candles/);
  assert.match(chart, /chartCopy = spotRecoveryCopy \?\? stateCopy/);
  assert.match(chart, /blocksChart = chartCandles.length === 0 && chartCopy/);
  assert.match(chart, /<ChartStatusOverlay blocksChart=\{blocksChart\}[^>]*onRetry=\{canRetry \? onRetry : undefined\}/);
  assert.match(historyOwner, /onRetry=\{type === "spot" \? stream\.retryCandles : undefined\}/);
  // R2 section 7.2 permits an accessible indicator disclosure instead of persistent six-button chrome.
  assert.match(chart, /<details className="nexi-chart-indicators/);
  assert.match(chart, /<summary[^>]*min-h-11[^>]*>\s*Indicators/);
  assert.match(chart, /role="group" aria-label="Chart indicators"/);
  assert.match(chart, /INDICATORS\.map/);
  assert.match(chart, /aria-pressed=\{active\}/);
  assert.ok(binary.includes('repeat(auto-fit, minmax(min(100%, 2.75rem), 1fr))'), 'Options duration choices reflow to fit narrow screens');
  assert.match(binary, /durationOptions\.map/);
  assert.match(binary, /formatDuration\(option\.seconds\)/);
  assert.doesNotMatch(binary, /\[\s*60\s*,\s*300\s*,\s*900\s*,\s*1800\s*,\s*3600\s*\]/);
});

test('wallet totals, action locks and shared sheets preserve source safety boundaries', () => {
  const wallet = read('dashboard/wallet/page.tsx');
  assert.match(wallet, /const balancesAvailable = state === 'LIVE' && valuation\.state === 'LIVE'/);
  assert.match(wallet, /const total = balancesAvailable \? \(concealed \? '\u2022{6}' : valuation\.total\) : '—'/);
  assert.match(wallet, /const available = balancesAvailable \? \(concealed \? '\u2022{6}' : valuation\.available\) : '—'/);
  assert.match(wallet, /const locked = balancesAvailable \? \(concealed \? '\u2022{6}' : valuation\.locked\) : '—'/);
  assert.match(wallet, /payload: state !== 'LIVE' \? null/);
  assert.doesNotMatch(wallet, /freshnessNotice|showing the last available/);
  assert.match(wallet, /actionsReady: state === 'LIVE' && !wallet\.isFetching && !wallet\.isStale/);
  assert.doesNotMatch(wallet, /available \+ locked/);
  for (const name of ['Deposit', 'Withdraw', 'Transfer', 'Convert']) {
    const source = read('dashboard/wallet/components/' + name + 'Modal.tsx');
    assert.match(source, /<ModalSurface/);
    assert.match(source, /submissionLock.current/);
  }
  assert.match(read('components/ModalSurface.tsx'), /@radix-ui\/react-dialog/);
  assert.match(read('components/ModalSurface.tsx'), /onCloseAutoFocus/);
  assert.match(read('components/ModalSurface.tsx'), /nexi-modal-viewport/);
  assert.match(read('components/BottomNav.tsx'), /--nexi-dock-rendered-height/);
  assert.match(read('globals.css'), /--nexi-overlay-height: max\(0px, calc\(var\(--nexi-visible-viewport-height, var\(--nexi-available-height\)\) - var\(--nexi-overlay-clearance\)\)\)/);
  assert.match(read('dashboard/spot/SpotPageClient.tsx'), /socket.on\('disconnect', handleConnectionLoss\)/);
  assert.match(read('dashboard/spot/SpotPageClient.tsx'), /socket.off\('disconnect', handleConnectionLoss\)/);
  assert.match(read('components/BottomNav.tsx'), /grid-cols-5/);
  const chooser = read('components/WalletConnectControl.tsx');
  const dialogClass = chooser.match(/className="(nexi-wallet-chooser[^"]*)"/)?.[1];
  assert.ok(dialogClass);
  assert.doesNotMatch(dialogClass, /(?:^|\s)(?:flex|grid|block|inline-flex|contents)(?:\s|$)/);
  assert.match(read('globals.css'), /dialog\.nexi-wallet-chooser\[open\]\s*\{\s*display:\s*flex;/);
  assert.match(read('globals.css'), /dialog\.nexi-wallet-chooser\[open\][^{]*\{[^}]*overflow-y:\s*auto;/);
  assert.match(chooser, /shrink-0 space-y-1 pr-1/);
  assert.doesNotMatch(dialogClass, /overflow-hidden/);
  assert.match(chooser, /aria-busy=\{busy \|\| undefined\}/);
  assert.match(chooser, /else openWalletChooser\(\)/);
  assert.match(chooser, /if \(isCoinbase && !sameConnector\) return/);
  assert.match(chooser, /if \(step !== "verifying" && step !== "disconnecting"\) \{/);
  assert.match(chooser, /busy \? <LoaderCircle/);
  assert.ok(chooser.includes('max-[359px]:w-11'));
  assert.ok(chooser.includes('max-[359px]:sr-only'));
  const header = read('components/AppHeader.tsx');
  assert.ok(header.includes('relative z-40 flex h-auto min-h-14 w-full max-w-full min-w-0 flex-wrap'));
  assert.match(header, /data-brand-compact/);
  assert.match(header, /ResizeObserver/);
  assert.ok(header.includes('ml-auto flex max-w-full min-w-0 flex-wrap items-center'));
  const deposit = read('dashboard/wallet/components/DepositModal.tsx');
  assert.match(deposit, /destination\.depositAddressId, destination\.network, destination\.address/);
  assert.match(deposit, /await navigator\.clipboard\.writeText\(destination\.address\);\s+if \(!current\(\)\) return;/);
  assert.match(deposit, /copyAttempt\.current \+= 1;/);
  assert.match(deposit, /role="status"[^>]*>\{copied \? "Deposit address copied\."/);
  const convert = read('dashboard/wallet/components/ConvertModal.tsx');
  assert.match(wallet, /ConvertModal.*concealed=\{walletAmountsHidden\}/);
  assert.match(convert, /concealed \? <span aria-label="Amount hidden by privacy mode">/);
  assert.match(convert, /Selected-account balance is hidden by privacy mode/);
  assert.match(convert, /const scopeSufficient = scopeReady && selectedAvailable !== null && decimalAmountWithinBalance\(amount\.trim\(\), selectedAvailable\)/);
  assert.match(convert, /setFeedback\(message\)/);
  assert.doesNotMatch(convert, /setFeedback\(message\);\s*toast\.error\(message\)/);
  assert.match(convert, /toast\.success\('Conversion completed\.'/);
  assert.match(convert, /Conversion outcome is unknown\. Recheck Wallet activity/);
});


test('all 53 discovery rows preserve backend state and monotonic per-symbol realtime sequences', () => {
  const empty = marketCatalog();
  const snapshot = applyMarketSnapshot(empty, { state: 'STALE', data: [
    { symbol: 'BTCUSDT', lastPrice: '101', priceChangePercent: '1.5', volume: '22', provider: 'binance-spot', state: 'STALE', sequence: '10' },
    { symbol: 'AAPLUSDT', lastPrice: '202', priceChangePercent: '-0.4', volume: '33', provider: 'gate', state: 'LIVE', sequence: '5' },
  ] });
  assert.equal(snapshot.length, 53);
  assert.equal(snapshot.find((row) => row.displaySymbol === 'BTC').price, 101);
  assert.equal(snapshot.find((row) => row.displaySymbol === 'BTC').dataState, 'STALE');
  assert.equal(snapshot.find((row) => row.displaySymbol === 'BTC').sequence, '10');
  assert.equal(snapshot.find((row) => row.displaySymbol === 'ETH').price, null);

  const ticked = applyMarketTick(snapshot, { symbol: 'BTCUSDT', price: '103', change: '2.1', vol: '44', provider: 'binance-spot', state: 'LIVE', sequence: '11', timestamp: '2026-09-16T00:00:00Z' });
  assert.equal(ticked.find((row) => row.displaySymbol === 'BTC').price, 103);
  assert.equal(ticked.find((row) => row.displaySymbol === 'BTC').sequence, '11');

  const replayed = applyMarketTick(ticked, { symbol: 'BTCUSDT', price: '99', state: 'LIVE', sequence: '10', timestamp: '2026-09-16T00:00:01Z' });
  assert.equal(replayed.find((row) => row.displaySymbol === 'BTC').price, 103);
  const lateSnapshot = applyMarketSnapshot(replayed, { state: 'LIVE', data: [
    { symbol: 'BTCUSDT', lastPrice: '102', provider: 'binance-spot', state: 'LIVE', sequence: '10' },
  ] });
  assert.equal(lateSnapshot.find((row) => row.displaySymbol === 'BTC').price, 103);
  assert.equal(lateSnapshot.find((row) => row.displaySymbol === 'BTC').sequence, '11');

  const noSequence = applyMarketTick(lateSnapshot, { symbol: 'BTCUSDT', price: '500', state: 'LIVE', timestamp: '2026-09-16T00:00:02Z' });
  assert.equal(noSequence.find((row) => row.displaySymbol === 'BTC').price, 103);
  const staleByCanonicalId = applyMarketTick(lateSnapshot, { canonicalAssetId: 'stock:aapl', price: '203', state: 'STALE', sequence: '6', observedAt: '2026-09-16T00:00:01Z' });
  assert.equal(staleByCanonicalId.find((row) => row.displaySymbol === 'AAPL').price, 203);
  assert.equal(staleByCanonicalId.find((row) => row.displaySymbol === 'AAPL').dataState, 'STALE');
});

test('source keeps the exact mobile product boundary and Operate-mode Quotes surface', () => {
  const nav = read('components/BottomNav.tsx');
  const quotes = read('dashboard/page.tsx');
  assert.match(nav, /label: "Spot\/Margin"/);
  assert.match(nav, /grid-cols-5/);
  assert.doesNotMatch(quotes, /Explore Opportunities/);
  assert.doesNotMatch(quotes, /Markets move fast/);
  assert.match(read('hooks/useMarketData.ts'), /socket\.on\('market_snapshot', handleSnapshot\)/);
  assert.match(read('hooks/useMarketData.ts'), /socket\.on\('market_tick', handleTick\)/);
});


test('market discovery and realtime catalog have one shared provider owner', () => {
  const providers = read('providers.tsx');
  const hook = read('hooks/useMarketData.ts');
  assert.match(providers, /<MarketDataProvider>/);
  assert.match(hook, /createContext<MarketDataValue/);
  assert.match(hook, /useMarketData must be used inside MarketDataProvider/);
  assert.equal((providers.match(/<MarketDataProvider>/g) ?? []).length, 1);
});


test('public financial and market copy does not expose implementation-authority jargon', () => {
  const publicSources = [
    read('dashboard/spot/SpotPageClient.tsx'),
    read('dashboard/wallet/page.tsx'),
    read('dashboard/asset/[symbol]/page.tsx'),
  ].join('\n');
  assert.doesNotMatch(publicSources, /authoritative API/i);
  assert.doesNotMatch(publicSources, /backend-authoritative/i);
  assert.doesNotMatch(publicSources, /approved market asset/i);
  assert.doesNotMatch(publicSources, /market asset is not approved/i);
});

test('Options funding journey preserves intent and preselects the safe wallet transfer', () => {
  const binary = read('dashboard/binary/BinaryPageClient.tsx');
  const wallet = read('dashboard/wallet/page.tsx');
  const transfer = read('dashboard/wallet/components/TransferModal.tsx');
  assert.match(binary, /from: 'options', symbol: normalizedPair, stake: amount, duration: String\(duration\), side: direction/);
  assert.match(binary, /searchParams\.get\('stake'\)/);
  assert.match(binary, /\}, \[normalizedPair, searchParams, selectTab\]\);/, 'Funding return updates the Options ticket when the query changes but the pair stays the same');
  assert.match(binary, /setDuration\(requestedDuration\)/, 'Funding return restores the requested duration before configuration validation');
  assert.match(binary, /optionWalletBalance\.state === 'MISSING_ACCOUNT'\s*\|\| optionWalletBalance\.state === 'ZERO'/);
  assert.match(binary, /if \(account\.accountExists !== true\) return \{ state: 'MISSING_ACCOUNT' \}/);
  assert.match(binary, /Your Options account is not open yet/);
  assert.match(wallet, /back\.set\('stake', stake\)/);
  assert.match(wallet, /Return to Options/);
  assert.match(wallet, /initialDestinationScope=\{optionsFundingDraft \? 'BINARY' : undefined\}/);
  assert.match(wallet, /fundingActionOpened\.current = true;\s*setOptionsFundingDraft\(true\);\s*setCurrency\('USDT'\)/);
  assert.match(wallet, /const selectAction = \(next: Action\) => \{\s*setOptionsFundingDraft\(false\)/);
  assert.match(wallet, /closeWalletAction = \(\) => \{ setAction\(null\); setOptionsFundingDraft\(false\)/);
  assert.match(transfer, /initialDestinationScope \? 'MAIN' : initialSourceScope/);
  assert.match(transfer, /setDestinationScope\(initialDestinationScope \?\?/);
});


test('Options restores an existing cookie session before showing a sign-in prompt', () => {
  const binary = read('dashboard/binary/BinaryPageClient.tsx');
  assert.match(binary, /recoverPublicSession\(\)/);
  assert.match(binary, /sessionChecked/);
  assert.match(binary, /Checking trading session/);
  assert.doesNotMatch(binary, /Verify (your )?wallet/i);
  assert.match(binary, /Sign in to trade/);
});


test('Settings uses client navigation for internal support links and deterministic session timestamps', () => {
  const settings = read('dashboard/settings/page.tsx');
  assert.match(settings, /import Link from [\'"]next\/link[\'"]/);
  assert.equal((settings.match(/<Link[^>]*href="\/dashboard\/support"/g) ?? []).length, 2);
  assert.doesNotMatch(settings, /<a[^>]*href="\/dashboard\/support"/);
  assert.match(settings, /timeZone: [\'"]UTC[\'"], timeZoneName: [\'"]short[\'"]/);
});


test('Options navigation never clears principal-scoped positions without reloading them', () => {
  const source = read('dashboard/binary/BinaryPageClient.tsx');
  const routeEffect = source.split('chartPairRef.current = normalizedPair;', 2)[1].split('}, [normalizedPair, searchParams, selectTab]);', 1)[0];
  assert.doesNotMatch(routeEffect, /setActivePositions\(\[\]\)/);
  assert.doesNotMatch(routeEffect, /setHistory\(\[\]\)/);
  assert.match(source, /if \(previousUserId\.current !== next \|\| previousGeneration\.current !== generation\)/);
  assert.match(source, /setActivePositions\(\[\]\)/);
  assert.match(source, /setHistory\(\[\]\)/);
});

test('trading route shells and failure boundaries preserve native App Router structure', () => {
  const shell = read('components/TradingRouteShell.tsx');
  assert.match(shell, /nexi-trading-page/);
  assert.match(read('dashboard/(trading)/layout.tsx'), /<TradingRouteShell>/);
  assert.doesNotMatch(shell, /use client/);
  for (const [route, client] of [['spot', 'SpotPageClient'], ['binary', 'BinaryPageClient']]) {
    assert.doesNotMatch(read('dashboard/(trading)/' + route + '/page.tsx'), /use client/);
    assert.match(read('dashboard/(trading)/' + route + '/page.tsx'), /<Suspense/);
    assert.match(read('dashboard/(trading)/' + route + '/loading.tsx'), /TradingWorkspaceLoading/);
    assert.match(read('dashboard/(trading)/' + route + '/error.tsx'), /TradingWorkspaceError/);
    assert.equal(existsSync(new URL('../../frontend/app/dashboard/' + route + '/page.tsx', import.meta.url)), false);
    assert.match(read('dashboard/' + route + '/' + client + '.tsx'), /use client/);
  }
  assert.match(read('components/TradingWorkspaceError.tsx'), /verify its status before submitting another/);
});



test('Options uses linked keyboard tabs and retains the mounted Trade panel', () => {
  const source = read('dashboard/binary/BinaryPageClient.tsx');
  assert.ok(source.includes("const BINARY_TABS: readonly BinaryTab[] = ['TRADE', 'ACTIVE', 'HISTORY']"));
  assert.ok(source.includes('role="tablist" aria-label="Options views"'));
  assert.equal((source.match(/role="tab"/g) ?? []).length, 1);
  assert.equal((source.match(/role="tabpanel"/g) ?? []).length, 3);
  assert.ok(source.includes('id={"options-tab-" + panel}'));
  assert.ok(source.includes('aria-controls={"options-panel-" + panel}'));
  for (const name of ['trade', 'active', 'history']) {
    assert.ok(source.includes('id="options-panel-' + name + '"'));
    assert.ok(source.includes('aria-labelledby="options-tab-' + name + '"'));
  }
  assert.ok(source.includes('tabIndex={tab === value ? 0 : -1}'));
  for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) assert.ok(source.includes("event.key === '" + key + "'"));
  assert.ok(source.includes('focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B996FF]'));
  assert.ok(source.includes('const selectTab = useCallback'));
  assert.ok(source.includes('optionPanelRefs.current[current]?.contains(document.activeElement)'));
  assert.ok(source.includes("hidden={tab !== 'TRADE'}"));
  assert.ok(source.includes('<RealtimeTradingChart symbol={chartPair} type="binary"'));
  assert.match(source, /const chartPair = monitoredPosition \? normalizePair\(monitoredPosition.symbol\) : normalizedPair/);
  assert.match(source, /positionContext=\{chartPositionContext\}/);
});

test('Stitch component refinements preserve NEXI data and lifecycle owners', () => {
  const spot = read('dashboard/spot/SpotPageClient.tsx');
  const ticket = read('dashboard/spot/SpotOrderTicket.tsx');
  const activity = read('dashboard/spot/SpotActivityArea.tsx');
  assert.match(spot, /aria-pressed=\{activeSurface === value\}/);
  assert.ok(spot.includes("activeSurface === value ? 'border border-violet-300/70 bg-[var(--nexi-cal-active)] text-white"));
  assert.ok(ticket.includes("orderType === value ? 'border border-[#6D41FF] bg-[#6D41FF]/15 text-white"));
  assert.ok(activity.includes("const fillProgress = statusCode === 'PARTIALLY_FILLED'"));
  assert.ok(activity.includes('role="progressbar" aria-label={`${pair} partial fill`}'));
  assert.ok(activity.includes('compact(filled)} / {compact(String(orderTotal))}'));
  assert.ok(activity.includes('Held for order'));
  assert.ok(spot.includes('Isolated collateral'));
  assert.ok(spot.includes('Borrowed liability'));
  assert.ok(spot.includes('Accrued interest'));

  const wallet = read('dashboard/wallet/page.tsx');
  assert.ok(wallet.includes('const balancesAvailable = state === \'LIVE\' && valuation.state === \'LIVE\''));
  assert.ok(wallet.includes('>{total}{balancesAvailable && <span'));
  assert.ok(wallet.includes('>{available}{balancesAvailable && <span'));
  assert.ok(wallet.includes('>{locked}{balancesAvailable && <span'));
  assert.ok(wallet.includes("category === item ? 'border-[#B996FF] bg-[#2A1742] text-white'"));
  assert.ok(wallet.includes("hideZero ? 'border-[#B996FF] bg-[#2A1742] text-white'"));

  const options = read('dashboard/binary/BinaryPageClient.tsx');
  assert.ok(options.includes('binaryPositionLabel(position, now)'));
  assert.ok(options.includes("tab === value ? 'border-b-2 border-[#6D41FF] text-white' : 'text-[#C3BBD0]'"));
  assert.ok(options.includes('remaining === 0 ? "border-amber-300/25'));
  assert.ok(options.includes("duration === option.seconds ? 'border-[#6D41FF] bg-[#241640]"));
  assert.ok(options.includes('Expiry reached; result pending'));
  assert.ok(options.includes('Result pending'));
  assert.ok(options.includes('position.status === \'WIN\''));
  assert.ok(options.includes('position.status === \'LOSS\''));

  const settings = read('dashboard/settings/page.tsx');
  assert.ok(settings.includes('role="group" aria-label="Language"'));
  assert.ok(settings.includes('aria-pressed={locale===item.code}'));
  assert.ok(settings.includes('aria-pressed={preferences.theme===\'dark\'}'));
  assert.ok(settings.includes('aria-pressed={preferences.theme===\'system\'}'));

  const notifications = read('components/NotificationsPanel.tsx');
  assert.ok(notifications.includes('role="group"'));
  assert.ok(notifications.includes('aria-pressed={category === item}'));
  assert.ok(notifications.includes('focus-visible:outline-[#B996FF]'));
  assert.doesNotMatch(notifications, /role="tablist"/);
});


test('Options exposes an inline live status card from real Active position state', () => {
  const source = read('dashboard/binary/BinaryPageClient.tsx');
  assert.ok(source.includes("tab === 'TRADE' || tab === 'ACTIVE'"));
  assert.ok(source.includes('<OptionsLiveStatusTradingCard position={inlineLivePosition} contextLabel="Live position" statusLabel='));
  assert.ok(source.indexOf('<OptionsLiveStatusTradingCard') > source.indexOf('<RealtimeTradingChart'));
  assert.ok(source.includes('INTERRUPTIBLE_BINARY_STATES.has(liveStatusPositionCandidate.status)'));
  const card = read('dashboard/binary/components/OptionsLiveStatusTradingCard.tsx');
  assert.ok(source.includes('countdown={<PositionCountdown position={inlineLivePosition} now={now} />}'));
  assert.ok(card.includes('aria-label="Options live status"'));
  assert.ok(card.includes('statusLabel'));
  assert.ok(card.includes('pendingSettlement\n              ? "Not settled"'));
  assert.doesNotMatch(card, /Opened \(UTC\)|Expiry \(UTC\)|label="Settlement"/);
  assert.ok(card.includes('<details'));
});

test('Wallet privacy masks all scopes and recovery opens an existing original-operation flow', () => {
  const wallet = read('dashboard/wallet/page.tsx');
  assert.ok(wallet.includes('aria-pressed={concealed}'));
  assert.ok(wallet.includes("concealed && exact !== '—' ? '••••••'"));
  assert.ok(wallet.includes('concealed={walletAmountsHidden}'));
  assert.ok(wallet.includes('readPendingEconomicIntent(intentKind, principal)'));
  const recovery = read('dashboard/wallet/components/WalletRecoveryCard.tsx');
  assert.ok(recovery.includes('Check an earlier operation'));
  assert.ok(recovery.includes('No new operation is sent from this card.'));
  assert.ok(recovery.includes('onClick={() => onSelect(action)}'));
  assert.ok(wallet.includes('WalletRecoveryCard actions={pendingWalletRecoveries}'));
  const transfer = read('dashboard/wallet/components/TransferModal.tsx');
  assert.ok(transfer.includes('Amount hidden by privacy mode'));
  assert.ok(wallet.includes('availableByScope={transferBalances}'));
  assert.ok(transfer.includes('availableByScope[sourceScope]'));
});

test('unsupported Spot TP/SL does not expose an unusable configurator', () => {
  const spot = read('dashboard/spot/SpotPageClient.tsx');
  assert.doesNotMatch(spot, /configureTpSl|tpSlState|setTpSlState/);
  assert.ok(read('dashboard/spot/SpotOrderTicket.tsx').includes('Take-profit and stop-loss are unavailable for Spot orders.'));
  assert.ok(spot.includes('currentPrice !== null && spotOrderReady({'));
});

test('R2 chart fit is scheduled after native layout and does not follow resize density', () => {
  const chart = read('components/TradingChart.tsx');
  const fit = chart.slice(chart.indexOf('const scheduleInitialFit ='), chart.indexOf('const resize ='));
  assert.match(fit, /requestAnimationFrame/);
  assert.match(fit, /fittedKeyRef\.current === key/);
  assert.match(fit, /initialChartLogicalRange\(bars.length, scale.width\(\), profile, lastPriceIndex\)/);
  assert.match(fit, /subscribeSizeChange\(onScaleSizeChange\)/);
  assert.match(fit, /generation !== fitGenerationRef\.current/);
  assert.match(fit, /measuredLayout !== layoutGeneration/);
  assert.match(fit, /scale\.timeToIndex/);
  assert.match(fit, /scale\.applyOptions\(\{ barSpacing: range.spacing, rightOffset \}\)/);
  assert.doesNotMatch(fit, /scale\.setVisibleLogicalRange\(/);
  assert.match(chart, /unsubscribeSizeChange\(onScaleSizeChange\)/);
  assert.match(chart, /scheduleInitialFitRef\.current\?\.\(\)/);
  assert.doesNotMatch(chart, /setDensityProfile|\[densitySpacing\]/);
  assert.match(chart, /hidden min-w-0 items-center gap-3 overflow-x-auto whitespace-nowrap py-1 md:flex/);
  assert.match(chart, /aria-pressed=\{active\} onClick=\{\(event\) => \{ if \(event.nativeEvent.isTrusted\) hapticFeedback\("selection"\)/);
});

test('market baseline deadline belongs to the cancellable request and stream teardown', () => {
  const stream = read('hooks/useRealtimeMarket.ts');
  const owner = stream.slice(stream.indexOf('function startMarketBaseline('), stream.indexOf('export function useRealtimeMarket('));
  assert.match(owner, /const timeout = setTimeout\(\(\) => controller.abort\(\), 5_000\)/);
  assert.match(owner, /const cancel = \(\) => \{\s*clearTimeout\(timeout\);\s*controller.abort\(\)/);
  assert.match(owner, /\.finally\(\(\) => clearTimeout\(timeout\)\)/);
  assert.match(stream, /baselineRequest\?\.cancel\(\);\s*const request = startMarketBaseline/);
  assert.match(stream, /if \(baselineRequest === request\) baselineRequest = null/);
  assert.match(stream, /disposed = true;\s*if \(retryRef\.current\?\.key === streamKey\) retryRef\.current = null;\s*baselineRequest\?\.cancel\(\);\s*baselineRequest = null/);
});

test('Spot volume keeps provider decimal digits across snapshots and ordered ticks', () => {
  const btc = (rows) => rows.find((item) => item.displaySymbol === 'BTC');
  const snapshot = marketCatalog([{ symbol: 'BTCUSDT', lastPrice: '100', volume: '1234567890.123456789', sequence: '10' }]);
  assert.equal(btc(snapshot).volumeDecimal, '1234567890.123456789');
  const tick = (rows, sequence, fields) => applyMarketTick(rows, { symbol: 'BTCUSDT', price: '100', state: 'LIVE', sequence, ...fields });
  const precise = tick(snapshot, '11', { vol: '1.23456789123456789e-8' });
  assert.equal(btc(precise).volumeDecimal, '1.23456789123456789e-8');
  assert.equal(btc(tick(precise, '12', {})).volumeDecimal, '1.23456789123456789e-8');
  assert.equal(btc(tick(precise, '10', { vol: '3.1' })).volumeDecimal, '1.23456789123456789e-8');
  const numeric = tick(precise, '13', { vol: 12345.5 });
  assert.equal(btc(numeric).vol, 12345.5);
  assert.equal(btc(numeric).volumeDecimal, undefined);
});

test('Spot volume clears on an explicit unavailable tick and restores on a new observation', () => {
  const btc = (rows) => rows.find((item) => item.displaySymbol === 'BTC');
  const snapshot = marketCatalog([{ symbol: 'BTCUSDT', lastPrice: '100', volume: '12345.67890123456789', sequence: '1' }]);
  const tick = (rows, sequence, fields) => applyMarketTick(rows, { symbol: 'BTCUSDT', price: '101', state: 'LIVE', sequence, ...fields });
  const noVolume = tick(snapshot, '2', { vol: null });
  assert.equal(btc(noVolume).price, 101);
  assert.equal(btc(noVolume).dataState, 'LIVE');
  assert.equal(btc(noVolume).vol, null);
  assert.equal(btc(noVolume).volumeDecimal, undefined);
  assert.equal(btc(tick(noVolume, '3', {})).vol, null);
  assert.equal(btc(tick(snapshot, '2', { volume: null })).vol, null);
  assert.equal(btc(tick(snapshot, '2', { vol: null, volume: '123' })).vol, null);
  assert.equal(btc(tick(snapshot, '2', { vol: 'not a number' })).vol, null);
  const restored = tick(noVolume, '4', { volume: '9876.123456789012345' });
  assert.equal(btc(restored).volumeDecimal, '9876.123456789012345');
  assert.equal(btc(tick(restored, '5', { vol: '0' })).vol, 0);
  assert.equal(btc(tick(restored, '5', { vol: '0' })).volumeDecimal, '0');
});
