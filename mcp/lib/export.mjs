// Headless exports of a project file: PNG, PDF, PPTX and standalone HTML.
// Renders the daemon preview URL in a local Chromium (Edge or Chrome) through puppeteer-core,
// which the daemon already depends on. No desktop app needed.
// Files are written into the project's own exports/ folder, so they also show up as project files.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { ROOT } from './paths.mjs';
import { api, enc, previewUrl, projectDir, DAEMON_URL } from './daemon.mjs';

const daemonRequire = createRequire(path.join(ROOT, 'apps', 'daemon', 'package.json'));

function loadPuppeteer() {
  try {
    return daemonRequire('puppeteer-core');
  } catch {
    const viaHyperframes = createRequire(daemonRequire.resolve('hyperframes/package.json'));
    return viaHyperframes('puppeteer-core');
  }
}

function browserPath() {
  const candidates = [
    process.env.ASSIMILIS_DESIGN_BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);
  const hit = candidates.find((p) => fs.existsSync(p));
  if (!hit) throw new Error('No Chromium browser found for exports. Set ASSIMILIS_DESIGN_BROWSER to an Edge or Chrome executable.');
  return hit;
}

const SLIDE_SELECTOR = 'section.slide, .slide, [data-slide]';
// Show every slide as a static, unscaled box so each one can be captured and printed on its own page.
const FLATTEN_CSS = `
  html, body { margin:0 !important; padding:0 !important; overflow:visible !important; height:auto !important; }
  ${SLIDE_SELECTOR} { display:block !important; position:relative !important; inset:auto !important; transform:none !important;
    opacity:1 !important; visibility:visible !important; margin:0 !important; overflow:hidden !important; }
  @page { margin:0; }
  @media print { ${SLIDE_SELECTOR} { break-after:page; page-break-after:always; } }
`;

