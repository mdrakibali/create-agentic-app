# Changelog

All notable changes to `create-agentic-app` will be documented in this file.

The format aims for clarity around CLI defaults, breaking behavior changes, security hardening, and AI client adapter updates while remaining `"private": true` until public release preparation (`v1.0.0`).

## [0.3.0] - 2026-12-02

### Added
- **Modular zero-dependency ESM architecture (`<= 250` lines/module):** Replaced single-file packed generators (`src/{ai,apps,auth,files,mobile,presets,web}.mjs`) with focused layers under `src/{constants,utils,catalog,presets,core,detect,packs,adapters,scaffolds,cli}/`.
- **Three explicit generation modes (`--mode` / `-m`):** `architecture` *(new default for `create`)*, `starter` *(`--starter`)*, and `ai-only` *(default for `init` and `existing-project`)*.
- **6 project types & 15 dynamic dimensions:** Full support for `web-frontend`, `mobile-frontend`, `dedicated-backend`, `fullstack-web`, `existing-project`, and `custom-project` (preserving `v0.2` `--template` aliases), conditional CLI/TTY wizard flows, compatibility matrix errors/warnings, `--experimental` gate, `--config`, and sanitized `--custom-tech` generation (`docs/custom-stack.md`).
- **Built-in & sandboxed profiles + `profile` command:** Non-imposing `minimal` baseline alongside opinionated `personal` defaults plus `agentic profile <list|show|save|delete|validate>` (`$XDG_CONFIG_HOME` / `%APPDATA%`).
- **Read-only repository detector (`agentic detect`, `init --detect`):** Bounded read-only stack analyzer predicting frameworks, ORMs, auth, package managers, monorepos, and existing AI setups without mutating disk.
- **v2 manifest & automatic legacy upgrade:** `.agentic/manifest.json` (`schemaVersion: 2`) cleanly separates CLI `managed` AI/doc hashes from `scaffolded` user files, auto-migrating `v0.1.0`/`v0.2.0` manifests on `update` and preventing `doctor` false failures when editing user app code.
- **Expanded test & opt-in smoke suite:** Modular `node:test` suites (`test/*.test.mjs`, `test/helpers/*.mjs`) covering parser, packs, detector, adapters, security, wizard, CLI subprocess E2E, artifacts matrix, and opt-in `smoke/online-smoke.mjs` (`RUN_ONLINE_SMOKE=1`).

### Fixed & Changed
- **Default `create` mode changed:** `create` now defaults to `architecture` mode (clean structural shells without opinionated sample routes/UI) rather than `starter`. Pass `--starter` or `--mode starter` for runnable starter code.
- **Official AI client adapter fixes (`src/adapters/`):**
  - Antigravity read-only auditors now omit `run_command`, enforce `commandExecutionPolicy: off`, and emit `.agents/mcp_config.json` with modern `url`.
  - Codex read-only roles now enforce `[features] shell_tool = false` alongside baseline `.codex/config.toml` and `AGENTS.md` byte budget checks.
  - Claude Code uses `@AGENTS.md`, `paths:` rules, `allowed-tools`/`context: fork` on audit skills, and `.mcp.json` `"type": "http"`.
  - Cursor eliminates duplicate always-on rules (`alwaysApply: false` with scoped `globs:`), sets `readonly: true`, and emits `.cursorignore`.
  - Optional client hooks (`--hooks`) and Figma MCP (`--figma` on UI projects only; rejected on `dedicated-backend`) are strictly opt-in.
- **Template & security hardening:** Fixed `fullstack-web` `.env.example` overwrite, replaced `'latest'` mobile dependencies with pinned Expo SDK 57 versions, aligned Vitest JSX/`jsdom`/`@/` and Next 16 ESLint configs, added all HTTP verbs + `next start` fallback for `fullstack-web --hono`, added `O_NOFOLLOW`/atomic temp-rename writes, backslash/Windows device/parent symlink checks in `safePath()`, and cross-platform PM resolution (`win32` + `npm_execpath`).

## [0.2.0] - 2026-12-01

### Added
- Cursor IDE native adapter (`.cursor/rules/engineering.mdc`, `.cursor/agents/*.md`, shared `.agents/skills/`).
- `agentic update --add-client cursor` support for existing projects.

## [0.1.0] - Initial Baseline

### Added
- Initial local-first generator supporting 4 fixed templates (`frontend-web`, `frontend-mobile`, `backend`, `fullstack-web`) and Antigravity, Claude Code, and Codex configurations.

