import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const root = resolve(fileURLToPath(new URL("../../../", import.meta.url)));
const openapi = JSON.parse(readFileSync(resolve(root, "docs/contracts/openapi.json"), "utf8"));
const collection = JSON.parse(readFileSync(resolve(root, "docs/contracts/postman/NEXI_MARKET_READONLY.postman_collection.json"), "utf8"));

function requests(items) {
  return items.flatMap((item) => item.request ? [item] : requests(item.item ?? []));
}

test("the Postman market baseline remains a read-only subset of the canonical OpenAPI artifact", () => {
  const items = requests(collection.item ?? []);
  assert.equal(items.length, 4);

  for (const item of items) {
    const request = item.request;
    assert.equal(request.method, "GET", `${item.name} must remain read-only`);
    assert.equal(request.body, undefined, `${item.name} must not carry a request body`);
    const url = new URL(String(request.url).replace("{{baseUrl}}", "https://api.nexi.invalid"));
    const method = request.method.toLowerCase();
    const operation = openapi.paths[url.pathname]?.[method];
    assert.ok(operation, `${method.toUpperCase()} ${url.pathname} is missing from OpenAPI`);
    const parameters = new Set((operation.parameters ?? []).map((parameter) => parameter.name));
    for (const name of url.searchParams.keys()) {
      assert.ok(parameters.has(name), `${method.toUpperCase()} ${url.pathname} query ${name} is undocumented`);
    }
  }
});
