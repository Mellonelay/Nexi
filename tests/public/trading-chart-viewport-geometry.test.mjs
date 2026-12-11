import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(import.meta.dirname, '../../frontend/app/globals.css'), 'utf8');

test('trading chart short-viewport responsive heights preserve approved landscape cap and portrait floor', () => {
  assert.match(css, /@media \(orientation: landscape\)\s*\{\s*@container nexi-trading \(min-width: 560px\) and \(max-width: 1023px\)/);
  assert.match(css, /@container nexi-trading \(min-width: 768px\)/);
  assert.match(css, /--nexi-trading-chart-height: clamp\(240px, calc\(var\(--nexi-available-height\) \* 0\.52\), 500px\)/);
  assert.match(css, /--nexi-trading-chart-height: clamp\(160px, calc\(var\(--nexi-available-height\) \* 0\.62\), 300px\)/);
  assert.doesNotMatch(css, /--nexi-trading-chart-height: clamp\(192px, calc\(var\(--nexi-available-height\) \* 0\.62\), 260px\)/);
  assert.match(css, /--nexi-trading-chart-height: clamp\(192px, calc\(var\(--nexi-available-height\) \* 0\.40\), 320px\)/);
});
