import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  acceptedPayoutRateForPosition,
  canEstimatePositionGrossReturn,
  mergeBinaryPositionEvent,
  normalizeAcceptedTerms,
  positionAwaitingSettlement,
  positionReferencePrice,
  preserveAcceptedTermsOnOmission,
} from "../../frontend/app/dashboard/binary/options-live-status.ts";
const cardSource = await readFile(new URL("../../frontend/app/dashboard/binary/components/OptionsLiveStatusTradingCard.tsx", import.meta.url), "utf8");

test("Options live card exposes the selected position identity in expandable details", () => {
  assert.match(cardSource, /id: string;/);
  assert.match(cardSource, /<PositionReference key=\{position\.id\} id=\{position\.id\} \/>/);
});

const norm = (x) =>
  String(x)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
const terms = () =>
  normalizeAcceptedTerms({
    pair: "ETH/USDT",
    durationSeconds: 60,
    configurationVersion: 4,
    payoutRate: "0.80",
    minStake: "1",
    maxStake: "100",
    settlementDelaySeconds: 12,
  });
test("accepted payout remains versioned after policy advances", () => {
  const p = {
    symbol: "ETH/USDT",
    duration: 60,
    configurationVersion: 4,
    acceptedTerms: terms(),
  };
  const current = { version: 5, payoutRate: "0.95" };
  assert.equal(current.version, 5);
  assert.equal(acceptedPayoutRateForPosition(p, norm), "0.80");
});
test("missing accepted terms are unavailable", () =>
  assert.equal(
    acceptedPayoutRateForPosition(
      {
        symbol: "ETH/USDT",
        duration: 60,
        configurationVersion: 4,
        acceptedTerms: null,
      },
      norm,
    ),
    null,
  ));
test("reference resolves for position pair rather than chart pair", () =>
  assert.equal(
    positionReferencePrice(
      "ETH/USDT",
      [
        { symbol: "BTCUSDT", dataState: "LIVE", price: "64000" },
        { symbol: "ETHUSDT", dataState: "LIVE", price: "3200" },
      ],
      norm,
    ),
    3200,
  ));
test("stale references are unavailable", () =>
  assert.equal(
    positionReferencePrice(
      "ETH/USDT",
      [{ symbol: "ETHUSDT", dataState: "STALE", price: "3200" }],
      norm,
    ),
    null,
  ));
test("expiry without WIN or LOSS remains not settled and has no estimate", () => {
  const p = { status: "ACTIVE", expiresAt: "2026-12-09T12:00:00.000Z" };
  const now = Date.parse("2026-12-09T12:00:01.000Z");
  assert.equal(positionAwaitingSettlement(p, now), true);
  assert.equal(canEstimatePositionGrossReturn(p, now), false);
});

test("socket omission retains terms only for the same position and accepted version", () => {
  const prior = { id: "p1", pair: "ETH/USDT", durationSeconds: 60, configurationVersion: 4, acceptedTerms: terms() };
  const omitted = { id: "p1", pair: "ETHUSDT", durationSeconds: 60, configurationVersion: 4, state: "ACTIVE" };
  assert.deepEqual(preserveAcceptedTermsOnOmission(omitted, [prior]).acceptedTerms, terms());
  assert.equal(preserveAcceptedTermsOnOmission({ ...omitted, acceptedTerms: null }, [prior]).acceptedTerms, null);
  assert.equal(preserveAcceptedTermsOnOmission({ ...omitted, configurationVersion: 5 }, [prior]).acceptedTerms, undefined);
  assert.equal(preserveAcceptedTermsOnOmission({ ...omitted, pair: "BTC/USDT" }, [prior]).acceptedTerms, undefined);
});

test("REST readback terms survive an omitted socket update for the same position", () => {
  const restPosition = { id: "p1", pair: "ETH/USDT", durationSeconds: 60, configurationVersion: 4, acceptedTerms: terms(), state: "ACTIVE" };
  const snapshot = { rows: [restPosition], startedAtSocketRevision: 2 };
  const socketPosition = mergeBinaryPositionEvent(
    { id: "p1", pair: "ETHUSDT", durationSeconds: 60, configurationVersion: 4, state: "ACTIVE" },
    [undefined, snapshot],
  );
  assert.deepEqual(socketPosition.acceptedTerms, terms());

  const explicitNull = mergeBinaryPositionEvent(
    { id: "p1", pair: "ETH/USDT", durationSeconds: 60, configurationVersion: 4, acceptedTerms: null, state: "ACTIVE" },
    [snapshot],
  );
  assert.equal(explicitNull.acceptedTerms, null);
});

test("position socket revision clock is stable, isolated, and resettable", async () => {
  const { createPositionRevisionClock } = await import("../../frontend/app/dashboard/binary/options-live-status.ts");
  assert.equal(typeof createPositionRevisionClock, "function");
  const first = createPositionRevisionClock();
  const second = createPositionRevisionClock();
  const readAtRequest = first.read;
  assert.equal(readAtRequest(), 0);
  assert.equal(first.advance(), 1);
  assert.equal(readAtRequest(), 1);
  assert.equal(first.advance(), 2);
  assert.equal(second.read(), 0);
  first.reset();
  assert.equal(readAtRequest(), 0);
});


