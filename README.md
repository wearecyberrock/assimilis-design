# Assimilis Design

De-bloated, local-first AI design studio and MCP vertical harness for **Assimilis V4**, derived from [OpenDesign](https://github.com/wearecyberrock/open-design) (Apache-2.0).

## What Bloat Was Removed (And What Was Kept)

OpenDesign's magic is **generating and visually editing anything** — websites, apps, prototypes, dashboards, decks, motion/video templates, image templates, and 153 design systems with live previews. **100% of those creative, preview, template, and live-editing capabilities are preserved intact.**

What **Assimilis Design** strips is the standalone SaaS/platform bloat that **Assimilis V4** already owns:

- **No Login / Paywalls / SaaS Upsells:** Removed the 895-line Vela/AMR cloud login wall (`AmrLoginPill.tsx`), free-tier upgrade paywall (`AmrArtifactUpgradeGate.tsx`), in-chat wallet/recharge card (`UpgradeCard.tsx`), Go-Plan promo campaign, xAI OAuth login, and onboarding wizard (`onboardingCompleted: true` by default).
- **No Extra Model Selection Clutter:** Replaced the 1,812-line multi-provider / BYOK / Vela Cloud model switcher (`InlineModelSwitcher.tsx`) with a clean **Assimilis Brain Pool** badge, and defaulted `apps/web/src/state/config.ts` directly to `http://127.0.0.1:8780/brain/v1` (`model: "auto"`).
- **No Extra Standalone Search:** Stripped Tavily external web search (`tavily.ts`), Vela cloud stock search (`vela-stock-search.ts`), and standalone `ProjectSearchModal` UI clutter.
- **No Extra Cloud Server / Telemetry / Packaging Bloat:** Permanently disabled PostHog telemetry (web + daemon) and external Vela cloud collab server (`collab-cloud.ts`), and removed K8s/Helm/Docker/Vercel deployers (`deploy/`, `charts/`, `vercel.json`), Electron/DMG/NSIS packaging (`apps/desktop`, `apps/packaged`, `tools/pack`, `tools/release`), `clipper/`, `figma-plugin/`, `docs/`, `e2e/`, 38 MB test snapshots, and 391 redundant non-English `DESIGN-*.md` copies.

## What Remains (100% Full OpenDesign Creative & Editing Power)

- `apps/web/` + `apps/daemon/` + required `packages/*` — the full local-first visual studio & live click-to-edit artifact editor (Excalidraw, Lexical, Three.js, Shiki, HTML/PDF/PPTX export, brand extraction, visual previews).
- `design-systems/` — all **153 design systems** with live `preview/` files, thumbnails, `DESIGN.md`, `design-tokens.json`, and `tailwind-v4.css`.
- `design-templates/` + `plugins/_official/` — all **115 design templates**, `image-templates/`, `video-templates/`, interactive `examples/`, `scenarios/`, and daemon `atoms/`.
- `skills/` — all **169 design skills** (`shadcn-ui`, `ui-ux-pro-max`, `ui-animation`, `threejs`, `shader-dev`, `slides`, `taste-skill`, `theme-factory`, `web-artifacts-builder`, etc.).
- `mcp/server.mjs` — zero-dependency stdio JSON-RPC 2.0 MCP server wired straight into Assimilis V4's pre-wired `assimilis-design` Forge slot.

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
