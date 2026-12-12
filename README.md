# Assimilis Design

The design engine for **Assimilis**: an **MCP server** plus a **design studio window**.
Hermes inside Assimilis (and Claude Code, Codex, Antigravity, or any MCP host) asks for a design in plain words and
gets back a finished artifact plus PNG / PDF / PPTX / HTML files. You open the same projects in the studio to see,
preview and edit them.

Derived from [OpenDesign](https://github.com/wearecyberrock/open-design) (Apache-2.0). It keeps OpenDesign's
creative core: 153 design systems, 169 skills, 115 templates, the official plugins, artifact rendering, live
artifacts, critique, exports and brand extraction.

## How it works

```
MCP client (Hermes / Claude Code / Codex)
   │  stdio JSON-RPC
   ▼
mcp/server.mjs ──► Assimilis models   http://127.0.0.1:8780/api/public/assimilis/v1   (generate_design)
   │
   ├──► headless daemon  http://127.0.0.1:4181  (projects, files, runs, skills, plugins, brands, live artifacts,
   │                                              preview URLs; started automatically on first use)
   └──► local Edge/Chrome via puppeteer-core     (export_png / export_pdf / export_pptx)
```

* **Models come only from Assimilis.** The key is read at call time from `ASSIMILIS_PROVIDER_KEY`, or from
  Assimilis's own settings file `data/home/webui/assimilis-provider-key.json`. It is never stored in this repo.
* **Previews** are plain daemon URLs. Every generate or export also refreshes a gallery page. Assimilis World shows
  that page in the **"Assimilis Design" External Object**, so new designs appear on the canvas with no Assimilis code
  change.
* **Files** live in `.od/projects/<project_id>/` (exports in `exports/`). `.od/` is git-ignored.

## The studio window

The **Assimilis Design** desktop shortcut runs `launch-assimilis-design.ps1`: it starts the daemon if needed and opens
`http://127.0.0.1:4181/` in an Edge/Chrome app window. The studio is `apps/web`, built as a static export into
`apps/web/out` by `.\start.ps1 --build` and served by the daemon. It keeps only the design screens:

* **Home**: the composer (prototype, motion design, slide deck and more) and recent projects.
* **Templates**: the template gallery, remixable into a new project.
* **All projects**, **Design systems** and **Plugins** (expert suites and skills).
* **The project editor**: live preview, slide thumbnails, code view, present mode, versions, export, comments,
  mark-up and edit tools, speaker notes, and the chat that changes the design.
* **Settings**: models and providers, general, instructions, media providers, the Design MCP, privacy and about.

The daemon only serves the studio if `apps/web/out` existed when it started, so restart the daemon after the first
build.

## Tools (43)

| Group | Tools |
|---|---|
| Generate | `generate_design` (logo, deck, page, poster, ui; returns `project_id`, `preview_url`, `local_path`) |
| Export | `export_png` (one per slide; logos also give a transparent logo PNG), `export_pdf` (one page per slide), `export_pptx` (16:9), `export_html` (standalone) |
| Projects & files | `create_project`, `list_projects`, `get_project`, `delete_project`, `list_files`, `get_file`, `write_file`, `search_files`, `delete_file`, `create_artifact`, `get_artifact` |
| Agent runs | `list_agents`, `start_run`, `get_run`, `cancel_run` (the daemon drives a local agent CLI such as Claude Code or Codex) |
| Briefs | `collect_brief`, `confirm_brief` |
| Brands | `extract_brand` (from a URL or DESIGN.md), `get_brand`, `list_brands` |
| Live artifacts | `live_artifacts_list`, `live_artifacts_get`, `live_artifacts_create`, `live_artifacts_update`, `live_artifacts_refresh`, `live_artifacts_delete` |
| Catalog | `list_design_systems`, `read_design_system`, `list_design_skills`, `read_design_skill`, `list_templates`, `read_template`, `list_skills`, `list_plugins`, `create_design_grid` |
| Status | `studio_status`, `list_models`, `world_gallery` |

A typical call: `generate_design {"brief": "a 5-slide pitch deck for Nightjar coffee"}`, then
`export_pptx {"project_id": "..."}`.

## Connect it (working configs)

**Assimilis / Hermes**: `data/home/config.yaml` in the Assimilis repo, then `/reload-mcp` (or restart Assimilis):

```yaml
mcp_servers:
  assimilis-design:
    command: C:/Program Files/nodejs/node.exe   # full path: a bare `node` makes Hermes fetch its own Node, which hangs on Windows
    args:
    - C:\Users\shaki\Desktop\Assimilis-Design\mcp\server.mjs
    connect_timeout: 60
```

**Claude Code**:

```powershell
claude mcp add assimilis-design -- node C:\Users\shaki\Desktop\Assimilis-Design\mcp\server.mjs
```

**Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.assimilis-design]
command = "node"
args = ['C:\Users\shaki\Desktop\Assimilis-Design\mcp\server.mjs']
```

### Settings (all optional)

| Variable | Default | Meaning |
|---|---|---|
| `ASSIMILIS_PROVIDER_URL` | `http://127.0.0.1:8780/api/public/assimilis/v1` | Where models come from |
| `ASSIMILIS_PROVIDER_KEY` | read from Assimilis settings | Bearer key for that provider |
| `ASSIMILIS_PROVIDER_KEY_FILE` | — | Other path to `assimilis-provider-key.json` |
| `ASSIMILIS_DESIGN_MODEL` | `auto:general` (the model set in Assimilis Settings) | Model for `generate_design`. Plain `auto` is not used: Assimilis reads a picture-heavy brief as an image job |
| `ASSIMILIS_DESIGN_PORT` | `4181` | Daemon port |
| `ASSIMILIS_DESIGN_NO_AUTOSTART` | — | `1` = never start the daemon, only use a running one |
| `ASSIMILIS_DESIGN_BROWSER` | Edge, then Chrome | Browser used for exports |
| `OD_DATA_DIR` | `./.od` | Where projects and exports are stored |

