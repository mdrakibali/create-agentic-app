# System Architecture Specification — `create-agentic-app`

> **Status:** Design Specification (`v0.2.0` baseline -> `v0.3.0` modular architecture)  
> **Ground Rules:** Zero runtime dependencies (`node:*` built-ins only on Node `>=22`), ESM throughout, strict `<= 250` physical lines per module without single-line packing, strict separation between maintainer dev setup and `src/` templates, and offline-first execution.

---

## 1. Architectural Shift from `v0.2.0` to Next-Gen Modular Architecture

| `v0.2.0` Baseline Limitation (`docs/REPOSITORY-AUDIT.md`) | Next-Gen Architectural Solution |
| --- | --- |
| 7 horizontally packed files (lines up to `1,203` chars, duplicated `json()` helpers, monolithic `src/presets.mjs` `13.1 KB`) | **Bottom-up 6-layer acyclic ESM graph** where every `.mjs` file has one focused responsibility and stays `<= 250` physical lines. |
| Only 4 hardcoded presets (`appFiles` vs `aiFiles`) always emitting full starter UI/routes | **18-category composable pack engine** emitting through **3 explicit modes** (`ai-only` <= `architecture` <= `starter`) and **6 project types**. |
| Direct template string concatenation causing `.env.example` overwrites, redundant `.gitkeep`, wrong-stack skill bleed (`cloudflare-worker` in generic web) | **Two-stage IR + structured field mergers** (`packageJson`, additive `envVars`, `tsconfig`, `eslintRules`, `vitest`, `gitignore`, `qualityGates`, `AiIr`). |
| Antigravity read-only agents granted `run_command`; Codex read-only agents used ignored `sandbox_mode`; `always_on` rules copied 3x across clients | **Client-agnostic `AiIr` -> 4 isolated adapters** (`antigravity`, `claude`, `codex`, `cursor`) enforcing verified client schemas and context budgets. |
| `create` stored starter app files (`src/index.ts`, `src/app/page.tsx`) in `.agentic/manifest.json` `managed`, breaking `doctor` on normal edits | **Strict `managed` vs `scaffolded` split** in manifest v2 (plus automatic legacy cleanup on `v0.1.0`/`v0.2.0` `update`). |
| `safePath` skipped backslash symlink walks and `/` roots; `bin/cli.mjs` hit dangling-symlink `EEXIST` and failed `npm.cmd` on Windows `win32` | **Hardened I/O & execution layer** (`lstatSync` probe + intermediate symlink walk, `O_NOFOLLOW` + `fstatSync`, atomic temp-rename manifest, Windows `.cmd`/`npm_execpath` runner). |

---

## 2. Layered Dependency DAG (Bottom-Up, Strictly Acyclic)

Imports are permitted **strictly downward** (`Layer N` may only import `Layer < N`). Circular dependencies are forbidden and enforced by code review & unit checks.

```text
Layer 5: Executable Entrypoint       [bin/cli.mjs]
   │
Layer 4: CLI Surface & Commands      [src/cli/{parser,validate,help,prompt-primitives,wizard*,output,router,commands/*}]
   │
   ├──────────────────────────┬──────────────────────────┐
   ▼                          ▼                          ▼
Layer 3: Generation Engines  [src/packs/**]    [src/adapters/*]    [src/scaffolds/*]
   │                          │                          │
   └──────────────────────────┴──────────────────────────┘
                              │
Layer 2: State, Solver,      [src/core/{schema,compat,manifest,engine}]
         Profiles & Detect   [src/presets/*]   [src/detect/*]
   │
Layer 1: Static Catalogs     [src/catalog/{clients,dimensions,project-types}]
   │
Layer 0: Zero-Policy Utils   [src/constants.mjs]  [src/utils/{json,text,exec,fs-safe}]
```

---

## 3. Canonical Target Module Tree (`<= 250` Physical Lines Each)

