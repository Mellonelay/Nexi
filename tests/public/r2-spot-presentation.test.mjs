import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../../frontend/app/dashboard/spot/SpotPageClient.tsx',import.meta.url),'utf8');
test('compact depth is five read-only rows and full mode preserves price selection',()=>{
 for(const side of ['Bids','Asks']) assert.ok(s.includes('visible'+side+'.slice(0, fullDepth ? 12 : 5)'));
 assert.match(s,/return fullDepth \? <button[^\n]+onClick=\{\(\) => setPrice\(row.price\)\}/);
 assert.match(s,/min-h-7 min-w-0 grid-cols/);
 assert.match(s,/Best bid/);assert.match(s,/Best ask/);
 assert.match(s,/not executable NEXI liquidity/);
});
test('market-view selector precedes chart content and extended statistics do not occupy sticky context',()=>{
 assert.ok(s.indexOf('aria-label="Mobile market view"')<s.indexOf('nexi-trading-chart-card'));
 const start=s.indexOf('function SpotHeader'),end=s.indexOf('function SpotProductTabs',start);
 const header=s.slice(start,end);
 assert.ok(header.indexOf('</header>')<header.indexOf('24h market statistics'));
});
