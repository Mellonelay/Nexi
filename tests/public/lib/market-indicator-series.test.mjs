import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../../../frontend/app/lib/market-indicators.ts';
import {readFileSync} from 'node:fs';
const bars=Array.from({length:80},(_,i)=>({time:i+1,open:100+i/10,high:103+i/10,low:97+i/10,close:100+i/10+Math.sin(i/3),volume:1}));
test('historical RSI is causal, bounded, and equals the canonical latest calculation at each prefix',()=>{
 assert.equal(typeof m.relativeStrengthIndexSeries,'function');
 const points=m.relativeStrengthIndexSeries(bars);
 assert.equal(points.length,bars.length-14);
 for(const p of points){assert.ok(p.value>=0&&p.value<=100);assert.ok(Math.abs(p.value-m.relativeStrengthIndex(bars.slice(0,p.time)))<1e-10);}
 assert.deepEqual(m.relativeStrengthIndexSeries(bars.slice(0,14)),[]);
 assert.equal(m.relativeStrengthIndexSeries(bars.map(b=>({...b,close:100}))).at(-1).value,50);
});
test('MACD history is causal and uses the same seeded signal as the latest calculation',()=>{
 assert.equal(typeof m.macdSeries,'function');
 const points=m.macdSeries(bars);
 assert.equal(points.length,bars.length-33);
 for(const p of points){const latest=m.movingAverageConvergenceDivergence(bars.slice(0,p.time));assert.ok(Math.abs(p.macd-latest.macd)<1e-10);assert.ok(Math.abs(p.signal-latest.signal)<1e-10);assert.ok(Math.abs(p.histogram-latest.histogram)<1e-10);}
 assert.deepEqual(m.macdSeries(bars.slice(0,33)),[]);
});
test('native oscillator panes are created only for available enabled history and do not share the volume pane',()=>{
 const s=readFileSync(new URL('../../../frontend/app/components/TradingChart.tsx',import.meta.url),'utf8');
 assert.match(s,/relativeStrengthIndexSeries\(chartCandles\)/);
 assert.match(s,/macdSeries\(chartCandles\)/);
 assert.match(s,/chart\.panes\(\)\.length/);
 assert.match(s,/chart\.removeSeries\(rsiSeries\)/);
 assert.match(s,/chart\.removeSeries\(macdHistogramSeries\)/);
 assert.match(s,/setStretchFactor\(index === 0 \? 4 : 1\)/);
});

test('optional analytical panes add canvas height and use a shared MACD pane with actual line and signal series',()=>{
 const source=readFileSync(new URL('../../../frontend/app/components/TradingChart.tsx',import.meta.url),'utf8');
 const css=readFileSync(new URL('../../../frontend/app/globals.css',import.meta.url),'utf8');
 assert.match(source,/data-oscillator-count=\{oscillatorCount \|\| undefined\}/);
 assert.match(source,/macdHistogramSeries\.getPane\(\)\.paneIndex\(\)/);
 assert.match(source,/macdLineRef\.current\?\.setData\(macdLineData\)/);
 assert.match(source,/macdSignalRef\.current\?\.setData\(macdSignalData\)/);
 assert.match(source,/getComputedStyle\(container\)\.fontFamily/);
 assert.match(source,/document\.fonts\?\.ready\.then/);
 assert.match(source,/<details className="nexi-chart-indicators/);
 assert.match(css,/height: calc\(var\(--nexi-trading-chart-height\) \+ var\(--nexi-oscillator-space, 0px\)\)/);
 assert.match(css,/--nexi-oscillator-height: max\(96px, calc\(var\(--nexi-trading-chart-height\) \* 0\.25\)\)/);
 // R2 sizing: excluding an illustrative 24px axis and 2px separators,
 // the price pane cannot become smaller solely by enabling oscillators.
 for(const base of [160,192,227,276,320,416,500,640]) for(const volume of [0,1]) {
  const basePrice=(base-24-volume*2)*4/(4+volume);
  for(const extras of [1,2]) {
   const total=base+extras*Math.max(96,base*0.25);
   const price=(total-24-(volume+extras)*2)*4/(4+volume+extras);
   assert.ok(price>=basePrice);
  }
 }
});
