import test from 'node:test';
import assert from 'node:assert/strict';
import { instrumentPickerGeometry as geometry } from '../../../frontend/app/lib/instrument-picker-geometry.ts';
test('phone picker uses full visible width even when anchored space is available', () => {
  const v={top:100,left:20,width:320,height:500};
  const g=geometry(v,{top:180,bottom:224,left:300});
  assert.deepEqual(g,{sheet:true,top:108,left:32,width:296,maxHeight:484});
});
test('wider picker anchors above if the space below is too short',()=>{
  const g=geometry({top:0,left:0,width:768,height:600},{top:460,bottom:504,left:500});
  assert.deepEqual(g,{sheet:false,top:92,left:436,width:320,maxHeight:360});
});
test('picker remains bounded across keyboard, zoom offsets and short widths',()=>{
  for(const width of [180,320,390,768]) for(const height of [80,180,320,800]) {
    const v={top:27,left:19,width,height};
    for(const y of [-100,40,100,600]) {
      const g=geometry(v,{top:y,bottom:y+44,left:900});
      assert.ok(g.width>=0 && g.maxHeight>=0);
      assert.ok(g.left>=v.left && g.top>=v.top);
      assert.ok(g.left+g.width<=v.left+width && g.top+g.maxHeight<=v.top+height);
    }
  }
});
