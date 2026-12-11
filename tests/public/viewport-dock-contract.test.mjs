import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');
const source = path => readFileSync(resolve(root, path), 'utf8');

test('viewport keyboard intent requires measured obstruction instead of focus alone', async () => {
  const geometry = await import(pathToFileURL(resolve(root, 'frontend/app/lib/viewport-obstruction.ts')).href);
  const sample = { visibleHeight: 640, layoutHeight: 640, offsetTop: 0, scale: 1, dockHeight: 68 };
  assert.equal(geometry.shouldCompactDockForKeyboard(true, 640, sample), false);
  assert.equal(geometry.shouldCompactDockForKeyboard(false, 640, { ...sample, visibleHeight: 360 }), false);
  assert.equal(geometry.shouldCompactDockForKeyboard(true, 640, { ...sample, visibleHeight: 360 }), true);
  assert.equal(geometry.shouldCompactDockForKeyboard(true, 640, { ...sample, visibleHeight: 360, scale: 1.8 }), false);
  assert.equal(geometry.shouldCompactDockForKeyboard(true, 640, { ...sample, visibleHeight: 0 }), false);
  assert.equal(geometry.shouldCompactDockForKeyboard(true, 640, { ...sample, visibleHeight: NaN }), false);
  assert.equal(geometry.shouldCompactDockForKeyboard(true, 640, { ...sample, visibleHeight: 580, offsetTop: 0 }), false);
  assert.equal(geometry.shouldCompactDockForKeyboard(true, 640, { ...sample, visibleHeight: 580, dockHeight: 44 }), true);
  assert.equal(geometry.shouldCompactDockForKeyboard(true, 640, { ...sample, visibleHeight: 580, dockHeight: 100 }), false);
});

test('viewport listener batches focus transitions and visible viewport measurements', () => {
  const runtime = source('frontend/app/components/RootClientRuntime.tsx');
  assert.match(runtime, /requestAnimationFrame/);
  assert.match(runtime, /document\.activeElement/);
  assert.match(runtime, /nexi-keyboard-obstructed/);
  assert.match(runtime, /shouldCompactDockForKeyboard/);
  assert.match(runtime, /cancelAnimationFrame/);
  const css = source('frontend/app/globals.css');
  assert.match(css, /:root\.nexi-keyboard-obstructed/);
  assert.doesNotMatch(css, /:root\.nexi-input-focused/);
});

test('dock keeps approved compact geometry, full accessible labels and six locale variants', () => {
  const dock = source('frontend/app/components/BottomNav.tsx');
  assert.match(dock, /min-h-\[60px\]/);
  assert.match(dock, /h-\[22px\] w-\[22px\]/);
  assert.match(dock, /aria-label=\{disabled/);
  assert.match(source('frontend/design-tokens/tokens-studio/nexi-reference.tokens.json'), /"mobileDockHeight": \{ "\$value": "68px"/);
  assert.match(source('frontend/app/styles/nexi-tokens.generated.css'), /--nexi-mobile-dock-height: 68px/);
  assert.match(source('frontend/app/globals.css'), /--nexi-available-height: 100vh;/);
  assert.match(dock, /"zh-CN": \{ dashboard: "仪表盘"/);
  assert.match(dock, /ko: \{ dashboard: "대시보드"/);
  assert.match(dock, /ru: \{ dashboard: "Обзор"/);
  assert.match(dock, /es: \{ dashboard: "Panel"/);
  assert.match(dock, /ms: \{ dashboard: "Utama", spot: "Spot", options: "Opsyen", wallet: "Dompet", earn: "Dapatkan"/);
});
