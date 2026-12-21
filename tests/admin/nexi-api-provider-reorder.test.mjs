import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { reorderByIds } from "../../Admin/src/admin/data/banner-order.ts";
import { ALL_ROUTES, findRoute, NAV_GROUPS } from "../../Admin/src/admin/config/navigation.ts";
import {
  mapBinaryPositionStatus,
  mapLedgerScope,
  mapWalletAccount,
  mapLedgerPosting,
} from "../../Admin/src/admin/types/index.ts";
import { isPublishedAnnouncement } from "../../Admin/src/admin/data/announcement-status.ts";
import { isOngoingBinaryPositionStatus } from "../../Admin/src/admin/data/binary-position-view.ts";
import { groupAdminMessageConversations } from "../../Admin/src/admin/data/message-conversations.ts";
import { buildOverviewWorkItems } from "../../Admin/src/admin/data/overview-work-items.ts";
import { learnCategoryStatusUpdate } from "../../Admin/src/admin/data/learn-category-status.ts";
import ts from "typescript";

async function loadLiveProvider({ socketModuleUrl } = {}) {
  const url = new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url);
  const source = await readFile(url, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });
  const executable = outputText
    .replaceAll("import.meta.env.DEV", "false")
    .replace(/from "([^"]+)"/g, (_, specifier) => {
      const resolved =
        specifier === "socket.io-client" && socketModuleUrl
          ? socketModuleUrl
          : specifier.startsWith(".")
            ? new URL(`${specifier}${specifier === "../types" ? "/index.ts" : ".ts"}`, url).href
            : import.meta.resolve(specifier);
      return `from ${JSON.stringify(resolved)}`;
    });
  return import(`data:text/javascript;base64,${Buffer.from(executable).toString("base64")}`);
}


test("Admin login rejects malformed success and accepts an optional refresh token", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "",
  });
  const user = { id: "operator", email: "operator@example.test", role: "ADMIN", kycStatus: "APPROVED" };
  let response;
  t.mock.method(globalThis, "fetch", async () => Response.json(response));
  for (const invalid of [
    null,
    { user },
    { access_token: "", user },
    { access_token: "access", user: [] },
    { access_token: "access", user, refresh_token: 123 },
  ]) {
    response = invalid;
    await assert.rejects(provider.login("operator@example.test", "test-password"), /Invalid Admin login response/);
  }
  response = { access_token: "access", user };
  assert.deepEqual(await provider.login("operator@example.test", "test-password"), {
    access_token: "access", refresh_token: undefined, user,
  });
});

test("Admin rejects empty refreshed credentials without writing or retrying", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let tokenWrites = 0;
  let protectedRequests = 0;
  let refreshResponse;
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "expired-access",
    getRefreshToken: async () => "original-refresh",
    setTokens: () => { tokenWrites++; },
  });
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).endsWith("/admin/auth/refresh")) return Response.json(refreshResponse);
    protectedRequests++;
    return Response.json({ message: "Expired" }, { status: 401 });
  });
  for (const malformed of [
    { access_token: "", refresh_token: "next-refresh" },
    { access_token: "next-access", refresh_token: "" },
    { access_token: "   ", refresh_token: "next-refresh" },
    { access_token: "next-access", refresh_token: "   " },
  ]) {
    refreshResponse = malformed;
    await assert.rejects(provider.listUsers(), /Admin session refresh returned invalid tokens/);
  }
  assert.equal(tokenWrites, 0);
  assert.equal(protectedRequests, 4);
});

test("Admin session refresh refuses to restore tokens after operator logout", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let accessToken = "expired-operator-a";
  let refreshToken = "refresh-operator-a";
  let tokenWrites = 0;
  let resolveRefresh;
  const refreshStarted = Promise.withResolvers();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => accessToken,
    getRefreshToken: async () => refreshToken,
    setTokens: (access, refresh) => { tokenWrites++; accessToken = access; refreshToken = refresh; },
  });
  let protectedRequests = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).endsWith("/admin/auth/refresh")) {
      refreshStarted.resolve();
      return new Promise((resolve) => { resolveRefresh = resolve; });
    }
    protectedRequests++;
    return Response.json({ message: "Expired" }, { status: 401 });
  });
  const request = provider.listUsers();
  await refreshStarted.promise;
  // Session storage was cleared by the Admin login boundary while refresh was pending.
  accessToken = "";
  refreshToken = "";
  resolveRefresh(Response.json({ access_token: "old-operator-token", refresh_token: "old-operator-refresh" }));
  await assert.rejects(request, /session changed during refresh/i);
  assert.equal(tokenWrites, 0);
  assert.equal(accessToken, "");
  assert.equal(refreshToken, "");
  assert.equal(protectedRequests, 1);
});

test("Admin late 401 from an old operator is never refreshed under a different login", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let accessToken = "operator-a";
  let refreshToken = "refresh-a";
  let finishFirst;
  const firstStarted = Promise.withResolvers();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => accessToken,
    getRefreshToken: async () => refreshToken,
    setTokens: () => { throw Error("must not refresh"); },
  });
  let refreshes = 0;
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).endsWith("/admin/auth/refresh")) { refreshes++; throw Error("must not refresh"); }
    firstStarted.resolve();
    return new Promise((resolve) => { finishFirst = resolve; });
  });
  const request = provider.listUsers();
  await firstStarted.promise;
  accessToken = "operator-b";
  refreshToken = "refresh-b";
  finishFirst(Response.json({ message: "Expired" }, { status: 401 }));
  await assert.rejects(request, /Admin principal changed during request/i);
  assert.equal(refreshes, 0);
});

