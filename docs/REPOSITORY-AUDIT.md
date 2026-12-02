# Repository Audit — create-agentic-app v0.2.0

Audited on `2026-12-01` against `bin/cli.mjs`, `src/*.mjs`, `test/generator.test.mjs`, `package.json`, `package-lock.json`, `README.md`, and `GUIDE.bn.md` under Node.js `v24.18.0` and npm `11.16.0`.

---

## 1. File Inventory & 250-Line Audit

| File | Physical Lines (`wc -l`) | Bytes | Max Line Length (chars) | Structural Observation |
| --- | ---: | ---: | ---: | --- |
| `bin/cli.mjs` | 54 | 6,446 | 796 | Multi-branch logic packed on single lines (`0755` executable) |
| `src/ai.mjs` | 40 | 6,898 | 1,203 | Client adapters + docs templates packed inline |
| `src/apps.mjs` | 37 | 5,617 | 754 | Base workspace files + inline `backend` template |
| `src/auth.mjs` | 33 | 4,255 | 777 | Drizzle + Neon + Better Auth templates |
| `src/files.mjs` | 30 | 2,038 | 204 | Path safety, SHA-256 manifest, and file engine |
| `src/mobile.mjs` | 23 | 4,350 | 642 | Expo + NativeWind v5 RC template |
| `src/presets.mjs` | 71 | 13,149 | 442 | Rules prose, orchestration, 17 skills, 10 roles, preset selector |
| `src/web.mjs` | 32 | 6,639 | 637 | Next.js + OpenNext + Tailwind v4 + shadcn + Playwright |
| `test/generator.test.mjs` | 53 | 7,752 | 489 | 14 packed end-to-end CLI tests |
| `package.json` | 1 | 410 | 409 | Single-line minified JSON (`"private": true`, zero runtime deps) |
| `README.md` | 73 | 6,381 | 1,084 | English usage & validation notes |
| `GUIDE.bn.md` | 156 | 11,914 | 766 | Bangla usage & release checklist |
| **Total** | **603** | **75,849** | **1,203** | Zero handwritten files exceed 250 lines raw; high horizontal packing |

**Key structural finding:** While every file has fewer than 250 physical lines today, all `.mjs` files achieve low line counts by packing multiple statements and template blocks onto single lines (`src/ai.mjs` reaches 1,203 chars/line; `src/presets.mjs` holds 13.1 KB in 71 lines). Standard Prettier/multi-line formatting would push `src/presets.mjs` near or past 250 lines unless split into focused modules, and line packing inflates V8 line coverage (`98.15%` in `bin/cli.mjs`) while hiding `20.00%` branch coverage.

---

## 2. CLI Architecture & UX Findings (`bin/cli.mjs`)

