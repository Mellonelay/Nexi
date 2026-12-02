// The owning package remains the working directory and module authority.
import { readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lane = process.argv[2];
const owners = { admin: 'Admin', public: 'frontend' };
if (!Object.hasOwn(owners, lane)) throw new Error('Expected admin or public');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
  entry.isDirectory() && entry.name !== 'node_modules' ? walk(resolve(dir, entry.name)) :
  entry.isFile() && entry.name.endsWith('.test.mjs') ? [resolve(dir, entry.name)] : []);
const files = walk(resolve(root, 'tests', lane)).sort();
if (!files.length) throw new Error('No regression files');
const cwd = resolve(root, owners[lane]);
const run = args => {
  const result = spawnSync(process.execPath, args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};
run([resolve(root, 'scripts/link-test-dependencies.mjs'), lane]);
run(['--experimental-strip-types', '--test', '--test-reporter=tap', ...files]);
