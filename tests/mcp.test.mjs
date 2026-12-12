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

test('Assimilis Design is the MCP plus a design-only studio: cloud, team and dev launchers are gone', () => {
  // Cloud/enterprise packaging and the dev launchers stay gone
  for (const gone of ['docs', 'e2e', 'deploy', 'charts', 'clipper', 'figma-plugin', 'apps/desktop', 'apps/packaged',
    'tools/dev', 'tools/serve']) {
    assert.equal(fs.existsSync(path.join(ROOT, gone)), false, `Expected removed: ${gone}`);
  }
  // The desktop launcher opens the studio the daemon serves (apps/web/out), never a dev server
  const launcher = fs.readFileSync(path.join(ROOT, 'launch-assimilis-design.ps1'), 'utf8');
  assert.match(launcher, /\$Studio\s*=\s*"http:\/\/127\.0\.0\.1:\$Port\/"/);
  assert.match(launcher, /apps\\web\\out\\index\.html/);
  assert.doesNotMatch(launcher, /tools-dev|--web-port/);
  // The studio keeps only design screens: the non-design pages are deleted and their routes open Home
  for (const gone of ['apps/web/app/desktop-pet', 'apps/web/src/collab/CollabDemoView.tsx',
    'apps/web/src/components/GithubStarBadge.tsx']) {
    assert.equal(fs.existsSync(path.join(ROOT, gone)), false, `Expected removed from the studio: ${gone}`);
  }
  const router = fs.readFileSync(path.join(ROOT, 'apps/web/src/router.ts'), 'utf8');
  assert.match(router, /\['automations', 'tasks', 'integrations', 'collab-demo', 'members', 'board', 'workspace-settings'\]\.includes/);
  const rail = fs.readFileSync(path.join(ROOT, 'apps/web/src/components/EntryNavRail.tsx'), 'utf8');
  assert.match(rail, /export function EntryTopRightCluster\(_props: Record<string, unknown>\): null \{\s*return null;/);
  assert.doesNotMatch(rail, /<RailSocialRow|<CloudSignInTip|<ReferralEntry/);
  const settings = fs.readFileSync(path.join(ROOT, 'apps/web/src/components/SettingsDialog.tsx'), 'utf8');
  assert.doesNotMatch(settings, /<MemorySection|<MemoryModelInline|<PetSettings/);
  const fileCards = fs.readFileSync(path.join(ROOT, 'apps/web/src/components/FileOpsSummary.tsx'), 'utf8');
  assert.match(fileCards, /const showPublish = false;/);
  assert.doesNotMatch(fileCards, /artifact-card-publish-/);
  for (const kept of ['apps/web/package.json', 'apps/web/src/components/FileViewer.tsx', 'apps/web/src/components/CommunityView.tsx',
    'packages/components/package.json', 'packages/host/package.json']) {
    assert.equal(fs.existsSync(path.join(ROOT, kept)), true, `Expected the studio part: ${kept}`);
  }
  assert.match(fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8'), /^apps\/web\/out\/$/m);
  // The studio wears its original light theme (it has no dark tokens), runs on an installed local agent when
  // OpenCode is missing, makes logos as SVG without an image provider, and shows SVG cards under a sandbox CSP
  const layout = fs.readFileSync(path.join(ROOT, 'apps/web/app/layout.tsx'), 'utf8');
  assert.match(layout, /setAttribute\('data-theme','light'\)/);
  assert.equal(fs.existsSync(path.join(ROOT, 'apps/web/src/styles/assimilis-dark.css')), false);
  const app = fs.readFileSync(path.join(ROOT, 'apps/web/src/App.tsx'), 'utf8');
  assert.match(app, /const preferred = \['antigravity', 'codex', 'claude'\]/);
  const imageProfile = fs.readFileSync(path.join(ROOT, 'plugins/_official/scenarios/od-next-strategy/assets/task-profiles/image.md'), 'utf8');
  assert.match(imageProfile, /deliver the logo as hand-built SVG/);
  const snapshots = fs.readFileSync(path.join(ROOT, 'apps/daemon/src/routes/project/chat-artifacts.ts'), 'utf8');
  assert.match(snapshots, /if \(svg\) res\.set\('Content-Security-Policy', SVG_SANDBOX_CSP\)/);
  // Removed daemon subsystems (Vela login/wallet routes, pets, cloud deploy routes, own memory, automations routes)
  for (const gone of ['routes/vela.ts', 'codex-pets.ts', 'community-pets-sync.ts', 'routes/deploy.ts', 'routes/memory.ts',
    'memory-llm.ts', 'memory-connectors.ts', 'routes/automation.ts']) {
    assert.equal(fs.existsSync(path.join(ROOT, 'apps/daemon/src', gone)), false, `Expected removed from daemon: ${gone}`);
  }
  // Creative studio content, previews, examples and the headless daemon stay intact
  for (const kept of [
    'LICENSE', 'apps/daemon/package.json', 'mcp/server.mjs', 'mcp/lib/generate.mjs', 'mcp/lib/export.mjs',
    'design-systems/stripe/preview', 'skills', 'design-templates/open-design-landing',
    'plugins/_official/atoms', 'plugins/_official/scenarios', 'plugins/_official/design-systems',
    'plugins/_official/image-templates', 'plugins/_official/video-templates', 'plugins/_official/examples',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, kept)), true, `Expected present: ${kept}`);
  }
  const daemonAnalytics = fs.readFileSync(path.join(ROOT, 'apps/daemon/src/analytics.ts'), 'utf-8');
  assert.ok(daemonAnalytics.includes('outbound PostHog telemetry permanently disabled'));
  const collabCloud = fs.readFileSync(path.join(ROOT, 'apps/daemon/src/integrations/collab-cloud.ts'), 'utf-8');
  assert.ok(collabCloud.includes('external cloud collab server is disabled'));
  // The default launch mode is the MCP server
  const startPs1 = fs.readFileSync(path.join(ROOT, 'start.ps1'), 'utf-8');
  assert.ok(startPs1.includes('else { "--mcp" }') && !startPs1.includes('tools-dev'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf-8'));
  assert.equal(pkg.scripts.start, 'node ./mcp/server.mjs');
  // No secrets in the MCP: the model key is read at run time from env or Assimilis settings
  for (const f of fs.readdirSync(path.join(ROOT, 'mcp/lib'))) {
    assert.ok(!/asim_[0-9a-f]{20,}/.test(fs.readFileSync(path.join(ROOT, 'mcp/lib', f), 'utf-8')), `No key in ${f}`);
  }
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
  for (const req of ['list_design_systems', 'read_design_system', 'list_design_skills', 'read_design_skill', 'list_templates', 'read_template', 'create_design_grid', 'studio_status',
    'generate_design', 'create_project', 'list_projects', 'get_project', 'start_run', 'get_run', 'cancel_run', 'create_artifact', 'get_artifact',
    'list_files', 'get_file', 'write_file', 'search_files', 'delete_file', 'list_skills', 'list_plugins', 'list_agents', 'collect_brief', 'confirm_brief',
    'export_html', 'export_pdf', 'export_pptx', 'export_png', 'extract_brand', 'get_brand', 'live_artifacts_list', 'live_artifacts_create',
    'live_artifacts_update', 'live_artifacts_refresh']) {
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