- **Parser & flags (`bin/cli.mjs:14-18`):** Uses `node:util` `parseArgs` (`strict: true`, `allowPositionals: true`). Missing common ergonomics like `--yes`/`-y`, `--force`, or `--quiet`.
- **Silent `--agents-only` override (`bin/cli.mjs:17-18`):** `commands.includes(p[0])` parses subcommands (`create`, `init`, `update`, `doctor`, `check`, `info`) before `if (v['agents-only']) command = 'init'` unconditionally overwrites `command` (e.g., `agentic doctor dir --agents-only` silently executes `init`).
- **Positional subcommand collision (`bin/cli.mjs:17`):** Creating a project named `init`, `update`, `doctor`, `check`, or `info` without explicitly passing `create` causes `p.shift()` to treat the project name as a subcommand.
- **Unvalidated flags after early returns (`bin/cli.mjs:25-32`):** `info`, `doctor`, and `check` return before validating incompatible flags (`--add-client`, `--template`, `--clients`, `--hono`, `--figma`, `--install`, `--git`, `--no-ci`, `--dry-run`). Similarly, `update` rejects `--template`/`--clients`/`--hono`/`--figma` (`bin/cli.mjs:34`) but silently ignores `--install`, `--git`, and `--no-ci`.
- **Comma-separated client parsing (`bin/cli.mjs:35,40`):** Splits on `,` without `.trim()` or empty-entry filtering. Passing `--clients "claude, cursor"` fails with `'Unknown AI client.'`, `--clients ""` silently falls back to all 4 clients, and `--add-client ""` silently performs a no-op.
- **Interactive TTY wizard gaps (`bin/cli.mjs:19`):** Prompts only for `Project name:` and `Template [1]:` on `create`; does not prompt for `--clients`, `--hono`, `--figma`, `--install`, or `--git`, and does not prompt for missing `--template` on `init`.
- **Duplicated logic & hardcoded constants:**
  - `json`/`j` pretty-printer duplicated across `src/ai.mjs:2`, `src/apps.mjs:5`, `src/web.mjs:1`, `src/mobile.mjs:1`, and inline in `src/files.mjs:27`.
  - Supported clients array `['antigravity','claude','codex','cursor']` hardcoded at `bin/cli.mjs:11,35,40` and `src/ai.mjs:3` (plus v0.1 fallback `['antigravity','claude','codex']` at `bin/cli.mjs:36`).
  - Version `'0.2.0'` hardcoded at `bin/cli.mjs:11,15`, `src/files.mjs:27`, and `package.json:1`.
  - Missing `src/backend.mjs` (backend template sits inline inside `src/apps.mjs:23-32` while `web.mjs`, `mobile.mjs`, and `auth.mjs` are separate modules).
  - `docs/*.md` generation fragmented across 4 modules (`src/ai.mjs:24-31,37`, `src/auth.mjs:30`, `src/web.mjs:25`, `src/mobile.mjs:21`).

---

## 3. Commands, Manifest Lifecycle & Documentation Drift

- **Manifest tracking bug on `create` (`bin/cli.mjs:46-47`, `src/files.mjs:15,27`):** `create` merges `{ ...appFiles(...), ...aiFiles(...) }` and passes all generated files into `applyFiles()`, so `.agentic/manifest.json` records **starter application source and config files** in `managed` alongside AI files.
  - Editing or replacing starter files such as `src/app/page.tsx` (which instructs `"Replace this screen with approved requirements"` at `src/web.mjs:15`) or deleting `src/index.ts` causes `agentic doctor` (`bin/cli.mjs:28-29`) to fail with exit code `1` (`Missing: ...`).
  - `update` copies `previous.managed` (`src/files.mjs:15`), keeping deleted application paths orphaned in the manifest indefinitely.
  - This contradicts `README.md:30` and `GUIDE.bn.md:60,69`, which document manifest tracking and `doctor`/`update` around managed AI files only.
- **Silent `--figma` on `backend` (`src/ai.mjs:32`, `bin/cli.mjs:41`):** Unlike `--hono` (rejected outside `fullstack-web` at `bin/cli.mjs:39`), `--figma` is accepted on `backend`, stored as `options.figma: true` in `.agentic/manifest.json`, and emits no MCP files.
- **Help & Bangla doc drift:**
  - `bin/cli.mjs --help` (`bin/cli.mjs:11`) omits `--version`, `--help`/`-h`, `-t`, `--dry-run` on `create`, `--clients`/`--no-ci`/`--hono` on `init`, and exit code `2` conflict semantics.
  - `GUIDE.bn.md:47-49,73-91` omits several generated subdirectories (`src/constants`, `src/config`, `src/providers`, `src/schemas`, `tests`, `e2e`) and generated AI/doc files (`.agents/mcp_config.json`, `.mcp.json`, `.codex/config.toml`, `docs/auth-setup.md`, `docs/web-setup.md`, `docs/mobile-setup.md`, `docs/database.md`, `docs/architecture.md`, `docs/handover.md`, `docs/mcp-setup.md`).
  - `src/presets.mjs:7` states `"utilities in src/utils"` (`src/apps.mjs:16`), while `src/web.mjs:16` also generates `src/lib/utils.ts` for shadcn.

---

## 4. Generated Project Template Findings (`apps.mjs`, `web.mjs`, `mobile.mjs`, `auth.mjs`)

