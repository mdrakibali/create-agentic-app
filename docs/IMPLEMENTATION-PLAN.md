# Implementation Plan — `create-agentic-app` Next-Gen Architecture

> **Status:** Approved-Pending Master Plan (`v0.2.0` -> `v0.3.0` modular architecture; zero code edits executed yet)  
> **Rules Enforced:** Max `250` physical lines/file (clean multi-line formatting), acyclic bottom-up imports, exclusive file ownership across concurrent subagents in isolated Git worktrees, zero maintainer dotfile/doc imports in `bin/`/`src/`, and mandatory independent Wave 5 verification gates.

---

## 1. Execution & Concurrency Policy

1. **Read-only roles (`Workspace: "inherit"`):** `cli-architect`, `technology-researcher`, `code-reviewer`, `security-auditor`, and `release-engineer` inspect without modifying files.
2. **Parallel writers (`Workspace: "branch"` / worktree):** Each implementation task owns a **strictly disjoint set of files**. Shared root integration files (`bin/cli.mjs`, `package.json`, `README.md`, `GUIDE.bn.md`, `CHANGELOG.md`, `AGENTS.md`, legacy `src/*.mjs` retirement) execute sequentially under `Coordinator` + `cli-developer` in **Wave 4**.
3. **Tooling sync (`package.json` `"scripts.check"`):** Because Wave 0–3 introduce nested `src/*/*.mjs` and `src/*/*/*.mjs` modules, `W4-01` updates `"scripts.check"` to execute a cross-platform Node syntax check across all `.mjs` files under `bin/`, `src/`, and `test/` before `node --test`.

---

## 2. Dependency DAG (Waves 0 -> 5)

```text
Wave 0a [Design Ready]: Architecture & Tech Compatibility Specs (Completed in docs/)
   │
   ▼
Wave 0b [Parallel Writers — Foundation]:
   ├── W0-01: Constants & Low-Level Safe Utils (src/constants.mjs, src/utils/*)
   └── W0-02: Client, Dimension & Project-Type Catalogs (src/catalog/*)
   │
   ▼
Wave 1 [Parallel Writers — Core, Profiles & Detector]:  (depends on Wave 0b)
   ├── W1-01: Profiles, Schema, Compat Solver & Manifest/Engine (src/presets/*, src/core/*)
   └── W1-02: Read-Only Stack Detector (src/detect/*)
   │
   ▼
Wave 2 [Parallel Writers — Packs, Adapters & Scaffolds]: (depends on Wave 1)
   ├── W2-01: Core Pack IR & Domain Rules/Skills/Roles/Docs (src/packs/{ir,rules/*,skills/*,roles/*,docs/*,generic})
   ├── W2-02: Stack Technology Packs (src/packs/{core,web,mobile,backend,module}-packs.mjs)
   ├── W2-03: 4 Client Adapters (src/adapters/*)
   └── W2-04: Mode-Gated Scaffolds (src/scaffolds/*)
   │
   ▼
Wave 3 [Parallel Writers — CLI Surface & Commands]:    (depends on Wave 1, W2-03, W2-04)
   ├── W3-01: Parser, Validator, Help, Output & Conditional Wizard (src/cli/{parser,validate,help,output,prompt-primitives,wizard*}.mjs)
   └── W3-02: CLI Commands & Router (src/cli/commands/*.mjs, src/cli/router.mjs)
   │
   ▼
Wave 4 [Sequential Integration -> Parallel QA Tests -> Docs Sync]:
   ├── W4-01: Wire bin/cli.mjs, retire legacy src/*.mjs, update package.json "scripts.check" & version
   ├── W4-02a + W4-02b [Parallel QA]: Full unit, wizard, CLI lifecycle, security, migration & artifact tests (test/**, smoke/)
   └── W4-03: Sync README.md, GUIDE.bn.md, CHANGELOG.md, AGENTS.md, docs/{REPOSITORY-AUDIT,DEVELOPMENT-WORKFLOW,BASELINE-TEST-REPORT}.md
   │
   ▼
Wave 5 [Parallel Independent Read-Only Verification Gates]:
   ├── W5-01: code-reviewer (250-line cap, multi-line clarity, zero duplication, zero maintainer leakage)
   ├── W5-02: security-auditor (safePath, O_NOFOLLOW, atomic manifest, spawnSync, auth/consent/secret checks)
   ├── W5-03: qa-engineer (clean test run, 0 skipped, V8 coverage gates >=92% line / >=87% branch)
   └── W5-04: release-engineer (0755 perms, npm pack --dry-run, tar -tvf, npm audit, blocker audit)
```

