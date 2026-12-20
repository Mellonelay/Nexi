import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const selector = readFileSync(resolve(import.meta.dirname, '../../frontend/app/components/SymbolSelector.tsx'), 'utf8');

test('instrument picker uses the existing modal primitive outside transformed chart and glass ancestors', () => {
  assert.match(selector, /from '@radix-ui\/react-dialog'/);
  assert.match(selector, /<Dialog\.Portal>[\s\S]*<Dialog\.Overlay[\s\S]*<Dialog\.Content/);
  assert.match(selector, /<Dialog\.Trigger asChild>/);
  assert.match(selector, /<Dialog\.Title[\s\S]*Choose a market/);
});

test('portaled picker tracks the visual viewport and restores trigger focus', () => {
  assert.match(selector, /visualViewport/);
  assert.match(selector, /visibleDockClearance/);
  assert.match(selector, /menuRef\.current\?\.contains\(event\.target\)/);
  assert.match(selector, /onCloseAutoFocus[\s\S]*triggerRef\.current\.focus\(\{ preventScroll: true \}\)/);
  assert.match(selector, /getElementById\('nexi-primary-scroll'\)/);
  assert.match(selector, /type="search"/);
});
