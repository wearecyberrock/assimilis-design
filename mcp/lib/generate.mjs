// generate_design: one call from a plain brief to a finished, previewable design.
// 1. Builds the system prompt with the daemon's own prompt composer (skill + design system + craft rules).
// 2. Asks an Assimilis model (via /api/public/assimilis/v1) for one <artifact> HTML document.
// 3. Saves it into a daemon project and returns the preview URL and the file path.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { ROOT, SKILLS_DIR, DESIGN_SYSTEMS_DIR } from './paths.mjs';
import { safeSlug, readTextSafe, readJsonSafe } from './catalog.mjs';
import { api, enc, previewUrl, projectDir } from './daemon.mjs';
import { chat } from './model.mjs';

const KINDS = ['auto', 'logo', 'deck', 'page', 'poster', 'ui'];
const DEFAULT_SKILL = { logo: 'frontend-design', deck: 'frontend-slides', page: 'frontend-design', poster: 'poster-hero', ui: 'frontend-design' };

export function guessKind(brief) {
  const b = brief.toLowerCase();
  if (/\b(logo|logomark|wordmark|monogram|brand mark|icon mark)\b/.test(b)) return 'logo';
  if (/\b(deck|slides?|pitch|presentation|keynote)\b/.test(b)) return 'deck';
  if (/\b(poster|flyer|cover|social card|banner)\b/.test(b)) return 'poster';
  if (/\b(dashboard|app screen|mobile app|component|settings page|ui)\b/.test(b)) return 'ui';
  return 'page';
}

function slidesFromBrief(brief) {
  const m = brief.match(/\b(\d{1,2})\s*[- ]?\s*(slides?|pages?)\b/i);
  return m ? Math.max(1, Math.min(30, Number(m[1]))) : null;
}

function stripFrontmatter(md) {
  return md.replace(/^---[\s\S]*?\n---\s*\n/, '');
}

let composerPromise = null;
async function composer() {
  if (!composerPromise) {
    const file = path.join(ROOT, 'apps', 'daemon', 'dist', 'prompts', 'system.js');
    composerPromise = import(pathToFileURL(file).href).then((m) => m.composeSystemPrompt).catch(() => null);
  }
  return composerPromise;
}

function contractFor(kind, { slides, title }) {
  const common = [
    'Output contract (this overrides any conflicting skill instruction):',
    `- Reply with exactly one <artifact identifier="${title.replace(/[^a-z0-9-]/gi, '-').toLowerCase()}" type="text/html" title="${title.replace(/"/g, "'")}"> block that holds one complete HTML document, and nothing outside it.`,
    '- Everything inline (CSS, JS, SVG). No external network requests: no CDN scripts, no remote fonts, no remote images. Use system font stacks and inline SVG.',
    '- Real, specific copy for this brief. No lorem ipsum, no placeholder brand names.',
  ];
  if (kind === 'deck') {
    return [
      ...common,
      `- Exactly ${slides} slides. Each slide is <section class="slide"> with a fixed size of 1920x1080 px, stacked vertically in the page (body margin 0).`,
      '- Each slide must look finished on its own when screenshotted at 1920x1080: no content outside its box, no scroll inside a slide.',
      '- Optional: keyboard navigation and scale-to-fit for the browser, but the static 1920x1080 stack must stay intact when JS is off.',
    ].join('\n');
  }
  if (kind === 'logo') {
    return [
      ...common,
      '- The primary logo is one inline <svg id="logo"> with a viewBox. Draw the symbol with vector shapes.',
      '- Set the wordmark with SVG <text> in a system font stack (e.g. Georgia, "Segoe UI", Inter, system-ui) with deliberate weight and letter-spacing. Never hand-draw letterforms as paths: the brand name must read exactly as given.',
      '- The page presents the logo large and centred, then a row of variants as <svg class="variant">: icon only, one colour on light, reversed on dark, and a small favicon size.',
      '- Add a short note under each variant (name, colours as hex) so it reads like a brand sheet.',
    ].join('\n');
  }
  if (kind === 'poster') {
    return [...common, '- One poster as <section class="slide"> sized 1080x1350 px (portrait), page body margin 0.'].join('\n');
  }
  return [...common, '- One responsive page that looks right at 1440 px wide and at 390 px wide.'].join('\n');
}

function extractHtml(text) {
  const art = text.match(/<artifact\b([^>]*)>([\s\S]*?)<\/artifact>/i);
  let html = art ? art[2] : null;
  let title = art ? (art[1].match(/title="([^"]*)"/i) || [])[1] : null;
  if (!html) {
    const fence = text.match(/```html\s*([\s\S]*?)```/i);
    if (fence) html = fence[1];
  }
  if (!html) {
    const doc = text.match(/<!doctype html[\s\S]*<\/html>/i) || text.match(/<html[\s\S]*<\/html>/i);
    if (doc) html = doc[0];
  }
  if (!html) return null;
  html = html.trim().replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim();
  if (!/^<!doctype/i.test(html)) html = `<!doctype html>\n${html}`;
  return { html, title };
}

function slugify(s) {
  return String(s || 'design').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'design';
}

