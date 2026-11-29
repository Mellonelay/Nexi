import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { hasPermission } from "../src/admin/config/roles.ts";

test("Content Manager mirrors the effective Backend feature flag edit permission", () => {
  assert.equal(hasPermission("content_manager", "flags.view"), true);
  assert.equal(hasPermission("content_manager", "flags.edit"), true);
});

test("withdrawals expose supported review/failure actions without unsupported processing/completion", async () => {
  const source = await readFile(new URL("../src/routes/withdrawals.tsx", import.meta.url), "utf8");
  assert.match(source, /kind: "review"/);
  assert.match(source, /kind: "failed"/);
  assert.match(source, /kind: "approve"/);
  assert.match(source, /kind: "reject"/);
  assert.doesNotMatch(source, /Mark processing|Mark completed/);
  assert.doesNotMatch(source, /kind: "processing"|kind: "completed"/);
});

test("Binary Admin refreshes authoritative positions after settlement and tab recovery", async () => {
  const source = await readFile(new URL("../src/routes/binary.tsx", import.meta.url), "utf8");
  const provider = await readFile(new URL("../src/admin/data/nexi-api-provider.ts", import.meta.url), "utf8");
  const gateway = await readFile(new URL("../../backend/src/communications/communications.gateway.ts", import.meta.url), "utf8");
  const alerts = await readFile(new URL("../../backend/src/communications/admin-operator-alerts.service.ts", import.meta.url), "utf8");
  assert.ok(source.includes("provider.subscribeToBinaryPositions(() => posQ.refresh())"));
  assert.ok(source.includes("onCloseSettlement();") && source.includes("onRefresh();"));
  assert.ok(source.includes('window.addEventListener("focus", refreshWhenVisible)'));
  assert.ok(source.includes('document.addEventListener("visibilitychange", refreshWhenVisible)'));
  assert.ok(provider.includes('socket.on("binary-positions.changed", notifyBinaryPositions)'));
  assert.ok(gateway.includes("hasPermission(user.userId, 'binary.view')"));
  assert.ok(gateway.includes("Communications snapshot access is not allowed"));
  assert.ok(gateway.includes("ADMIN_BINARY_POSITIONS_ROOM).emit('binary-positions.changed', { updatedAt:"));
  assert.ok(alerts.includes('event.eventType === "BINARY_POSITION_SETTLED"'));
});

test("Binary research controls follow synthetic-funds provenance without account enrollment", async () => {
  const users = await readFile(new URL("../src/routes/users.tsx", import.meta.url), "utf8");
  const binary = await readFile(new URL("../src/routes/binary.tsx", import.meta.url), "utf8");
  const provider = await readFile(new URL("../src/admin/data/nexi-api-provider.ts", import.meta.url), "utf8");
  assert.doesNotMatch(users, /binaryResearchEligible/);
  assert.match(users, /operator-designated synthetic/);
  assert.match(binary, /fundingProvenance !== "SYNTHETIC"/);
  assert.match(binary, /Mixed standard and synthetic funds/);
  assert.match(binary, /Synthetic stake/);
  assert.match(binary, /fundingProvenance !== "SYNTHETIC"/);
  assert.match(provider, /row\.fundingProvenance === "MIXED"/);
  assert.match(provider, /syntheticStake/);
});