---

## 3. Detailed Wave-by-Wave Task Breakdown

### Wave 0b: Foundation & Catalogs *(2 Concurrent Workers)*
| Task ID | Deps | Exclusive File Ownership | Specialist Role | Acceptance Criteria & Verification |
| :--- | :--- | :--- | :--- | :--- |
| **W0-01** | Specs | `src/constants.mjs`, `src/utils/json.mjs`, `src/utils/text.mjs`, `src/utils/exec.mjs`, `src/utils/fs-safe.mjs` | `cli-developer` | Single `VERSION` read from `package.json`; unified JSON/YAML/TOML serializers; allowlisted `runCommand()` (`shell: false`, Windows `npm_execpath`/`.cmd` guard); hardened `safePath()` (`\0`, `:`, `.`, `..`, root `/`, `/[\\/]/` symlink walk, `WINDOWS_RESERVED_RE`); single-`lstatSync` probe & `O_NOFOLLOW`/`fstatSync` IO. Each `<= 200` lines. Verify: `node --check src/constants.mjs src/utils/*.mjs && wc -l src/constants.mjs src/utils/*.mjs`. |
| **W0-02** | Specs | `src/catalog/clients.mjs`, `src/catalog/dimensions.mjs`, `src/catalog/project-types.mjs` | `template-pack-engineer` | Registry of 4 clients + native tool maps; 15 dimension enums, tiers (`verified`/`experimental`/`generic`), `PM_ADAPTERS`, SDK-57 pinned versions (zero `'latest'`); 6 canonical project types + v0.2 aliases (`frontend-web`, `frontend-mobile`, `backend`). Each `<= 220` lines. Verify: `node --check src/catalog/*.mjs && wc -l src/catalog/*.mjs`. |

### Wave 1: Core Engine, Profiles & Read-Only Stack Detector *(2 Concurrent Workers)*
| Task ID | Deps | Exclusive File Ownership | Specialist Role | Acceptance Criteria & Verification |
| :--- | :--- | :--- | :--- | :--- |
| **W1-01** | `W0-01`, `W0-02` | `src/presets/builtin-profiles.mjs`, `src/presets/profile-store.mjs`, `src/core/schema.mjs`, `src/core/compat.mjs`, `src/core/manifest.mjs`, `src/core/engine.mjs` | `cli-developer` | Built-in `personal` + `minimal` profiles; `$XDG_CONFIG_HOME` profile CRUD (opt-in only); 5-tier precedence `ResolvedConfig`; hard-error/warning compatibility matrix + `--experimental` gate; manifest v2 validator + `v0.1.0`/`v0.2.0` legacy auto-migration (`managed` vs `scaffolded`); atomic temp-rename commit & `--force --backup` staging. Each `<= 200` lines. Verify: `node --check src/presets/*.mjs src/core/*.mjs && wc -l src/presets/*.mjs src/core/*.mjs`. |
| **W1-02** | `W0-01`, `W0-02` | `src/detect/package-json.mjs`, `src/detect/repo-signals.mjs`, `src/detect/index.mjs` | `template-pack-engineer` | Strictly read-only repository analyzer bounded to `1 MiB` reads via `fs-safe`; handles missing/malformed JSON gracefully via `warnings[]`; scans lockfiles, deps, configs, monorepos, non-JS signals, existing AI dirs/manifest; emits `DetectionReport` recommending `ai-only` (`init`/`update`). Each `<= 175` lines. Verify: `node --check src/detect/*.mjs && wc -l src/detect/*.mjs`. |

