import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const transfer = source('frontend/app/dashboard/wallet/components/TransferModal.tsx');
const wallet = source('frontend/app/dashboard/wallet/page.tsx');
const options = source('frontend/app/dashboard/binary/BinaryPageClient.tsx');
const chart = source('frontend/app/components/TradingChart.tsx');

test('transfer swaps only the draft and checks the active source scope with exact decimals', () => {
  const swap = transfer.slice(transfer.indexOf('const swapAccounts'), transfer.indexOf('return <ModalSurface'));
  assert.match(swap, /setSourceScope\(destinationScope\)/);
  assert.match(swap, /setDestinationScope\(sourceScope\)/);
  assert.match(swap, /setAmount\(''\)/);
  assert.doesNotMatch(swap, /api\.post|submit\(/);
  assert.match(transfer, /availableByScope\[sourceScope\]/);
  assert.match(transfer, /decimalLessThanOrEqual\(amount, spendable\)/);
  assert.match(transfer, /if \(!canMove\)/);
  assert.match(transfer, /onViewReceipt\(receipt\.reference\)/);
  assert.match(wallet, /if \(!balancePreviewReady\) return \{\}/);
});

test('short Wallet transfer layouts keep the selected denomination with its value', () => {
  assert.match(transfer, /id="transfer-available" className="[^"]*flex-wrap/);
  assert.ok(transfer.includes("{displaySpendableAmount(spendable, walletAsset)}{'\\u00a0'}{walletAsset}"));
});

test('asset drill-down pins the existing scoped cursor-backed Activity query', () => {
  assert.match(wallet, /asset: focusedAsset \?\? activityAssetFilter/);
  assert.match(wallet, /walletQueryKeys\.activity\(userId\)/);
  assert.match(wallet, /getNextPageParam:/);
  assert.match(wallet, /holdings and activity/);
  assert.match(wallet, /concealed=\{walletAmountsHidden\}/);
});

