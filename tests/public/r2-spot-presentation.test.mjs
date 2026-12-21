import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {formatMarketDecimal} from '../../frontend/app/lib/format-market-decimal.ts';
const s=readFileSync(new URL('../../frontend/app/dashboard/spot/SpotPageClient.tsx',import.meta.url),'utf8');
const panels=readFileSync(new URL('../../frontend/app/dashboard/spot/SpotMarketPanels.tsx',import.meta.url),'utf8');
test('compact depth is five read-only rows and full mode preserves price selection',()=>{
 for(const side of ['Bids','Asks']) assert.ok(panels.includes('visible'+side+'.slice(0, fullDepth ? 12 : 5)'));
 assert.match(panels,/return fullDepth \? <button[^\n]+onClick=\{\(\) => setPrice\(row.price\)\}/);
 assert.match(panels,/min-h-7 min-w-0 grid-cols/);
 assert.match(panels,/Best bid/);assert.match(panels,/Best ask/);
 assert.match(panels,/not executable NEXI liquidity/);
});
test('market-view selector precedes chart content and extended statistics do not occupy sticky context',()=>{
 assert.ok(panels.indexOf('aria-label="Mobile market view"')<panels.indexOf('nexi-trading-chart-card'));
 const start=s.indexOf('function SpotHeader'),end=s.indexOf('function SpotProductTabs',start);
 const header=s.slice(start,end);
 assert.ok(header.indexOf('</header>')<header.indexOf('24h market statistics'));
});

test('tiny positive balance and reference price never display as a verified zero', async () => {
 const {createRequire}=await import('node:module');
 const vm=await import('node:vm');
 const require=createRequire(new URL('../../frontend/package.json',import.meta.url));
 const ts=require('typescript');
 const chart=readFileSync(new URL('../../frontend/app/components/TradingChart.tsx',import.meta.url),'utf8');
 const extract=(source,name)=>{
   const sf=ts.createSourceFile('owner.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
   const node=sf.statements.find(n=>(ts.isFunctionDeclaration(n)&&n.name?.text===name)||(ts.isVariableStatement(n)&&n.declarationList.declarations.some(d=>d.name.getText(sf)===name)));
   assert.ok(node,name);return node.getText(sf);
 };
 const source=[extract(s,'displayScopedAmount'),extract(chart,'formatMetric')].join('\n')+'\nexports.f={displayScopedAmount,formatMetric};';
 const { displaySpendableAmount } = await import('../../frontend/app/dashboard/wallet/components/wallet-display-amount.ts');
 const ctx={exports:{},formatMarketDecimal,displaySpendableAmount};vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);
 assert.equal(ctx.exports.f.displayScopedAmount('0.00000000001','USDT'),'0.00000000001');
 assert.equal(ctx.exports.f.displayScopedAmount('0','USDT'),'0.00');
 assert.equal(ctx.exports.f.displayScopedAmount('989.9800000000000643','USDT'),'989.98');
 assert.equal(ctx.exports.f.formatMetric(0.00000000001,2),'0.00000000001');
 assert.equal(ctx.exports.f.formatMetric(0,2),'0.00');
 assert.equal(ctx.exports.f.formatMetric(Infinity,2),'—');
});

 test("pair context and chart share expansion state across trading surfaces",()=>{
 const chart=readFileSync(new URL("../../frontend/app/components/TradingChart.tsx",import.meta.url),"utf8");
 const binary=readFileSync(new URL("../../frontend/app/dashboard/binary/BinaryPageClient.tsx",import.meta.url),"utf8");
 assert.match(chart,/controlledExpanded \?\? localExpanded/);
 assert.match(s,/onExpandChart=\{onExpandChart\}/);
 assert.equal((s.match(/chartExpanded=\{chartExpanded\} setChartExpanded=\{setChartExpanded\}/g)||[]).length,2);
 // Only the parent control changes expansion when a chart is controlled without an in-chart callback.
 assert.match(chart, /\(controlledExpanded === undefined \|\| onExpandedChange\) && <button/);
 const spotArea=panels.slice(panels.indexOf('function SpotChartArea('),panels.indexOf('function SpotOrderBook('));
 assert.match(spotArea,/<SpotRealtimeTradingChart [^>]*expanded=\{chartExpanded\} \/>/);
 assert.match(s,/<SpotRealtimeTradingChart [^>]*expanded=\{chartExpanded\} onExpandedChange=\{setChartExpanded\} \/>/);
 assert.match(binary,/<RealtimeTradingChart [^>]*expanded=\{chartExpanded\} \/>/);
 assert.match(binary,/aria-expanded=\{chartExpanded\} onClick=\{\(\) => setChartExpanded\(value => !value\)\}/);
 });

