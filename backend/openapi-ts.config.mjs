import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = resolve(fileURLToPath(new URL(".", import.meta.url)));

export default {
  input: resolve(backendRoot, "../docs/contracts/openapi.json"),
  output: {
    path: resolve(backendRoot, "../shared/contracts/generated"),
    // Shared type-only imports stay extensionless across Admin, Public,
    // CI and symlinked dependency stores, regardless of inferred tsconfig.
    module: { extension: null },
  },
  plugins: [
    {
      name: "@hey-api/typescript",
      enums: false,
    },
  ],
};