test("Admin rejects a late successful response from an earlier operator", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let token = "operator-a";
  const started = Promise.withResolvers();
  let finish;
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => token,
  });
  t.mock.method(globalThis, "fetch", async () => {
    started.resolve();
    return new Promise((resolve) => { finish = resolve; });
  });
  const pending = provider.listUsers();
  await started.promise;
  token = "operator-b";
  finish(Response.json([{ id: "old-operator-user" }]));
  await assert.rejects(pending, /Admin principal changed during request/i);
});

test("Admin reuses an already refreshed same-operator token without rotating it again", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const tokenFor = (revision) =>
    'e30.' + Buffer.from(JSON.stringify({ sub: "operator-1", revision })).toString("base64url") + '.sig';
  let token = tokenFor(1);
  const requests = [];
  const started = Promise.withResolvers();
  let finish;
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => token,
    getRefreshToken: async () => { throw Error("must not rotate again"); },
  });
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    requests.push(init.headers.Authorization);
    if (requests.length === 1) {
      started.resolve();
      return new Promise((resolve) => { finish = resolve; });
    }
    return Response.json([{ id: "user-1" }]);
  });
  const pending = provider.listUsers();
  await started.promise;
  token = tokenFor(2);
  finish(Response.json({ message: "Expired" }, { status: 401 }));
  await pending;
  assert.deepEqual(requests, ['Bearer ' + tokenFor(1), 'Bearer ' + tokenFor(2)]);
});

test("client mapping preserves authoritative wallet and KYC data without inventing lifecycle or verification state", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  t.mock.method(globalThis, "fetch", async () =>
    Response.json([
      {
        id: "user-1",
        userCode: 123456,
        email: "a@example.test",
        walletAddress: "0xabc123",
        kycStatus: "PENDING",
      },
      { id: "user-2", userCode: 123457, kycStatus: null },
      { id: "user-3", userCode: 123458 },
    ]),
  );
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "test-token",
  });
  const users = await provider.listUsers();
  assert.equal(users[0].walletAddress, "0xabc123");
  assert.equal(users[0].kyc, "pending");
  assert.equal(users[0].status, "unknown");
  assert.equal(users[1].kyc, "unverified");
  assert.equal(users[2].kyc, "unknown");
});

test("Admin communications share one authenticated socket and clean up subscriptions", async (t) => {
  globalThis.__nexiSocketPool = [];
  t.after(() => {
    delete globalThis.__nexiSocketPool;
  });
  const stub = [
    "export function io(url, options) {",
    "  const handlers = new Map();",
    "  const socket = { url, options, disconnected: 0,",
    "    on(event, callback) { handlers.set(event, callback); return this; },",
    "    fire(event) { handlers.get(event)?.(); },",
    "    disconnect() { this.disconnected += 1; } };",
    "  globalThis.__nexiSocketPool.push(socket);",
    "  return socket;",
    "}",
  ].join("\n");
  const socketModuleUrl = "data:text/javascript;base64," + Buffer.from(stub).toString("base64");
  const { NexiAdminApiProvider } = await loadLiveProvider({ socketModuleUrl });
  let token = "first-token";
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => token,
  });
  let alerts = 0;
  let messages = 0;
  const unsubscribeAlerts = provider.subscribeToOperatorAlerts(() => {
    alerts += 1;
  });
  const unsubscribeMessages = provider.subscribeToCommunications(() => {
    messages += 1;
  });
  assert.equal(globalThis.__nexiSocketPool.length, 1);
  const socket = globalThis.__nexiSocketPool[0];
  assert.equal(socket.url, "https://admin-api.test/communications");
  assert.deepEqual(await new Promise((resolve) => socket.options.auth(resolve)), {
    token: "first-token",
  });
  token = "refreshed-token";
  assert.deepEqual(await new Promise((resolve) => socket.options.auth(resolve)), {
    token: "refreshed-token",
  });
  socket.fire("connect");
  socket.fire("operator-alerts.changed");
  assert.equal(alerts, 2);
  assert.equal(messages, 2);
  unsubscribeAlerts();
  assert.equal(socket.disconnected, 0);
  socket.fire("communications.changed");
  assert.equal(alerts, 2);
  assert.equal(messages, 3);
  unsubscribeMessages();
  assert.equal(socket.disconnected, 1);
  const unsubscribeAgain = provider.subscribeToOperatorAlerts(() => {});
  assert.equal(globalThis.__nexiSocketPool.length, 2);
  unsubscribeAgain();
  assert.equal(globalThis.__nexiSocketPool[1].disconnected, 1);
});

