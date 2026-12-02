import assert from "node:assert/strict";
import test from "node:test";
import { readFile, readdir } from "node:fs/promises";

import { getVisibleNavGroups } from "../../Admin/src/admin/config/navigation.ts";

test("visible workspaces keep the configured landing route when permitted", () => {
  const groups = getVisibleNavGroups(() => true);

  assert.equal(groups.length, 8);
  assert.deepEqual(
    groups.map(({ id, primary }) => [id, primary]),
    [
      ["overview", "/overview"],
      ["clients", "/users"],
      ["trading", "/binary"],
      ["wallet-finance", "/networks"],
      ["markets", "/assets"],
      ["products", "/mining"],
      ["communications", "/messages"],
      ["settings", "/frontend-control"],
    ],
  );
});

test("visible workspaces hide unauthorized groups and use an allowed landing route", () => {
  const denied = new Set(["users.view", "kyc.view", "sessions.view", "binary.view"]);
  const groups = getVisibleNavGroups((permission) => !denied.has(permission));
  const trading = groups.find(({ id }) => id === "trading");

  assert.equal(
    groups.some(({ id }) => id === "clients"),
    false,
  );
  assert.equal(trading.primary, "/settlements");
  assert.deepEqual(
    trading.items.map(({ to }) => to),
    ["/settlements", "/spot"],
  );
});

test("normal Admin navigation and generated route tree exclude retired destinations", async () => {
  const groups = getVisibleNavGroups(() => true);
  const visible = new Set(groups.flatMap(({ items }) => items.map(({ to }) => to)));
  const files = await readdir(new URL("../../Admin/src/routes/", import.meta.url));
  const routeTree = await readFile(new URL("../../Admin/src/routeTree.gen.ts", import.meta.url), "utf8");
  assert.equal(visible.size, 21);
  for (const path of [
    "/exposure",
    "/localization",
    "/roles",
    "/approvals",
    "/audit",
    "/health",
    "/wallets",
    "/sessions",
    "/navigation",
    "/feature-flags",
    "/support",
    "/reconciliation",
    "/sandbox",
  ]) {
    assert.equal(visible.has(path), false, `${path} must not appear in normal navigation`);
    assert.equal(files.includes(path.slice(1) + ".tsx"), false, path + " route file must be retired");
    assert.ok(
      !routeTree.includes("'" + path + "'") && !routeTree.includes(JSON.stringify(path)),
      path + " must not be registered",
    );
  }
  const businessRoutes = files
    .filter((name) => name.endsWith(".tsx") && !name.startsWith("-") && !["__root.tsx", "index.tsx"].includes(name))
    .map((name) => "/" + name.slice(0, -4))
    .sort();
  assert.deepEqual(businessRoutes, [...visible].sort());
  for (const path of [
    "/binary",
    "/users",
    "/networks",
    "/frontend-control",
    "/admins",
    "/maintenance",
  ]) {
    assert.equal(visible.has(path), true, `${path} must remain reachable in normal navigation`);
  }
});

test("public settings remains reachable with navigation-only or flags-only access", () => {
  for (const permission of ["navigation.view", "flags.view"]) {
    const groups = getVisibleNavGroups((candidate) => candidate === permission);
    const settings = groups.find(({ id }) => id === "settings");
    assert.ok(settings, "settings workspace should be visible");
    assert.equal(settings.primary, "/frontend-control");
    assert.deepEqual(
      settings.items.map(({ to }) => to),
      ["/frontend-control"],
    );
  }
  assert.equal(
    getVisibleNavGroups(() => false).some(({ id }) => id === "settings"),
    false,
  );
});
