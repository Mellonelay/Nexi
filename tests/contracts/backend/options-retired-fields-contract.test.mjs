import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, existsSync} from "node:fs";
import {resolve} from "node:path";
const root=resolve(import.meta.dirname,"../../..");
const read=(name)=>readFileSync(resolve(root,name),"utf8");
const legacy=/\b(?:syntheticAvailable|syntheticLocked|fundingProvenance|syntheticStake|standardAvailable|standardLocked)\b/;
test("active storage, API and consumers have no obsolete funding partition",()=>{
  for (const name of [
    "backend/prisma/schema.sqlite.prisma",
    "backend/src/prisma/sqlite-client/schema.prisma",
    "backend/src/sqlite/sqlite-financial-command.gateway.ts",
    "backend/src/wallet/wallet.service.ts",
    "backend/src/binary/binary.dto.ts",
    "backend/src/wallet/wallet.controller.ts",
    "frontend/app/dashboard/wallet/page.tsx",
    "frontend/app/dashboard/binary/BinaryPageClient.tsx",
    "Admin/src/admin/data/nexi-api-provider.ts",
    "Admin/src/admin/types/index.ts",
    "docs/contracts/openapi.json",
    "shared/contracts/generated/types.gen.ts",
  ]) assert.doesNotMatch(read(name),legacy,name);
  assert.equal(existsSync(resolve(root,"frontend/app/dashboard/wallet/balance-partitions.mjs")),false);
  assert.match(read("backend/src/sqlite/sqlite-financial-command.gateway.ts"),/simulatedOutcome/);
  assert.match(read("backend/src/sqlite/sqlite-financial-command.gateway.ts"),/researchControlVersion/);
  assert.match(read("frontend/app/dashboard/binary/BinaryPageClient.tsx"),/Simulated outcome — not a market-price settlement/);
});