test("live provider invalidates subscribed reads after successful or uncertain writes", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "test-token",
  });
  let revokedAt = null;
  let writeOutcome = "success";
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    if (init.method === "POST" || init.method === "PATCH") {
      if (writeOutcome === "forbidden")
        return Response.json({ message: "Forbidden" }, { status: 403 });
      if (writeOutcome === "server-error") {
        revokedAt = "2026-10-29T00:00:00Z";
        return Response.json({ message: "Response failed after commit" }, { status: 500 });
      }
      if (writeOutcome === "rejected") return Response.json({ ok: false });
      revokedAt = "2026-10-29T00:00:00Z";
      if (writeOutcome === "network-error") throw new TypeError("Response lost after commit");
      return Response.json({ ok: true, auditId: "audit-1" });
    }
    return Response.json([{ id: "session-1", userId: "user-1", revokedAt }]);
  });
  let changes = 0;
  let readback;
  const unsubscribe = provider.subscribe(() => {
    changes += 1;
    readback = provider.listSessions();
  });
  assert.equal((await provider.listSessions())[0].active, true);
  assert.equal(changes, 0);
  const ctx = {
    actor: "operator",
    role: "SUPER_ADMIN",
    environment: "SANDBOX",
    reason: "Revoke compromised device",
  };
  assert.equal((await provider.revokeSession("session-1", ctx)).ok, true);
  assert.equal(changes, 1);
  assert.equal((await readback)[0].active, false);
  writeOutcome = "forbidden";
  await assert.rejects(provider.revokeSession("session-1", ctx), {
    status: 403,
  });
  assert.equal(changes, 1);
  writeOutcome = "server-error";
  await assert.rejects(provider.revokeSession("session-1", ctx), { status: 500 });
  assert.equal(changes, 2);
  assert.equal((await readback)[0].active, false);
  writeOutcome = "rejected";
  assert.equal((await provider.revokeSession("session-1", ctx)).ok, false);
  assert.equal(changes, 2);
  revokedAt = null;
  writeOutcome = "network-error";
  await assert.rejects(provider.revokeSession("session-1", ctx), /Response lost after commit/);
  assert.equal(changes, 3);
  assert.equal((await readback)[0].active, false);
  writeOutcome = "success";
  const unsubscribeBrokenObserver = provider.subscribe(() => {
    throw new Error("Observer failed");
  });
  await provider.setBinaryResearchDefault("user-1", "NORMAL", "WIN", ctx);
  assert.equal(changes, 4);
  unsubscribeBrokenObserver();
  unsubscribe();
  await provider.revokeSession("session-1", ctx);
  assert.equal(changes, 4);
});

test("live provider rotates Admin tokens and retries writes and binary downloads once", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let accessToken = "expired-access";
  let refreshToken = "refresh-token-1";
  let acceptedAccessToken = "access-token-1";
  const writes = [];
  let refreshes = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = String(url);
    if (path.endsWith("/admin/auth/refresh")) {
      refreshes += 1;
      assert.deepEqual(JSON.parse(init.body), { refreshToken });
      const newAccessToken = `access-token-${refreshes + 1}`;
      const newRefreshToken = `refresh-token-${refreshes + 1}`;
      acceptedAccessToken = newAccessToken;
      return Response.json({ access_token: newAccessToken, refresh_token: newRefreshToken, user: {} });
    }
    if (path.endsWith("/admin/sessions/session-1/revoke")) {
      writes.push({ authorization: init.headers.Authorization, body: init.body });
    }
    if (init.headers.Authorization !== `Bearer ${acceptedAccessToken}`) {
      return Response.json({ message: "Expired access token" }, { status: 401 });
    }
    if (path.endsWith("/admin/sessions/session-1/revoke")) {
      return Response.json({ ok: true, auditId: "audit-1" });
    }
    if (path.endsWith("/admin/messages/client-1/attachments/file-1")) {
      return new Response("attachment-bytes", { headers: { "Content-Type": "application/pdf" } });
    }
    assert.fail(`Unexpected Admin request: ${path}`);
  });

  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => accessToken,
    getRefreshToken: async () => refreshToken,
    setTokens: (access, refresh) => {
      accessToken = access;
      refreshToken = refresh;
    },
  });
  const ctx = {
    actor: "operator",
    role: "SUPER_ADMIN",
    environment: "SANDBOX",
    reason: "Revoke expired session",
  };

  assert.equal((await provider.revokeSession("session-1", ctx)).ok, true);
  assert.equal(writes.length, 2);
  assert.equal(writes[0].authorization, "Bearer expired-access");
  assert.equal(writes[1].authorization, "Bearer access-token-2");
  assert.equal(writes[0].body, writes[1].body);

  accessToken = "expired-access-2";
  const attachment = await provider.getAdminMessageAttachment("client-1", "file-1");
  assert.equal(await attachment.text(), "attachment-bytes");
  assert.equal(refreshes, 2);
});

test("live exposure stays unavailable without a backend risk cap", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "test-token",
  });
  t.mock.method(globalThis, "fetch", async (url) => {
    if (String(url).endsWith("/admin/spot/pairs"))
      return Response.json([
        {
          id: "btc-usd",
          symbol: "BTC/USD",
          status: "ACTIVE",
          baseAsset: { symbol: "BTC" },
          quoteAsset: { symbol: "USD" },
          providerSymbols: [],
        },
      ]);
    if (String(url).endsWith("/admin/binary/config")) return Response.json([]);
    assert.fail(`Unexpected exposure request: ${String(url)}`);
  });

  assert.deepEqual(await provider.listExposure(), [
    {
      id: "spot:btc-usd",
      pair: "BTC/USD",
      product: "spot",
      used: "UNAVAILABLE",
      cap: "UNAVAILABLE",
      utilisation: 0,
      status: "unavailable",
    },
  ]);
});

