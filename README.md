# Assimilis Design

De-bloated, local-first AI design studio and MCP vertical harness for **Assimilis V4**, derived from [OpenDesign](https://github.com/wearecyberrock/open-design) (Apache-2.0).

## What Bloat Was Removed

Starting from the upstream 3.6 GB OpenDesign repository (363 MB working tree), **Assimilis Design** strips ~65% of working-tree weight (~126 MB clean source, zero git-history bloat) while keeping **100% of the visual design-system previews, template galleries, image templates, UI/web/deck examples, design engine, and skills**:

- **Removed heavy non-UI / video / marketing bloat:** `plugins/_official/video-templates` (19 MB — video belongs to Carmic V2), `motion-*` video examples with duplicated MP3/TTF bundles (~45 MB), `plugins/community` (community pets), `data/cards` (6.2 MB SVGs), 23 MB landing-page marketing PNGs, and 391 redundant non-English `DESIGN-*.md` translation copies.
- **Removed cloud/enterprise/installer bloat:** `apps/desktop` (Electron wrapper), `apps/packaged` (DMG/NSIS installers), `apps/closure`, `tools/pack`, `tools/release`, `deploy/` (K8s/Docker), `charts/` (Helm), `vercel.json`, `shells/`, `clipper/`, `figma-plugin/`, `docs/` (29 MB), `assets/` (18 MB), `e2e/` + 38 MB test fixture snapshots, `mocks/`, `specs/`, `ui-audit/`.
- **Telemetry off by default:** Launchers set `OPEN_DESIGN_TELEMETRY=0` and `POSTHOG_DISABLED=1`.

## What Remains

- `apps/web/` + `apps/daemon/` + required `packages/*` + `tools/dev` & `tools/serve` — the full local-first OpenDesign studio & live artifact runtime, including `community-templates/` and `mock-covers/` gallery cards.
- `design-systems/` — 153 complete design systems with live `preview/` files, thumbnails, `DESIGN.md`, `design-tokens.json`, and `tailwind-v4.css`.
- `plugins/_official/` — core daemon `atoms/`, `scenarios/`, visual `design-systems/`, `image-templates/`, and interactive UI/web/deck `examples/`.
- `skills/` — 169 bundled design agent skills (`shadcn-ui`, `ui-ux-pro-max`, `ui-animation`, `threejs`, `shader-dev`, `slides`, `taste-skill`, `theme-factory`, `web-artifacts-builder`, etc.).
- `design-templates/`, `prompt-templates/`, `craft/`, `templates/` — 115 HTML/CSS/deck/dashboard templates with visual preview thumbnails.
- `mcp/server.mjs` — zero-dependency stdio JSON-RPC 2.0 MCP server ready to plug straight into Assimilis V4.

## Run

```bash
# Run the zero-dependency MCP server (works immediately, even before pnpm install)
./start.sh --mcp          # Windows: .\start.ps1 --mcp

# Run the full local design studio (installs deps & builds workspace on first run)
./start.sh                # Windows: start.bat or .\start.ps1

# Run tests
npm test                  # or ./start.sh --test
```

## Plug into Assimilis V4 (Pre-Wired `assimilis-design` Forge Slot)

Assimilis V4 already includes a pre-wired `assimilis-design` Forge slot. Point it at this folder and all Assimilis Design tools hot-mount immediately and project a live Grid Object onto Assimilis World:

```bash
# Via Assimilis V4 CLI
./start.sh --cli forge-register-harness --id assimilis-design --path /path/to/assimilis-design
```

Or via HTTP:

```bash
curl -X POST http://127.0.0.1:8780/api/forge/harnesses \
  -H 'Content-Type: application/json' \
  -d '{"id":"assimilis-design","path":"/path/to/assimilis-design"}'
```

## License

Apache License 2.0 — see [LICENSE](./LICENSE). Derived from OpenDesign (`wearecyberrock/open-design`).
