import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const root = new URL("../../frontend/", import.meta.url);
const read = (relative) => readFileSync(new URL(relative, root), 'utf8');
const market = read('app/hooks/useMarketData.ts');
const registry = read('app/lib/asset-registry.ts');
const icon = read('app/components/AssetIcon.tsx');

assert.doesNotMatch(market, /FALLBACK_MARKETS/);
assert.match(market, /setPrices\(marketCatalog\(\)\)/);
assert.match(read('app/lib/market-catalog.ts'), /price: null, change: null/);
assert.match(registry, /\/assets\/market\/\$\{asset\.iconKey\}\.svg/);
assert.match(icon, /onError=\{\(\) => setSourceAvailable\(false\)\}/);
console.log('Market authority and canonical icon source conformance: PASS');


test('market discovery is projected from the canonical 53-asset registry', () => {
  const catalog = read('app/lib/market-catalog.ts');
  const hook = read('app/hooks/useMarketData.ts');
  assert.match(catalog, /ASSET_REGISTRY\.map\(\(asset\) => liveByAsset\.get\(asset\.id\) \?\? pairFor\(asset\)\)/);
  assert.match(hook, /applyMarketSnapshot\(current, data/);
  assert.match(catalog, /sequence\?: string/);
  assert.match(catalog, /nextSequence <= previousSequence/);
  assert.match(hook, /market_snapshot/);
  assert.match(hook, /market_tick/);
  assert.doesNotMatch(hook, /const crypto = \[/);
});

test('market, Binary and communications sockets keep recovering after extended outages', () => {
  const consumers = [
    'app/hooks/useRealtimeMarket.ts',
    'app/hooks/useMarketData.ts',
    'app/dashboard/binary/BinaryPageClient.tsx',
    'app/dashboard/messages/page.tsx',
    'app/dashboard/spot/SpotPageClient.tsx',
    'app/components/NotificationsPanel.tsx',
  ];
  for (const owner of consumers) {
    const source = read(owner);
    assert.match(source, /reconnectionAttempts:\s*Infinity/, owner);
    assert.match(source, /reconnectionDelayMax:\s*8_000/, owner);
  }
});
