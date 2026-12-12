#!/usr/bin/env node
/**
 * Assimilis Design workspace builder (builds only the de-bloated core packages, daemon, and dev/serve tools).
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TARGETS = [
  'packages/release',
  'packages/contracts',
  'packages/components',
  'packages/platform',
  'packages/host',
  'packages/registry-protocol',
  'packages/agui-adapter',
  'packages/plugin-runtime',
  'packages/sidecar-proto',
  'packages/launcher-proto',
  'packages/sidecar',
  'packages/diagnostics',
  'apps/daemon',
  'tools/dev',
  'tools/serve',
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
console.error('[assimilis-design] workspace build complete.');
