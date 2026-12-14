import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { hasPermission, ROLE_LIST } from "../../Admin/src/admin/config/roles.ts";

test("The two active Admin roles have scoped permissions and the legacy role has none", () => {
  assert.deepEqual(ROLE_LIST.map(({ id }) => id).sort(), ["ADMIN", "SUPER_ADMIN"]);
  for (const role of ["ADMIN", "SUPER_ADMIN", "content_manager"]) {
    const active = role !== "content_manager";
    assert.equal(hasPermission(role, "flags.view"), active);
    assert.equal(hasPermission(role, "flags.edit"), active);
    assert.equal(hasPermission(role, "deposit_wallet.edit"), role === "SUPER_ADMIN");
  }
});

test("withdrawals expose only the final internal approve/reject decision", async () => {
  const source = await readFile(new URL("../../Admin/src/routes/withdrawals.tsx", import.meta.url), "utf8");
  assert.match(source, /kind: "approve"/);
  assert.match(source, /kind: "reject"/);
  assert.match(source, /Approving deducts the accepted withdrawal amount and configured fee from Funding/);
  assert.match(source, /function isWithdrawalPendingReview\(row: Withdrawal\): boolean/);
  assert.match(source, /if \(!canApprove \|\| !isWithdrawalPendingReview\(row\)\) return null;/);
  assert.match(source, /onRetry=\{q\.refresh\}/);
  assert.match(source, /return current !== undefined && !isWithdrawalPendingReview\(current\)/);
  const provider = await readFile(new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url), "utf8");
  assert.match(provider, /approvalPostingExists: hasApprovalPosting\(row\.approvalPostingExists\)/);
  assert.match(provider, /function hasApprovalPosting\(value: unknown\): boolean/);
  assert.match(provider, /approved: hasApprovalPosting\(row\.approvalPostingExists\) \? undefined : "approval_only"/);
  assert.match(source, /approved · internal debit recorded/);
  assert.match(source, /Total internal debit/);
  assert.doesNotMatch(source, /paymentVerified|paymentNotSent|provider\.completeWithdrawal|kind: "complete"|kind: "processing"/);
});