test("ledger scope mapping preserves all canonical wallet accounts", () => {
  assert.deepEqual(["MAIN", "SPOT", "MARGIN", "BINARY", "FINANCE"].map(mapLedgerScope), [
    "funding",
    "spot",
    "margin",
    "option",
    "financial",
  ]);
  assert.equal(mapLedgerScope("UNKNOWN"), undefined);
});

test("Admin wallet and ledger rows preserve canonical balances, scope and owner", () => {
  const account = {
    id: "account-1",
    userId: "user-1",
    asset: "USDT",
    scope: "MARGIN",
    status: "ACTIVE",
    available: "12.50",
    locked: "2.00",
  };
  assert.deepEqual(mapWalletAccount(account), {
    id: "account-1",
    userId: "user-1",
    asset: "USDT",
    domain: "margin",
    status: "active",
    available: "12.50",
    locked: "2.00",
    updatedAt: undefined,
  });
  const posting = {
    id: "posting-1",
    userId: "user-1",
    scope: "MARGIN",
    asset: "USDT",
    amount: "2.00",
    kind: "DEBIT",
    createdAt: "2026-10-27T00:00:00Z",
    referenceId: "ref-1",
    referenceType: "MARGIN_INTEREST",
  };
  assert.deepEqual(mapLedgerPosting(posting), {
    id: "posting-1",
    userId: "user-1",
    domain: "margin",
    asset: "USDT",
    amount: "2.00",
    type: "posting",
    ts: posting.createdAt,
    refId: "ref-1",
    note: "DEBIT · MARGIN_INTEREST",
    debit: "2.00",
    credit: undefined,
    availableDelta: undefined,
    lockedDelta: undefined,
    status: "posted",
  });
  const { userId, scope, ...nestedPosting } = posting;
  assert.equal(
    mapLedgerPosting({ ...nestedPosting, account: { userId, scope } })?.userId,
    "user-1",
  );
  assert.equal(mapWalletAccount({ ...account, scope: "UNKNOWN" }), undefined);
  assert.equal(mapWalletAccount({ ...account, status: "__proto__" }), undefined);
  assert.equal(mapLedgerPosting({ ...posting, scope: "UNKNOWN" }), undefined);
});

test("reorders banners by a complete ID permutation and preserves each record", () => {
  const banners = [
    { id: "first", message: "First", active: true },
    { id: "second", message: "Second", active: false },
  ];
  const reordered = reorderByIds(banners, ["second", "first"]);
  assert.deepEqual(reordered, [banners[1], banners[0]]);
  assert.equal(reordered[0].active, false);
});

test("rejects duplicate, missing, and stale banner IDs", () => {
  const banners = [{ id: "first" }, { id: "second" }];
  assert.equal(reorderByIds(banners, ["first", "first"]), null);
  assert.equal(reorderByIds(banners, ["first"]), null);
  assert.equal(reorderByIds(banners, ["first", "missing"]), null);
});

test("Admin navigation presents eight workspaces without a standalone sandbox route", async () => {
  assert.deepEqual(
    NAV_GROUPS.map((group) => group.label),
    [
      "Overview",
      "Clients",
      "Trading",
      "Wallet & Finance",
      "Markets",
      "Products",
      "Communications",
      "Administration & Settings",
    ],
  );
  assert.equal(
    ALL_ROUTES.some((route) => route.to === "/sandbox"),
    false,
  );
  assert.equal(findRoute("/sandbox"), undefined);

  const routeTree = await readFile(new URL("../../Admin/src/routeTree.gen.ts", import.meta.url), "utf8");
  assert.doesNotMatch(routeTree, /routes\/sandbox['"]/);
  const users = await readFile(new URL("../../Admin/src/routes/users.tsx", import.meta.url), "utf8");
  const binary = await readFile(new URL("../../Admin/src/routes/binary.tsx", import.meta.url), "utf8");
  assert.match(users, /setBinaryResearchDefault/);
  assert.match(binary, /researchControlVersion/);
});

test("settling Binary positions are not exposed as open research-control targets", () => {
  assert.equal(mapBinaryPositionStatus("active"), "open");
  assert.equal(mapBinaryPositionStatus("settling"), "settling");
  assert.equal(mapBinaryPositionStatus("settlement_delayed"), "settlement-delayed");
  assert.equal(mapBinaryPositionStatus("win"), "won");
  assert.equal(mapBinaryPositionStatus("loss"), "lost");
  assert.equal(mapBinaryPositionStatus("unknown"), "unavailable");
});

test("announcement publication mapping accepts SQLite integer booleans", () => {
  assert.equal(isPublishedAnnouncement(true), true);
  assert.equal(isPublishedAnnouncement(1), true);
  assert.equal(isPublishedAnnouncement(false), false);
  assert.equal(isPublishedAnnouncement(0), false);
  assert.equal(isPublishedAnnouncement("true"), false);
});

test("the Binary ongoing view includes open and settling positions, but not completed positions", () => {
  assert.equal(isOngoingBinaryPositionStatus("open"), true);
  assert.equal(isOngoingBinaryPositionStatus("settling"), true);
  assert.equal(isOngoingBinaryPositionStatus("settlement-delayed"), true);
  assert.equal(isOngoingBinaryPositionStatus("won"), false);
  assert.equal(isOngoingBinaryPositionStatus("lost"), false);
  assert.equal(isOngoingBinaryPositionStatus("error"), false);
});

test("Admin messages are grouped into recent conversations with unread counts", () => {
  const messages = [
    {
      id: "one",
      senderId: "admin",
      recipientId: "client-a",
      body: "Earlier",
      deliveryState: "DELIVERED",
      createdAt: "2026-10-20T10:00:00.000Z",
      readAt: null,
    },
    {
      id: "two",
      senderId: "client-a",
      recipientId: "admin",
      body: "Latest",
      deliveryState: "DELIVERED",
      createdAt: "2026-10-20T10:02:00.000Z",
      readAt: null,
    },
    {
      id: "three",
      senderId: "client-b",
      recipientId: "admin",
      body: "Read thread",
      deliveryState: "DELIVERED",
      createdAt: "2026-10-20T10:01:00.000Z",
      readAt: "2026-10-20T10:03:00.000Z",
    },
    {
      id: "unrelated",
      senderId: "client-a",
      recipientId: "client-b",
      body: "Not an Admin conversation",
      deliveryState: "DELIVERED",
      createdAt: "2026-10-20T10:04:00.000Z",
      readAt: null,
    },
  ];

  assert.deepEqual(
    groupAdminMessageConversations(messages, "admin").map((conversation) => ({
      clientId: conversation.clientId,
      latestMessageId: conversation.latestMessage.id,
      unreadCount: conversation.unreadCount,
    })),
    [
      { clientId: "client-a", latestMessageId: "two", unreadCount: 1 },
      { clientId: "client-b", latestMessageId: "three", unreadCount: 0 },
    ],
  );
});

test("Admin message provider fetches bounded API pages through the final partial page", async () => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "operator-a",
  });
  const paths = [];
  provider.request = async (path) => {
    paths.push(path);
    return paths.length === 1
      ? Array.from({ length: 100 }, (_, index) => ({ id: String(index) }))
      : [{ id: "99" }, { id: "100" }, { id: "100" }];
  };
  const rows = await provider.listMessages();
  assert.equal(rows.length, 101);
  assert.equal(rows.at(-1).id, "100");
  assert.deepEqual(paths, [
    "/communications/admin/messages?page=1&limit=100",
    "/communications/admin/messages?page=2&limit=100",
  ]);
});

