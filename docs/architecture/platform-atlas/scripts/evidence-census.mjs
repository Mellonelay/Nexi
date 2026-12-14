#!/usr/bin/env node
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const atlas = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(atlas, "../../..");
const args = new Set(process.argv.slice(2));
const refresh = args.has("--refresh");
const check = args.has("--check");
if (refresh === check || [...args].some((arg) => !["--refresh", "--check"].includes(arg))) {
  console.error("Usage: node scripts/evidence-census.mjs --check|--refresh");
  process.exit(2);
}
const anchors = JSON.parse(readFileSync(path.join(atlas, "evidence/anchors.json"), "utf8"));
const hash = (filename) => createHash("sha256").update(readFileSync(filename)).digest("hex");
const rel = (filename) => path.relative(root, filename).split(path.sep).join("/");
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.isFile() ? [full] : [];
  });
}
const declared = new Set(anchors.claims.flatMap((claim) => claim.paths));
const atlasDocs = walk(atlas).filter((file) => file.endsWith(".md") || file.endsWith(".d2") || file.endsWith(".puml") || file.endsWith(".c4") || file.endsWith("Makefile") || file.endsWith(".json") || file.endsWith(".mjs"))
  .filter((file) => path.basename(file) !== "source-manifest.json")
  .filter((file) => !["generated", "rendered"].includes(path.relative(atlas, file).split(path.sep)[0]));
for (const file of atlasDocs) declared.add(rel(file));
const missing = [];
const evidenceFiles = {};
for (const repoPath of [...declared].sort()) {
  const filename = path.resolve(root, repoPath);
  if (!filename.startsWith(root + path.sep) || !existsSync(filename) || !statSync(filename).isFile()) {
    missing.push(repoPath);
  } else {
    evidenceFiles[repoPath] = hash(filename);
  }
}
if (missing.length) {
  console.error("Missing evidence files: " + missing.join(", "));
  process.exit(1);
}
const require = createRequire(path.join(root, "frontend/package.json"));
const ts = require("typescript");
const appRoot = path.join(root, "frontend/app");
const tsxFiles = walk(appRoot).filter((file) => file.endsWith(".tsx"));
const pageFiles = tsxFiles.filter((file) => path.basename(file) === "page.tsx");
const routeHandlers = walk(appRoot).filter((file) => path.basename(file) === "route.ts");
let jsxDeclarations = 0;
for (const file of tsxFiles) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const containsJsx = (node) => {
    if (ts.isJsxElement(node) || ts.isJsxFragment(node) || ts.isJsxSelfClosingElement(node)) return true;
    let found = false;
    ts.forEachChild(node, (child) => { if (!found) found = containsJsx(child); });
    return found;
  };
  const visit = (node) => {
    const namedUpper = node.name && ts.isIdentifier(node.name) && /^[A-Z]/.test(node.name.text);
    if (namedUpper && ts.isFunctionDeclaration(node) && node.body && containsJsx(node.body)) jsxDeclarations++;
    if (namedUpper && ts.isVariableDeclaration(node) &&
        (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer)) &&
        containsJsx(node.initializer.body)) jsxDeclarations++;
    ts.forEachChild(node, visit);
  };
  visit(source);
}
const adminRoutes = walk(path.join(root, "Admin/src/routes")).filter((file) => /\.(tsx|ts)$/.test(file));
const adminBusinessRoutes = adminRoutes.filter((file) => {
  const base = path.basename(file);
  return base !== "__root.tsx" && base !== "index.tsx" && !base.startsWith("-");
});
const schema = readFileSync(path.join(root, "backend/prisma/schema.sqlite.prisma"), "utf8");
const models = (schema.match(/^model\s+[A-Za-z_][A-Za-z0-9_]*/gm) || []).length;
const enums = (schema.match(/^enum\s+[A-Za-z_][A-Za-z0-9_]*/gm) || []).length;
const openapi = JSON.parse(readFileSync(path.join(root, "docs/contracts/openapi.json"), "utf8"));
const httpMethods = new Set(["get","put","post","delete","patch","options","head","trace"]);
const operationIds = new Set();
let operationObjects = 0;
for (const item of Object.values(openapi.paths || {})) {
  for (const [method, op] of Object.entries(item || {})) {
    if (!httpMethods.has(method.toLowerCase()) || !op || typeof op !== "object") continue;
    operationObjects++;
    if (op.operationId) operationIds.add(op.operationId);
  }
}
const commit = execFileSync("git", ["-C", root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const dirtyPathCount = execFileSync("git", ["-C", root, "status", "--porcelain"], { encoding: "utf8" }).split("\n").filter(Boolean).length;
const counts = {
  publicTsxFiles: tsxFiles.length,
  publicPageEntrypoints: pageFiles.length,
  publicRouteHandlers: routeHandlers.length,
  publicUppercaseJsxDeclarations: jsxDeclarations,
  adminRouteSourceFiles: adminRoutes.length,
  adminBusinessRouteFiles: adminBusinessRoutes.length,
  backendControllerFiles: walk(path.join(root, "backend/src")).filter((file) => file.endsWith(".controller.ts")).length,
  backendServiceFiles: walk(path.join(root, "backend/src")).filter((file) => file.endsWith(".service.ts")).length,
  backendGatewayFiles: walk(path.join(root, "backend/src")).filter((file) => file.endsWith(".gateway.ts")).length,
  prismaModelDeclarations: models,
  prismaEnumDeclarations: enums,
  openapiPathItems: Object.keys(openapi.paths || {}).length,
  openapiOperationObjects: operationObjects,
  uniqueOperationIds: operationIds.size
};
const snapshot = {schemaVersion:1, generatedAt:new Date().toISOString(), repository:{commit,dirtyPathCount}, counts, evidenceFiles};
const output = path.join(atlas, "evidence/source-manifest.json");
if (refresh) {
  writeFileSync(output, JSON.stringify(snapshot, null, 2) + "\n");
  console.log("Refreshed " + rel(output) + " with " + Object.keys(evidenceFiles).length + " SHA-256 anchors.");
} else {
  let prior;
  try { prior = JSON.parse(readFileSync(output, "utf8")); }
  catch { console.error("Manifest missing. Review source anchors, then run make evidence."); process.exit(1); }
  const changed = [...new Set([...Object.keys(prior.evidenceFiles || {}), ...Object.keys(evidenceFiles)])]
    .filter((key) => prior.evidenceFiles?.[key] !== evidenceFiles[key]);
  if (changed.length) {
    console.error("Source/document drift needs review: " + changed.join(", "));
    process.exit(1);
  }
  console.log("Evidence anchors match (" + Object.keys(evidenceFiles).length + " files).");
  console.log(JSON.stringify(counts));
}