async function withPage(url, viewport, fn) {
  const puppeteer = loadPuppeteer();
  const browser = await puppeteer.launch({
    executablePath: browserPath(),
    headless: true,
    args: ['--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    await page.goto(url, { waitUntil: 'networkidle0', timeout: 60_000 });
    await page.evaluate(() => (document.fonts ? document.fonts.ready : null));
    await new Promise((r) => setTimeout(r, 400));
    return await fn(page);
  } finally {
    await browser.close();
  }
}

/** Slides in the document (deck or poster), with their CSS pixel size, after flattening. */
async function slideBoxes(page) {
  const has = await page.evaluate((sel) => document.querySelectorAll(sel).length, SLIDE_SELECTOR);
  if (!has) return [];
  await page.addStyleTag({ content: FLATTEN_CSS });
  return page.evaluate((sel) => {
    const els = Array.from(document.querySelectorAll(sel)).filter((el) => !el.parentElement.closest(sel));
    return els.map((el, i) => {
      el.setAttribute('data-od-export-index', String(i));
      const r = el.getBoundingClientRect();
      return { index: i, width: Math.round(r.width), height: Math.round(r.height) };
    }).filter((b) => b.width > 50 && b.height > 50);
  }, SLIDE_SELECTOR);
}

function outDir(projectId) {
  const dir = path.join(projectDir(projectId), 'exports');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function described(projectId, abs) {
  const rel = path.relative(projectDir(projectId), abs).split(path.sep).join('/');
  return { path: abs, url: previewUrl(projectId, rel), bytes: fs.statSync(abs).size };
}

function baseName(file) {
  return path.basename(file, path.extname(file)) || 'design';
}

async function capture(projectId, file, scale) {
  const url = previewUrl(projectId, file);
  return withPage(url, { width: 1920, height: 1080, deviceScaleFactor: scale }, async (page) => {
    const boxes = await slideBoxes(page);
    const logo = await page.$('svg#logo');
    const shots = [];
    if (boxes.length) {
      for (const b of boxes) {
        const el = await page.$(`[data-od-export-index="${b.index}"]`);
        shots.push({ ...b, png: await el.screenshot({ type: 'png' }) });
      }
    }
    const full = boxes.length ? null : await page.screenshot({ type: 'png', fullPage: true });
    const logoPng = logo ? await logo.screenshot({ type: 'png', omitBackground: true }) : null;
    return { boxes, shots, full, logoPng };
  });
}

export async function exportPng(args = {}) {
  const projectId = String(args.project_id || '');
  if (!projectId) throw new Error('project_id is required');
  const file = String(args.file || 'index.html');
  const scale = Math.max(1, Math.min(3, Number(args.scale || 1)));
  const dir = outDir(projectId);
  const name = baseName(file);
  const cap = await capture(projectId, file, scale);
  const files = [];
  if (cap.shots.length) {
    cap.shots.forEach((s, i) => {
      const p = path.join(dir, `${name}-slide-${String(i + 1).padStart(2, '0')}.png`);
      fs.writeFileSync(p, s.png);
      files.push(described(projectId, p));
    });
  } else {
    const p = path.join(dir, `${name}.png`);
    fs.writeFileSync(p, cap.full);
    files.push(described(projectId, p));
  }
  if (cap.logoPng) {
    const p = path.join(dir, `${name}-logo.png`);
    fs.writeFileSync(p, cap.logoPng);
    files.push(described(projectId, p));
  }
  return { ok: true, format: 'png', project_id: projectId, count: files.length, files };
}

export async function exportPdf(args = {}) {
  const projectId = String(args.project_id || '');
  if (!projectId) throw new Error('project_id is required');
  const file = String(args.file || 'index.html');
  const p = path.join(outDir(projectId), `${baseName(file)}.pdf`);
  const pages = await withPage(previewUrl(projectId, file), { width: 1920, height: 1080, deviceScaleFactor: 1 }, async (page) => {
    const boxes = await slideBoxes(page);
    if (boxes.length) {
      const { width, height } = boxes[0];
      await page.addStyleTag({ content: `@page { size: ${width}px ${height}px; margin: 0; }` });
      fs.writeFileSync(p, await page.pdf({ printBackground: true, width: `${width}px`, height: `${height}px`, preferCSSPageSize: true }));
      return boxes.length;
    }
    await page.setViewport({ width: 1440, height: 900 });
    const h = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
    fs.writeFileSync(p, await page.pdf({ printBackground: true, width: '1440px', height: `${Math.min(h, 20000)}px` }));
    return 1;
  });
  return { ok: true, format: 'pdf', project_id: projectId, pages, files: [described(projectId, p)] };
}

export async function exportPptx(args = {}) {
  const projectId = String(args.project_id || '');
  if (!projectId) throw new Error('project_id is required');
  const file = String(args.file || 'index.html');
  const cap = await capture(projectId, file, Math.max(1, Math.min(2, Number(args.scale || 1))));
  const PptxGenJS = daemonRequire('pptxgenjs');
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in, 16:9
  pptx.title = String(args.title || baseName(file));
  const W = 13.333;
  const H = 7.5;
  const images = cap.shots.length ? cap.shots : [{ png: cap.full, width: 1920, height: 1080 }];
  for (const s of images) {
    const slide = pptx.addSlide();
    slide.background = { color: '000000' };
    const ratio = s.width / s.height;
    let w = W;
    let h = W / ratio;
    if (h > H) {
      h = H;
      w = H * ratio;
    }
    slide.addImage({ data: `data:image/png;base64,${s.png.toString('base64')}`, x: (W - w) / 2, y: (H - h) / 2, w, h });
  }
  const p = path.join(outDir(projectId), `${baseName(file)}.pptx`);
  fs.writeFileSync(p, Buffer.from(await pptx.write({ outputType: 'arraybuffer' })));
  return { ok: true, format: 'pptx', project_id: projectId, slides: images.length, files: [described(projectId, p)], note: 'Each slide is a full-bleed image of the rendered design.' };
}

export async function exportHtml(args = {}) {
  const projectId = String(args.project_id || '');
  if (!projectId) throw new Error('project_id is required');
  const file = String(args.file || 'index.html');
  const r = await api('POST', `/api/projects/${enc(projectId)}/export`, { fileName: file, format: 'html' }, { raw: true, timeoutMs: 60_000 });
  if (!r.ok) throw new Error(`HTML export -> ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const p = path.join(outDir(projectId), `${baseName(file)}.standalone.html`);
  fs.writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  return { ok: true, format: 'html', project_id: projectId, files: [described(projectId, p)], daemon: DAEMON_URL };
}
