// Read-only catalog of everything bundled with Assimilis Design: design systems, skills, templates.
// Works without the daemon, straight from the folders on disk.
import fs from 'node:fs';
import path from 'node:path';
import { DESIGN_SYSTEMS_DIR, SKILLS_DIR, TEMPLATES_DIR } from './paths.mjs';

export function safeSlug(raw) {
  const s = String(raw || '').trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/.test(s) || s.includes('..')) {
    throw new Error(`Invalid slug: ${raw}`);
  }
  return s;
}

export function listDirSlugs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => d.name)
    .sort();
}

export function readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return null;
  }
}

export function readTextSafe(file, limit = 16000) {
  try {
    const raw = fs.readFileSync(file, 'utf-8');
    return raw.length > limit ? raw.slice(0, limit) + '\n... (truncated)' : raw;
  } catch {
    return '';
  }
}

export function listDesignSystems(args = {}) {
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

export function readDesignSystem(args = {}) {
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

export function listDesignSkills(args = {}) {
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

export function readDesignSkill(args = {}) {
  const slug = safeSlug(args.id || args.slug);
  const skillMd = path.join(SKILLS_DIR, slug, 'SKILL.md');
  if (!fs.existsSync(skillMd)) throw new Error(`Design skill not found: ${slug}`);
  const maxChars = Math.max(1000, Math.min(60000, Number(args.max_chars || 20000)));
  return { id: slug, content: readTextSafe(skillMd, maxChars) };
}

export function listTemplates(args = {}) {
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

export function readTemplate(args = {}) {
  const slug = safeSlug(args.id || args.slug);
  const dir = path.join(TEMPLATES_DIR, slug);
  if (!fs.existsSync(dir)) throw new Error(`Template not found: ${slug}`);
  const target = args.file ? path.basename(String(args.file)) : ['SKILL.md', 'example.html', 'index.html', 'README.md'].find((f) => fs.existsSync(path.join(dir, f)));
  if (!target || !fs.existsSync(path.join(dir, target))) {
    return { id: slug, files: fs.readdirSync(dir) };
  }
  return { id: slug, file: target, content: readTextSafe(path.join(dir, target), 24000) };
}

export function createDesignGrid(args = {}) {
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