```text
bin/
  cli.mjs                          # [L5] 0755 executable: imports runCli(), handles fatal exit (~35 lines)

src/
  constants.mjs                    # [L0] Reads version once from package.json, EXIT codes, WINDOWS_RESERVED_RE (~85 lines)

  utils/
    json.mjs                       # [L0] formatJson(), parseJsonSafe(), canonical YAML frontmatter & TOML serializers (~95 lines)
    text.mjs                       # [L0] parseCommaList() (trim/dedupe/reject empty), slugify(), sanitizeCustomLabel() (~80 lines)
    exec.mjs                       # [L0] runCommand() allowlisted spawnSync (shell:false, win32 npm_execpath / .cmd fallback) (~95 lines)
    fs-safe.mjs                    # [L0] safePath() (\0, :, ., .., root /, win32 \), lstatSync parent walk, O_NOFOLLOW IO (~180 lines)

  catalog/
    clients.mjs                    # [L1] Canonical registry (antigravity, claude, codex, cursor), paths & native capabilities (~95 lines)
    dimensions.mjs                 # [L1] 15 dimensions, support tiers, compat/conflict matrix, PM adapters, pinned versions (~210 lines)
    project-types.mjs              # [L1] 6 canonical project types, legacy v0.2 aliases, default layer dirs, doc flags (~125 lines)

  presets/
    builtin-profiles.mjs           # [L2] Declarative `personal` (author stack) & `minimal` profiles + v0.2 preset mapping (~175 lines)
    profile-store.mjs              # [L2] Profile CRUD in $XDG_CONFIG_HOME/create-agentic-app/profiles/*.json (explicit opt-in) (~150 lines)

  core/
    schema.mjs                     # [L2] ResolvedConfig normalizer & 5-level precedence merger + custom-tech parsing (~190 lines)
    compat.mjs                     # [L2] Constraint solver (hard errors, conditional warnings, `--experimental` gate, budgets) (~175 lines)
    manifest.mjs                   # [L2] .agentic/manifest.json v2 schema/validator + v0.1.0/v0.2.0 auto-upgrade mapper (~185 lines)
    engine.mjs                     # [L2] Preflight EISDIR/ENOTDIR checks, --dry-run diff plan, atomic applyFiles() & backups (~190 lines)

  detect/
    package-json.mjs               # [L2] Read-only package.json deps/scripts + lockfile detector (bounded 1 MiB) (~165 lines)
    repo-signals.mjs               # [L2] Read-only config files, monorepo markers, existing AI clients/manifest scan (~160 lines)
    index.mjs                      # [L2] DetectionReport builder (strictly non-mutating, confidence scoring, ai-only plan) (~110 lines)

  packs/
    ir.mjs                         # [L3] Builds Client-Agnostic AiIr + merges ModeContributions (env, pkg, tsconfig, eslint, vitest, docs) (~220 lines)
    core-packs.mjs                 # [L3] Packs: project-type, language, package-manager, runtime, architecture (~160 lines)
    web-packs.mjs                  # [L3] Packs: nextjs, react-vite, tailwind-v4, shadcn-ui, zustand, tanstack-query (~185 lines)
    mobile-packs.mjs               # [L3] Packs: expo, nativewind-v5, mobile-storage, eas (SDK 57 pinned) (~145 lines)
    backend-packs.mjs              # [L3] Packs: workers, hono, express, postgres/sqlite, neon/d1/supabase, drizzle/prisma, better-auth (~210 lines)
    module-packs.mjs               # [L3] Packs: vitest/playwright/jest-expo, ci, figma, hono-routes, hooks, workflows (~175 lines)
    generic.mjs                    # [L3] Sanitized createGenericPack() factory (no fabricated deps/code; custom-stack docs) (~115 lines)
    rules/
      common.mjs                   # [L3] Universal rules (250-line rule gated by architecture pack, secrets, consent) (~95 lines)
      web.mjs                      # [L3] Web/UI glob rules parameterized by framework/styling/UI (~95 lines)
      mobile.mjs                   # [L3] Expo/RN/NativeWind/storage glob rules (~85 lines)
      backend.mjs                  # [L3] Workers/API/DB/ORM/Auth glob rules (~120 lines)
      orchestration.mjs            # [L3] Parallel execution, exclusive ownership, verification gates (~90 lines)
    skills/
      catalog-core.mjs             # [L3] Core engineering skills (planning, parallel-dev, review, security, perf, testing, release) (~150 lines)
      catalog-stack.mjs            # [L3] Stack skills interpolated with resolved PM & stack paths (~185 lines)
      composer.mjs                 # [L3] Capability-gated skill selector (zero stack bleed) (~110 lines)
    roles/
      definitions.mjs              # [L3] Declarative RoleDescriptors (id, readOnly, neutral capabilities, recommendedSkills) (~140 lines)
      composer.mjs                 # [L3] Role selector & pack roleExtensions merger (~85 lines)
    docs/
      core-docs.mjs                # [L3] requirements, implementation-plan, architecture, api-contract, handover, custom-stack (~170 lines)
      stack-docs.mjs               # [L3] web-setup, mobile-setup, auth-setup, database, design-map, mcp-setup, client-scoped workflow (~175 lines)

  adapters/
    shared.mjs                     # [L3] Emits root AGENTS.md (<=16KB raw), shared .agents/skills/, checks client budgets (~135 lines)
    antigravity.mjs                # [L3] .agents/rules/ (trigger, comma globs), .agents/agents/ (omit run_command if readOnly), mcp_config.json (url), hooks (~145 lines)
    claude.mjs                     # [L3] CLAUDE.md (@AGENTS.md), .claude/rules/ (paths), .claude/skills/, .claude/agents/ (Read/Grep/Glob if readOnly), .mcp.json (type: http), settings.json (~145 lines)
    codex.mjs                      # [L3] .codex/config.toml (always emitted), .codex/agents/*.toml ([features] shell_tool = false if readOnly), hooks/rules (~125 lines)
    cursor.mjs                     # [L3] .cursorignore, .cursor/rules/*.mdc (alwaysApply:false), .cursor/agents/*.md (readonly:true), .cursor/mcp.json, hooks/worktrees (~130 lines)
    index.mjs                      # [L3] Renders AiIr -> selected client adapters + docs -> managed FileMap (~90 lines)

  scaffolds/
    env.mjs                        # [L3] Additive envVars builder -> .env.example & .dev.vars.example (~80 lines)
    base.mjs                       # [L3] Non-redundant .gitkeep, eslint.config.mjs (no @typescript-eslint overlap), prettier, tsconfig, gitignore, CI (~195 lines)
    web-config.mjs                 # [L3] Next/Vite/OpenNext/Tailwind v4/shadcn tokens/Vitest (tsx+jsdom+@/)/Playwright + architecture shells (~190 lines)
    web-starter.mjs                # [L3] Starter UI components, sample page, ui-store, /api/auth (Workers+Node fallback), /api/hono (all verbs), E2E (~175 lines)
    mobile.mjs                     # [L3] Expo SDK 57 (pinned deps), NativeWind v5 + lightningcss 1.30.1, app.json web.bundler=metro, tests (~185 lines)
    backend.mjs                    # [L3] Standalone Workers/Node + Hono/Express layers, worker-configuration.d.ts, CORS, architecture vs starter (~175 lines)
    database-auth.mjs              # [L3] Drizzle/Prisma/DB provider setup + Better Auth (>=32 char secret guard, trustedOrigins, cf-connecting-ip) (~170 lines)
    custom.mjs                     # [L3] Custom-project architecture folders/docs/checklists (zero fabricated runtime code) (~120 lines)
    index.mjs                      # [L3] Mode gate (`ai-only` -> {}, `architecture` -> configs+shells, `starter` -> +starter) (~115 lines)

  cli/
    parser.mjs                     # [L4] Strict parseArgs + option normalization + positional subcommand resolution (~165 lines)
    validate.mjs                   # [L4] Per-command flag matrix, validateTargetRoot, reserved names, client/mode/--figma/--hono guards (~170 lines)
    help.mjs                       # [L4] CLI --help & usage synchronized with parser & constants (~100 lines)
    prompt-primitives.mjs          # [L4] Injectable TTY streams, readline/promises select/multi/text/confirm, AbortController cleanup (~150 lines)
    wizard-steps.mjs               # [L4] Declarative conditional wizard step definitions (~165 lines)
    wizard.mjs                     # [L4] Conditional wizard state machine (defaults install/git to false) (~180 lines)
    output.mjs                     # [L4] Text/JSON reporters, dry-run diff printer, exit-2 conflict instructions (~115 lines)
    commands/
      create.mjs                   # [L4] `create`: preflight all, aiFiles -> managed, scaffoldFiles -> scaffolded, opt-in install/git (~135 lines)
      init.mjs                     # [L4] `init`: locked ai-only, optional `--detect`, exit 2 conflict preservation (~120 lines)
      update.mjs                   # [L4] `update`: manifest v1/v2 upgrade, `--add-client`, opt-in `--force --backup`, exit 2 on conflicts (~130 lines)
      detect.mjs                   # [L4] `detect`: strictly read-only stack analysis + `--json` (~80 lines)
      doctor.mjs                   # [L4] `doctor`: checks `managed` AI files only, legacy manifest notice, client hazard diagnostics (~150 lines)
      check-info.mjs               # [L4] `check` (O_NOFOLLOW package.json, trust notice, safe exec) + `info` (~90 lines)
      profile.mjs                  # [L4] `profile list|show|save|delete|validate` (~130 lines)
    router.mjs                     # [L4] runCli(argv, io) dispatcher & uniform error-to-exitCode boundary (~100 lines)
```