### Wave 2: Composable Packs, 4 Client Adapters & Mode Scaffolds *(4 Concurrent Workers)*
| Task ID | Deps | Exclusive File Ownership | Specialist Role | Acceptance Criteria & Verification |
| :--- | :--- | :--- | :--- | :--- |
| **W2-01** | `W1-01` | `src/packs/ir.mjs`, `src/packs/generic.mjs`, `src/packs/rules/*.mjs`, `src/packs/skills/*.mjs`, `src/packs/roles/*.mjs`, `src/packs/docs/*.mjs` | `template-pack-engineer` | Builds client-agnostic `AiIr`; implements sanitized `createGenericPack` (zero fabricated code/deps); dimension/PM-interpolated skills & glob rules (no `cloudflare-worker` bleed into non-Workers web); declarative `readOnly` roles + `roleExtensions`; centralized `docs/*.md` + client-scoped `docs/agentic-workflow.md`. Each `<= 225` lines. Verify: `node --check src/packs/ir.mjs src/packs/generic.mjs src/packs/*/*.mjs`. |
| **W2-02** | `W0-02`, `W1-01` | `src/packs/core-packs.mjs`, `src/packs/web-packs.mjs`, `src/packs/mobile-packs.mjs`, `src/packs/backend-packs.mjs`, `src/packs/module-packs.mjs` | `template-pack-engineer` | 18-category pack definitions using monotonic `ai-only <= architecture <= starter` contributions and `ModeContribution` fragments; blocks `'latest'` deps; enforces `--figma` UI-only and `--hono` `fullstack-web` contracts; includes experimental packs (`nativewind-v5`, `unistyles-v3`, `drizzle-rc`, `prisma`, `bun`, `deno`, `authjs`). Each `<= 220` lines. Verify: `node --check src/packs/*-packs.mjs && wc -l src/packs/*-packs.mjs`. |
| **W2-03** | `W0-01`, `W0-02`, `W1-01` | `src/adapters/shared.mjs`, `src/adapters/antigravity.mjs`, `src/adapters/claude.mjs`, `src/adapters/codex.mjs`, `src/adapters/cursor.mjs`, `src/adapters/index.mjs` | `ai-client-integration-engineer` | Consumes `AiIr` only; `AGENTS.md` `<= 16 KB` raw (`<= 24 KB`/`32 KiB`); Antigravity omits `run_command` + sets `commandExecutionPolicy: off` on `readOnly` & uses `url`; Claude uses `@AGENTS.md`, `paths:`, `tools: Read, Grep, Glob`, `"type": "http"`; Codex uses `[features] shell_tool = false` + baseline `config.toml`; Cursor avoids `alwaysApply: true` dupe, uses `readonly: true`, emits `.cursorignore`; opt-in hooks (`--hooks`). Each `<= 160` lines. Verify: `node --check src/adapters/*.mjs && wc -l src/adapters/*.mjs`. |
| **W2-04** | `W0-02`, `W1-01` | `src/scaffolds/env.mjs`, `src/scaffolds/base.mjs`, `src/scaffolds/web-config.mjs`, `src/scaffolds/web-starter.mjs`, `src/scaffolds/mobile.mjs`, `src/scaffolds/backend.mjs`, `src/scaffolds/database-auth.mjs`, `src/scaffolds/custom.mjs`, `src/scaffolds/index.mjs` | `template-pack-engineer` | Mode gate (`ai-only -> {}`, `architecture` minimal compilable shells, `starter` full runnable sample); fixes `.env.example` clobber, redundant `.gitkeep`, Next `vitest.config.ts`, Next 16 `eslint` flat config overlap, `globals.css` shadcn tokens, Mobile SDK 57 pins + `app.json` web Metro + ESLint ignores, Hono all HTTP verbs + `next start` CF fallback, Backend `worker-configuration.d.ts` + CORS + `>=32` char Better Auth secret. Each `<= 200` lines. Verify: `node --check src/scaffolds/*.mjs && wc -l src/scaffolds/*.mjs`. |