test("Admin message aggregation rejects an operator change between pages", async () => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let token = "operator-a";
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => token,
  });
  let pages = 0;
  provider.request = async () => {
    pages++;
    if (pages === 2) token = "operator-b";
    return Array.from({ length: 100 }, (_, index) => ({ id: String(index + pages * 100) }));
  };
  await assert.rejects(provider.listMessages(), /principal changed during response consumption/i);
  assert.equal(pages, 2);
});

test("Admin pagination rejects a repeated full page instead of returning incomplete data", async () => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "operator-a",
  });
  let pages = 0;
  provider.request = async () => {
    pages++;
    return Array.from({ length: 100 }, (_, index) => ({ id: String(index) }));
  };
  await assert.rejects(provider.listMessages(), /pagination did not advance/i);
  assert.equal(pages, 2);
});

test("Admin groups routed customer messages under their canonical support conversation", async () => {
  const conversations = groupAdminMessageConversations(
    [
      {
        id: "public-1",
        conversationId: "conversation:customer:support:nexi",
        supportCustomerId: "customer",
        senderId: "customer",
        recipientId: "support:nexi",
        body: "Question",
        deliveryState: "SENT",
        createdAt: "2026-10-24T10:00:00.000Z",
        readAt: null,
      },
      {
        id: "admin-1",
        conversationId: "conversation:customer:support:nexi",
        supportCustomerId: "customer",
        senderId: "support:nexi",
        recipientId: "customer",
        body: "Reply",
        deliveryState: "SENT",
        createdAt: "2026-10-24T10:01:00.000Z",
        readAt: null,
      },
    ],
    "admin",
  );

  assert.equal(conversations.length, 1);
  assert.equal(conversations[0].conversationId, "conversation:customer:support:nexi");
  assert.equal(conversations[0].clientId, "customer");
  assert.equal(conversations[0].latestMessage.id, "admin-1");
  assert.equal(conversations[0].unreadCount, 1);
});

test("Learn category status actions compare against current status and send the opposite target", () => {
  assert.deepEqual(learnCategoryStatusUpdate("ACTIVE"), {
    expectedStatus: "ACTIVE",
    status: "INACTIVE",
  });
  assert.deepEqual(learnCategoryStatusUpdate("INACTIVE"), {
    expectedStatus: "INACTIVE",
    status: "ACTIVE",
  });
});

test("Trading Binary opens on positions and separates the two control contexts", async () => {
  const source = await readFile(new URL("../../Admin/src/routes/binary.tsx", import.meta.url), "utf8");
  const clients = await readFile(new URL("../../Admin/src/routes/users.tsx", import.meta.url), "utf8");
  assert.match(source, /const view = search\.reference \? "positions" : \(search\.view \?\? "positions"\)/);
  assert.match(source, /initialFilterValues=\{reference \? \{\} : \{ status: "ongoing" \}\}/);
  assert.match(
    source,
    /positions\.find\(\(position\) => isOngoingBinaryPositionStatus\(position\.status\)\)/,
  );
  assert.match(source, /validateSearch: binarySearchSchema/);
  assert.match(source, /data-testid="binary-position-inspector"/);
  assert.match(source, /if \(position\.status !== "open"\)/);
  assert.doesNotMatch(source, /if \(position\.fundingProvenance !== "SYNTHETIC"\)/);
  assert.match(clients, /aria-label="Binary account default"/);
});

