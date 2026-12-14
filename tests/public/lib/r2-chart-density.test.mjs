import test from 'node:test';
import assert from 'node:assert/strict';
import {initialChartLogicalRange} from '../../../frontend/app/lib/chart-window.ts';

test('initial logical range matches native inclusive spacing and two-slot price margin',()=>{
  for(const [profile,spacing,widths] of [['mobile',6,[240,280,300,340,380,600]],['desktop',8,[600,800]]]){
    for(const width of widths) for(const count of [1,20,500]){
      const r=initialChartLogicalRange(count,width,profile);
      assert.equal(r.spacing,spacing);
      assert.ok(Math.abs(width/(r.to-r.from+1)-spacing)<1e-9);
      assert.equal(r.to-(count-1),2);
      assert.equal(Math.min(count,Math.floor(width/spacing)-2),Math.min(count,count-Math.ceil(r.from)));
    }
  }
  const actual=initialChartLogicalRange(20,300,'mobile',24);
  assert.equal(actual.to,26);
  assert.equal(initialChartLogicalRange(0,300,'mobile'),null);
  assert.equal(initialChartLogicalRange(500,0,'mobile'),null);
  assert.equal(initialChartLogicalRange(500,NaN,'mobile'),null);
  assert.equal(initialChartLogicalRange(500,1,'mobile'),null);
});
