import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL("../../frontend/", import.meta.url);
const read = (relative) => readFileSync(new URL(relative, root), 'utf8');
const chart = read('app/components/TradingChart.tsx');
const controls = `${read('app/components/NexiPrimitives.tsx')}
${read('app/components/nexi-variants.ts')}`;
const nav = read('app/components/BottomNav.tsx');
const css = read('app/globals.css');

assert.match(css, /\.nexi-shell-glass[\s\S]*backdrop-filter/);
assert.match(css, /\.nexi-raised-panel[\s\S]*backdrop-filter/);
assert.match(css, /\.nexi-execution-surface[\s\S]*background/);
assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
assert.match(controls, /disabled:opacity-40/);
assert.match(controls, /#6D41FF/);
assert.match(controls, /#9B55FF/);
assert.match(chart, /attributionLogo:\s*false/);
  assert.doesNotMatch(chart, /Charts by TradingView|Chart license/);
assert.match(chart, /horzTouchDrag:\s*true/);
assert.match(chart, /vertTouchDrag:\s*false/);
assert.match(chart, /pinch:\s*true/);
assert.match(nav, /min-h-\[60px\]/);
assert.match(nav, /safe-area-inset-bottom/);
assert.match(nav, /max-w-\[420px\]/);
assert.match(nav, /rounded-\[18px\]/);
const settings = read('app/dashboard/settings/page.tsx');
assert.match(settings, /grid-cols-\[repeat\(auto-fit,minmax\(min\(100%,7rem\),1fr\)\)\].*whitespace-normal.*aria-label="Settings sections"/);
assert.match(settings, /flex-wrap items-baseline justify-between[\s\S]*tabular-nums text-white \[overflow-wrap:anywhere\]/);
assert.match(settings, /focus-visible:outline-\[var\(--nexi-focus\)\]" href="\/open-source"/);
console.log('Public visual-system source conformance: PASS');