1. **Medium — `fullstack-web` `.env.example` overwrite (`src/apps.mjs:17,21`, `src/web.mjs:24`, `src/auth.mjs:28`):** `webApp()` writes `NEXT_PUBLIC_API_BASE_URL=` to `.env.example`, then `authFiles(true)` overwrites `.env.example` completely with `DATABASE_URL`/`BETTER_AUTH_SECRET`/`BETTER_AUTH_URL`.
2. **Medium — `frontend-mobile` unpinned `'latest'` tags & RC pair (`src/mobile.mjs:4`):** 10 dependencies (`expo-router`, `expo-linking`, `expo-constants`, `expo-status-bar`, `react-native-screens`, `react-native-safe-area-context`, `expo-system-ui`, `expo-dev-client`, `expo-secure-store`, `react-native-nitro-modules`) use `'latest'` alongside pinned `expo: '57.0.22'`, `react-native: '0.86.3'`, and prerelease `nativewind: '5.0.0-rc.0'` / `react-native-css: '3.1.0-rc.0'`. Mobile also omits `vitest.config.ts`, `android/**`/`ios/**` ESLint ignores (`src/apps.mjs:14`), and `app.json` web config (`src/mobile.mjs:8`).
3. **Medium — `web` `vitest.config.ts` mismatch (`src/web.mjs:5,23`):** Includes `@testing-library/react@^16.0.0` in `devDependencies`, but `vitest.config.ts` only includes `tests/**/*.test.ts` (not `.tsx`) and configures neither `jsdom`/`happy-dom` nor React JSX or `@/` path aliases.
4. **Medium — `fullstack-web` `--hono` and `next start` mismatches (`src/web.mjs:6,28-29`):**
   - `src/app/api/hono/[[...route]]/route.ts` only exports `GET` and `POST` (blocking `PUT`/`PATCH`/`DELETE`) and uses `hono/vercel` `handle(app)` without passing Cloudflare Worker bindings.
   - `src/app/api/auth/[...all]/route.ts` unconditionally calls `getCloudflareContext({ async: true })`, incompatible with the generated `"start": "next start"` script.
5. **Low — `eslint.config.mjs` flat-config overlap (`src/apps.mjs:14`):** Spreads both `...tseslint.configs.recommended` and `...nextVitals` (`eslint-config-next/core-web-vitals@^16.0.0`), risking duplicate `@typescript-eslint` plugin registration when installed (offline untested).
6. **Low — `globals.css` incomplete shadcn tokens (`src/web.mjs:13,18`):** `components.json` specifies `cssVariables: true` (`new-york`), while `src/app/globals.css` only defines 5 CSS variables (`--background`, `--foreground`, `--primary`, `--primary-foreground`, `--radius`).
7. **Low — `backend` `cf:types` & auth/env split (`src/apps.mjs:25-28`, `src/auth.mjs:26-30`):** `tsconfig.json` excludes root `worker-configuration.d.ts` generated by `wrangler types`; `backend` `/api/auth/*` omits `OPTIONS`/CORS handling and `trustedOrigins`; `drizzle.config.ts` loads `.env` via `dotenv/config` while Workers/Next use `.dev.vars` or `.env.local`.
8. **Low — Redundant `.gitkeep` & `.gitignore` omissions (`src/apps.mjs:10-11`):** Emits `.gitkeep` in non-empty dirs (`tests/`, `src/utils/`, `src/types/`, `src/stores/`, `src/components/`); `.gitignore` omits `playwright-report/`, `test-results/`, `android/`, `ios/`, and `worker-configuration.d.ts`.

---

## 5. Existing AI Client Adapter Findings (`src/ai.mjs` & `src/presets.mjs`)