## Run

```powershell
.\start.ps1            # MCP server on stdio (the default)
.\start.ps1 --daemon   # only the headless daemon on :4181
.\start.ps1 --build    # pnpm install + build the core packages, the daemon and the studio
.\start.ps1 --test     # repo tests
```

## What was removed

* From the studio `apps/web` (restored for its design screens): the Community feed, the account / credits / upgrade /
  GitHub-stars / message-centre corner, the sign-up and social links, cloud share links, the team screens
  (members, board, workspace settings), automations, integrations, the collab demo, the desktop pet page, and the
  Memory and Pets settings. Their old links open Home.
* The launcher tools `tools/dev` and `tools/serve`, the `metatool` package, and the dev-server start modes.
* From the daemon: the Vela login/wallet/AMR routes, Codex pets and community pet sync, the cloud deploy routes
  (Vercel / Cloudflare Pages), the daemon's own memory (routes and background extraction; Assimilis owns memory),
  and the automations routes. Outbound telemetry and the cloud collab server were already disabled.
* Still there but unused: deeper Vela/AMR and collab code that the agent protocol and share planner import.
  It is a candidate for a later pass.

## Windows notes

* `scripts/postinstall.mjs` uses `shell: true` on Windows, so `pnpm.cmd` spawns on Node 20.12+/24.
* `pnpm-workspace.yaml` sets `strictDepBuilds: false` so pnpm 12 builds `better-sqlite3` and `sharp`.
* Exports need Microsoft Edge or Google Chrome installed (Edge ships with Windows).

## Brand

`brand/assimilis-design-icon.svg` (with `-256.png` and `.ico`): the "A" mark on a solid rounded square, used
everywhere the app is shown.

## License

Apache License 2.0, see [LICENSE](./LICENSE). Derived from OpenDesign (`wearecyberrock/open-design`).