test('Options retains exact terms, separates chart readiness and keeps visible attribution', () => {
  assert.match(options, /data-ticket-ready=\{reviewReady/);
  assert.match(options, /walletOverviewQuery\.isPending \|\| walletOverviewQuery\.isStale/);
  assert.match(options, /acceptedPayoutRateForPosition\(inlineLivePosition/);
  assert.match(chart, /data-has-candles/);
  assert.match(chart, /attributionLogo: false/);
  assert.doesNotMatch(chart, /Charts by TradingView|Chart license/);
});

test('wallet polish removes the marked copy without weakening existing controls', () => {
  const deposit = source('frontend/app/dashboard/wallet/components/DepositModal.tsx');
  const withdraw = source('frontend/app/dashboard/wallet/components/WithdrawModal.tsx');
  assert.doesNotMatch(deposit, /Deposit notice|\{destination\.(?:label|notice|instructions)\}|Research only:|After you submit your receipt/);
  assert.doesNotMatch(withdraw, /The withdrawal request reserves/);
  assert.match(deposit, /destinationEnabled &&/);
  assert.match(deposit, /usableAddress \? \(/);
  assert.match(withdraw, /security\?\.passwordSet && securityPassword\.trim\(\)/);
  assert.match(withdraw, /!securityReady/);
  assert.match(deposit, /displayWalletAmount\(destination\.maxDeposit\)/);
  assert.match(withdraw, /displayWalletAmount\(selectedCapability\.withdrawalFee\)/);
  assert.match(deposit, /WalletChoiceSheet label="Network"/);
  assert.match(withdraw, /WalletChoiceSheet label="Network"/);
});

test('transfer picker and server admission share the authoritative scope policy', () => {
  const gateway = source('backend/src/sqlite/sqlite-financial-command.gateway.ts');
  const service = source('backend/src/financial/financial-operations.service.ts');
  const controller = source('backend/src/financial/financial-operations.controller.ts');
  assert.match(controller, /@Get\("wallet-transfer-capabilities"\)\s*@UseGuards\(JwtAuthGuard, AuthSurfaceGuard\)\s*@RequireAuthSurface\("PUBLIC"\)/);
  assert.match(service, /this\.d1\.getTransferAssetsForWalletScope\(scope\)/);
  assert.match(gateway, /isAssetSupportedForWalletScope[\s\S]{0,230}getTransferAssetsForWalletScope\(scopeValue, assetValue\)/);
  assert.match(transfer, /WalletChoiceSheet label="Asset"[^>]*searchable/);
  assert.match(transfer, /eligibilityReady && !wrongAsset/);
  assert.match(transfer, /eligibleIn\(sourceScope, asset\)[^\n]+eligibleIn\(destinationScope, asset\)/);
  assert.match(transfer, /onViewHistory\(\); close\(\)/);
  assert.match(wallet, /setActivityTypeFilter\('WALLET_ACCOUNT_TRANSFER'\)/);
});

test('display formatting preserves native values including dust and long exact balances', async () => {
  const { displayWalletAmount } = await import('../../frontend/app/dashboard/wallet/components/wallet-display-amount.ts');
  assert.equal(displayWalletAmount('1000000.0'), '1,000,000');
  assert.equal(displayWalletAmount('0.00000000910000'), '0.0000000091');
  assert.equal(displayWalletAmount('99999999999999999999.1234567890'), '99,999,999,999,999,999,999.123456789');
  assert.equal(displayWalletAmount('0.0'), '0');
  assert.equal(displayWalletAmount(null), '—');
});

test('audit preserves exact 24h volume, asset focus restoration, and accessible chart notice', () => {
  const spot = source('frontend/app/dashboard/spot/SpotPageClient.tsx');
  const selector = source('frontend/app/dashboard/wallet/components/WalletChoiceSheet.tsx');
  assert.match(spot, /formatMarketDecimal\(volumeDecimal \?\? String\(volume\)\)/);
  assert.match(spot, /Full volume<\/summary>\s*<bdi[^>]*>\{reportedVolume\}/);
  assert.match(wallet, /getElementById\('wallet-asset-' \+ encodeURIComponent\(restoredAsset\)\)/);
  assert.match(selector, /friendly\?\.toUpperCase\(\)\.endsWith/);
  assert.doesNotMatch(chart, /Charts by TradingView|Chart license/);
});

test('network labels stay normalized outside the picker', () => {
  const deposit = source('frontend/app/dashboard/wallet/components/DepositModal.tsx');
  const withdraw = source('frontend/app/dashboard/wallet/components/WithdrawModal.tsx');
  assert.match(deposit, /walletNetworkName\(destination.networkName, destination.network\)/);
  assert.match(deposit, /walletNetworkName\(row.networkName, row.network\)/);
  assert.match(withdraw, /Asset \/ network: .*walletNetworkName\(selectedCapability.networkName, selectedCapability.network\)/);
});

test('a successful HTTP response must still contain a usable Margin quote', () => {
  const quoteApi = source('frontend/app/lib/margin-api.ts');
  assert.match(quoteApi, /api\.get<unknown>\('\/spot\/margin\/quote'/);
  assert.match(quoteApi, /Array\.isArray\(quote\)/);
  assert.match(quoteApi, /typeof quote\.pair !== 'string' \|\| normalize\(quote\.pair\) !== normalize\(pair\)/);
  assert.match(quoteApi, /quote\.state !== 'LIVE'/);
  assert.match(quoteApi, /!Array\.isArray\(quote\.leverageOptions\)/);
});

test('recovered and direct account transfers show the original receipt before secondary refresh', () => {
  const recover = transfer.slice(transfer.indexOf('const recheckUnknownTransfer'), transfer.indexOf('const wasOpen'));
  const submit = transfer.slice(transfer.indexOf('const submit ='), transfer.indexOf('if (!isOpen) return null'));
  assert.match(recover, /modeToRecheck === 'WALLETS'\) setReceipt\(\{ reference: key/);
  assert.ok(recover.indexOf('setReceipt({ reference: key') < recover.indexOf('await onCompleted?.()'));
  assert.ok(submit.indexOf('setReceipt({ reference: intent.key') < submit.indexOf('await onCompleted?.()'));
  assert.match(wallet, /balancePreviewReady: state === 'LIVE' && !wallet\.isStale/);
  assert.match(wallet, /actionsReady: state === 'LIVE' && !wallet\.isFetching && !wallet\.isStale/);
  assert.match(transfer, /!wrongAsset && walletReadReady/);
  assert.match(wallet, /return sign \? exact : '<0\.' \+ '0'\.repeat\(decimals - 1\) \+ '1'/);
});
