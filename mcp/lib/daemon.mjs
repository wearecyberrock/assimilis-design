// Headless Assimilis Design daemon: find it, start it when missing, talk to it over loopback HTTP.
// The daemon serves projects, runs, skills, plugins, live artifacts, brands and preview files.
// No web UI is started; previews are plain URLs that Assimilis World shows as External Objects.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, PROJECTS_DIR } from './paths.mjs';

const PORT = Number(process.env.ASSIMILIS_DESIGN_PORT || 4181);
export const DAEMON_URL = (process.env.ASSIMILIS_DESIGN_DAEMON_URL || `http://127.0.0.1:${PORT}`).replace(/\/+$/, '');
const CLI = path.join(ROOT, 'apps', 'daemon', 'dist', 'cli.js');

let starting = null;

async function healthy(timeoutMs = 1500) {
  try {
    const r = await fetch(`${DAEMON_URL}/api/health`, { signal: AbortSignal.timeout(timeoutMs) });
    return r.ok;
  } catch {
    return false;
  }
}

export async function daemonStatus() {
  return { url: DAEMON_URL, running: await healthy(), cli: fs.existsSync(CLI) ? CLI : null };
}

/** Make sure the daemon answers; start it headless (detached, no browser) if it does not. */
export async function ensureDaemon() {
  if (await healthy()) return DAEMON_URL;
  if (process.env.ASSIMILIS_DESIGN_NO_AUTOSTART === '1') {
    throw new Error(`Assimilis Design daemon is not running at ${DAEMON_URL} and autostart is off.`);
  }
  if (!starting) {
    starting = (async () => {
      if (!fs.existsSync(CLI)) {
        throw new Error(`Daemon build missing (${CLI}). Run: pnpm install && pnpm --filter @open-design/daemon build`);
      }
      const child = spawn(process.execPath, [CLI, '--port', String(PORT), '--no-open'], {
        cwd: ROOT,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: {
          ...process.env,
          OD_PORT: String(PORT),
          OPEN_DESIGN_TELEMETRY: '0',
          POSTHOG_DISABLED: '1',
          OD_DISABLE_UPDATE_CHECK: '1',
        },
      });
      child.unref();
      const deadline = Date.now() + 60_000;
      while (Date.now() < deadline) {
        if (await healthy(1000)) return DAEMON_URL;
        await new Promise((r) => setTimeout(r, 500));
      }
      throw new Error(`Daemon did not become healthy at ${DAEMON_URL} within 60s.`);
    })().finally(() => {
      starting = null;
    });
  }
  return starting;
}

/** JSON request against the daemon. Throws with the daemon's own error text on failure. */
export async function api(method, route, body, { timeoutMs = 60_000, raw = false } = {}) {
  const base = await ensureDaemon();
  const init = { method, signal: AbortSignal.timeout(timeoutMs), headers: {} };
  if (body !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const r = await fetch(`${base}${route}`, init);
  if (raw) return r;
  const text = await r.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { text };
  }
  if (!r.ok) {
    const msg = data?.error?.message || data?.error || data?.message || text.slice(0, 300) || r.statusText;
    throw new Error(`${method} ${route} -> ${r.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
  }
  return data;
}

export const enc = encodeURIComponent;

/** Public preview URL of a project file (served by the daemon, safe to embed in an iframe). */
export function previewUrl(projectId, file = 'index.html') {
  return `${DAEMON_URL}/api/projects/${enc(projectId)}/raw/${String(file).split('/').map(enc).join('/')}`;
}

export function projectDir(projectId) {
  return path.join(PROJECTS_DIR, projectId);
}
