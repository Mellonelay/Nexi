// Link each centralized test lane to its owning application's installed packages.
// No package installs, merged node_modules, or writes through dependency symlinks.
import { lstatSync, realpathSync, mkdirSync, symlinkSync, readlinkSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lanes = {
  backend: ['backend', ['tests/backend','tests/contracts/backend','tests/integration/backend']],
  admin: ['Admin', ['tests/admin']],
  public: ['frontend', ['tests/public','tests/integration/public']],
};
const owner = process.argv[2];
if (!Object.hasOwn(lanes,owner)) throw new Error('Expected backend, admin or public');
const [app, dirs] = lanes[owner];
const dependencies = resolve(root,app,'node_modules');
realpathSync(dependencies); // Require a real installed dependency tree.
for (const dir of dirs) {
  const target = resolve(root,dir,'node_modules');
  mkdirSync(dirname(target), {recursive:true});
  const value = relative(dirname(target),dependencies);
  let stat;
  try { stat=lstatSync(target); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!stat) symlinkSync(value,target,'dir');
  else if (!stat.isSymbolicLink() || readlinkSync(target) !== value)
    throw new Error('Refusing to replace existing test dependency path: '+target);
}
