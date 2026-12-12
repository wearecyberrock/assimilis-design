// Every tool the Assimilis Design MCP offers, with its schema and handler.
// Read tools work from disk; project, run, brand and live-artifact tools go through the headless daemon.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';
import { ROOT, DESIGN_SYSTEMS_DIR, SKILLS_DIR, TEMPLATES_DIR, PROJECTS_DIR } from './paths.mjs';
import * as catalog from './catalog.mjs';
import { api, enc, previewUrl, projectDir, daemonStatus, ensureDaemon, DAEMON_URL } from './daemon.mjs';
import { listModels, modelStatus } from './model.mjs';
import { generateDesign, createProjectOnDaemon, writeProjectFile } from './generate.mjs';
import { exportPng, exportPdf, exportPptx, exportHtml } from './export.mjs';
import { updateGallery, refreshGallerySafely } from './gallery.mjs';

const S = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const str = (description) => ({ type: 'string', description });
const int = (description) => ({ type: 'integer', description });
const PROJECT = str('Project id (from generate_design, create_project or list_projects).');

const distImport = (rel) => import(pathToFileURL(path.join(ROOT, 'apps', 'daemon', 'dist', rel)).href);
const PROJECTS_ROOT = PROJECTS_DIR;

function need(v, name) {
  if (v === undefined || v === null || String(v).trim() === '') throw new Error(`${name} is required`);
  return String(v);
}

function fileView(projectId, f) {
  return { name: f.name, path: f.path || f.name, size: f.size, kind: f.kind, preview_url: previewUrl(projectId, f.path || f.name), local_path: f.localPath || path.join(projectDir(projectId), f.path || f.name) };
}

// ---- briefs: the daemon's own question forms, kept in this MCP session ----
let briefStore = null;
async function briefs() {
  if (!briefStore) briefStore = (await distImport('mcp-brief.js')).createLocalMcpBriefStore();
  return briefStore;
}
const debrand = (v) => { const { questionFormsByLocale, ...rest } = v || {}; return JSON.parse(JSON.stringify(rest).replace(/OpenDesign Cloud or Local Codex/g, 'Assimilis').replace(/OpenDesign/g, 'Assimilis Design')); };

async function studioStatus() {
  return {
    ok: true,
    name: 'assimilis-design',
    root: ROOT,
    daemon: await daemonStatus(),
    models: await modelStatus(),
    counts: {
      design_systems: catalog.listDirSlugs(DESIGN_SYSTEMS_DIR).length,
      skills: catalog.listDirSlugs(SKILLS_DIR).length,
      templates: catalog.listDirSlugs(TEMPLATES_DIR).length,
    },
  };
}

