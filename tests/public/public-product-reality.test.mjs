import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../../frontend/${path}`, import.meta.url), 'utf8');

test('realtime subscriptions own their cleanup handlers', () => {
  const notifications = read('app/components/NotificationsPanel.tsx');
  const market = read('app/hooks/useRealtimeMarket.ts');

  assert.match(notifications, /socket\.off\(["']connect["'], handleConnect\)/);
  assert.match(market, /socket\??\.off\("connect", handleConnect\)/);
  assert.match(read('app/dashboard/binary/BinaryPageClient.tsx'), /submissionLock\.current/);
  assert.match(read('app/dashboard/spot/SpotPageClient.tsx'), /orderSubmissionLock\.current/);
  assert.match(read('app/dashboard/spot/SpotPageClient.tsx'), /marginSubmissionLock\.current = false/);
});

test('mobile controls expose names to assistive technology', () => {
  const drawer = read('app/components/NavigationDrawer.tsx');
  const timeframe = read('app/components/TimeframeSelector.tsx');
  const asset = read('app/dashboard/asset/[symbol]/page.tsx');
  const support = read('app/dashboard/support/page.tsx');

  assert.match(drawer, /aria-labelledby="nexi-application-drawer-title"/);
  assert.match(drawer, /NEXI, \$\{t\("openApplicationMenu"\)\}/);
  assert.match(read('app/components/AppHeader.tsx'), /toggleAttribute\("data-brand-compact"/);
  assert.match(read('app/globals.css'), /\.nexi-header-brand\[data-brand-compact\]/);
  assert.match(timeframe, /aria-label="Chart timeframe"/);
  assert.match(timeframe, /aria-pressed=\{interval === tf\}/);
  assert.match(support, /Wallet operations/);
  assert.match(support, /supportContactsQueryOptions\(\)/);
  assert.match(read('app/lib/public-reference-queries.ts'), /api\.get<unknown>\('\/public\/config\/support', \{ signal \}\)/);
  assert.doesNotMatch(support, /Ticket subject|Ticket message|Submit ticket|communications\/tickets/);
  assert.doesNotMatch(asset, /router\.replace\(/);
});


test('canonical market identity has all 53 local asset marks', () => {
  const assetDir = new URL("../../frontend/public/assets/market/", import.meta.url);
  const icons = readdirSync(assetDir).filter((name) => name.endsWith('.svg') && name !== 'usdt.svg').sort();
  assert.equal(icons.length, 53);
  assert.match(read('app/lib/asset-registry.ts'), /ASSET_REGISTRY_COUNT = ASSET_REGISTRY\.length/);
  assert.match(read('app/dashboard/components/QuotesHubVisuals.tsx'), /<AssetIcon/);
  assert.match(read('app/dashboard/asset/[symbol]/page.tsx'), /<AssetIcon/);
});

test('product interaction feedback is progressive and accessibility-aware', () => {
  const runtime = read('app/components/RootClientRuntime.tsx');
  const haptics = read('app/lib/haptics.ts');
  const globals = read('app/globals.css');

  assert.match(runtime, /document\.addEventListener\('click', onClick, true\)/);
  assert.match(runtime, /document\.removeEventListener\('click', onClick, true\)/);
  assert.match(runtime, /!event\.isTrusted \|\| event\.defaultPrevented/);
  assert.match(haptics, /navigator\.vibrate/);
  assert.match(haptics, /prefers-reduced-motion: reduce/);
  assert.match(globals, /prefers-reduced-transparency: reduce/);
});

test('Public root runtime does not send unauthenticated user-identity heartbeats', () => {
  const runtime = read('app/components/RootClientRuntime.tsx');
  // Backend EventsGateway only accepts client.data.authenticatedUser, never a
  // userId claimed by an untrusted socket payload. Authenticated feature
  // namespaces establish their own socket sessions.
  assert.doesNotMatch(runtime, /socket\.emit\(['"]heartbeat['"]/);
  assert.doesNotMatch(runtime, /io\(apiUrl/);
});

test('public product copy does not expose raw market-state enums', () => {
  const primitives = read('app/components/PagePrimitives.tsx');
  const account = read('app/components/AccountIdentityHeader.tsx');
  const quotes = read('app/dashboard/page.tsx');

  assert.match(primitives, /productStateLabel\(state\)/);
  assert.match(account, /productStateLabel\(state\)/);
  assert.match(quotes, /item\.source === ["']fallback["']\) return ["']—["']/);
});


test('public geometry keeps touch targets stable and critical labels reflow under text enlargement', () => {
  const header = read('app/components/AppHeader.tsx');
  const variants = read('app/components/nexi-variants.ts');
  const globalCss = read('app/globals.css');
  const tokens = read('app/styles/nexi-tokens.generated.css');
  const selector = read('app/components/SymbolSelector.tsx');
  const asset = read('app/dashboard/asset/[symbol]/page.tsx');
  const binary = read('app/dashboard/binary/BinaryPageClient.tsx');
  const wallet = read('app/dashboard/wallet/page.tsx');

  assert.match(header, /h-\[44px\] w-\[44px\]/);
  assert.match(tokens, /--nexi-control-height:\s*44px/);
  assert.match(globalCss, /--nexi-touch-target:\s*max\(var\(--nexi-control-height\),\s*2\.75rem\)/);
  assert.match(variants, /min-h-\[var\(--nexi-touch-target\)\]/);
  assert.match(wallet, /View activity[\s\S]*min-h-\[44px\]/);
  assert.match(wallet, /Search assets[\s\S]*min-h-\[44px\]/);
  assert.match(selector, /span className="min-w-0 whitespace-normal text-left leading-tight"/);
  assert.match(selector, /pairLabel\.slice\(0, pairSeparator \+ 1\)\}<\/span><wbr \/><span className="whitespace-nowrap">/);
  assert.match(asset, /h1 className="break-words text-\[length:var\(--nexi-page-heading-size\)\][^\n]*leading-\[1\.25\]/);
  assert.match(globalCss, /--nexi-page-heading-size:\s*1\.5rem;/);
  assert.match(globalCss, /--nexi-page-heading-size:\s*clamp\(1\.5rem,\s*5\.6vw,\s*1\.875rem\)/);
  assert.match(binary, /<h1 id="binary-heading" className="nexi-market-identity-label[^"]*">Options<\/h1>/);
  assert.match(globalCss, /\.nexi-market-identity-label\s*\{[^}]*font-size:\s*0\.8125rem;[^}]*line-height:\s*1\.125rem;/);
  assert.match(selector, /min-h-\[var\(--nexi-touch-target\)\]/);
  assert.match(asset, /grid-cols-\[repeat\(auto-fit,minmax\(min\(100%,7rem\),1fr\)\)\]/);
});