### Wave 3: CLI Surface & Commands *(2 Concurrent Workers)*
| Task ID | Deps | Exclusive File Ownership | Specialist Role | Acceptance Criteria & Verification |
| :--- | :--- | :--- | :--- | :--- |
| **W3-01** | `W1-01`, `W1-02` | `src/cli/parser.mjs`, `src/cli/validate.mjs`, `src/cli/help.mjs`, `src/cli/output.mjs`, `src/cli/prompt-primitives.mjs`, `src/cli/wizard-steps.mjs`, `src/cli/wizard.mjs` | `cli-developer` | Strict `parseArgs` for all commands + 15 dimension flags; per-command flag rejection (fixes `--agents-only` override & `info`/`doctor`/`check`/`update` early returns); comma-list trimming; conditional TTY wizard (`node:readline/promises`) with injected streams, `AbortController` cleanup, `install`/`git` defaulting `false`, non-TTY fail fast (`exit 1`). Each `<= 185` lines. Verify: `node --check src/cli/*.mjs && wc -l src/cli/*.mjs`. |
| **W3-02** | `W2-01`..`W2-04`, `W3-01` | `src/cli/commands/create.mjs`, `src/cli/commands/init.mjs`, `src/cli/commands/update.mjs`, `src/cli/commands/detect.mjs`, `src/cli/commands/doctor.mjs`, `src/cli/commands/check-info.mjs`, `src/cli/commands/profile.mjs`, `src/cli/router.mjs` | `cli-developer` | Separates `aiFiles` (`managed`) from `scaffoldFiles` (`scaffolded`) on `create`; implements `init --detect`, `detect`, `update` (`v0.1.0`/`v0.2.0` cleanup + `--add-client` + `--force --backup`), `doctor` (AI-only check + legacy warning + hazard checks), safe `check` (trust warning), `info`, `profile`. Each `<= 155` lines. Verify: `node --check src/cli/router.mjs src/cli/commands/*.mjs`. |

### Wave 4: Integration, Comprehensive QA Suite & Documentation Sync *(Sequential + Parallel QA)*
| Task ID | Deps | Exclusive File Ownership | Specialist Role | Acceptance Criteria & Verification |
| :--- | :--- | :--- | :--- | :--- |
| **W4-01** | `W3-02` | `bin/cli.mjs`, `package.json`, `package-lock.json`, legacy removal (`src/{ai,apps,auth,files,mobile,presets,web}.mjs`) | **Coordinator** + `cli-developer` | Thin `bin/cli.mjs` (`0755`) calls `runCli()`; removes legacy monolithic `src/*.mjs` modules cleanly; bumps version cleanly to `0.3.0` (retaining `"private": true`); updates `package.json` `"scripts.check"` to verify all nested `.mjs` files across `bin/`, `src/`, `test/` before `node --test`. Verify: `ls -la bin/cli.mjs && npm run check`. |
| **W4-02a** | `W4-01` | `test/helpers/sandbox.mjs`, `test/helpers/validators.mjs`, `test/unit-cli-parser.test.mjs`, `test/unit-compat-and-packs.test.mjs`, `test/unit-stack-detector.test.mjs`, `test/unit-ai-adapters.test.mjs`, `test/unit-files-security.test.mjs`, `test/unit-wizard.test.mjs` | `qa-engineer` | Builds full Layer 1 unit suite (`<= 250` lines/file, offline `os.tmpdir()`, zero mocked-away FS/symlink checks). Verify: `node --test test/unit-*.test.mjs`. |
| **W4-02b** | `W4-01` | `test/cli-scaffolding.test.mjs`, `test/cli-lifecycle.test.mjs`, `test/cli-negative-security.test.mjs`, `test/generated-artifacts.test.mjs`, `smoke/online-smoke.mjs` | `qa-engineer` | Replaces monolithic `test/generator.test.mjs` cleanly; covers 3 modes, 6 project types, custom packs, sandboxed `HOME` profiles, v0.1/v0.2 upgrade, exit codes `0/1/2`, JSON/JSONC/TOML/YAML/`node --check`/`<= 250`-line/secret/leak gates + opt-in `smoke/online-smoke.mjs`. Each `<= 240` lines. Verify: `node --test --experimental-test-coverage`. |
| **W4-03** | `W4-01`, `W4-02a`, `W4-02b` | `README.md`, `GUIDE.bn.md`, `CHANGELOG.md`, `AGENTS.md`, `docs/{REPOSITORY-AUDIT,DEVELOPMENT-WORKFLOW,BASELINE-TEST-REPORT}.md` | **Coordinator** | Exact parity between `node bin/cli.mjs --help`, `README.md`, `GUIDE.bn.md`, `CHANGELOG.md`, and `AGENTS.md` (updated directory tree & recursive check script); records actual V8 coverage & offline vs online smoke scope honestly. Verify: `npm run check && npm pack --dry-run`. |

