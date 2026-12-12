// The World gallery: one daemon-served page that shows every design with its exports.
// Assimilis World opens it as the "Assimilis Design" External Object (a hologram iframe),
// so new designs appear on the canvas without any Assimilis code change.
import fs from 'node:fs';
import path from 'node:path';
import { api, enc, previewUrl, projectDir } from './daemon.mjs';

export const GALLERY_ID = 'assimilis-design-gallery';
export const galleryUrl = () => `${previewUrl(GALLERY_ID)}?view=world`;

// The "A" mark as the page icon, so the gallery's app window shows it in the taskbar.
const ICON = `data:image/svg+xml;base64,${fs.readFileSync(new URL('../../brand/assimilis-design-icon.svg', import.meta.url)).toString('base64')}`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function exportsOf(id) {
  const dir = path.join(projectDir(id), 'exports');
  try {
    return fs.readdirSync(dir).filter((f) => !f.startsWith('.')).sort();
  } catch {
    return [];
  }
}

function card(p) {
  const files = exportsOf(p.id);
  const thumb = files.find((f) => /-slide-01\.png$/.test(f)) || files.find((f) => /\.png$/.test(f) && !/-logo\.png$/.test(f));
  const media = thumb
    ? `<img src="${esc(previewUrl(p.id, `exports/${thumb}`))}" alt="" loading="lazy">`
    : `<iframe src="${esc(previewUrl(p.id))}" loading="lazy" sandbox="allow-scripts" tabindex="-1"></iframe>`;
  const chips = ['pdf', 'pptx', 'png', 'html']
    .map((ext) => files.find((f) => f.toLowerCase().endsWith(`.${ext}`)))
    .filter(Boolean)
    .map((f) => `<a class="chip" href="${esc(previewUrl(p.id, `exports/${f}`))}" target="_blank" rel="noopener">${esc(f.split('.').pop().toUpperCase())}</a>`)
    .join('');
  const when = p.updatedAt ? new Date(p.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  return `<article><a class="frame" href="${esc(previewUrl(p.id))}" target="_blank" rel="noopener">${media}</a>
  <div class="meta"><div><h2>${esc(p.name || p.id)}</h2><time>${esc(when)}</time></div><div class="chips">${chips}</div></div></article>`;
}

export async function updateGallery() {
  const r = await api('GET', '/api/projects');
  const projects = (r.projects || [])
    .filter((p) => p.id !== GALLERY_ID && !String(p.id).startsWith('brand-'))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 24);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Assimilis Design</title><link rel="icon" type="image/svg+xml" href="${ICON}"><meta http-equiv="refresh" content="30">
<style>
:root{color-scheme:dark;--bg:#0b0e14;--panel:rgba(20,26,36,.72);--line:rgba(140,170,255,.14);--text:#e7ecf5;--mute:#8a94a8;--accent:#8db8ff;--mint:#6ee7b7}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(1200px 600px at 20% -10%,rgba(91,142,245,.12),transparent),var(--bg);color:var(--text);font:14px/1.5 Inter,"Segoe UI",system-ui,sans-serif}
header{display:flex;align-items:center;gap:12px;padding:20px 24px 8px}header svg{width:28px;height:28px}
header h1{font-size:15px;font-weight:600;margin:0;letter-spacing:.02em}header span{color:var(--mute);font-size:12px}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px;padding:16px 24px 32px}
article{background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden;backdrop-filter:blur(10px)}
.frame{display:block;aspect-ratio:16/10;background:#06080c;overflow:hidden;position:relative}
.frame img{width:100%;height:100%;object-fit:cover;display:block}
.frame iframe{width:400%;height:400%;border:0;transform:scale(.25);transform-origin:0 0;pointer-events:none}
.meta{display:flex;justify-content:space-between;align-items:flex-end;gap:8px;padding:10px 12px}
h2{font-size:13px;font-weight:600;margin:0;max-width:22ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}time{color:var(--mute);font-size:11px}
.chips{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end}.chip{font:500 10px/1 "JetBrains Mono",ui-monospace,monospace;color:var(--accent);border:1px solid var(--line);border-radius:999px;padding:5px 7px;text-decoration:none}
.chip:hover{border-color:var(--accent)}.empty{color:var(--mute);padding:40px 24px}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style></head><body>
<header><svg viewBox="0 0 256 256" aria-hidden="true"><rect x="6" y="6" width="244" height="244" rx="44" fill="#141a24" stroke="#343c4a" stroke-width="6"/><path d="M74 200 L128 52 L182 200" fill="none" stroke="#8db8ff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/><circle cx="128" cy="153" r="16" fill="#6ee7b7"/></svg>
<h1>Assimilis Design</h1><span>${projects.length} design${projects.length === 1 ? '' : 's'} · made through the Assimilis Design MCP</span></header>
${projects.length ? `<main>${projects.map(card).join('\n')}</main>` : '<p class="empty">No designs yet. Ask Hermes for one.</p>'}
</body></html>`;
  const has = await api('GET', `/api/projects/${enc(GALLERY_ID)}`).then(() => true).catch(() => false);
  if (!has) await api('POST', '/api/projects', { id: GALLERY_ID, name: 'Assimilis Design gallery', skipDiscoveryBrief: true });
  await api('POST', `/api/projects/${enc(GALLERY_ID)}/files`, { name: 'index.html', content: html });
  return { gallery_url: galleryUrl(), designs: projects.length };
}

/** Refresh the gallery without ever failing the tool call that triggered it. */
export async function refreshGallerySafely() {
  try {
    return await updateGallery();
  } catch {
    return null;
  }
}