> **Tooling Impact (`package.json` `"scripts.check"`):** Because `src/` and `test/` introduce subdirectories (`src/*/*.mjs`, `src/*/*/*.mjs`), `W4-01` updates `package.json` `"scripts.check"` from flat `node --check bin/cli.mjs` to a portable Node script executing syntax checks across all `.mjs` files under `bin/`, `src/`, and `test/` before `node --test`. `package.json` `"files"` already recursively includes `bin` and `src`.

---

## 4. Core Generation Pipeline (`ResolvedConfig` -> `AiIr` -> `FileMap`)

```text
CLI Flags / Wizard / --config / --profile / detectRepo()
                         │
                         ▼
         [core/schema.mjs + core/compat.mjs]
         ResolvedConfig + Compatibility Validation
                         │
        ┌────────────────┴────────────────┐
        ▼                                 ▼
[packs/ir.mjs -> AiIr]          [scaffolds/index.mjs]
(Client-agnostic rules,         (Mode-gated: ai-only -> {},
 skills, roles, gates, docs)     architecture -> configs+shells,
        │                        starter -> +sample routes/UI)
        ▼                                 │
[adapters/{antigravity,                   │
 claude,codex,cursor,shared}]             │
        │                                 │
        ▼                                 ▼
   aiFiles (managed)             scaffoldFiles (scaffolded)
        └────────────────┬────────────────┘
                         ▼
           [core/engine.mjs: applyFiles()]
    Preflight BOTH -> Write backups/files -> Atomic Manifest v2
```