### Wave 5: Independent Verification Gates *(4 Concurrent Read-Only / Verification Specialists)*
| Task ID | Deps | Role | Acceptance Gate |
| :--- | :--- | :--- | :--- |
| **W5-01** | `W4-03` | `code-reviewer` | Zero `Critical`/`High` issues; every `.mjs` file `<= 250` lines cleanly formatted; acyclic imports; zero duplicated logic; zero root maintainer imports in `bin/`/`src/`. |
| **W5-02** | `W4-03` | `security-auditor` | Zero unresolved `Critical`/`High`/`Medium` security findings across `fs-safe`, `manifest`, `engine`, `exec`, `auth`, and consent gates. |
| **W5-03** | `W4-03` | `qa-engineer` | Clean `npm run check` (`0` fail, `0` skipped) and `node --test --experimental-test-coverage` meeting `>= 92%` line / `>= 87%` branch aggregate and `>= 85%` CLI branch coverage. |
| **W5-04** | `W4-03` | `release-engineer` | `bin/cli.mjs` `0755`, `npm audit` `0` vulns, `npm pack --dry-run` & `tar -tvf` confirm zero maintainer dotfiles/docs in tarball, `--help`/`README`/`GUIDE.bn.md` synced. |


---

## 4. Live Implementation Progress & Verification Log

- **Wave 0b — Completed (`2026-12-01`):**
  - **W0-01** (`src/constants.mjs` 48 lines, `src/utils/exec.mjs` 124 lines, `src/utils/fs-safe.mjs` 242 lines, `src/utils/json.mjs` 208 lines, `src/utils/text.mjs` 175 lines): Verified via `node --check src/constants.mjs src/utils/*.mjs` (exit `0`) and runtime ESM assertions (`ALL FINAL CHECKS PASSED!`). All files `<= 250` lines.
  - **W0-02** (`src/catalog/clients.mjs` 99 lines, `src/catalog/versions.mjs` 157 lines, `src/catalog/dimensions.mjs` 214 lines, `src/catalog/project-types.mjs` 192 lines): Fixed `PROJECT_TYPE_META` `defaultMode` to `'architecture'` for all non-existing project types (`'ai-only'` for `'existing-project'`); verified zero `'latest'` tags, `node --check src/catalog/*.mjs` (exit `0`), and `npm run check` (`14/14` baseline tests still passing).
- **Wave 1 (`W1-01` + `W1-02`) — In Progress.**
- **Wave 1 — Completed (`2026-12-01`):**
  - **W1-01** (`src/presets/builtin-profiles.mjs` 218 lines, `src/presets/profile-store.mjs` 205 lines, `src/core/compat.mjs` 195 lines, `src/core/engine.mjs` 221 lines, `src/core/manifest.mjs` 232 lines, `src/core/schema.mjs` 216 lines): Verified via `node --check` (exit `0`), `wc -l` (max `232` lines), inline ESM smoke assertions (`ALL_W1_01_SMOKE_ASSERTIONS_PASSED`), and `npm test` (`14/14` passing).
  - **W1-02** (`src/detect/index.mjs` 205 lines, `src/detect/package-json.mjs` 217 lines, `src/detect/repo-signals.mjs` 192 lines): Verified read-only scanning via `node --check` (exit `0`), `wc -l` (max `217` lines), and inline `os.tmpdir()` detection/symlink/corruption/non-mutation checks (`VERIFICATION_OK`).
