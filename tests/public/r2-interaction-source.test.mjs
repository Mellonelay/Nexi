import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../../frontend/app/'+name,import.meta.url),'utf8');
test('OHLC uses independent readable columns, without a horizontal scroll requirement',()=>{
  const chart=read('components/TradingChart.tsx'), css=read('globals.css');
  assert.match(chart,/className="nexi-chart-ohlc/);
  assert.match(css,/\.nexi-chart-ohlc\s*\{\s*display: grid;\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css,/@container nexi-chart-values \(min-width: 600px\)/);
});
test('generic clicks no longer vibrate; copy confirmation follows actual completion',()=>{
  const runtime=read('components/RootClientRuntime.tsx');
  assert.match(runtime,/\[data-haptic="selection"\]/);
  assert.match(runtime,/event\.isTrusted/);
  assert.doesNotMatch(runtime,/button:not\(:disabled\),a\[href\]/);
  assert.match(read('dashboard/settings/page.tsx'),/await navigator\.clipboard\.writeText\([^;]+;\s*hapticFeedback\('confirm'\);/);
  const deposit = read('dashboard/wallet/components/DepositModal.tsx');
  assert.match(deposit,/await navigator\.clipboard\.writeText\(destination\.address\);\s*if \(!current\(\)\) return;\s*hapticFeedback\('confirm'\)/);
  assert.match(deposit,/const current = \(\) => attempt === copyAttempt\.current && getSessionGeneration\(\) === sessionGeneration/);
});

test('instrument and timeframe selections use the trusted shared haptic owner', () => {
  for (const path of ['components/TimeframeSelector.tsx','components/SymbolSelector.tsx']) {
    const source = read(path);
    assert.match(source, /data-haptic="selection"/);
    assert.doesNotMatch(source, /hapticFeedback\('selection'\)/);
  }
});
