import assert from "node:assert/strict";
import { test } from "node:test";
import { settleScopedQuery, isAdminAuthorizationError } from "../../Admin/src/admin/data/query-keys.ts";

test("late legacy read results are discarded after the query scope is cancelled", async () => {
  const controller = new AbortController();
  let resolveRequest;
  const request = new Promise((resolve) => { resolveRequest = resolve; });
  const settled = settleScopedQuery(request, controller.signal);

  controller.abort(new DOMException("Session changed", "AbortError"));
  resolveRequest({ actorId: "previous-principal" });

  await assert.rejects(settled, { name: "AbortError" });
});

test("active scoped reads return their result", async () => {
  const controller = new AbortController();
  const result = { actorId: "current-principal" };

  assert.equal(await settleScopedQuery(Promise.resolve(result), controller.signal), result);
});

test("authorization failures deny cached reads", () => {
  assert.equal(isAdminAuthorizationError({ status: 401 }), true);
  assert.equal(isAdminAuthorizationError({ status: 403 }), true);
  assert.equal(isAdminAuthorizationError({ status: 503 }), false);
  assert.equal(isAdminAuthorizationError(null), false);
});
