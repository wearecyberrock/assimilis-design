import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runMcp(messages) {
  const input = messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
  const res = spawnSync(process.execPath, [path.join(ROOT, 'mcp', 'server.mjs')], {
    cwd: ROOT,
    input,
    encoding: 'utf-8',
    timeout: 15000,
  });
  assert.equal(res.status, 0, `MCP server failed: ${res.stderr}`);
  return res.stdout
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

test('all creative templates/previews/examples remain intact while login, extra model picker, search & cloud server bloat are removed', () => {
  // Cloud/enterprise packaging bloat stays gone
  for (const gone of ['docs', 'e2e', 'deploy', 'charts', 'clipper', 'figma-plugin', 'apps/desktop', 'apps/packaged']) {
    assert.equal(fs.existsSync(path.join(ROOT, gone)), false, `Expected infra bloat removed: ${gone}`);
  }
  // 100% of OpenDesign creative studio, previews, examples, video/image/design templates stay intact
  for (const kept of [
    'LICENSE', 'apps/web/package.json', 'apps/daemon/package.json', 'mcp/server.mjs',
    'design-systems/stripe/preview', 'skills', 'design-templates/open-design-landing',
    'plugins/_official/atoms', 'plugins/_official/scenarios', 'plugins/_official/design-systems',
    'plugins/_official/image-templates', 'plugins/_official/video-templates', 'plugins/_official/examples',
    'apps/web/public/community-templates', 'apps/web/public/mock-covers',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, kept)), true, `Expected creative asset present: ${kept}`);
  }
  // Real bloat removed: login wall, paywalls, extra model switcher, extra search, telemetry, cloud collab
  const configSrc = fs.readFileSync(path.join(ROOT, 'apps/web/src/state/config.ts'), 'utf-8');
  assert.ok(configSrc.includes('http://127.0.0.1:8780/brain/v1'), 'Default config must target Assimilis Brain Pool');
  assert.ok(configSrc.includes('onboardingCompleted: true'), 'Onboarding/login gate must be skipped by default');
  assert.ok(configSrc.includes('telemetry: { metrics: false, content: false }'), 'Telemetry must default off');

  const loginPill = fs.readFileSync(path.join(ROOT, 'apps/web/src/components/AmrLoginPill.tsx'), 'utf-8');
  assert.ok(loginPill.length < 2000 && !loginPill.includes('startVelaLogin'), 'Vela login wall must be stripped');

  const modelSwitcher = fs.readFileSync(path.join(ROOT, 'apps/web/src/components/InlineModelSwitcher.tsx'), 'utf-8');
  assert.ok(modelSwitcher.includes('Assimilis Brain Pool') && modelSwitcher.length < 3000, 'Extra model switcher must be replaced with Assimilis Brain Pool badge');

  const daemonAnalytics = fs.readFileSync(path.join(ROOT, 'apps/daemon/src/analytics.ts'), 'utf-8');
  assert.ok(daemonAnalytics.includes('outbound PostHog telemetry permanently disabled'));

  const collabCloud = fs.readFileSync(path.join(ROOT, 'apps/daemon/src/integrations/collab-cloud.ts'), 'utf-8');
  assert.ok(collabCloud.includes('external cloud collab server is disabled'));

  // Rebrand + Assimilis Dark theme verification
  const layout = fs.readFileSync(path.join(ROOT, 'apps/web/app/layout.tsx'), 'utf-8');
  assert.ok(layout.includes("title: 'Assimilis Design'") && layout.includes("data-theme='dark'") && layout.includes('assimilis-dark.css'));
  const appearance = fs.readFileSync(path.join(ROOT, 'apps/web/src/state/appearance.ts'), 'utf-8');
  assert.ok(appearance.includes("FORCED_APP_THEME = 'dark'"));
  const enLocale = fs.readFileSync(path.join(ROOT, 'apps/web/src/i18n/locales/en.ts'), 'utf-8');
  assert.ok(enLocale.includes("'app.brand': 'Assimilis Design'"));
  assert.equal(fs.existsSync(path.join(ROOT, 'apps/web/src/styles/assimilis-dark.css')), true);
});

test('MCP server exposes all design tools and reads real bundled design systems & skills', () => {
  const responses = runMcp([
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05' } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'ping' },
    { jsonrpc: '2.0', id: 3, method: 'tools/list' },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'studio_status', arguments: {} } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'list_design_systems', arguments: { query: 'stripe' } } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'read_design_system', arguments: { id: 'stripe', include_tokens: true } } },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'list_design_skills', arguments: { limit: 20 } } },
    { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'create_design_grid', arguments: { brief: 'Dark telemetry command deck', count: 6, design_system: 'stripe' } } },
  ]);

  const byId = Object.fromEntries(responses.map((r) => [r.id, r]));
  assert.equal(byId[1].result.serverInfo.name, 'assimilis-design');
  assert.deepEqual(byId[2].result, {});

  const names = new Set(byId[3].result.tools.map((t) => t.name));
  for (const req of ['list_design_systems', 'read_design_system', 'list_design_skills', 'read_design_skill', 'list_templates', 'read_template', 'create_design_grid', 'studio_status']) {
    assert.ok(names.has(req), `Missing MCP tool: ${req}`);
  }

  const status = byId[4].result.structuredContent;
  assert.equal(status.ok, true);
  assert.ok(status.counts.design_systems > 50, `Expected 50+ design systems, got ${status.counts.design_systems}`);
  assert.ok(status.counts.skills > 20, `Expected 20+ skills, got ${status.counts.skills}`);

  const listDs = byId[5].result.structuredContent;
  assert.ok(listDs.design_systems.some((d) => d.id === 'stripe'));

  const stripe = byId[6].result.structuredContent;
  assert.equal(stripe.id, 'stripe');
  assert.ok(stripe.design_md.length > 200);

  const skills = byId[7].result.structuredContent;
  assert.ok(skills.total > 20);

  const grid = byId[8].result.structuredContent;
  assert.equal(grid.ok, true);
  assert.equal(grid.count, 6);
  assert.equal(grid.items.length, 6);
});
