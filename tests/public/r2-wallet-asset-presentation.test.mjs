import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../../frontend/app/dashboard/'+name,import.meta.url),'utf8');
test('Wallet activity filters use the existing bounded modal and preserve every filter dimension',()=>{
 const s=read('wallet/page.tsx');
 assert.match(s,/<ModalSurface open title="Wallet activity filters"/);
 for(const f of ['receipt reference','operation','asset','exact status']) assert.ok(s.includes('Filter wallet activity by '+f));
 assert.match(s,/No matching wallet activity/);
 assert.match(s,/current activity is not confirmed/);
});
test('Asset statistics distinguish reference volume, class context and exact profile values',()=>{
 const s=read('asset/[symbol]/page.tsx');
 assert.match(s,/Reference volume \(24h\)/);
 assert.match(s,/marketContextFacts/);
 assert.match(s,/notation: 'compact'/);
 assert.match(s,/Exact: \{value\}/);
});