### Key Architectural Invariants
1. **Preflight All, Manage Only AI/Docs:** On `create`, `engine.mjs` preflights **both** `scaffoldFiles` and `aiFiles` for traversal, symlinks, duplicate keys, and colliding directories (`EISDIR`/`ENOTDIR`) before writing a single byte. However, `.agentic/manifest.json` records SHA-256 hashes **only** for `aiFiles` inside `managed`, placing `Object.keys(scaffoldFiles)` inside informational `scaffolded`. Editing `src/app/page.tsx` or deleting `src/index.ts` never triggers false `doctor` failures.
2. **Mode Accumulation Without Duplication:** Each pack implements `modeContributions: { 'ai-only'?, architecture?, starter? }`. Mode `architecture` composes `'ai-only' + 'architecture'`; mode `starter` composes `'ai-only' + 'architecture' + 'starter'`. Structured field mergers (`envVars`, `packageJson`, `tsconfig`, `eslintRules`, `vitest`, `gitignore`, `docs`, `qualityGates`) combine fragments declaratively so one pack never overwrites another pack's keys (e.g., `NEXT_PUBLIC_API_BASE_URL` is preserved alongside `DATABASE_URL` and `BETTER_AUTH_*`).
3. **Zero Always-On Client Bloat:** `AGENTS.md` is generated once (`<= 16 KB` raw, strictly checked against Antigravity `24 KB` and Codex `32 KiB` limits).
   - `CLAUDE.md` starts with `@AGENTS.md`.
   - Antigravity `.agents/rules/*.md` emits only `trigger: glob` (comma-separated string `globs:`) and `trigger: model_decision` rules — **never** an `always_on` copy of `AGENTS.md`.
   - Cursor `.cursor/rules/*.mdc` sets `alwaysApply: false` — **never** an `alwaysApply: true` duplicate of `AGENTS.md`.
   - `.agents/skills/<name>/SKILL.md` is written once and shared by Antigravity, Codex, and Cursor; `.claude/skills/<name>/SKILL.md` is written only when `claude` is enabled.
