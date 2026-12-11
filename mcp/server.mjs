#!/usr/bin/env node
/**
 * Assimilis Design Standalone MCP Server (JSON-RPC 2.0 over stdio, zero external deps).
 *
 * Plugs directly into Assimilis V4's pre-wired `assimilis-design` Forge slot (or any MCP client:
 * Antigravity, Claude Code, Codex, Hermes). Exposes all bundled design systems, design skills,
 * templates, studio health, and Variation Grid HTML generation for Assimilis World.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DESIGN_SYSTEMS_DIR = path.join(ROOT, 'design-systems');
const SKILLS_DIR = path.join(ROOT, 'skills');
const TEMPLATES_DIR = path.join(ROOT, 'design-templates');
const STUDIO_URL = process.env.ASSIMILIS_DESIGN_URL || 'http://127.0.0.1:4180';

function safeSlug(raw) {
  const s = String(raw || '').trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/.test(s) || s.includes('..')) {
    throw new Error(`Invalid slug: ${raw}`);
  }
  return s;
}

function listDirSlugs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort();
}

function readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
}

function readTextSafe(file, limit = 16000) {
  try {
    const raw = fs.readFileSync(file, 'utf-8');
    return raw.length > limit ? raw.slice(0, limit) + '\n... (truncated)' : raw;
  } catch {
    return '';
  }
}

function listDesignSystems(args = {}) {
  const q = String(args.query || '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(200, Number(args.limit || 50)));
  const items = [];
  for (const slug of listDirSlugs(DESIGN_SYSTEMS_DIR)) {
    const dir = path.join(DESIGN_SYSTEMS_DIR, slug);
    const manifest = readJsonSafe(path.join(dir, 'manifest.json')) || {};
    const name = manifest.name || slug;
    const desc = manifest.description || manifest.summary || '';
    const hay = `${slug} ${name} ${desc} ${(manifest.tags || []).join(' ')}`.toLowerCase();
    if (q && !hay.includes(q)) continue;
    const previewDir = path.join(dir, 'preview');
    const previews = fs.existsSync(previewDir) ? fs.readdirSync(previewDir).slice(0, 8) : [];
    items.push({
      id: slug,
      name,
      description: String(desc).slice(0, 200),
      hasDesignMd: fs.existsSync(path.join(dir, 'DESIGN.md')),
      hasTokens: fs.existsSync(path.join(dir, 'design-tokens.json')),
      hasTailwind: fs.existsSync(path.join(dir, 'tailwind-v4.css')),
      previews,
    });
  }
  return { total: items.length, design_systems: items.slice(0, limit) };
}

function readDesignSystem(args = {}) {
  const slug = safeSlug(args.id || args.slug);
  const dir = path.join(DESIGN_SYSTEMS_DIR, slug);
  if (!fs.existsSync(dir)) throw new Error(`Design system not found: ${slug}`);
  const includeTokens = args.include_tokens !== false;
  const maxChars = Math.max(1000, Math.min(60000, Number(args.max_chars || 16000)));
  const previewDir = path.join(dir, 'preview');
  const previews = fs.existsSync(previewDir) ? fs.readdirSync(previewDir) : [];
  return {
    id: slug,
    manifest: readJsonSafe(path.join(dir, 'manifest.json')),
    design_md: readTextSafe(path.join(dir, 'DESIGN.md'), maxChars),
    tailwind_css: readTextSafe(path.join(dir, 'tailwind-v4.css'), 8000),
    tokens: includeTokens ? readJsonSafe(path.join(dir, 'design-tokens.json')) : undefined,
    previews,
  };
}

function listDesignSkills(args = {}) {
  const q = String(args.query || '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(200, Number(args.limit || 50)));
  const items = [];
  for (const slug of listDirSlugs(SKILLS_DIR)) {
    const skillMd = path.join(SKILLS_DIR, slug, 'SKILL.md');
    if (!fs.existsSync(skillMd)) continue;
    const head = readTextSafe(skillMd, 600);
    const m = head.match(/description:\s*(.+)/i);
    const desc = m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
    if (q && !`${slug} ${desc}`.toLowerCase().includes(q)) continue;
    items.push({ id: slug, description: desc.slice(0, 220) });
  }
  return { total: items.length, skills: items.slice(0, limit) };
}

function readDesignSkill(args = {}) {
  const slug = safeSlug(args.id || args.slug);
  const skillMd = path.join(SKILLS_DIR, slug, 'SKILL.md');
  if (!fs.existsSync(skillMd)) throw new Error(`Design skill not found: ${slug}`);
  const maxChars = Math.max(1000, Math.min(60000, Number(args.max_chars || 20000)));
  return { id: slug, content: readTextSafe(skillMd, maxChars) };
}

function listTemplates(args = {}) {
  const q = String(args.query || '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(200, Number(args.limit || 50)));
  const items = [];
  for (const slug of listDirSlugs(TEMPLATES_DIR)) {
    if (q && !slug.toLowerCase().includes(q)) continue;
    const dir = path.join(TEMPLATES_DIR, slug);
    const files = fs.readdirSync(dir).filter((f) => !f.startsWith('.')).slice(0, 12);
    items.push({ id: slug, files });
  }
  return { total: items.length, templates: items.slice(0, limit) };
}

function readTemplate(args = {}) {
  const slug = safeSlug(args.id || args.slug);
  const dir = path.join(TEMPLATES_DIR, slug);
  if (!fs.existsSync(dir)) throw new Error(`Template not found: ${slug}`);
  const target = args.file ? path.basename(String(args.file)) : ['SKILL.md', 'example.html', 'index.html', 'README.md'].find((f) => fs.existsSync(path.join(dir, f)));
  if (!target || !fs.existsSync(path.join(dir, target))) {
    return { id: slug, files: fs.readdirSync(dir) };
  }
  return { id: slug, file: target, content: readTextSafe(path.join(dir, target), 24000) };
}

function createDesignGrid(args = {}) {
  const brief = String(args.brief || '').trim();
  if (!brief) throw new Error('brief is required');
  const count = Math.max(1, Math.min(24, Number(args.count || 4)));
  const systemId = args.design_system ? safeSlug(args.design_system) : null;
  const dirs = ['Editorial Swiss', 'Graphite Minimal', 'Neon Cyber Glass', 'Warm Tactile Studio', 'High-Contrast Brutalist', 'Soft Bento Grid'];
  const items = [];
  for (let i = 0; i < count; i++) {
    const dirName = dirs[i % dirs.length];
    items.push({
      id: `v${i + 1}`,
      direction: dirName,
      design_system: systemId || 'custom',
      content: `[${dirName}] ${brief}`,
      status: 'new',
    });
  }
  return {
    ok: true,
    brief,
    design_system: systemId,
    count: items.length,
    canvas_kind: 'grid',
    items,
  };
}

async function studioStatus() {
  let daemonReachable = false;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1200);
    const r = await fetch(STUDIO_URL, { signal: ctrl.signal });
    clearTimeout(t);
    daemonReachable = r.ok || r.status < 500;
  } catch {
    daemonReachable = false;
  }
  return {
    ok: true,
    name: 'assimilis-design',
    root: ROOT,
    studio_url: STUDIO_URL,
    studio_running: daemonReachable,
    counts: {
      design_systems: listDirSlugs(DESIGN_SYSTEMS_DIR).length,
      skills: listDirSlugs(SKILLS_DIR).length,
      templates: listDirSlugs(TEMPLATES_DIR).length,
    },
  };
}

const TOOLS = [
  {
    name: 'list_design_systems',
    description: 'Search and list bundled Assimilis Design systems (tokens, DESIGN.md, Tailwind v4 CSS).',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'integer' } } },
  },
  {
    name: 'read_design_system',
    description: 'Read a design system specification (DESIGN.md, design-tokens.json, tailwind-v4.css) by slug.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, include_tokens: { type: 'boolean' }, max_chars: { type: 'integer' } }, required: ['id'] },
  },
  {
    name: 'list_design_skills',
    description: 'Search and list bundled Assimilis Design agent skills.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'integer' } } },
  },
  {
    name: 'read_design_skill',
    description: 'Read a bundled design skill playbook (SKILL.md) by slug.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, max_chars: { type: 'integer' } }, required: ['id'] },
  },
  {
    name: 'list_templates',
    description: 'List bundled Assimilis Design HTML/presentation/UI templates.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'integer' } } },
  },
  {
    name: 'read_template',
    description: 'Read a template file from the bundled Assimilis Design templates catalog.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, file: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'create_design_grid',
    description: 'Generate a structured multi-variant design Variation Grid ready to project onto Assimilis World.',
    inputSchema: {
      type: 'object',
      properties: { brief: { type: 'string' }, count: { type: 'integer' }, design_system: { type: 'string' } },
      required: ['brief'],
    },
  },
  {
    name: 'studio_status',
    description: 'Check Assimilis Design studio status and bundled design system / skill / template counts.',
    inputSchema: { type: 'object', properties: {} },
  },
];

const HANDLERS = {
  list_design_systems: listDesignSystems,
  read_design_system: readDesignSystem,
  list_design_skills: listDesignSkills,
  read_design_skill: readDesignSkill,
  list_templates: listTemplates,
  read_template: readTemplate,
  create_design_grid: createDesignGrid,
  studio_status: studioStatus,
};

async function handleMessage(msg) {
  if (!msg || typeof msg !== 'object' || typeof msg.method !== 'string') {
    return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
  }
  const hasId = Object.prototype.hasOwnProperty.call(msg, 'id');
  const { id, method, params = {} } = msg;
  if (!hasId) return null;

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: params.protocolVersion || '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'assimilis-design', version: '1.0.0' },
      },
    };
  }
  if (method === 'ping') return { jsonrpc: '2.0', id, result: {} };
  if (method === 'tools/list') return { jsonrpc: '2.0', id, result: { tools: TOOLS } };
  if (method === 'tools/call') {
    const name = params?.name;
    const args = params?.arguments || {};
    const fn = HANDLERS[name];
    if (!fn) return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${name}` } };
    try {
      const out = await fn(args);
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out, isError: false },
      };
    } catch (err) {
      const payload = { error: err?.message || String(err) };
      return {
        jsonrpc: '2.0',
        id,
        result: { content: [{ type: 'text', text: JSON.stringify(payload) }], structuredContent: payload, isError: true },
      };
    }
  }
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let resp;
  try {
    resp = await handleMessage(JSON.parse(trimmed));
  } catch (err) {
    resp = { jsonrpc: '2.0', id: null, error: { code: -32700, message: `Parse error: ${err.message}` } };
  }
  if (resp !== null) {
    process.stdout.write(JSON.stringify(resp) + '\n');
  }
});
