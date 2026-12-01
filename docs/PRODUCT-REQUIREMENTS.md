# Product Requirements Document (PRD) — `create-agentic-app` Next-Gen Architecture

> **Status:** Architecture Specification for Maintainer Approval (`v0.2.0` baseline -> `v0.3.0` modular next-gen -> `v1.0.0` public release)  
> **Grounding:** Derived from current codebase audit (`docs/REPOSITORY-AUDIT.md`), verified AI client compatibility (`docs/AI-CLIENT-COMPATIBILITY.md`), baseline metrics (`docs/BASELINE-TEST-REPORT.md`), and live multi-specialist technology research (`2026-12-01`). No implementation code has been changed yet.

---

## 1. Vision & Core Product Principles

`create-agentic-app` is a **local-first, zero-runtime-dependency Node.js (`>=22`) ESM CLI** that scaffolds stack-configurable software architecture and verified AI engineering customizations across **Google Antigravity**, **Anthropic Claude Code**, **OpenAI Codex**, and **Cursor**.

### Mandatory Product Principles
1. **Do not force one personal stack on other developers:** Personal preferences exist strictly as an opt-in/default declarative profile (`personal`), never hardcoded into the CLI core, pack engine, or client adapters.
2. **Generate clean architecture + AI customizations first:** New projects default to `architecture` mode (clean layer boundaries, validated tooling configs, contracts, docs, and AI rules/skills/roles) rather than forcing opinionated demo UI or sample business routes.
3. **Zero implicit side effects (`npm install`, `git init`, pushes, deploys):** Never install application dependencies, initialize Git, run migrations, push to remotes, or publish packages unless the developer passes explicit CLI consent flags (`--install`, `--git`) or confirms explicit `[y/N]` interactive prompts defaulting to `No`.
4. **Support user-selected and custom technologies honestly:** Explicitly distinguish **Verified**, **Experimental**, and **Generic** support tiers. Validate incompatible combinations before writing a single file to disk.
5. **Non-destructive support for existing projects:** Existing codebases can run `detect` (read-only) and `init` / `update` (`ai-only` mode) without touching existing `src/`, `package.json`, build configs, or CI pipelines, while preserving user-modified files via SHA-256 manifest checks (`exit 2`).
6. **Local-first & privacy-preserving:** Zero telemetry, zero runtime network calls during generation, zero embedded API keys/secrets in templates or MCP configs, and strict separation between maintainer `.agents/`/`.claude/`/`.codex/`/`.cursor/` files and end-user generated output.
7. **Maintainer Baseline vs. Target Distinction:** `v0.2.0` ships 4 hardcoded templates (`frontend-web`, `frontend-mobile`, `backend`, `fullstack-web`) inside 7 files (`bin/cli.mjs` + `src/*.mjs`). Everything in this PRD defines the next-major modular architecture (`v0.3.0+`) while preserving clean compatibility with `v0.2.0` projects.

---

## 2. Target Personas & Use Cases

| Persona | Primary Workflow | Mode & Profile Defaults |
| --- | --- | --- |
| **Personal Maintainer (Author)** | Quickly scaffolds Next.js/Tailwind v4/shadcn/Zustand web apps, Expo/NativeWind v5/MMKV mobile apps, Cloudflare Workers/Hono/PG/Drizzle/Neon/Better Auth APIs, or Next.js+Hono full-stack apps with the 250-line rule and all 4 AI clients configured for concurrent subagents. | `--profile personal`, `--mode architecture` (or `--starter`), all 4 clients |
| **External Developer (New Project)** | Chooses their own stack (e.g., React + Vite + pnpm + Prisma + Supabase + Vercel, or Express + PostgreSQL + Docker, or Python/Go custom stack) without inheriting author-only choices like the 250-line rule or Cloudflare Workers unless selected. | Neutral composer or `--profile minimal`, conditional wizard or direct CLI flags |
| **Existing Repository Adopter** | Runs `create-agentic-app detect .` then `init . --detect` (or `update`) to layer tailored AI rules, skills, subagents, orchestration docs, and quality gates atop an existing web, mobile, backend, full-stack, or monorepo codebase without breaking working code. | Locked to `ai-only` mode; read-only detection + conflict preservation (`exit 2`) |

---

## 3. Generation Modes (`--mode <mode>`)