test('compact trading headings remain accessible without duplicate hiding rules',()=>{
 const css=readFileSync(new URL('../../frontend/app/globals.css',import.meta.url),'utf8');
 assert.ok(/className="nexi-trading-heading[^"]*\bsr-only\b[^"]*\bmd:not-sr-only\b/.test(panels), "required shared geometry/accessibility contract");
 assert.ok(/\:root\.nexi-visible-le-500 \.nexi-trading-page \.nexi-trading-heading,\s*\:root\.nexi-visible-le-500 \.nexi-trading-page \.nexi-margin-heading\s*\{[^}]*position:\s*absolute;[^}]*clip:\s*rect\(0, 0, 0, 0\);/s.test(css), "required shared geometry/accessibility contract");
});

test('Spot chart presentation retains independent panel, expansion and timeframe state', async () => {
 const {createRequire}=await import('node:module');
 const vm=await import('node:vm');
 const ts=createRequire(new URL('../../frontend/package.json',import.meta.url))('typescript');
 const sf=ts.createSourceFile('owner.tsx',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const fn=sf.statements.find(node=>ts.isFunctionDeclaration(node)&&node.name?.text==='useSpotChartPresentation');
 assert.ok(fn,'chart presentation owns its own state');
 let cursor=0; const values=[];
 const ctx={exports:{},useState(initial){const i=cursor++; if(!(i in values))values[i]=initial; return [values[i], next=>{values[i]=typeof next==='function'?next(values[i]):next;}];}};
 vm.runInNewContext(ts.transpileModule(fn.getText(sf)+'\nexports.hook=useSpotChartPresentation;', {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);
 const render=()=>{cursor=0;return ctx.exports.hook();};
 let state=render(); assert.equal(state.headerExpanded,false);
 state.setChartInterval('4h'); state.setMobileMarketPanel('BOOK');
 state=render(); state.onExpandChart();
 state=render(); assert.equal(state.mobileMarketPanel,'CHART'); assert.equal(state.chartExpanded,true); assert.equal(state.chartInterval,'4h');
 state.setMobileMarketPanel('TRADES'); state=render(); assert.equal(state.headerExpanded,false);
 state.onExpandChart(); state=render(); assert.equal(state.chartExpanded,true);
 state.setActiveSurface('MARGIN'); state=render(); assert.equal(state.headerExpanded,true);
 state.onExpandChart(); state=render(); assert.equal(state.chartExpanded,false); assert.equal(state.chartInterval,'4h');
});

test('exact balance presentation shares the same authority as the rounded label', async () => {
 const {createRequire}=await import('node:module');
 const vm=await import('node:vm');
 const ts=createRequire(new URL('../../frontend/package.json',import.meta.url))('typescript');
 const sf=ts.createSourceFile('owner.tsx',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const names=['displayScopedAmount','walletAmountLabel','walletBalancePresentation'];
 assert.match(s, /import \{ formatMarketDecimal \} from '\.\.\/\.\.\/lib\/format-market-decimal'/);
 const declarations=sf.statements.filter(node=>ts.isFunctionDeclaration(node)?names.includes(node.name?.text):ts.isVariableStatement(node)&&node.declarationList.declarations.some(d=>names.includes(d.name.getText(sf))));
 assert.equal(declarations.length,names.length,'one authoritative presentation boundary');
 const { displaySpendableAmount } = await import('../../frontend/app/dashboard/wallet/components/wallet-display-amount.ts');
 const ctx={exports:{},formatMarketDecimal,displaySpendableAmount};
 vm.runInNewContext(ts.transpileModule(declarations.map(d=>d.getText(sf)).join('\n')+'\nexports.f=walletBalancePresentation;', {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,ctx);
 const f=ctx.exports.f; const amount={available:'989.9800000000000643',locked:'0',total:'989.9800000000000643'};
 assert.equal(f('LIVE',amount,'USDT').label,'989.98 USDT');
 assert.equal(f('LIVE',amount,'USDT').exact,'989.9800000000000643 USDT');
 assert.equal(f('STALE',amount,'USDT').exact,null);
 assert.equal(f('ERROR',amount,'USDT').exact,null);
 assert.equal(f('LIVE',undefined,'USDT').exact,null);
 assert.equal(f('LIVE',{...amount,available:'0'},'USDT').label,'0 USDT');
 assert.equal(f('LIVE',{...amount,available:'0.00000000001'},'USDT').label,'<0.0001 USDT');
 assert.equal(f('LIVE',{...amount,available:'0.00000000001'},'USDT').exact,'0.00000000001 USDT');
});