test("settlement evidence does not mislabel expiry or last update as completion", async () => {
  const { readPositionSettlementEvidence } = await import("../../frontend/app/dashboard/binary/options-live-status.ts");
  assert.deepEqual(readPositionSettlementEvidence({ state: "WIN", expiryProvider: "binance", expirySource: "rest", expiryObservedAt: "2026-12-09T12:00:00Z", settlementReceiptId: "receipt:123", expiresAt: "2026-12-09T12:00:00Z", updatedAt: "2026-12-09T12:00:05Z" }), {
    receiptId: "receipt:123", provider: "binance", source: "rest", observedAt: "2026-12-09T12:00:00Z", recordedAt: null, simulated: false
  });
  assert.equal(readPositionSettlementEvidence({ state: "LOSS", expiryProvider: "nexi-sandbox-simulation", expirySource: "sandbox:command:forced_loss" }).simulated, true);
  assert.equal(readPositionSettlementEvidence({ state: "WIN", settlementReceiptId: "receipt:123", settlementRecordedAt: "2026-12-09T12:00:06.000Z" }).recordedAt, "2026-12-09T12:00:06.000Z");
  assert.equal(readPositionSettlementEvidence({ state: "WIN", settlementRecordedAt: "2026-12-09T12:00:06.000Z" }).recordedAt, null);
  assert.equal(readPositionSettlementEvidence({ state: "LOSS", settlementReceiptId: "receipt:123", settlementRecordedAt: "invalid" }).recordedAt, null);
  assert.deepEqual(readPositionSettlementEvidence({ state: "ACTIVE", expiryProvider: "binance", settlementReceiptId: "stale" }), {
    receiptId: null, provider: null, source: null, observedAt: null, recordedAt: null, simulated: false
  });
});
test("result dialog retains identity without the removed banner or internal receipt metadata", async () => {
  const source = await readFile(new URL("../../frontend/app/dashboard/binary/BinaryPageClient.tsx", import.meta.url), "utf8");
  const dialog = source.slice(source.indexOf("function ResultDialog("), source.indexOf("function PositionCountdown("));
  assert.match(dialog, /<PositionReference key=\{position\.id\} id=\{position\.id\} \/>/);
  assert.doesNotMatch(dialog, /settlementEvidence\.(receiptId|source|provider|observedAt|recordedAt)/);
  assert.doesNotMatch(dialog, /Simulated outcome — not a market-price settlement/);
});
test("live Options card renders accepted terms and replaces the estimate once expiry is reached", async () => {
  const [{ createElement }, { renderToStaticMarkup }, { default: ts }, { default: vm }, { createRequire }] = await Promise.all([
    import("react"), import("react-dom/server"), import("typescript"), import("node:vm"), import("node:module"),
  ]);
  const require = createRequire(import.meta.url);
  const cache = new Map();
  function load(relative) {
    if (cache.has(relative)) return cache.get(relative);
    const path = new URL(relative, import.meta.url);
    const module = { exports: {} };
    const source = relative.endsWith("OptionsLiveStatusTradingCard.tsx") ? cardSource
      : Buffer.from(require("node:fs").readFileSync(path)).toString("utf8");
    const js = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS } }).outputText;
    vm.runInNewContext(js, {
      module, exports: module.exports, Intl,
      require: (id) => id.endsWith("LocalDateTime")
        ? load("../../frontend/app/components/LocalDateTime.tsx")
        : id.endsWith("PositionReference") ? load("../../frontend/app/dashboard/binary/components/PositionReference.tsx") : require(id),
    });
    cache.set(relative, module.exports);
    return module.exports;
  }
  const Card = load("../../frontend/app/dashboard/binary/components/OptionsLiveStatusTradingCard.tsx").default;
  const options = {
    position: { id: "position-test", symbol: "BTC/USDT", direction: "Long", amount: "1000", entryPrice: "59669.55", duration: 60, openedAt: null, expiresAt: null },
    statusLabel: "Active", currentReference: "59670 USDT", estimatedGrossReturn: "1550", acceptedRate: "55", countdown: "45s",
  };
  const active = renderToStaticMarkup(createElement(Card, { ...options, pendingSettlement: false }));
  assert.match(active, /Payout rate.*55%/s);
  assert.match(active, /Estimated gross return.*1550 USDT/s);
  assert.doesNotMatch(active, /Unavailable|Opened \(UTC\)|Settlement receipt|Result source/);
  const pending = renderToStaticMarkup(createElement(Card, { ...options, statusLabel: "Result pending", pendingSettlement: true }));
  assert.match(pending, /Result pending/);
  assert.match(pending, /Estimated gross return.*Not settled/s);
  assert.doesNotMatch(pending, /1550 USDT/);
});

test("Options keeps canonical IDs copyable and licensing outside the chart", async () => {
  const { readFileSync } = await import("node:fs");
  const read = path => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
  const app = read("frontend/app/dashboard/binary/BinaryPageClient.tsx");
  const r = read("frontend/app/dashboard/binary/components/PositionReference.tsx");
  const credits = read("frontend/app/open-source/page.tsx");
  const chart = read("frontend/app/components/TradingChart.tsx");
  assert.match(app, /\{optionsTicketWorkspace\}\s*\{optionsMarketWorkspace\}/);
  assert.match(app, /chart\?\.focus\(\{ preventScroll: true \}\)/);
  const heading = app.match(/<header\s+className="nexi-station-header\s+[^"]*\bsticky\b[^"]*">[\s\S]*?<\/header>/)?.[0];
  assert.ok(heading, "Options retains the sticky station header regardless of class ordering");
  assert.match(heading, /<h1[^>]*>Options<\/h1>/);
  assert.match(heading, /Current market price/);
  assert.doesNotMatch(heading, /Expand chart/);
  assert.match(r, /id\.slice\(0, 4\).+id\.slice\(-4\)/);
  assert.match(r, /clipboard\.writeText\(id\)/);
  assert.match(credits, /https:\/\/www\.tradingview\.com\//);
  assert.match(credits, /Copyright .+ TradingView, Inc\./);
  assert.doesNotMatch(chart, /Chart license|Charts by TradingView/);
});
