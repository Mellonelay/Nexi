import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

const require = createRequire(new URL('../../frontend/package.json', import.meta.url));
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { QueryClient } = require('@tanstack/react-query');
const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const walletPath = 'frontend/app/dashboard/wallet/page.tsx';
const assetPath = 'frontend/app/dashboard/asset/[symbol]/page.tsx';
const transpile = (src) => ts.transpileModule(src, {compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX
}}).outputText;

function loadModule(path, bindings = {}) {
  const src = read(path).replace(/^import .*;$/gm, '');
  const box = {exports: {}, ...bindings};
  vm.runInNewContext(transpile(src), box);
  return box.exports;
}
function loadFunction(path, name, bindings) {
  const src = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fn = src.statements.find(n => ts.isFunctionDeclaration(n) && n.name?.text === name);
  assert.ok(fn, name);
  const box = {exports: {}, require, ...bindings};
  vm.runInNewContext(transpile(fn.getText(src) + '\nexport {' + name + '};'), box);
  return box.exports[name];
}
const auth = loadModule('frontend/app/lib/query-error-state.ts');
const session = {generation: 7, user: 'a'};
const queryModule = loadModule('frontend/app/lib/wallet-queries.ts', {
  getSessionGeneration: () => session.generation,
  sessionPrincipalId: () => session.user,
  queryOptions: x => x,
});
const keys = queryModule.walletQueryKeys;

test('FIX-05 invalidates filtered Wallet and Asset activity without other principal or generation', async () => {
  const client = new QueryClient({defaultOptions: {queries: {gcTime: Infinity, staleTime: Infinity}}});
  const family = Array.from(keys.activity('a'));
  const overview = Array.from(keys.overview('a'));
  const wallet = [...family, {type:'CONVERSION'}, 'SPOT'];
  const asset = [...family, 'asset-detail', 'BTC'];
  const other = [...Array.from(keys.activity('b')), {}, null];
  const old = [...family.slice(0,-1), 6, {}, null];
  for (const key of [overview,wallet,asset,other,old]) client.setQueryData(key, []);
  try {
    await queryModule.invalidateWalletAuthority(client, 'a');
    for (const key of [overview,wallet,asset]) assert.equal(client.getQueryState(key).isInvalidated,true,JSON.stringify(key));
    for (const key of [other,old]) assert.equal(client.getQueryState(key).isInvalidated,false,JSON.stringify(key));
  } finally { client.clear(); }
});
function walletAuthority(activity, invalidate = () => Promise.resolve()) {
  return loadFunction(walletPath,'useWalletAuthority',{
    useWalletSession: () => ({userId:'a',sessionChecked:true,sessionGeneration:7}),
    useQueryClient: () => ({}),
    useQuery: () => ({data:{},isError:false,isFetching:false,isStale:false}),
    useInfiniteQuery: () => activity,
    useCallback: f => f,
    walletOverviewQueryOptions: () => ({}),
    walletQueryKeys: keys,
    getSessionGeneration: () => 7,
    sessionPrincipalId: () => 'a',
    invalidateWalletAuthority: invalidate,
    authorizationFailure: auth.authorizationFailure,
  })({type:'',asset:'',status:'',referenceId:''},null);
}
test('Wallet completion awaits the actual cache invalidation promise', async () => {
  let finish;
  const pending = new Promise(resolve => {finish=resolve;});
  const result=walletAuthority({data:{pages:[]}},()=>pending);
  const refresh = result.loadWallet();
  assert.equal(refresh,pending);
  finish();
  await refresh;
});
test('Wallet authorization denial cannot expose cached private activity', () => {
  const data={pages:[{activities:[{id:'private-cached'}]}]};
  for(const status of [401,403]) {
    const result=walletAuthority({data,error:{response:{status}},isError:true});
    assert.equal(result.activityState,'ERROR');
    assert.equal(result.activities.length,0);
  }
  const refreshing=walletAuthority({data,isFetching:true,isStale:true});
  assert.equal(refreshing.activityState,'LIVE');
  assert.equal(refreshing.activities[0].id,'private-cached');
  const nextPageFailed=walletAuthority({data,error:new Error('offline'),isError:true,isFetchNextPageError:true});
  assert.equal(nextPageFailed.activityState,'LIVE');
  assert.equal(nextPageFailed.activityNextPageError,true);
  const stale=walletAuthority({data,error:new Error('offline'),isError:true,isRefetchError:true});
  assert.equal(stale.activityState,'STALE');
  assert.equal(stale.activities[0].id,'private-cached');
});
test('stale empty Wallet receipt is not authoritative absence', () => {
  const P = ({children}) => React.createElement('div',null,children);
  const History=()=>null;
  const component=loadFunction(walletPath,'WalletActivityHistory',{
    Panel:P,PanelHeading:()=>null,History,activityTypeFilters:[],useState:React.useState,
    DataStatePanel:({title,message})=>React.createElement('p',null,title,' ',message)
  });
  const props={activities:[],referenceFilter:'receipt-1',typeFilter:'',assetFilter:'',statusFilter:'',hasMore:false,loadingMore:false,loadMoreError:false,onRetry:()=>{}};
  const render=(state)=>renderToStaticMarkup(React.createElement(component,{...props,state}));
  assert.doesNotMatch(render('STALE'),/Receipt not found/);
  assert.match(render('STALE'),/current activity is not confirmed/);
  assert.match(render('STALE'),/Refresh activity/);
  assert.match(render('LIVE'),/Receipt not found/);
});
function assetContext(wallet,activity) {
  let calls=0;
  const component=loadFunction(assetPath,'WalletAssetContext',{
    sessionPrincipalId:()=> 'a',getSessionGeneration:()=>7,useEffect:()=>{},
    useState:x=>[typeof x==='object' && x!==null && 'principal' in x ? {principal:'a',generation:7} : x,()=>{}],
    useQuery:()=>calls++===0?wallet:activity,
    walletOverviewQueryOptions:()=>({}),walletQueryKeys:keys,
    authorizationFailure:auth.authorizationFailure,
    Link:({children})=>React.createElement('a',null,children),
  });
  return renderToStaticMarkup(React.createElement(component,{symbol:'BTC'}));
}
test('Asset activity does not assert a stale empty result is current',()=>{
  const out=assetContext({data:{assets:[]}}, {data:{activities:[]},isStale:true});
  assert.doesNotMatch(out,/No recent activity for this asset/);
  assert.match(out,/Current asset activity is not confirmed/);
});
test('Asset holdings and activity fail closed on cached authorization denial',()=>{
  const wallet={data:{assets:[{asset:'BTC',scopes:{MAIN:{accountExists:true,total:'12345.678',available:'12345.678',locked:'0'}}}]},error:{response:{status:403}},isError:true};
  const activity={data:{activities:[]},error:{response:{status:401}},isError:true};
  const out=assetContext(wallet,activity);
  assert.doesNotMatch(out,/12345\.678/);
  assert.match(out,/Account holdings are unavailable/);
  assert.match(out,/Asset activity is unavailable/);
});


