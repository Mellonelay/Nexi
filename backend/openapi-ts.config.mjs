import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = resolve(fileURLToPath(new URL(".", import.meta.url)));

export default {
  input: resolve(backendRoot, "../docs/contracts/openapi.json"),
  output: resolve(backendRoot, "../shared/contracts/generated"),
  plugins: [
    {
      name: "@hey-api/typescript",
      enums: false,
    },
  ],
};