1. **Antigravity read-only enforcement bug (`src/ai.mjs:18`):** Read-only agents (`code-reviewer`, `security-auditor`, `performance-auditor`) still receive `commandExecutionPolicy: sandbox` and `- run_command` in `tools:`, permitting shell writes (`sed -i`, `tee`, `rm`, `git`) and leaving read-only purely advisory. Non-read-only roles also omit `send_message` / search tools.
2. **Codex read-only `sandbox_mode` ineffective in agent TOML (`src/ai.mjs:21`):** Emits `sandbox_mode = "read-only"` inside `.codex/agents/<name>.toml`, which official Codex docs explicitly note **does not override** parent session sandbox settings (use `features.shell_tool = false` + `developer_instructions` instead).
3. **Antigravity MCP location & legacy key (`src/ai.mjs:33`):** Emits workspace `.agents/mcp_config.json` with legacy `serverUrl` (modern Antigravity docs prefer `url`).
4. **Always-on rule duplication (`src/ai.mjs:5-9,24`):** Full rules + orchestration are emitted verbatim into `AGENTS.md`, `.agents/rules/engineering.md` (`always_on`), and `.cursor/rules/engineering.mdc` (`alwaysApply: true`), plus a 4th copy of orchestration in `docs/agentic-workflow.md`, consuming 2x–3x always-on context budget.
5. **Skill duplication for Claude (`src/ai.mjs:12-13`):** `.claude/skills/<name>/SKILL.md` duplicates `.agents/skills/<name>/SKILL.md` (expected because Claude Code does not scan `.agents/skills/`, though Cursor/Codex/Antigravity cleanly share `.agents/skills/`).
6. **Generic boilerplate & preset mismatches (`src/ai.mjs:11,17,24`, `src/presets.mjs:20-52,68`):** Subagents and `SKILL.md` files use generic 1–2 sentence templates without stack-specific paths/scripts; `backendRules` omits Hono; `frontend-web` receives `cloudflare-worker` even without a backend; `docs/agentic-workflow.md` describes all 4 clients regardless of `--clients`.
7. **Missing optional client features:** No hooks (`.agents/hooks.json`, `.claude/settings.json`, `.codex/hooks.json`, `.cursor/hooks.json`), no path-scoped `.claude/rules/*.md` or `.cursor/rules/*.mdc` globs, no baseline `.codex/config.toml` when `--figma` is omitted, and no `.claude/settings.json` permissions.

---

## 6. Filesystem Security & Dependency Audit

| Severity | Finding | Location |
| --- | --- | --- |
| **Medium** | `safePath()` splits on `'/'` instead of `/[\\/]/` during `lstatSync` symlink traversal, bypassing intermediate-dir checks on Windows backslash paths | `src/files.mjs:7,10`, `bin/cli.mjs:28` |
| **Medium** | TOCTOU windows and file operations without `O_NOFOLLOW` / `fstatSync`; `mkdirSync(root, { recursive: true })` does not verify non-existent intermediate parents aren't symlinks | `bin/cli.mjs:21-24`, `src/files.mjs:13,19,25-27` |
| **Medium** | Unpinned `'latest'` tags (10 packages) and RC prerelease dependencies in `frontend-mobile` template | `src/mobile.mjs:4`, `src/web.mjs:6` |
| **Low** | Dangling-symlink bypass: `fs.existsSync(root)` returns `false` on broken symlinks, skipping `fs.lstatSync(root)` check | `bin/cli.mjs:21-22` |
| **Low** | Root filesystem path (`'/'` or `'C:\\'`) causes false `'Path escape'` in `safePath()` (`root + path.sep` produces `'//'`) | `src/files.mjs:8` |
| **Low** | Windows reserved device names (`con`, `nul`, etc.) pass `/^[a-z][a-z0-9-]{0,62}$/`; `safePath()` lacks explicit `\0`, `:`, and `'.'` guards | `bin/cli.mjs:45`, `src/files.mjs:7-8` |
| **Low** | Unvalidated `.agentic/manifest.json` schema (`SyntaxError`/`TypeError`/`EISDIR` if malformed or colliding dir); manifest read before `create` emptiness check | `bin/cli.mjs:24,28,36`, `src/files.mjs:13,19` |
| **Low** | `spawnSync('npm', ..., { shell: false })` is injection-safe on POSIX but fails on Windows (`npm.cmd`) under Node 22+ | `bin/cli.mjs:12,31,49` |
| **Low** | `agentic check` runs target repo's `npm run check` (documented trust assumption; inspect target `package.json` first) | `bin/cli.mjs:31`, `README.md:30` |
| **Low** | Generated `createAuth` lacks secret minimum length (`>= 32`), `trustedOrigins`, and `rateLimit` defaults | `src/auth.mjs:26` |
| **Info** | User-managed file preservation (`init` exit `2`, `update` SHA-256 checks) works as intended | `bin/cli.mjs:42-47`, `src/files.mjs:14-29` |
| **Info** | Zero runtime dependencies, clean `package-lock.json` (`npm audit`: `0` vulnerabilities), `bin/cli.mjs` executable (`0755`), opt-in `--install`/`--git` | `package.json`, `package-lock.json`, `bin/cli.mjs:44,49` |