test("Messages renders a conversation inbox and selected thread from live messages", async () => {
  const source = await readFile(new URL("../../Admin/src/routes/messages.tsx", import.meta.url), "utf8");
  assert.match(source, /groupAdminMessageConversations/);
  assert.match(source, /aria-label="Message conversations"/);
  assert.match(source, /aria-label="Selected client conversation"/);
  assert.match(
    source,
    /if \(!recipientId && conversations\.length\) \{\s*void openThread\(conversations\[0\]\.clientId, conversations\[0\]\.conversationId\);/,
  );
  assert.match(
    source,
    /const unread = \(messages\.data \?\? \[\]\)\.filter\([\s\S]*?!message\.readAt[\s\S]*?\);\s*if \(!unread\.length\) return;\s*try \{\s*await Promise\.all\(unread\.map\(\(message\) => provider\.markAdminMessageRead\(message\.id\)\)\)/,
  );
  assert.match(
    source,
    /onChange=\{\(event\) => \{\s*setPendingMessageKey\(null\);\s*setSelectedConversationId\(""\);\s*void openThread\(event\.target\.value\);/,
  );
});

test("Admin Messages uses one idempotency key per compose intent and retains it on failure", async () => {
  const route = await readFile(new URL("../../Admin/src/routes/messages.tsx", import.meta.url), "utf8");
  const provider = await readFile(
    new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url),
    "utf8",
  );

  assert.match(
    route,
    /const \[pendingMessageKey, setPendingMessageKey\] = useState<string \| null>\(null\)/,
  );
  assert.match(route, /pendingMessageKey \?\? globalThis\.crypto\?\.randomUUID/);
  assert.match(
    route,
    /sendAdminMessage\(\{[\s\S]*?recipientId,[\s\S]*?selectedConversation\?\.support \? \{ conversationId: selectedConversation\.conversationId \}/,
  );
  assert.match(route, /setPendingMessageKey\(null\);\s+refreshMessages\(\)/);
  assert.match(provider, /idempotencyKey:\s*idempotencyKey\s*\?\?\s*boundedIdempotencyKey/);
  assert.match(
    provider,
    /payload:\s*\{\s*recipientId: string;\s*conversationId\?: string;\s*body: string;\s*attachmentIds\?: string\[\];\s*idempotencyKey: string;/,
  );
});

test("Overview queues only actionable live records visible to the operator", () => {
  const items = buildOverviewWorkItems({
    kyc: [
      {
        id: "kyc",
        userId: "client",
        documentType: "id_card",
        status: "pending",
        submittedAt: "2026-10-22T00:00:00Z",
        country: "US",
      },
      {
        id: "approved",
        userId: "client",
        documentType: "passport",
        status: "approved",
        submittedAt: "2026-10-22T00:00:00Z",
        country: "US",
      },
    ],
    withdrawals: [
      {
        id: "withdrawal",
        userId: "client",
        amount: "2",
        asset: "BTC",
        network: "mainnet",
        status: "pending",
      },
      {
        id: "paid",
        userId: "client",
        amount: "1",
        asset: "BTC",
        network: "mainnet",
        status: "confirmed",
      },
    ],
    access: { kyc: true, withdrawals: false },
  });

  assert.deepEqual(
    items.map(({ id }) => id),
    ["kyc:kyc"],
  );
});

test("Admin Messages invalidates protected HTTP data on authenticated Socket.IO changes and reconnect", async () => {
  const provider = await readFile(
    new URL("../../Admin/src/admin/data/nexi-api-provider.ts", import.meta.url),
    "utf8",
  );
  const route = await readFile(new URL("../../Admin/src/routes/messages.tsx", import.meta.url), "utf8");
  assert.match(provider, /subscribeToCommunications\(onChange: \(\) => void\)/);
  assert.match(provider, /auth: \(callback\).*getToken/s);
  assert.match(provider, /socket\.on\("communications\.changed", notifyCommunications\)/);
  assert.match(provider, /socket\.on\("connect", \(\) => \{\s*socketAuthRefreshAttempted = false;\s*\/\/[^\n]*\n\s*notifyAuthSession\(\);\s*notifyCommunications\(\);\s*notifyBinaryPositions\(\);/);
  assert.match(provider, /this\.communicationsSocket\?\.disconnect\(\)/);
  assert.match(
    route,
    /subscribeToCommunications\?\.\(refreshCommunications\)/,
  );
  assert.match(route, /queryClient\.invalidateQueries\(\{ queryKey: messagesKey, exact: true \}\)/);
  assert.match(route, /queryClient\.invalidateQueries\(\{ queryKey: moderationKey, exact: true \}\)/);
  assert.match(route, /adminScopedQueryKey\("messages", resource, scope\)/);
  assert.match(route, /refetchInterval: 15_000/);
  assert.match(route, /refetchIntervalInBackground: false/);
});

test("Admin user projection preserves the canonical six-digit public user code", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "token",
  });
  t.mock.method(globalThis, "fetch", async () =>
    Response.json([{ id: "uuid-1", userCode: 123456, email: "test@example.com" }]),
  );
  const users = await provider.listUsers();
  assert.equal(users[0].userCode, "123456");
});

test("deposit network settings read wallet-network records, not market networks", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "token",
  });
  const requested = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const path = new URL(url).pathname;
    requested.push(path);
    if (path === "/admin/wallet-networks")
      return Response.json([
        {
          id: "net-1",
          currencyId: 7,
          asset: "USDT",
          code: "TRC20",
          name: "Tron",
          isActive: 1,
          depositEnabled: 1,
          withdrawEnabled: 1,
        },
      ]);
    if (path === "/admin/currencies")
      return Response.json([
        {
          id: 7,
          symbol: "USDT",
          decimals: 6,
          minDeposit: 10,
          maxDeposit: 1000,
          confirmationCount: 12,
          depositAddresses: [
            { id: "addr-1", network: "TRC20", address: "T123456789", isActive: 1 },
          ],
        },
      ]);
    throw new Error("Unexpected endpoint: " + path);
  });
  const networks = await provider.listNetworks();
  assert.deepEqual(requested.sort(), ["/admin/currencies", "/admin/wallet-networks"]);
  assert.equal(networks.length, 1);
  assert.equal(networks[0].assetSymbol, "USDT");
  assert.equal(networks[0].chainId, "TRC20");
  assert.equal(networks[0].enabled, true);
  assert.equal(networks[0].depositAddresses.length, 1);
});