export async function writeProjectFile(projectId, name, content, encoding) {
  const body = { name, content };
  if (encoding) body.encoding = encoding;
  return api('POST', `/api/projects/${enc(projectId)}/files`, body);
}

export async function createProjectOnDaemon({ id, name, designSystemId, skillId }) {
  const body = { id, name, skipDiscoveryBrief: true };
  if (designSystemId) body.designSystemId = designSystemId;
  if (skillId) body.skillId = skillId;
  return api('POST', '/api/projects', body);
}

export async function generateDesign(args = {}) {
  const brief = String(args.brief || '').trim();
  if (!brief) throw new Error('brief is required');
  let kind = String(args.kind || 'auto').toLowerCase();
  if (!KINDS.includes(kind)) throw new Error(`kind must be one of ${KINDS.join(', ')}`);
  if (kind === 'auto') kind = guessKind(brief);
  const slides = kind === 'deck' ? Math.max(1, Math.min(30, Number(args.slides || slidesFromBrief(brief) || 8))) : null;

  const skillId = args.skill ? safeSlug(args.skill) : DEFAULT_SKILL[kind];
  const skillFile = skillId ? path.join(SKILLS_DIR, skillId, 'SKILL.md') : null;
  if (args.skill && (!skillFile || !fs.existsSync(skillFile))) throw new Error(`Unknown skill: ${args.skill}`);
  const dsId = args.design_system ? safeSlug(args.design_system) : null;
  const dsDir = dsId ? path.join(DESIGN_SYSTEMS_DIR, dsId) : null;
  if (dsId && !fs.existsSync(dsDir)) throw new Error(`Unknown design system: ${dsId}`);

  const title = String(args.title || '').trim() || brief.replace(/\s+/g, ' ').slice(0, 60);
  const compose = await composer();
  const parts = {
    streamFormat: 'plain',
    executionProfile: 'text_artifact',
    promptCoreVariant: 'slim',
    skillMode: kind === 'deck' ? 'deck' : 'prototype',
    skillName: skillId || undefined,
    skillBody: skillFile && fs.existsSync(skillFile) ? stripFrontmatter(readTextSafe(skillFile, 30000)) : undefined,
    designSystemTitle: dsId ? (readJsonSafe(path.join(dsDir, 'manifest.json'))?.name || dsId) : undefined,
    designSystemBody: dsId ? readTextSafe(path.join(dsDir, 'DESIGN.md'), 20000) : undefined,
    designSystemTokensCss: dsId ? readTextSafe(path.join(dsDir, 'tailwind-v4.css'), 8000) || undefined : undefined,
    locale: 'en',
  };
  let system;
  try {
    system = compose ? compose(parts) : null;
  } catch {
    system = null;
  }
  if (!system) {
    system = [
      'You are a senior product and brand designer who ships finished HTML artifacts.',
      parts.skillBody ? `# Skill: ${skillId}\n${parts.skillBody}` : '',
      parts.designSystemBody ? `# Design system: ${parts.designSystemTitle}\n${parts.designSystemBody}` : '',
    ].filter(Boolean).join('\n\n');
  }
  const user = [
    `Brief: ${brief}`,
    kind === 'deck' ? `Format: pitch/presentation deck, ${slides} slides, 16:9.` : `Format: ${kind}.`,
    args.notes ? `Extra direction: ${args.notes}` : '',
    '',
    contractFor(kind, { slides, title }),
  ].filter((l) => l !== null).join('\n');

  const started = Date.now();
  const answer = await chat({ system, user, model: args.model || undefined, maxTokens: Number(args.max_tokens || 24000) });
  const got = extractHtml(answer.text);
  if (!got) throw new Error(`The model answered without an HTML artifact. First 300 chars: ${answer.text.slice(0, 300)}`);

  let projectId = args.project_id ? String(args.project_id) : null;
  if (!projectId) {
    projectId = `${slugify(got.title || title)}-${randomBytes(3).toString('hex')}`;
    await createProjectOnDaemon({ id: projectId, name: got.title || title, designSystemId: dsId, skillId });
  }
  const fileName = String(args.file_name || 'index.html');
  await writeProjectFile(projectId, fileName, got.html);
  const files = [fileName];
  if (kind === 'logo') {
    const svg = got.html.match(/<svg\b[^>]*\bid=["']logo["'][\s\S]*?<\/svg>/i);
    if (svg) {
      let s = svg[0];
      if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      await writeProjectFile(projectId, 'logo.svg', s);
      files.push('logo.svg');
    }
  }
  const slideCount = (got.html.match(/<section\b[^>]*class=["'][^"']*\bslide\b/gi) || []).length;
  return {
    ok: true,
    project_id: projectId,
    title: got.title || title,
    kind,
    skill: skillId || null,
    design_system: dsId,
    model: answer.model,
    seconds: Math.round((Date.now() - started) / 1000),
    slides: kind === 'deck' ? slideCount : undefined,
    files,
    preview_url: previewUrl(projectId, fileName),
    local_path: path.join(projectDir(projectId), fileName),
    next: 'Call export_png / export_pdf / export_pptx with this project_id for files, or show preview_url on the Assimilis World canvas.',
  };
}
