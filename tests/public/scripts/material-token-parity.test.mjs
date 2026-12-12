import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const frontend=new URL('../../../frontend/',import.meta.url);
test('R2 material CSS matches its existing token source',()=>{
  execFileSync(process.execPath,[fileURLToPath(new URL('scripts/sync-material-tokens.mjs',frontend)),'--check']);
});
test('nested selected controls retain state styling without extra backdrop blur',()=>{
  const css=readFileSync(new URL('app/globals.css',frontend),'utf8');
  const start=css.indexOf('/* Shared selected-tab refraction.');
  assert.ok(start>=0);
  const block=css.slice(start,css.indexOf('.nexi-symbol-selector-trigger:focus-visible',start));
  assert.match(block,/background-image/);
  assert.doesNotMatch(block,/backdrop-filter/);
});