test("deposit configuration writes use canonical wallet API and auditable payloads", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "token",
  });
  const writes = [];
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    const path = new URL(url).pathname;
    if (init.method === "POST" || init.method === "PATCH") {
      writes.push({ path, method: init.method, body: JSON.parse(init.body) });
      return Response.json({ ok: true, id: "audit-1" });
    }
    if (path === "/admin/currencies")
      return Response.json([{ id: 7, symbol: "USDT", name: "Tether" }]);
    if (path === "/admin/wallet-networks")
      return Response.json([
        { id: "net-1", currencyId: 7, asset: "USDT", code: "TRC20", name: "Tron", isActive: 1 },
      ]);
    throw new Error("Unexpected endpoint: " + path);
  });
  const ctx = {
    actor: "operator",
    role: "SUPER_ADMIN",
    environment: "PRODUCTION",
    reason: "Operator configuration request",
  };
  assert.deepEqual(await provider.listDepositAssets(), [{ id: 7, symbol: "USDT", name: "Tether" }]);
  await provider.createDepositAsset({ symbol: "ABC", name: "Example" }, ctx);
  await provider.createDepositNetwork({ currencyId: 7, code: "ERC20", name: "Ethereum" }, ctx);
  await provider.toggleNetwork("net-1", ctx);
  assert.equal(writes.length, 3);
  assert.equal(writes[0].path, "/admin/currencies");
  assert.equal(writes[0].body.depositEnabled, false);
  assert.equal(writes[1].path, "/admin/wallet-networks");
  assert.deepEqual([writes[1].body.currencyId, writes[1].body.code], [7, "ERC20"]);
  assert.equal(writes[2].path, "/admin/wallet-networks/net-1");
  assert.equal(writes[2].body.isActive, false);
  for (const request of writes) {
    assert.equal(request.body.reason, ctx.reason);
    assert.ok(request.body.idempotencyKey);
  }
});


test("market network controls map backend records and send audited visibility intent", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = String(input);
    requests.push({ url, init });
    if (url.endsWith("/admin/market/networks")) {
      return Response.json([
        {
          id: "network-1",
          assetId: "asset-1",
          code: "ERC20",
          name: "Ethereum",
          status: "ACTIVE",
          maintenanceNote: null,
          asset: { symbol: "USDT" },
          capabilities: [
            {
              capabilityKey: "USDT:ERC20:trading",
              depositEnabled: true,
              withdrawEnabled: true,
              tradingEnabled: true,
              status: "ACTIVE",
            },
          ],
        },
      ]);
    }
    return Response.json({ ok: true, auditId: "audit-1", status: "MAINTENANCE" });
  });
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "test-token",
  });
  const networks = await provider.listMarketNetworks();
  assert.equal(networks.length, 1);
  assert.equal(networks[0].assetSymbol, "USDT");
  assert.equal(networks[0].capabilities[0].tradingEnabled, true);

  const result = await provider.setMarketNetworkEnabled("network-1", false, {
    actor: "operator-1",
    role: "ADMIN",
    environment: "SANDBOX",
    reason: "Provider maintenance",
  });
  assert.equal(result.auditId, "audit-1");
  assert.ok(
    requests.some((request) => request.url.endsWith("/admin/market/networks")),
  );
  const mutation = requests.find((request) =>
    request.url.endsWith("/admin/market/networks/visibility"),
  );
  assert.ok(mutation);
  const payload = JSON.parse(mutation.init.body);
  assert.equal(payload.id, "network-1");
  assert.equal(payload.enabled, false);
  assert.equal(payload.reason, "Provider maintenance");
  assert.ok(payload.idempotencyKey.length >= 8);
});

test("Admin never aggregates another operator's page into a notification result", async () => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let token = "operator-a";
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => token,
  });
  let pages = 0;
  // Exercise the outer pagination fence independently of the individual
  // request's response fence, using the same private method as the provider.
  provider.request = async () => {
    pages++;
    token = "operator-b";
    return Array.from({ length: 100 }, (_, index) => ({ id: String(index) }));
  };
  await assert.rejects(provider.requestAllPages("/communications/admin/notifications"),
    /principal changed during response consumption/i);
  assert.equal(pages, 1);
});

