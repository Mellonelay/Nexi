import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const selector = readFileSync(resolve(import.meta.dirname, '../../frontend/app/components/SymbolSelector.tsx'), 'utf8');

test('instrument picker portals outside transformed chart and glass ancestors', () => {
  assert.match(selector, /import\s*\{\s*createPortal\s*\}\s*from\s*['"]react-dom['"]/);
  assert.match(selector, /createPortal\s*\(/);
  assert.match(selector, /document\.body/);
  assert.match(selector, /typeof document !== ['"]undefined['"]/);
});

test('portaled menu is treated as inside by outside-click and scroll handlers', () => {
  assert.match(selector, /const menuRef = useRef<HTMLDivElement>\(null\)/);
  assert.match(selector, /menuRef\.current\?\.contains\(event\.target/);
  assert.match(selector, /menuRef\.current\?\.contains\(event\.target as Node\)/);
  assert.match(selector, /ref=\{menuRef\}/);
  assert.match(selector, /dropdownRef\.current\?\.querySelector\('button'\)\?\.focus\(\{ preventScroll: true \}\)/);
});
