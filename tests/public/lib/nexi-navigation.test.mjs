import test from 'node:test';
import assert from 'node:assert/strict';
import { isSafeNexiRoute, previousSafeRoute, scrollHistoryMarker, updateDashboardVisits, entryScrollKey } from "../../../frontend/app/lib/nexi-navigation.ts";

test('accepts only recognized in-app dashboard routes', () => {
  assert.equal(isSafeNexiRoute('/dashboard/spot?symbol=BTCUSDT'), true);
  assert.equal(isSafeNexiRoute('/dashboard/asset/BTCUSDT'), true);
  assert.equal(isSafeNexiRoute('/dashboard/admin'), false);
  assert.equal(isSafeNexiRoute('https://example.com/dashboard'), false);
});

test('returns a safe prior route and preserves its query state', () => {
  assert.deepEqual(
    previousSafeRoute(['/dashboard', '/dashboard/asset/BTCUSDT', '/dashboard/spot?symbol=BTCUSDT'], '/dashboard/spot?symbol=BTCUSDT', '/dashboard'),
    { target: '/dashboard/asset/BTCUSDT', history: ['/dashboard', '/dashboard/asset/BTCUSDT'] },
  );
});

test('uses the deterministic parent when prior history is absent or unsafe', () => {
  assert.deepEqual(previousSafeRoute(['/dashboard/admin'], '/dashboard/spot', '/dashboard'), { target: '/dashboard', history: ['/dashboard/spot'] });
  assert.deepEqual(previousSafeRoute(['/dashboard/asset/BTCUSDT'], '/dashboard/spot', '/dashboard'), { target: '/dashboard', history: ['/dashboard/spot'] });
});

test('entry markers preserve framework fields and distinguish identical URLs',()=>{
 const state={__NA:true,__PRIVATE_NEXTJS_INTERNALS_TREE:{test:true},other:7};
 const a=scrollHistoryMarker(state,'/dashboard/spot',()=> 'a');
 const b=scrollHistoryMarker(state,'/dashboard/spot',()=> 'b');
 assert.equal(a.state.__PRIVATE_NEXTJS_INTERNALS_TREE,state.__PRIVATE_NEXTJS_INTERNALS_TREE);
 assert.equal(a.state.other,7);
 assert.equal(Object.hasOwn(state,'nexiScrollEntry'),false);
 assert.equal(scrollHistoryMarker(a.state,'/dashboard/spot',()=> 'unused').id,'a');
 assert.notEqual(entryScrollKey(a.id,'/dashboard/spot'),entryScrollKey(b.id,'/dashboard/spot'));
 const visits=[{route:'/dashboard/spot',entryId:'a'},{route:'/dashboard/wallet',entryId:'w'},{route:'/dashboard/spot',entryId:'b'}];
 assert.deepEqual(updateDashboardVisits(visits,visits[0],true),[visits[0]]);
 assert.deepEqual(updateDashboardVisits(visits,visits[2],true),visits);
});