---

## 7. Configuration Separation & Recommended Next Steps

### Configuration Separation
- Prior to Phase 3, the repository had **no** root-level AI customization files (no `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/`, `.codex/`, `.cursor/`, or `docs/`).
- Root maintainer customizations created in Phase 3 live outside `package.json`'s `"files": ["bin", "src", "README.md", "GUIDE.bn.md", "test"]`, keeping distributed tarballs clean (`12` package files verified via `npm pack --dry-run`).
- Maintainer rules enforce that `bin/` and `src/` never read, import, or copy root `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `docs/`, and all tests run strictly inside `os.tmpdir()`.

### Recommended Next Implementation Steps (Prioritized)
1. **Security & manifest correctness first:** Harden `safePath()` (`/[\//]/`, `\0`, `:`, `.`, root `/`, `O_NOFOLLOW`), fix dangling symlink handling in `bin/cli.mjs`, validate `.agentic/manifest.json` shape, and exclude user-editable starter app files from `managed` tracking on `create`.
2. **Modularize CLI & fix parser/wizard bugs:** Split `bin/cli.mjs` and `src/presets.mjs` into single-responsibility modules `<= 250` lines (readable multi-line formatting), fix `--agents-only` override, client comma trimming, early-return flag checks, and injectable wizard streams.
3. **Fix template & adapter defects:** Preserve `NEXT_PUBLIC_API_BASE_URL` in `fullstack-web`, pin `mobile.mjs` `'latest'` ranges, align `vitest.config.ts` / `--hono` / `globals.css` / `backend` `tsconfig.json`, and update `src/ai.mjs` to use verified read-only constraints (`omit run_command` in Antigravity, `features.shell_tool = false` in Codex) and avoid always-on rule duplication.
4. **Expand automated tests & coverage:** Add unit and CLI tests covering `bin/cli.mjs` uncovered branches (`20.00%` -> high branch coverage), security vectors, `action: 'update'`, v0.1 manifest fallback, and interactive wizard flows.

---

## 8. v0.3.0 Remediation Status (`2026-12-02`)

The `v0.2.0` baseline sections above remain preserved for historical audit traceability. In **`v0.3.0`**:
- **Resolved:** All 7 monolithic `src/*.mjs` files and single-file `test/generator.test.mjs` were retired; `bin/cli.mjs` + all modules under `src/`, `test/`, and `smoke/` use multi-line formatting within `<= 250` physical lines.
- **Resolved:** CLI parser/UX bugs (silent `--agents-only` override, early-return missing flag validation, comma trimming, `architecture` default mode, conditional TTY wizard), manifest `managed` vs `scaffolded` split + `v0.1.0`/`v0.2.0` migration, and opt-in consent gates.
- **Resolved:** All template & adapter defects (`.env.example` overwrite, Expo SDK 57 pins with zero `'latest'`, Vitest JSX/`jsdom`/`@/`, Next 16 ESLint, Hono HTTP verbs + `next start` fallback, Antigravity `commandExecutionPolicy: off` without `run_command`, Codex `[features] shell_tool = false`, Claude `@AGENTS.md`/`paths:`/`allowed-tools`, Cursor `alwaysApply: false`/`readonly: true`/`.cursorignore`).
- **Resolved:** All security findings (`safePath` backslash/root/Windows device/parent symlink checks, `O_NOFOLLOW`/atomic rename, dangling symlink detection, Windows `.cmd`/`npm_execpath` resolution, and Better Auth secret validation).