4. **Native Read-Only Subagent Enforcement:** Driven directly from `role.readOnly === true` across all adapters:
   - Antigravity: omits `edit_file`, `write_file`, **and** `run_command`, setting `commandExecutionPolicy: off`.
   - Claude Code: sets `tools: Read, Grep, Glob` and `disallowedTools: Edit, Write, Bash`.
   - Codex: sets `[features]\nshell_tool = false` (removing ineffective `sandbox_mode = "read-only"`).
   - Cursor: sets `readonly: true` in `.cursor/agents/*.md`.

---

## 5. Security, TOCTOU, Cross-Platform & Separation Architecture

1. **Pre-Write Target & `safePath(root, rel)` Validation (`src/utils/fs-safe.mjs`):**
   - Reject `\0`, `:`, `'..'`, `'.'`, empty segments, leading `/` or `\\`, trailing `.` or `' '` on segments, POSIX backslashes (`\`), and Windows reserved device names (`con`, `prn`, `aux`, `nul`, `com1`–`9`, `lpt1`–`9`, with or without extension).
   - Use `path.relative(path.resolve(root), target)` so filesystem roots (`/` on POSIX, `C:\` on Win32) work cleanly without false `'Path escape'` errors (`root + path.sep` bug fixed).
   - Walk **every** segment on `/[\\/]/` with `fs.lstatSync()`, failing closed on any symlink, non-directory intermediate file (`ENOTDIR`), or colliding directory/non-regular target (`EISDIR`/FIFO).
   - Target root check uses single `fs.lstatSync()` (never `fs.existsSync()`), catching dangling symlinks cleanly, and walks intermediate existing ancestors up to nearest real root / temp root before `mkdirSync` on `create`.
2. **No-Follow File I/O & Atomic Manifest Commit (`src/core/engine.mjs`, `src/core/manifest.mjs`):**
   - Reads and writes use `fs.constants.O_NOFOLLOW` + `fstatSync(fd).isFile()` verification inside `try/finally` (`lstatSync` pre-guard on `win32` where `O_NOFOLLOW === 0`). Existing files opened for update check `fstatSync` **before** `ftruncateSync(fd, 0)` so directories or FIFOs are never truncated or corrupted.
   - Manifest `.agentic/manifest.json` is written **last**, atomically via `O_CREAT | O_EXCL | O_NOFOLLOW` temp file under `.agentic/tmp/` followed by `fs.renameSync`.
3. **Windows Cross-Platform `spawnSync` (`src/utils/exec.mjs`):**
   - Strictly allowlisted binaries (`npm`, `pnpm`, `yarn`, `bun`, `git`) with static argument arrays (`shell: false` on POSIX and for `git`/`bun` everywhere).
   - On `win32` for `npm`/`pnpm`/`yarn`, prefers `process.execPath` running validated `npm_execpath` (`shell: false`), or strictly regex-validated (`/^[a-z0-9:_-]+$/i`) `.cmd` invocation via `ComSpec` with zero user-string interpolation.
4. **Configuration Separation Boundary:**
   - No file in `bin/` or `src/` ever reads, imports, copies, or references repository-root `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `.mcp.example.json`, or `docs/*.md`. Verified automatically in `test/generated-artifacts.test.mjs`.

