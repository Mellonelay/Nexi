import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { createClient } from "@hey-api/openapi-ts";
import config from "../openapi-ts.config.mjs";

const outputPath = config.output.path;
const checkOnly = process.argv.includes("--check");

async function collect(directory, root = directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collect(path, root));
    else files.push([relative(root, path), await readFile(path, "utf8")]);
  }
  return files.sort(([left], [right]) => left.localeCompare(right));
}

if (!checkOnly) {
  await createClient(config);
  console.log("Generated shared API declarations from docs/contracts/openapi.json.");
} else {
  const temporaryOutput = await mkdtemp(join(tmpdir(), "nexi-openapi-contract-"));
  try {
    await createClient({ ...config, output: { ...config.output, path: temporaryOutput } });
    const [expected, actual] = await Promise.all([
      collect(temporaryOutput),
      collect(outputPath).catch((error) => {
        if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") return [];
        throw error;
      }),
    ]);
    if (expected.length === 0) throw new Error("OpenAPI generator produced no declaration files.");
    const same = expected.length === actual.length
      && expected.every(([name, contents], index) => name === actual[index]?.[0] && contents === actual[index]?.[1]);
    if (!same) {
      console.error("Generated API declarations differ from docs/contracts/openapi.json. Run npm run generate:client-types.");
      process.exitCode = 1;
    } else {
      console.log("Generated API declarations match docs/contracts/openapi.json.");
    }
  } finally {
    await rm(temporaryOutput, { recursive: true, force: true });
  }
}
