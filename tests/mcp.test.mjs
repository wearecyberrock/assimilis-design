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

test('bloat directories are removed while core studio, previews, templates & license remain intact', () => {
  for (const gone of ['docs', 'assets', 'e2e', 'deploy', 'charts', 'clipper', 'figma-plugin', 'apps/desktop', 'apps/packaged', 'plugins/_official/video-templates']) {
    assert.equal(fs.existsSync(path.join(ROOT, gone)), false, `Expected bloat removed: ${gone}`);
  }
  for (const kept of [
    'LICENSE', 'apps/web/package.json', 'apps/daemon/package.json', 'mcp/server.mjs',
    'design-systems', 'design-systems/stripe/preview', 'skills', 'design-templates',
    'plugins/_official/atoms', 'plugins/_official/scenarios', 'plugins/_official/design-systems',
    'plugins/_official/image-templates', 'plugins/_official/examples',
    'apps/web/public/community-templates', 'apps/web/public/mock-covers',
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, kept)), true, `Expected core/preview asset present: ${kept}`);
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