test("Announcements use identity-scoped Query reads and invalidate after writes", async () => {
  const source = await readFile(new URL("../../Admin/src/routes/announcements.tsx", import.meta.url), "utf8");
  assert.match(source, /RouteGuard permission="announcements\.view"/);
  assert.match(source, /session\.can\("announcements\.publish"\)/);
  assert.match(source, /adminScopedQueryKey\("announcements", "list", scope\)/);
  assert.match(source, /adminQueryScope\(session\)/);
  const keys = await readFile(new URL("../../Admin/src/admin/data/query-keys.ts", import.meta.url), "utf8");
  assert.match(keys, /session\.identityStatus/);
  assert.match(keys, /session\.effectivePermissions/);
  assert.match(source, /queryClient\.invalidateQueries\(\{ queryKey, exact: true \}\)/);
  assert.match(source, /createAnnouncement\([\s\S]*?refresh\(\)/);
  assert.match(source, /updateAnnouncement\([\s\S]*?refresh\(\)/);
  assert.match(source, /publishAnnouncement\([\s\S]*?refresh\(\)/);
  assert.match(source, /Announcements could not be refreshed/);
  assert.doesNotMatch(source, /useAdminQuery|q\.refresh\(\)/);
});

test("Maintenance reads use identity-scoped Query state and reconcile schedule/cancel", async () => {
  const source = await readFile(new URL("../../Admin/src/routes/maintenance.tsx", import.meta.url), "utf8");
  assert.match(source, /RouteGuard permission="maintenance\.view"/);
  assert.match(source, /session\.can\("maintenance\.edit"\)/);
  assert.match(source, /adminScopedQueryKey\("maintenance", "windows", scope\)/);
  assert.match(source, /adminQueryScope\(session\)/);
  const keys = await readFile(new URL("../../Admin/src/admin/data/query-keys.ts", import.meta.url), "utf8");
  assert.match(keys, /session\.identityStatus/);
  assert.match(keys, /session\.effectivePermissions/);
  assert.match(source, /queryClient\.invalidateQueries\(\{ queryKey, exact: true \}\)/);
  assert.match(source, /scheduleMaintenanceWindow\([\s\S]*?refresh\(\)/);
  assert.match(source, /cancelMaintenanceWindow\([\s\S]*?refresh\(\)/);
  assert.match(source, /Maintenance windows could not be refreshed/);
  assert.doesNotMatch(source, /useAdminQuery|q\.refresh\(\)|visibilitychange|setInterval/);
});

test("Binary Admin invalidates scoped reads after settlement, realtime updates and tab recovery", async () => {
  const source = await readFile(new URL("../../Admin/src/routes/binary.tsx", import.meta.url), "utf8");
  const provider = await readFile(new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url), "utf8");
  const gateway = await readFile(new URL("../../backend/src/communications/communications.gateway.ts", import.meta.url), "utf8");
  const alerts = await readFile(new URL("../../backend/src/communications/admin-operator-alerts.service.ts", import.meta.url), "utf8");
  assert.match(source, /provider\.subscribeToBinaryPositions\(\(\) => \{\s*refreshPositions\(\);/);
  assert.ok(source.includes("queryClient.invalidateQueries({ queryKey: positionsKey, exact: true })"));
  assert.ok(source.includes("onCloseSettlement();") && source.includes("onRefresh();"));
  assert.ok(source.includes("refetchInterval: 15_000") && source.includes("refetchIntervalInBackground: false"));
  assert.match(
    source,
    /onSuccess=\{\(\) => \{\s*setPausing\(null\);\s*void queryClient\.invalidateQueries\(\{ queryKey: pairsKey, exact: true \}\);\s*\}\}/,
  );
  assert.ok(provider.includes('socket.on("binary-positions.changed", notifyBinaryPositions)'));
  assert.ok(gateway.includes("hasPermission(user.userId, 'binary.view')"));
  assert.ok(gateway.includes("Communications snapshot access is not allowed"));
  assert.ok(gateway.includes("ADMIN_BINARY_POSITIONS_ROOM).emit('binary-positions.changed', { updatedAt:"));
  assert.ok(alerts.includes('event.eventType === "BINARY_POSITION_SETTLED"'));
});

test('Admin loans never report an unprovided repayment total as zero', async () => {
  const source = await readFile(new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url), 'utf8');
  assert.match(source, /totalRepaid: stringValue\(row\.totalRepaidDecimal, "unavailable"\)/);
});

test("Binary account and open-position outcome controls do not depend on funding origin", async () => {
  const users = await readFile(new URL("../../Admin/src/routes/users.tsx", import.meta.url), "utf8");
  const binary = await readFile(new URL("../../Admin/src/routes/binary.tsx", import.meta.url), "utf8");
  const provider = await readFile(new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url), "utf8");
  const service = await readFile(new URL("../../backend/src/binary/binary.service.ts", import.meta.url), "utf8");
  const admin = await readFile(new URL("../../backend/src/admin/admin.service.ts", import.meta.url), "utf8");
  const gateway = await readFile(new URL("../../backend/src/sqlite/sqlite-financial-command.gateway.ts", import.meta.url), "utf8");
  assert.doesNotMatch(users, /operator-designated synthetic|future synthetic positions/);
  assert.doesNotMatch(binary, /fundingProvenance !== "SYNTHETIC"|Mixed standard and synthetic funds|Synthetic stake/);
  assert.doesNotMatch(service, /fundingProvenance === "SYNTHETIC"/);
  assert.doesNotMatch(admin, /position\.fundingProvenance !== "SYNTHETIC"/);
  assert.doesNotMatch(gateway, /Simulated Binary outcomes require a fully synthetic research position/);
  assert.match(binary, /position\.status !== "open"/);
  assert.match(binary, /Date\.parse\(position\.expiresAt\)/);
  assert.match(binary, /expiryMs <= Date\.now\(\)/);
  assert.match(binary, /This position has expired/);
  // An explicit NORMAL per-position override is not equivalent to DEFAULT
  // (inherit); the admin adapter must preserve this operator decision.
  assert.match(provider, /row\.researchOverride === "NORMAL"/);
  const types = await readFile(new URL("../../Admin/src/admin/types/index.ts", import.meta.url), "utf8");
  assert.match(types, /researchOverride\?: "NORMAL" \| "WIN" \| "LOSS" \| null;/);
});

test('Admin customer Mining holdings derive from subscription records rather than absent entitlement flags', async () => {
  const users = await readFile(new URL("../../Admin/src/routes/users.tsx", import.meta.url), "utf8");
  assert.match(users, /selectedCustomerMiningSubscriptions/);
  assert.match(users, /p\.listMiningSubscriptions\(selected\.id\)/);
  assert.match(users, /row\.userId === selected\?\.id/);
  assert.match(users, /title: "Mining subscriptions \(durable holdings\)"/);
  assert.match(users, /A plan subscription is not a product-access entitlement/);
  assert.match(users, /title: "Product access flags \(not holdings\)"/);
});


test('Admin mining subscriptions retain global overview while selecting guarded per-user rows', async () => {
  const controller = await readFile(new URL("../../backend/src/admin/admin.controller.ts", import.meta.url), "utf8");
  const provider = await readFile(new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url), "utf8");
  assert.match(controller, /@RequireAdminPermission\("mining\.view"\)/);
  assert.match(controller, /ParseUUIDPipe\(\{ optional: true \}\)/);
  assert.match(controller, /this\.miningService\.getUserSubscriptions\(userId\)/);
  assert.match(controller, /this\.miningService\.getAllSubscriptions\(\)/);
  assert.match(provider, /encodeURIComponent\(userId\)/);
});

test("Binary Admin pair availability reanchors in the scoped foreground pairs view", async () => {
  const source = await readFile(new URL("../../Admin/src/routes/binary.tsx", import.meta.url), "utf8");
  assert.ok(source.includes('refetchInterval: view === "pairs" ? 30_000 : false'));
  assert.ok(source.includes('if (view === "pairs") void queryClient.invalidateQueries({ queryKey: pairsKey, exact: true });'));
  assert.ok(source.includes('binaryQueryKey("pairs", queryScope)'));
});