test("Admin rejects response consumed after principal replacement", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let token = "operator-a";
  const started = Promise.withResolvers();
  const body = Promise.withResolvers();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => token,
  });
  t.mock.method(globalThis, "fetch", async () => {
    const response = Response.json([]);
    response.text = () => { started.resolve(); return body.promise; };
    return response;
  });
  const result = provider.listUsers();
  await started.promise;
  token = "operator-b";
  body.resolve("[]");
  await assert.rejects(result, /principal changed during response consumption/i);
});

test("Admin consequential response must establish its original durable receipt", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => "test-token",
  });
  const correction = {
    userId: "customer-1", asset: "USDT", scope: "MAIN", amount: "2",
    direction: "CREDIT", reason: "reconciliation", idempotencyKey: "original-intent",
  };
  let reply = {};
  const requests = [];
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    requests.push(JSON.parse(init.body));
    return Response.json(reply);
  });
  for (const invalid of [{}, { ok: false }, { auditId: "audit-1" }, { posting: { postingId: "posting-1" }, auditId: "" }]) {
    reply = invalid;
    await assert.rejects(provider.applyFinancialCorrection(correction), { status: 502 });
  }
  reply = { posting: { postingId: "posting-1" }, auditId: "audit-1", replayed: true };
  assert.deepEqual(await provider.applyFinancialCorrection(correction), { ok: true, auditId: "audit-1", replayed: true });
  assert.equal(requests.length, 5);
  assert.ok(requests.every((request) => request.idempotencyKey === "original-intent"));

  const freeze = { userId: "customer-1", frozen: false, reason: "reconciliation", idempotencyKey: "original-freeze-intent" };
  for (const invalid of [{}, { ok: false }, { userId: "customer-2", frozen: false }, { userId: "customer-1", frozen: true }]) {
    reply = invalid;
    await assert.rejects(provider.setUserLedgerFreeze(freeze), { status: 502 });
  }
  reply = { userId: "customer-1", frozen: false, replayed: true };
  assert.deepEqual(await provider.setUserLedgerFreeze(freeze), { ok: true, auditId: "", replayed: true });
});

test("Admin self sign-out calls the correct auth endpoint and clears only its own credentials", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let token = "operator-token";
  let calls = 0;
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => token,
    clearTokens: (expected) => {
      if (token !== expected) return false;
      token = "";
      return true;
    },
  });
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls++;
    assert.equal(String(url), "https://admin-api.test/admin/auth/logout");
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, "Bearer operator-token");
    return Response.json({ revoked: true });
  });
  assert.equal(await provider.signOut(false), true);
  assert.equal(token, "");
  await assert.rejects(provider.listUsers(), /Admin sign-out is in progress/);
  assert.equal(calls, 1);
});

test("Admin all-session sign-out distinguishes confirmed server revocation from lost response", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  for (const success of [true, false]) {
    let token = "operator-token";
    const provider = new NexiAdminApiProvider({
      baseUrl: "https://admin-api.test", getToken: async () => token,
      clearTokens: (expected) => { if (token !== expected) return false; token = ""; return true; },
    });
    const mock = t.mock.method(globalThis, "fetch", async (url) => {
      assert.equal(String(url), "https://admin-api.test/admin/auth/logout-all");
      if (!success) throw Error("network unavailable");
      return Response.json({ revokedCount: 3 });
    });
    assert.equal(await provider.signOut(true), success);
    assert.equal(token, "");
    mock.mock.restore();
  }
});

test("Admin sign-out cannot clear a superseding login", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let token = "first-operator-token";
  const started = Promise.withResolvers();
  let finish;
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test", getToken: async () => token,
    clearTokens: (expected) => { if (token !== expected) return false; token = ""; return true; },
  });
  t.mock.method(globalThis, "fetch", async () => {
    started.resolve();
    return new Promise((resolve) => { finish = resolve; });
  });
  const pending = provider.signOut(false);
  await started.promise;
  token = "other-operator-token";
  finish(Response.json({ revoked: true }));
  await assert.rejects(pending, /session changed during sign-out/i);
  assert.equal(token, "other-operator-token");
});

test("Admin sign-out does not revoke a login replacing its original credential before dispatch", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  let token = "original-operator";
  let reads = 0;
  let requests = 0;
  const provider = new NexiAdminApiProvider({
    baseUrl: "https://admin-api.test",
    getToken: async () => {
      if (++reads === 2) token = "replacement-operator";
      return token;
    },
    clearTokens: (expected) => { if (token !== expected) return false; token = ""; return true; },
  });
  t.mock.method(globalThis, "fetch", async () => {
    requests++;
    return Response.json({ revoked: true });
  });
  await assert.rejects(provider.signOut(false), /session changed during sign-out/i);
  assert.equal(requests, 0);
  assert.equal(token, "replacement-operator");
});

test("Admin optional VIP policy reads preserve null for empty HTTP 200", async (t) => {
  const { NexiAdminApiProvider } = await loadLiveProvider();
  const provider = new NexiAdminApiProvider({ baseUrl: "https://admin-api.test", getToken: async () => "operator-token" });
  t.mock.method(globalThis, "fetch", async (url) => String(url).endsWith("/admin/vip/levels")
    ? Response.json([])
    : new Response(null, { status: 200 }));
  const settings = await provider.getVipReferralAdminSettings();
  assert.equal(settings.vipPolicy, null);
  assert.equal(settings.referralRewardPolicy, null);
});