| Mode | Availability | What It Emits | What It Never Touches |
| --- | --- | --- | --- |
| **`ai-only`** | `init` (locked), `update`, `existing-project` default, `create --mode ai-only` | `AGENTS.md`, client-specific rules/skills/roles/configs (`antigravity`, `claude`, `codex`, `cursor`), `docs/*.md`, optional opt-in hooks/MCP, `.agentic/manifest.json` | Existing source files (`src/**`), `package.json`, `tsconfig.json`, `.env*`, existing CI workflows |
| **`architecture`** *(Default for `create`)* | `create` (default for new projects except `existing-project`) | Everything in `ai-only` **plus** layered folder topology, non-redundant `.gitkeep` (only in genuinely empty dirs), `package.json`, `tsconfig.json`, `eslint.config.mjs`, `.prettierrc.json`, `.gitignore`, additive `.env.example`/`.dev.vars.example`, CI (`.github/workflows/ci.yml`), stack configs (`next.config.ts`, `wrangler.jsonc`, `drizzle.config.ts`, `vitest.config.ts`, `app.json`, `components.json`), centralized design tokens, and minimal compilable entrypoint/contract shells required for `npm run check` (`lint`, `typecheck`, `test`, `build`) to pass | Demo landing pages, sample button components, sample stores, sample auth user tables, or sample API handlers (except the minimal shell needed so framework builds/typechecks don't fail on empty `app/` directories) |
| **`starter`** *(Opt-in via `--mode starter` or `--starter`)* | `create --mode starter` / `--starter` | Everything in `architecture` **plus** runnable minimal starter slices (sample `page.tsx`/`Button`, `ui-store.ts`, `/health` / `/api/health`, `/api/auth/[...all]`, `/api/hono/[[...route]]` supporting all HTTP verbs, Drizzle starter schema, MMKV/SecureStore wrappers, starter unit + Playwright tests) | Never runs `npm install` or `git init` without explicit user consent flags/prompts |

---

## 4. Six Canonical Project Types (`--project-type <type>`)

| Canonical `projectType` | Legacy / Short Aliases | Scope & Conditional Behavior |
| --- | --- | --- |
| **`web-frontend`** | `frontend-web`, `web` | Browser UI web apps (Next.js App Router, React + Vite). Database/ORM/Auth dims default to `none`; `--hono` rejected (`exit 1`); `--figma` allowed. |
| **`mobile-frontend`** | `frontend-mobile`, `mobile` | Native/cross-platform mobile apps (Expo Router, React Native). Web DOM UI (`shadcn-ui`, `radix`, CSS Modules) and `backend` DB dims blocked; `--hono` rejected; `--figma` allowed. |
| **`dedicated-backend`** | `backend`, `api` | Standalone APIs & Workers (Cloudflare Workers + Hono, Node + Hono/Express/Fastify). UI dims locked to `none`; **`--figma` rejected (`exit 1`)** instead of silently persisting unused config as in `v0.2.0`. |
| **`fullstack-web`** | `fullstack` | Integrated full-stack web apps (Next.js + optional `--hono` adapter + DB/ORM/Auth). Enables both UI and backend/data dimensions with additive `.env.example` composition. |
| **`existing-project`** | `existing` | Existing repositories. Auto-invokes read-only stack detector (`src/detect/`) to infer active stack; defaults mode to `ai-only` and adapts AI docs to actual repo folders/scripts. |
| **`custom-project`** | `custom` | User-composed stacks including non-preset or non-JS ecosystems (e.g., Python/FastAPI, Go, Rust, SvelteKit, custom backends). Enables freeform `--custom-tech` tokens alongside any compatible dimension overrides. |

---

## 5. Dynamic 15-Dimension Selection & Support Tiers

Users may select stack components interactively (conditional wizard) or non-interactively via CLI flags / JSON config across **15 dimensions**:

1. **Programming Language:** TypeScript (`verified`), JavaScript (`verified`), Python / Go / Rust / Custom (`generic`)
2. **Runtime:** Node.js 22+ (`verified`), Cloudflare Workers `workerd` (`verified` w/ documented caveats), React Native / Hermes SDK 57 (`verified`), Browser/Static (`verified`), Bun / Deno (`experimental`), Custom (`generic`)
3. **Framework:** Next.js App Router (`verified`), React + Vite (`verified`), Expo Router (`verified`), Hono (`verified`), Next.js + Hono (`verified`), Express (`verified` Node / `experimental` CF Workers), Fastify / Custom (`verified` Node / `generic` Workers / `generic`)
4. **Architecture:** App Router Layered (`verified`), Clean Layered / 250-line Modular (`verified`), Feature-Sliced / Modular Monolith / Hexagonal (`generic` structural packs), Minimal / Custom (`verified` / `generic`)
5. **Styling:** Tailwind CSS v4 (`verified`), NativeWind v5 RC (`experimental` — pins `lightningcss@1.30.1`), CSS Modules / Vanilla CSS (`verified` Web), None / Custom
6. **UI Library:** shadcn/ui (`verified` Web), Radix UI (`verified` Web), React Native Paper (`verified` Mobile), React Native Primitives (`verified`), React Native Unistyles v3 (`experimental` — conflicts with NativeWind), None / Custom
7. **State Management:** Zustand v5 (`verified`), Redux Toolkit v2 (`verified`), Jotai v2 (`verified`), React Context / None / Custom
8. **Server State Management:** TanStack Query v5 (`verified`), SWR v2.3+ (`verified`), RTK Query (`verified`, requires Redux Toolkit), Fetch Native / None / Custom
9. **Database:** PostgreSQL (`verified`), SQLite (`verified`), MySQL (`verified` Node / `experimental` Workers), None / Custom
10. **Database Provider:** Neon (`verified` — notes `neon-http` lacks interactive `db.transaction()`), Cloudflare D1 (`verified` — notes no SQL rollback transactions), Supabase (`verified` Postgres / `experimental` Workers), Local PostgreSQL / Docker (`verified` Node; incompatible w/ raw Workers TCP), Turso `@libsql/client` (`verified`), None / Custom
11. **ORM:** Drizzle `0.45.x` (`verified` stable; `1.0.0-rc` `experimental`), Prisma v6/v7 (`verified` Node / `experimental` Workers via Driver Adapters / Accelerate), Kysely (`verified` Node / `experimental` Workers), Raw SQL / None / Custom
12. **Authentication:** Better Auth (`verified` >= 1.4.0, includes CF `nodejs_compat` + `>=32`-char secret + `trustedOrigins`), Clerk (`verified`), Supabase Auth (`verified`), Auth.js / NextAuth (`experimental` — maintenance-only notice + Edge split note), Custom JWT / None
13. **Testing:** Vitest (`verified` Web/Node; `experimental` Expo via `vitest-expo`), Vitest + Playwright (`verified` Web), Jest / `jest-expo` (`verified` Mobile), `node:test` (`verified` Node `>=22.18.0` erasable TS), Pytest (`generic`), None / Custom
14. **Deployment:** Cloudflare OpenNext (`verified` Next.js only), Cloudflare Workers Wrangler (`verified`), Vercel (`verified`), Expo EAS (`verified` Expo only), Node / Docker (`verified`), None / Custom
15. **Package Manager:** `npm` (`verified`), `pnpm` (`verified`; adds `node-linker=hoisted` advisory/config for Expo), `yarn` (`verified` Classic/`node-modules`; blocks PnP w/ Expo/OpenNext), `bun` (`verified` PM; conditional for Expo)

---

## 6. Supported AI Coding Clients & Multi-Agent Standards

1. **Dedicated Client Adapters (`antigravity`, `claude`, `codex`, `cursor`):**
   - `AGENTS.md` is generated once (`<= 16 KB` core, always safely under Antigravity `24 KB` / Codex `32 KiB` caps).
   - Fixes all verified `v0.2.0` adapter defects:
     - **Antigravity:** Read-only roles omit `run_command` alongside `edit_file`/`write_file` and set `commandExecutionPolicy: off`; MCP uses `url` instead of deprecated `serverUrl`; `.agents/rules/*.md` uses comma-separated `globs` without duplicating `always_on` rules; opt-in hooks use top-level hook objects.
     - **Claude Code:** `CLAUDE.md` starts with `@AGENTS.md`; `.claude/rules/*.md` uses YAML `paths:` arrays; read-only agents specify `tools: Read, Grep, Glob` + `disallowedTools: Edit, Write, Bash`; writers add `isolation: "worktree"`; `.mcp.json` uses `"type": "http"`.
     - **Codex:** Read-only `.codex/agents/*.toml` replaces ineffective `sandbox_mode = "read-only"` with `[features] shell_tool = false`; baseline `.codex/config.toml` emits even without `--figma` (no deprecated `[profiles]` or `"untrusted"`).
     - **Cursor:** Zero `alwaysApply: true` duplication of `AGENTS.md`; `.cursor/rules/*.mdc` uses `alwaysApply: false`; read-only `.cursor/agents/*.md` sets `readonly: true`; emits `.cursorignore` protecting `.env*`/`.dev.vars*`; avoids `.cursor/skills/` duplication by sharing `.agents/skills/`.
2. **Concurrent Multi-Agent Execution:** Generated instructions configure genuine parallel execution using native mechanisms (Antigravity `invoke_subagent`/isolated worktrees, Claude Code `Agent` + `isolation: "worktree"`, Codex `spawn_agent`, Cursor parallel subagents), strict file ownership, contract-first integration, and independent read-only review/security/QA gates.

---

## 7. Functional CLI & UX Requirements

| Requirement ID | Feature | Requirement Details |
| --- | --- | --- |
| **FR-01** | Interactive Wizard | Conditional `node:readline/promises` TTY wizard asking only relevant dimension questions for the chosen `projectType`, showing verified/experimental badges, and cleanly closing on Ctrl+C / non-TTY (`exit 1`). |
| **FR-02** | Non-Interactive Direct CLI | Full scriptability via flags (`--project-type`, `--mode`, 15 dimension flags, `--custom-tech`, `--clients`, `--profile`, `--config`, `--yes`, `--dry-run`, `--json`) for CI and automation. |
| **FR-03** | Custom Developer Profiles | Built-in `personal` (preserving user's exact web/mobile/backend/fullstack stack & 250-line convention) and `minimal` profiles, plus local profile CRUD (`agentic profile list|show|save|delete|validate`). |
| **FR-04** | Stack Detection (`detect`) | Strictly read-only repository scanner detecting PM, runtime, framework, DB, ORM, auth, testing, monorepos, and existing AI setup with confidence scores (`high`/`medium`/`low`) and safe `ai-only` recommendations. |
| **FR-05** | Compatibility Solver | Hard errors for impossible pairs (e.g. NativeWind on Vite, `better-sqlite3` on Workers, `--figma` on `dedicated-backend`) and clear warnings for subtleties (`neon-http` transactions, pnpm hoisted Expo linker, Better Auth stateless mode). |
| **FR-06** | Dry-Run & Diff Preview | `--dry-run` (plus optional `--json`) prints exact `create` / `update` / `skip` / `conflict` plan without mutating disk or creating `.agentic/`. |
| **FR-07** | Safe Lifecycle & Migration | `create` tracks only AI/doc paths in `.agentic/manifest.json` `managed` (`scaffolded` is informational), fixing the `v0.2.0` `doctor` bug; `update` upgrades `v0.1.0`/`v0.2.0` manifests atomically, preserves modified files (`exit 2`), supports `--add-client`, and offers opt-in `--force --backup`. |
| **FR-08** | Cross-Platform Security | Hardened `safePath` (null-byte, colon/ADS, backslash symlink walk, `.` / `..`, `/` root, Windows device names), `O_NOFOLLOW` + `fstatSync` I/O, atomic manifest rename, and Windows `npm.cmd`/`pnpm.cmd` safe spawning. |

---

## 8. Non-Functional Requirements & Out-of-Scope Boundaries

- **File Size Budget:** Every handwritten `.mjs` source and test file `<= 250` physical lines, standard multi-line formatting (zero statement packing).
- **Dependencies & Distribution:** Zero runtime or dev dependencies in `package.json` (`engines.node >= 22`); zero network fetches inside `bin/` or `src/`.
- **Explicit Non-Goals (Until Explicitly Consented or Out of Scope):**
  - Never auto-run `npm install`, `git init`, `git push`, `npm publish`, or database migrations by default.
  - Never scaffold unverified/generic custom frameworks with fabricated code stubs or `"latest"` dependency tags.
  - Never modify existing user source code (`src/`, `package.json`, `.env`) during `init`, `update`, or `detect`.
  - Never ship repository-internal maintainer dotfiles/docs (`.agents/`, `.claude/`, `.codex/`, `.cursor/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/`) in npm tarballs or generated end-user templates.

