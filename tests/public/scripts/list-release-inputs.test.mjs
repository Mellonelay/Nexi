import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('Public release inputs include build and UI owners, not local tools or runtime state', () => {
  const entry = fileURLToPath(new URL('../../../frontend/scripts/list-release-inputs.mjs', import.meta.url));
  const list = execFileSync(process.execPath, [entry], { encoding: 'utf8' });
  assert.ok(list.endsWith('\0'), 'NUL-delimited inventory for rsync --from0');
  const paths = list.slice(0, -1).split('\0');
  for (const file of ['app/layout.tsx', 'app/dashboard/(trading)/spot/page.tsx',
    'app/components/SymbolSelector.tsx', 'package-lock.json', 'scripts/prepare-standalone-assets.mjs']) {
    assert.ok(paths.includes(file), file);
  }
  assert.ok(paths.some(path => path.startsWith('public/')));
  assert.deepEqual(paths.filter(path => path.startsWith('design-tokens/')), [
    'design-tokens/tokens-studio/nexi-reference.tokens.json',
  ]);
  assert.ok(!paths.some(path => path.startsWith('public/assets/tokens/')));
  assert.ok(paths.includes('public/assets/market/btc.svg'));
  assert.ok(paths.includes('public/market-stream-worker.js'));
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(!paths.some(path => /^(?:[./]|tests\/|node_modules\/)/.test(path)));
  assert.equal(existsSync(new URL('../../../frontend/app/lib/binary-sandbox-chart.ts', import.meta.url)), false);
  assert.equal(existsSync(new URL('../fixtures/binary-sandbox-chart.mts', import.meta.url)), true);
  assert.ok(!paths.includes('playwright.config.ts'));
});
