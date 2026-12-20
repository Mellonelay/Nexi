// Checkout-relative regular tracked paths for the Public build workspace.
// This only lists source files: it does not copy, prune, build, or deploy.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const frontend = fileURLToPath(new URL('..', import.meta.url));
const sources = [
  'app', 'public', 'design-tokens/tokens-studio/nexi-reference.tokens.json',
  'package.json', 'package-lock.json', 'next.config.js', 'next-env.d.ts',
  'tsconfig.json', 'postcss.config.js', 'tailwind.config.ts',
  'instrumentation.ts', 'instrumentation-client.ts',
  'sentry.edge.config.ts', 'sentry.server.config.ts',
  'scripts/prepare-standalone-assets.mjs', 'scripts/sync-material-tokens.mjs',
];

process.stdout.write(execFileSync('git', ['ls-files', '-z', '--', ...sources], { cwd: frontend }));