export const TOOLS = [
  // ---------- status + catalog (no daemon needed) ----------
  { name: 'studio_status', description: 'Health check: daemon URL and whether it runs, Assimilis model provider reachability, and counts of bundled design systems, skills and templates. Never starts anything.', inputSchema: S(), handler: studioStatus },
  { name: 'list_models', description: 'List the models Assimilis offers for design generation (from /api/public/assimilis/v1/models). Pass an id as model to generate_design; "auto" uses the model set in Assimilis Settings.', inputSchema: S(), handler: async () => ({ models: await listModels() }) },
  { name: 'list_design_systems', description: 'Search bundled design systems (brand tokens, DESIGN.md, Tailwind v4 CSS). Returns ids to pass as design_system.', inputSchema: S({ query: str('Words to match in id, name, description or tags.'), limit: int('Max results, default 50.') }), handler: catalog.listDesignSystems },
  { name: 'read_design_system', description: 'Read one design system (its DESIGN.md, tokens and Tailwind CSS).', inputSchema: S({ id: str('Design system id.'), include_tokens: { type: 'boolean' }, max_chars: int('Cap for DESIGN.md text.') }, ['id']), handler: catalog.readDesignSystem },
  { name: 'list_design_skills', description: 'Search bundled design skills on disk (SKILL.md playbooks). Returns ids to pass as skill.', inputSchema: S({ query: str('Words to match.'), limit: int('Max results.') }), handler: catalog.listDesignSkills },
  { name: 'read_design_skill', description: 'Read one skill playbook (SKILL.md).', inputSchema: S({ id: str('Skill id.'), max_chars: int('Cap for the text.') }, ['id']), handler: catalog.readDesignSkill },
  { name: 'list_templates', description: 'List bundled HTML, presentation and UI templates.', inputSchema: S({ query: str('Words to match.'), limit: int('Max results.') }), handler: catalog.listTemplates },
  { name: 'read_template', description: 'Read a template file.', inputSchema: S({ id: str('Template id.'), file: str('File inside the template, default SKILL.md/example.html/index.html.') }, ['id']), handler: catalog.readTemplate },
  { name: 'create_design_grid', description: 'Plan N design directions for one brief as a grid (no rendering). Use it to show options on the Assimilis World canvas before generating.', inputSchema: S({ brief: str('What to design.'), count: int('Number of directions, 1-24.'), design_system: str('Optional design system id.') }, ['brief']), handler: catalog.createDesignGrid },

  // ---------- generate (Assimilis model) ----------
  {
    name: 'generate_design',
    description: 'Main tool. Turn a plain brief into a finished design (logo, deck, page, poster or UI) using an Assimilis model plus the bundled skill and design-system rules. Saves index.html (and logo.svg for logos) in a new or given project and returns project_id, preview_url and local_path. Then call export_png/export_pdf/export_pptx for files. Takes 30s-5min.',
    inputSchema: S({
      brief: str('What to make, e.g. "a logo for my coffee brand Nightjar" or "a 5-slide pitch deck for an AI legal assistant".'),
      kind: { type: 'string', enum: ['auto', 'logo', 'deck', 'page', 'poster', 'ui'], description: 'Artifact type. auto guesses from the brief.' },
      slides: int('Slide count for decks (default from the brief, else 8).'),
      design_system: str('Optional design system id from list_design_systems.'),
      skill: str('Optional skill id from list_design_skills (default chosen per kind).'),
      model: str('Assimilis model id from list_models (default: the model set in Assimilis Settings).'),
      title: str('Optional title for the project.'),
      notes: str('Optional extra direction: palette, mood, audience, must-have content.'),
      project_id: str('Optional existing project to write into instead of making a new one.'),
      file_name: str('File to write, default index.html.'),
    }, ['brief']),
    handler: generateDesign,
  },

  // ---------- projects + files ----------
  { name: 'create_project', description: 'Create an empty design project on the daemon. Returns project_id and its folder.', inputSchema: S({ name: str('Project name.'), design_system: str('Optional design system id.'), skill: str('Optional skill id.') }, ['name']), handler: async (a) => {
    const id = `${String(a.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'project'}-${randomBytes(3).toString('hex')}`;
    const r = await createProjectOnDaemon({ id, name: need(a.name, 'name'), designSystemId: a.design_system, skillId: a.skill });
    return { project_id: id, project: r.project, local_path: projectDir(id) };
  } },
  { name: 'list_projects', description: 'List design projects on the daemon (newest first).', inputSchema: S({ limit: int('Max results, default 30.') }), handler: async (a) => {
    const r = await api('GET', '/api/projects');
    const list = (r.projects || []).sort((x, y) => (y.updatedAt || 0) - (x.updatedAt || 0)).slice(0, Number(a.limit || 30));
    return { total: (r.projects || []).length, projects: list.map((p) => ({ id: p.id, name: p.name, skill: p.skillId, design_system: p.designSystemId, updated: p.updatedAt ? new Date(p.updatedAt).toISOString() : null, preview_url: previewUrl(p.id) })) };
  } },
  { name: 'get_project', description: 'Read one project with its files and their preview URLs.', inputSchema: S({ project_id: PROJECT }, ['project_id']), handler: async (a) => {
    const id = need(a.project_id, 'project_id');
    const [p, f] = await Promise.all([api('GET', `/api/projects/${enc(id)}`), api('GET', `/api/projects/${enc(id)}/files`)]);
    return { project: p.project || p, local_path: projectDir(id), files: (f.files || []).filter((x) => x.type !== 'dir').map((x) => fileView(id, x)) };
  } },
  { name: 'delete_project', description: 'Delete a project and its files from the daemon. Cannot be undone.', inputSchema: S({ project_id: PROJECT }, ['project_id']), handler: async (a) => api('DELETE', `/api/projects/${enc(need(a.project_id, 'project_id'))}`) },
  { name: 'list_files', description: 'List files in a project with preview URLs and local paths.', inputSchema: S({ project_id: PROJECT }, ['project_id']), handler: async (a) => {
    const id = need(a.project_id, 'project_id');
    const f = await api('GET', `/api/projects/${enc(id)}/files`);
    return { project_id: id, files: (f.files || []).filter((x) => x.type !== 'dir').map((x) => fileView(id, x)) };
  } },
  { name: 'get_file', description: 'Read a text file from a project.', inputSchema: S({ project_id: PROJECT, name: str('File path inside the project, e.g. index.html.'), max_chars: int('Cap, default 60000.') }, ['project_id', 'name']), handler: async (a) => {
    const id = need(a.project_id, 'project_id');
    const name = need(a.name, 'name');
    const r = await api('GET', `/api/projects/${enc(id)}/raw/${name.split('/').map(enc).join('/')}`, undefined, { raw: true });
    if (!r.ok) throw new Error(`get_file -> ${r.status}`);
    const text = await r.text();
    const max = Number(a.max_chars || 60000);
    return { project_id: id, name, chars: text.length, content: text.length > max ? `${text.slice(0, max)}\n... (truncated)` : text, preview_url: previewUrl(id, name) };
  } },
  { name: 'write_file', description: 'Create or replace a file in a project (text, or base64 with encoding "base64"). Returns its preview URL.', inputSchema: S({ project_id: PROJECT, name: str('File path inside the project.'), content: str('File content.'), encoding: { type: 'string', enum: ['utf8', 'base64'] } }, ['project_id', 'name', 'content']), handler: async (a) => {
    const id = need(a.project_id, 'project_id');
    const r = await writeProjectFile(id, need(a.name, 'name'), String(a.content ?? ''), a.encoding === 'base64' ? 'base64' : undefined);
    return { project_id: id, file: r.file, preview_url: previewUrl(id, a.name), local_path: path.join(projectDir(id), a.name) };
  } },
  { name: 'search_files', description: 'Search text across a project\'s files. Returns file, line and snippet.', inputSchema: S({ project_id: PROJECT, query: str('Text to find.') }, ['project_id', 'query']), handler: async (a) => api('GET', `/api/projects/${enc(need(a.project_id, 'project_id'))}/search?q=${enc(need(a.query, 'query'))}`) },
  { name: 'delete_file', description: 'Delete one file from a project.', inputSchema: S({ project_id: PROJECT, name: str('File path inside the project.') }, ['project_id', 'name']), handler: async (a) => api('DELETE', `/api/projects/${enc(need(a.project_id, 'project_id'))}/files/${enc(need(a.name, 'name'))}`) },
  { name: 'create_artifact', description: 'Save HTML you already have as a design artifact (creates a project when project_id is omitted). Returns project_id and preview_url.', inputSchema: S({ html: str('Complete HTML document.'), title: str('Title / project name.'), project_id: PROJECT, name: str('File name, default index.html.') }, ['html']), handler: async (a) => {
    let id = a.project_id ? String(a.project_id) : null;
    const title = String(a.title || 'Artifact');
    if (!id) {
      id = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'artifact'}-${randomBytes(3).toString('hex')}`;
      await createProjectOnDaemon({ id, name: title });
    }
    const name = String(a.name || 'index.html');
    await writeProjectFile(id, name, need(a.html, 'html'));
    return { project_id: id, name, preview_url: previewUrl(id, name), local_path: path.join(projectDir(id), name) };
  } },
  { name: 'get_artifact', description: 'Get a project\'s main artifact: preview URL, local path and (optionally) its HTML source.', inputSchema: S({ project_id: PROJECT, name: str('File, default index.html.'), include_source: { type: 'boolean', description: 'Also return the HTML (default false).' } }, ['project_id']), handler: async (a) => {
    const id = need(a.project_id, 'project_id');
    const name = String(a.name || 'index.html');
    const out = { project_id: id, name, preview_url: previewUrl(id, name), local_path: path.join(projectDir(id), name) };
    if (a.include_source) {
      const r = await api('GET', `/api/projects/${enc(id)}/raw/${name.split('/').map(enc).join('/')}`, undefined, { raw: true });
      out.source = await r.text();
    }
    return out;
  } },

  // ---------- agent runs (daemon spawns a local coding agent CLI) ----------
  { name: 'list_agents', description: 'List agent CLIs the daemon can run for start_run (installed ones by default).', inputSchema: S({ include_unavailable: { type: 'boolean' } }), handler: async (a) => {
    const r = await api('GET', '/api/agents', undefined, { timeoutMs: 90_000 });
    const list = (r.agents || r || []).filter((x) => a.include_unavailable || x.available);
    return { agents: list.map((x) => ({ id: x.id, name: x.name, available: !!x.available, version: x.version || null, models: (x.models || []).slice(0, 10).map((m) => m.id || m) })) };
  } },
  { name: 'start_run', description: 'Ask the daemon to have a local agent CLI (e.g. claude, codex) build or change files in a project. Returns run_id at once; poll get_run. Use generate_design instead for one-shot designs.', inputSchema: S({ project_id: PROJECT, prompt: str('What to make or change.'), skill: str('Optional skill id.'), plugin: str('Optional plugin id.'), agent: str('Agent id from list_agents.'), model: str('Optional model id for that agent.') }, ['project_id', 'prompt']), handler: async (a) => {
    const body = { projectId: need(a.project_id, 'project_id'), message: need(a.prompt, 'prompt'), currentPrompt: a.prompt, clientRequestId: randomBytes(16).toString('hex') };
    if (a.skill) body.skillId = a.skill;
    if (a.plugin) body.pluginId = a.plugin;
    if (a.agent) body.agentId = a.agent;
    if (a.model) body.model = a.model;
    const r = await api('POST', '/api/runs', body);
    return { run_id: r.runId || r.id || r.run?.id, conversation_id: r.conversationId, project_id: a.project_id, raw: r };
  } },
  { name: 'get_run', description: 'Status of a run (queued|running|succeeded|failed|canceled) with the project preview URL.', inputSchema: S({ run_id: str('Run id from start_run.') }, ['run_id']), handler: async (a) => {
    const r = await api('GET', `/api/runs/${enc(need(a.run_id, 'run_id'))}`);
    const run = r.run || r;
    return { run_id: a.run_id, status: run.status, error: run.error || null, project_id: run.projectId, preview_url: run.projectId ? previewUrl(run.projectId) : null, raw: run };
  } },
  { name: 'cancel_run', description: 'Cancel a running agent run.', inputSchema: S({ run_id: str('Run id from start_run.') }, ['run_id']), handler: async (a) => api('POST', `/api/runs/${enc(need(a.run_id, 'run_id'))}/cancel`, {}) },
  { name: 'list_skills', description: 'List skills as the daemon sees them (bundled plus installed), with ids for skill arguments.', inputSchema: S({ query: str('Optional filter.') }), handler: async (a) => {
    const r = await api('GET', '/api/skills');
    const q = String(a.query || '').toLowerCase();
    const list = (r.skills || r || []).filter((s) => !q || `${s.id} ${s.name} ${s.description}`.toLowerCase().includes(q));
    return { total: list.length, skills: list.map((s) => ({ id: s.id, name: s.name, mode: s.mode, description: String(s.description || '').slice(0, 200) })) };
  } },
  { name: 'list_plugins', description: 'List installed design plugins (scenarios, atoms, templates) with ids for start_run.', inputSchema: S({ query: str('Optional filter.') }), handler: async (a) => {
    const r = await api('GET', '/api/plugins');
    const q = String(a.query || '').toLowerCase();
    const list = (r.plugins || r || []).filter((p) => !q || `${p.id} ${p.title || p.name} ${p.description}`.toLowerCase().includes(q));
    return { total: list.length, plugins: list.slice(0, 200).map((p) => ({ id: p.id, title: p.title || p.name, kind: p.kind || p.type, description: String(p.description || '').slice(0, 200) })) };
  } },

  // ---------- briefs ----------
  { name: 'collect_brief', description: 'Get a short question form (with recommended defaults) to pin down a new design before generating. Show the questions to the user, then call confirm_brief with their answers.', inputSchema: S({ artifactType: { type: 'string', enum: ['website', 'product-prototype', 'presentation', 'document', 'image', 'video', 'audio', 'design-system'] }, projectTitle: str('Short title.'), knownAnswers: { type: 'object', additionalProperties: true }, skip: { type: 'boolean', description: 'Accept all defaults.' } }, ['artifactType']), handler: async (a) => debrand((await briefs()).collect(a)) },
  { name: 'confirm_brief', description: 'Confirm answers to a collect_brief form. Returns a readable brief summary to pass to generate_design as notes.', inputSchema: S({ briefDraftId: str('From collect_brief.'), nonce: str('From collect_brief.'), answers: { type: 'object', additionalProperties: true } }, ['briefDraftId', 'nonce', 'answers']), handler: async (a) => debrand((await briefs()).confirm(a)) },

  // ---------- exports ----------
  { name: 'export_png', description: 'Render a project file to PNG. Decks give one PNG per slide; logos also give a transparent logo PNG. Returns file paths and URLs.', inputSchema: S({ project_id: PROJECT, file: str('File, default index.html.'), scale: int('Pixel ratio 1-3, default 1.') }, ['project_id']), handler: exportPng },
  { name: 'export_pdf', description: 'Render a project file to PDF (one page per slide for decks). Returns path and URL.', inputSchema: S({ project_id: PROJECT, file: str('File, default index.html.') }, ['project_id']), handler: exportPdf },
  { name: 'export_pptx', description: 'Render a deck to PowerPoint (16:9, one full-bleed image per slide). Returns path and URL.', inputSchema: S({ project_id: PROJECT, file: str('File, default index.html.'), title: str('Deck title.') }, ['project_id']), handler: exportPptx },
  { name: 'export_html', description: 'Export a standalone single-file HTML (assets inlined) of a project file. Returns path and URL.', inputSchema: S({ project_id: PROJECT, file: str('File, default index.html.') }, ['project_id']), handler: exportHtml },

  // ---------- brands ----------
  { name: 'extract_brand', description: 'Extract a brand (colours, type, logo, voice) from a website URL or a DESIGN.md into a reusable design system. Runs in the background; poll get_brand.', inputSchema: S({ url: str('Website to read, e.g. https://example.com.'), design_md: str('Or a DESIGN.md text.'), description: str('Optional notes about the brand.') }), handler: async (a) => {
    if (!a.url && !a.design_md) throw new Error('url or design_md is required');
    const r = await api('POST', '/api/brands', { url: a.url || '', designMd: a.design_md || '', description: a.description || '' }, { timeoutMs: 120_000 });
    const b = r.brand || r;
    return { brand_id: b.id, status: b.status, project_id: b.projectId || r.projectId || null, raw: r };
  } },
  { name: 'get_brand', description: 'Status and result of a brand extraction (tokens, logo URL, design system id).', inputSchema: S({ brand_id: str('From extract_brand.') }, ['brand_id']), handler: async (a) => {
    const id = need(a.brand_id, 'brand_id');
    const r = await api('GET', `/api/brands/${enc(id)}`);
    return { ...r, logo_url: `${DAEMON_URL}/api/brands/${enc(id)}/logo` };
  } },
  { name: 'list_brands', description: 'List extracted brands.', inputSchema: S(), handler: async () => api('GET', '/api/brands') },

  // ---------- live artifacts ----------
  { name: 'live_artifacts_list', description: 'List live (data-bound, refreshable) artifacts in a project.', inputSchema: S({ project_id: PROJECT }, ['project_id']), handler: async (a) => api('GET', `/api/live-artifacts?projectId=${enc(need(a.project_id, 'project_id'))}`) },
  { name: 'live_artifacts_get', description: 'Read one live artifact with its preview URL.', inputSchema: S({ project_id: PROJECT, artifact_id: str('Live artifact id.') }, ['project_id', 'artifact_id']), handler: async (a) => {
    const r = await api('GET', `/api/live-artifacts/${enc(need(a.artifact_id, 'artifact_id'))}?projectId=${enc(need(a.project_id, 'project_id'))}`);
    return { ...r, preview_url: `${DAEMON_URL}/api/live-artifacts/${enc(a.artifact_id)}/preview?projectId=${enc(a.project_id)}` };
  } },
  { name: 'live_artifacts_create', description: 'Create a live artifact in a project. input follows the daemon schema: { title, preview: { type, ... }, document: { format, ... } }; optional templateHtml.', inputSchema: S({ project_id: PROJECT, input: { type: 'object', additionalProperties: true }, templateHtml: str('Optional HTML template.') }, ['project_id', 'input']), handler: async (a) => {
    await ensureDaemon();
    const { createLiveArtifact } = await distImport('live-artifacts/store.js');
    const r = await createLiveArtifact({ projectsRoot: PROJECTS_ROOT, projectId: need(a.project_id, 'project_id'), input: a.input, templateHtml: a.templateHtml });
    return { artifact: r.artifact, preview_url: `${DAEMON_URL}/api/live-artifacts/${enc(r.artifact.id)}/preview?projectId=${enc(a.project_id)}` };
  } },
  { name: 'live_artifacts_update', description: 'Update a live artifact (title, data, document fields).', inputSchema: S({ project_id: PROJECT, artifact_id: str('Live artifact id.'), input: { type: 'object', additionalProperties: true } }, ['project_id', 'artifact_id', 'input']), handler: async (a) => api('PATCH', `/api/live-artifacts/${enc(need(a.artifact_id, 'artifact_id'))}?projectId=${enc(need(a.project_id, 'project_id'))}`, a.input || {}) },
  { name: 'live_artifacts_refresh', description: 'Re-run a live artifact\'s data refresh.', inputSchema: S({ project_id: PROJECT, artifact_id: str('Live artifact id.') }, ['project_id', 'artifact_id']), handler: async (a) => api('POST', `/api/live-artifacts/${enc(need(a.artifact_id, 'artifact_id'))}/refresh?projectId=${enc(need(a.project_id, 'project_id'))}`, {}, { timeoutMs: 120_000 }) },
  { name: 'live_artifacts_delete', description: 'Delete a live artifact.', inputSchema: S({ project_id: PROJECT, artifact_id: str('Live artifact id.') }, ['project_id', 'artifact_id']), handler: async (a) => api('DELETE', `/api/live-artifacts/${enc(need(a.artifact_id, 'artifact_id'))}?projectId=${enc(need(a.project_id, 'project_id'))}`) },
];

// ---------- World gallery ----------
TOOLS.push({
  name: 'world_gallery',
  description: 'Refresh and return the gallery page of all designs (thumbnails + PDF/PPTX/PNG links). Assimilis World shows this URL in the "Assimilis Design" External Object.',
  inputSchema: S(),
  handler: updateGallery,
});

// After anything that makes or exports a design, refresh the gallery and hand back its URL.
for (const t of TOOLS) {
  if (!['generate_design', 'create_artifact', 'export_png', 'export_pdf', 'export_pptx', 'export_html'].includes(t.name)) continue;
  const inner = t.handler;
  t.handler = async (args) => {
    const out = await inner(args);
    const g = await refreshGallerySafely();
    return g ? { ...out, world_gallery_url: g.gallery_url } : out;
  };
}
