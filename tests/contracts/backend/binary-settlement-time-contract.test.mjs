import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const root = resolve(import.meta.dirname, "../../..");
test("Options recorded settlement time is an optional nullable readback contract", () => {
  const dto = readFileSync(resolve(root, "backend/src/binary/binary.dto.ts"), "utf8");
  const spec = JSON.parse(readFileSync(resolve(root, "docs/contracts/openapi.json"), "utf8"));
  const generated = readFileSync(resolve(root, "shared/contracts/generated/types.gen.ts"), "utf8");
  assert.match(dto, /settlementRecordedAt\?: string \| null/);
  const schema = spec.components.schemas.BinaryPositionResponse;
  assert.equal(schema.properties.settlementRecordedAt.type, "string");
  assert.equal(schema.properties.settlementRecordedAt.format, "date-time");
  assert.equal(schema.properties.settlementRecordedAt.nullable, true);
  assert.ok(!schema.required.includes("settlementRecordedAt"));
  assert.match(generated, /settlementRecordedAt\?: string \| null/);
});