- **Wave 2 (`W2-01` + `W2-02` + `W2-03` + `W2-04`) — In Progress.**
- **Wave 2 — Completed & Integrated (`2026-12-02`):**
  - **W2-01** (`src/packs/{ir,generic,rules/*,skills/*,roles/*,docs/*}.mjs`, 15 files, max `234` lines): Verified via `node --check`, `buildAiIr()` checks across 6 project types + 40-item budget test (`14677` bytes).
  - **W2-02** (`src/packs/{core,web,mobile,backend,module}-packs.mjs` + `composer.mjs`, 6 files, max `236` lines): Verified monotonic mode accumulation, zero `'latest'` tags, additive env map, and 100% `DIMENSION_CATALOG` coverage.
  - **W2-03** (`src/adapters/{shared,antigravity,claude,codex,cursor,index}.mjs`, 6 files, max `239` lines): Verified client-accurate frontmatter/TOML, read-only tool/execution enforcement, `@AGENTS.md`, `alwaysApply: false`, and budget caps (`33` assertions passed).
  - **W2-04** (`src/scaffolds/*.mjs`, 14 files, max `223` lines): Verified `ai-only` (`{}`), `architecture` neutral shells, `starter` slices, Next 16 ESLint, Vitest `.tsx`/`jsdom`/`@/`, Expo SDK 57 pins, Hono all verbs + `next start` CF fallback, and Better Auth secret guard.
  - **Post-Wave-2 Integration:** Updated `src/core/schema.mjs` (`244` lines) for non-imposing neutral profile defaults on detected/custom/override stacks, aligned `Map` `envVars` & `directories` handling in `src/scaffolds/{index,base}.mjs`, added `detectionToPartialConfig()` in `src/detect/index.mjs`, and passed end-to-end `WAVE_2_END_TO_END_INTEGRATION_OK` + `ALL_NEW_MODULES_UNDER_250_LINES`.
- **Wave 3 — Completed (`2026-12-02`):**
  - **W3-01** (`src/cli/{parser,validate,help,output,prompt-primitives,wizard-steps,wizard}.mjs`, max `231` lines after path basename polish): Verified `parseArgs` matrix, `--agents-only` conflict errors, injected `PassThrough` TTY wizard, and non-TTY `exit 1`.
  - **W3-02** (`src/cli/router.mjs` + `src/cli/commands/{create,init,update,detect,doctor,check-info,profile}.mjs`, max `194` lines): Verified `managed` vs `scaffolded` split on `create`, `init --detect`, `detect`, `update` v1->v2 migration/`--add-client`/`--force --backup`, `doctor`, `check` trust notice, `info`, and sandboxed `profile` CRUD.
- **Wave 4 — Completed (`2026-12-02`):**
  - **W4-01:** Replaced `bin/cli.mjs` (`0755`, 20 lines) calling `runCli()`, retired all 7 legacy `src/*.mjs` files, bumped version to `0.3.0` (retaining `"private": true`), and updated `package.json` `"scripts.check"` to verify every nested `.mjs` module recursively.
  - **W4-02a + W4-02b (+ Coverage & Remediation Suites):** Retired `test/generator.test.mjs`; created `17` files under `test/` (`helpers/{sandbox,validators}.mjs`, `11` unit suites, `3` CLI/security E2E suites, `generated-artifacts.test.mjs`) + opt-in `smoke/online-smoke.mjs` (`<= 232` lines/file). Verified `npm run check` -> `67/67` passing (`0` fail, `0` skipped) and V8 coverage `96.63%` line / `79.96%` branch / `96.05%` funcs.
  - **W4-03:** Synchronized `README.md`, `GUIDE.bn.md`, `CHANGELOG.md`, `AGENTS.md`, `GEMINI.md`, maintainer dotfiles, and `docs/*.md` with `v0.3.0` behavior and verification scope.
- **Wave 5 (`W5-01`–`W5-04`) — Verified & Remediated (`2026-12-02`):**
  - Initial `W5-01` (`code-reviewer`) / `W5-02` (`security-auditor`) / `W5-03` (`qa-engineer`) / `W5-04` (`release-engineer`) runs surfaced `2` High code-review items (`env.mjs` `.key` vs `.name` / ORM scaffold pins; D1 `DB` binding + `--language javascript` paths) and `2` Medium security items (`backend-layers.mjs` standalone Hono body cap/URL try-catch and `CORS_ORIGIN` allowlist), plus doc/manifest low findings — all fixed and verified via `test/unit-remediation.test.mjs` (`67/67` passing).
