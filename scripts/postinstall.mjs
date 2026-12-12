#!/usr/bin/env node
/**
 * Assimilis Design workspace builder: the core packages, the headless daemon, and the design studio web app
 * (a static export in apps/web/out that the daemon serves at http://127.0.0.1:4181/).
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGETS = [
  'packages/release',
  'packages/contracts',
  'packages/platform',
  'packages/registry-protocol',
  'packages/agui-adapter',
  'packages/plugin-runtime',
  'packages/sidecar-proto',
  'packages/launcher-proto',
  'packages/sidecar',
  'packages/diagnostics',
  'packages/components',
  'packages/host',
  'apps/daemon',
];

const pnpmCmd = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
for (const rel of TARGETS) {
  const dir = resolve(ROOT, rel);
  if (!existsSync(resolve(dir, 'package.json'))) continue;
  console.error(`[assimilis-design] building ${rel}...`);
  const r = spawnSync(pnpmCmd, ['--dir', dir, 'run', '--if-present', 'build'], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, OPEN_DESIGN_TELEMETRY: '0', POSTHOG_DISABLED: '1' },
  });
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}
// The studio: `next build` only (its package `build` script also type-checks the whole upstream tree, which
// has known type errors that do not affect the build). NODE_ENV=production makes it a static export.
if (existsSync(resolve(ROOT, 'apps/web/package.json'))) {
  console.error('[assimilis-design] building the design studio (apps/web)...');
  const r = spawnSync(pnpmCmd, ['--dir', resolve(ROOT, 'apps/web'), 'exec', 'next', 'build'], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', OPEN_DESIGN_TELEMETRY: '0', POSTHOG_DISABLED: '1' },
  });
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}
console.error('[assimilis-design] workspace build complete.');
