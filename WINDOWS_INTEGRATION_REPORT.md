# Windows Local Bring-Up & Integration Report (2026-12-11)

Summary of building and wiring **Assimilis Design** (`v0.27.2`) into **Assimilis V4** on Windows 11 (`Node v24.16.0`, `pnpm v12.29.0`).

## Verified Status

- **Workspace Build:** All 15 core packages + `apps/daemon` (`apps/daemon/dist/cli.js`) + `tools/dev` + `tools/serve` built cleanly; `better-sqlite3` native `.node` prebuild verified for Node 24 (`win32-x64`).
- **MCP Server:** `node --test tests/mcp.test.mjs` passes (2/2), exposing 8 design tools.
- **Assimilis V4 Forge Integration:** Registered in `assimilis-design` Forge slot (`http://127.0.0.1:4180`), hot-mounted all 8 `assimilis_design_*` tools into `POST http://127.0.0.1:8780/mcp`, and projected `harness-assimilis-design` onto the Assimilis World canvas.
- **Local Daemon:** Verified live at `http://127.0.0.1:4180/api/health` (`200 OK`, 478 bundled plugins registered, telemetry disabled).

## Fixes Landed From Bring-Up

1. **`scripts/postinstall.mjs` (Windows Node 24 `EINVAL`):** Added `shell: process.platform === 'win32'` to `spawnSync('pnpm.cmd', ...)` so workspace builds work on Node 20.12+/24 on Windows.
2. **`pnpm-workspace.yaml` (pnpm v12 compatibility):** Added `strictDepBuilds: false` so pnpm v12 does not abort `.\start.ps1 --build` with `ERR_PNPM_IGNORED_BUILDS` and allows `better-sqlite3` / `sharp` native bindings to install.
3. **`.gitignore`:** Ignored local runtime state directory `.od/`.