test('Settings KYC status summary tracks current canonical status and handles more-information requests', () => {
  const settingsPath = 'frontend/app/dashboard/settings/page.tsx';
  const label = loadFunction(settingsPath, 'kycStatusLabel', {});
  const expected = {
    NOT_SUBMITTED: 'Not started',
    PENDING: 'In review',
    MORE_INFO_REQUESTED: 'More information requested',
    APPROVED: 'Approved',
    REJECTED: 'Not approved',
  };
  for (const [status, text] of Object.entries(expected)) assert.equal(label(status), text);
  assert.equal(label('NON_CANONICAL'), 'Status unavailable');
  const source = read(settingsPath);
  assert.equal(source.match(/kycStatusLabel\(kycStatus\)/g)?.length, 2);
  assert.doesNotMatch(source, /profile\.kycStatus\s*===/);
});

test('Wallet Activity gives actual Margin events distinct names and exposes recovery filter', () => {
  const label = loadFunction(walletPath, 'activityTypeLabel', {});
  const expected = {
    MARGIN_POSITION_OPENED: 'Margin entry accepted',
    MARGIN_ENTRY_FILL: 'Margin entry fill',
    MARGIN_POSITION_CANCELED: 'Margin position canceled',
    SPOT_MARGIN_INTEREST: 'Margin interest',
    SPOT_MARGIN_ORPHAN_REPAYMENT: 'Margin borrow repayment',
    SPOT_MARGIN_PENDING_CANCEL_REPAYMENT: 'Margin canceled entry repayment',
    SPOT_MARGIN_REPAYMENT: 'Margin close repayment',
    SPOT_MARGIN_LIQUIDATION: 'Margin liquidation',
  };
  for (const [event, text] of Object.entries(expected)) assert.equal(label(event), text);
  const filters = read(walletPath).split('const activityTypeFilters = [')[1]?.split('] as const;')[0];
  assert.ok(filters);
  for (const [event, text] of Object.entries(expected)) {
    assert.ok(filters.includes("['" + event + "', '" + text + "']"), event);
  }
  assert.ok(filters.includes("['GATE2_SPOT_ORDER', 'Spot / Margin order reserve']"));
  assert.equal(label('GATE2_SPOT_ORDER', 'SPOT_MARGIN_ORDER_RESERVE'), 'Margin entry reserve');
  assert.equal(label('GATE2_SPOT_ORDER', 'GATE2_SPOT_ORDER_RESERVE'), 'Spot order');
  assert.equal(label('LOAN_REPAYMENT'), 'Loan repayment');
  assert.equal(label('UNRECOGNIZED_ACTIVITY'), 'Wallet activity');
});
