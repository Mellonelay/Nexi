import test from 'node:test';
import assert from 'node:assert/strict';
import {initialChartLogicalRange} from '../../../frontend/app/lib/chart-window.ts';

test('initial logical range preserves requested density and does not invent candles for short history',()=>{
 for(const count of [1,20,500]){
  const r=initialChartLogicalRange(count,300);
  assert.equal(r.spacing,6);
  assert.equal(r.to-r.from,50);
  assert.equal(r.to,count+1.5);
 }
 assert.equal(initialChartLogicalRange(0,300),null);
 assert.equal(initialChartLogicalRange(500,0),null);
 assert.equal(initialChartLogicalRange(500,NaN),null);
});
