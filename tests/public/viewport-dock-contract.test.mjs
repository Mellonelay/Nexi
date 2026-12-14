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

test('dock uses authoritative full labels and measured compact variants without hiding semantic names',()=>{
 const dock=readFileSync(new URL('../../frontend/app/components/BottomNav.tsx',import.meta.url),'utf8');
 assert.match(dock,/const fullLabel = t\(messageKey\)/);
 assert.match(dock,/fullLabel === messageFor\(locale, messageKey\)/);
 assert.match(dock,/fullWidth <= budget \+ 1/);
 assert.match(dock,/data-dock-full/);
 assert.match(dock,/data-dock-compact/);
 assert.match(dock,/data-full-labels-fit/);
});

test('dock batches resize writes and keeps oversized translated labels readable without changing intrinsic measurements', () => {
  const dock = source('frontend/app/components/BottomNav.tsx');
  const css = source('frontend/app/globals.css');
  assert.ok(/new ResizeObserver\(scheduleMeasure\)/.test(dock), 'observer schedules rather than writes during observation');
  assert.ok(/requestAnimationFrame\(measure\)/.test(dock) && /cancelAnimationFrame\(frame\)/.test(dock), 'one frame, canceled on cleanup');
  assert.ok(/data-dock-compact className="block w-min whitespace-normal"/.test(dock), 'intrinsic measurement retained');
  assert.ok(/data-dock-compact-label className="block max-w-full whitespace-normal"/.test(dock), 'displayed label can reflow');
  assert.ok(/\.nexi-bottom-nav \[data-dock-compact-label\] \{[^}]*overflow-wrap: normal;/s.test(css), 'labels wrap at natural breaks');
  assert.ok(/data-label-overflow/.test(dock) && /\.nexi-bottom-nav\[data-label-overflow\][^}]*overflow-x: auto;/s.test(css), 'pathological oversized word retains accessible text in contained scroll');
});

test('overlay clearance reserves only dock intersection in the visible coordinate space', async () => {
  const { visibleDockClearance } = await import(pathToFileURL(resolve(root, 'frontend/app/lib/viewport-obstruction.ts')).href);
  assert.equal(visibleDockClearance(100, 600, 20, {top: 632, bottom: 700, height: 68}), 72);
  assert.equal(visibleDockClearance(100, 600, 20, {top: 710, bottom: 778, height: 68}), 20);
  assert.equal(visibleDockClearance(100, 600, 20, {top: 0, bottom: 68, height: 68}), 20);
  assert.equal(visibleDockClearance(100, 600, 20, null), 20);
  assert.equal(visibleDockClearance(100, 600, 20, {top: 80, bottom: 148, height: 68}), 600);
});

test('R2 compact viewport and fallback share measured height and one safe-area reservation', () => {
  const runtime = source('frontend/app/components/RootClientRuntime.tsx');
  const css = source('frontend/app/globals.css');
  assert.match(runtime, /setCompactHeight\(visibleHeight\)/);
  assert.match(runtime, /obstruction \? safeBottom : \(lastDockHeight \|\| safeBottom\)/);
  assert.match(runtime, /usableMain = Math.min\(visibleHeight, window.innerHeight\) - topInset - bottomReservation/);
  assert.match(runtime, /usableMain < 160/);
  assert.match(runtime, /usableMain < 240/);
  assert.match(css, /nexi-keyboard-obstructed:not\(\.nexi-flow-fallback\) \.nexi-mobile-dock-wrap/);
  for (const limit of [500,650,700]) assert.ok(css.includes('nexi-visible-le-' + limit));
});

test('R2 mobile workspace keeps text entry and uncertain viewport geometry usable', () => {
  const runtime = source('frontend/app/components/RootClientRuntime.tsx');
  const css = source('frontend/app/globals.css');
  assert.match(runtime, /normalWidth === layoutWidth && normalHeight > 0/);
  assert.match(runtime, /if \(!focused\) \{\s*normalWidth = layoutWidth;\s*normalHeight = visibleHeight;/);
  assert.match(runtime, /mobileDock && measuredDock > 0/);
  assert.match(runtime, /knownBaseline \? normalHeight : visibleHeight/);
  assert.match(runtime, /unresolvedGeometry \|\| usableMain < 160/);
  assert.match(css, /@media \(max-width: 1023px\) \{\s*input:not\([\s\S]*?font-size: max\(16px, 1rem\);\s*line-height: 1\.375;/);
  for (const file of ['frontend/app/dashboard/asset/[symbol]/page.tsx',
    'frontend/app/dashboard/wallet/page.tsx','frontend/app/dashboard/messages/page.tsx']) {
    assert.doesNotMatch(source(file), /md:text-sm md:leading-5/);
    assert.match(source(file), /lg:text-sm lg:leading-5/);
  }
});
