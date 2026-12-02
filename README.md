# create-agentic-app v0.3.0

Local-first, zero-runtime-dependency Node.js (`>=22`) ESM CLI for generating stack-configurable project architectures, optional starter apps, and tailored multi-client AI engineering configurations. Private package by default (`"private": true`); not published to npm.

## Install & Run Locally

From the repository directory:

```bash
npm link
create-agentic-app --help
```

Or execute directly / from a local packed tarball (never use `sudo` to install globally):

```bash
node bin/cli.mjs --help
npm install -g ./create-agentic-app-0.3.0.tgz
agentic --help
```

## Generation Modes & Project Types

- **Modes (`--mode / -m`):**
  - `architecture` *(default for `create`)*: directory layout, toolchain configs, `.env.example` / `.dev.vars.example`, minimal compilable shells, CI, and full AI setup without opinionated sample UI/business clutter.
  - `starter` *(`--starter` or `--mode starter`)*: full runnable vertical slice (UI components, API routes, health checks, schema/auth stubs, tests).
  - `ai-only` *(default for `init` and `existing-project`)*: AI rules, skills, subagents, orchestration docs, optional hooks/MCP only — zero application files modified or added.
- **Canonical Project Types (`--project-type / -p`, or legacy `--template / -t`):**
  - `web-frontend` *(aliases: `frontend-web`, `web`)*
  - `mobile-frontend` *(aliases: `frontend-mobile`, `mobile`)*
  - `dedicated-backend` *(aliases: `backend`, `api`)*
  - `fullstack-web` *(aliases: `fullstack`)*
  - `existing-project` *(alias: `existing`)*
  - `custom-project` *(alias: `custom`)*

## Quick Start Examples

```bash
# Default architecture scaffold (non-interactive examples)
create-agentic-app my-web -p web-frontend --profile personal --figma
create-agentic-app my-api -p dedicated-backend --framework express --db postgresql --db-provider supabase --orm prisma

# Full runnable starter apps (opt-in install & local git init)
create-agentic-app shop -p fullstack-web --hono --starter --figma --install --git
create-agentic-app mobile-app -p mobile-frontend --profile personal --starter --experimental

# Neutral custom stack (no forced JS tooling or opinionated presets)
create-agentic-app ml-svc -p custom-project --language python --runtime custom --framework custom --pm none --testing pytest --custom-tech "FastAPI:framework,Polars:data"

# Existing repositories (read-only detect + non-destructive ai-only init)
cd existing-project
agentic detect . --pretty
agentic init . --detect --dry-run
agentic init . --detect
```

In a TTY shell, running `create` or `init` without complete flags opens the conditional interactive wizard (skipping UI branches on backend and skipping DB/auth branches on pure frontends). Non-TTY invocations require flags or `--yes`. `--install` and `--git` are strictly opt-in (`No` by default) and never push or run migrations automatically.

## 15 Dynamic Dimensions & Profiles

- **Dimensions:** `--language`/`--lang`, `--runtime`, `--framework`, `--architecture`/`--arch`, `--styling`, `--ui`, `--state`, `--server-state`, `--database`/`--db`, `--db-provider`, `--orm`, `--auth`, `--testing`, `--deployment`/`--deploy`, `--pm`.
- **Profiles (`agentic profile <list|show|save|delete|validate>`):**
  - Built-in `personal` (Next.js + Tailwind v4 + shadcn/ui + Zustand, Expo SDK 57 + NativeWind v5 RC, Workers + Hono + Neon + Drizzle + Better Auth) and `minimal` (neutral defaults) are read-only and never block user-chosen stacks.
  - Saved user profiles live under `$XDG_CONFIG_HOME/create-agentic-app/profiles/` (or `%APPDATA%` on Windows). Pass `--profile <name>` or `--config <file.json>`.
- **Support Tiers:** Verified stacks pass offline compatibility checks cleanly; experimental stacks (e.g., `nativewind-v5`, `unistyles-v3`, `drizzle-rc`, `authjs`, `bun`, `deno`, `vitest-expo`) require explicit `--experimental`. Generic/custom options emit non-fabricated checklist guidance (`docs/custom-stack.md`).

## Supported AI Clients & Lifecycle Commands

Default targets all 4 clients (`--clients antigravity,claude,codex,cursor`):

- **Google Antigravity:** `AGENTS.md`, `.agents/rules/*.md`, shared `.agents/skills/*/SKILL.md`, `.agents/agents/*.md` (`run_command` omitted + `commandExecutionPolicy: off` on read-only auditors), optional `.agents/mcp_config.json` (`url`, UI + `--figma`), opt-in `.agents/hooks.json` (`--hooks`).
- **Claude Code:** `CLAUDE.md` (`@AGENTS.md` import), `.claude/rules/*.md` (`paths:`), `.claude/skills/*/SKILL.md` (`allowed-tools`/`context: fork` on audit skills), `.claude/agents/*.md`, optional `.mcp.json` (`type: "http"`), opt-in `.claude/settings.json`.
- **OpenAI Codex:** `AGENTS.md`, shared `.agents/skills/`, `.codex/config.toml` (baseline + `[features]`), `.codex/agents/*.toml` (`[features] shell_tool = false` on read-only roles), opt-in `.codex/hooks.json`.
- **Cursor:** `AGENTS.md`, `.cursorignore`, `.cursor/rules/*.mdc` (`alwaysApply: false` + `globs:` / descriptions), shared `.agents/skills/`, `.cursor/agents/*.md` (`readonly: true`), optional `.cursor/mcp.json`, opt-in `.cursor/hooks.json` + `.cursor/worktrees.json`.

**Lifecycle & Safety:**
- `agentic update [dir] [--add-client <list>] [--force --backup] [--dry-run]`: updates only unmodified managed AI/doc hashes in `.agentic/manifest.json` (`schemaVersion: 2`), auto-migrating legacy `v0.1.0`/`v0.2.0` manifests cleanly without overwriting or deleting user-owned application files (exit `2` on conflicts).
- `agentic doctor [dir] [--json]`: checks manifest integrity, missing/modified managed AI files, symlink hazards, and instruction byte budgets cleanly without failing on user app edits.
- `agentic check [dir] [--pm npm|pnpm|yarn|bun]` & `agentic info [dir]`: prints target trust notice before running `scripts.check`, or outputs recorded manifest metadata.

## Package Architecture

- `bin/cli.mjs` (`0755` executable wrapper) -> `src/cli/` (`router.mjs`, `parser.mjs`, `validate.mjs`, `wizard.mjs`, `commands/*.mjs`)
- `src/constants.mjs`, `src/utils/{exec,fs-safe,json,text}.mjs` (`safePath`, `O_NOFOLLOW`, atomic writes, allowlisted `execCommand`)
- `src/catalog/{clients,dimensions,project-types,versions}.mjs` (centralized zero-`'latest'` pins & dimension metadata)
- `src/presets/{builtin-profiles,profile-store}.mjs` & `src/core/{schema,compat,manifest,engine}.mjs`
- `src/detect/{index,package-json,repo-signals}.mjs` (read-only stack detector)
- `src/packs/` (18-category composable stack packs, rules, skills, roles, docs, sanitized generic builder, IR compiler)
- `src/adapters/{shared,antigravity,claude,codex,cursor,index}.mjs`
- `src/scaffolds/` (mode-gated generators; never reads root repo dotfiles)
- `test/` (`node:test` modular unit, wizard, lifecycle, negative-security, and generated-artifacts suites) & `smoke/online-smoke.mjs` (opt-in `RUN_ONLINE_SMOKE=1 npm run test:smoke`)

## Validation Status

- Offline verification under Node.js `v24.18.0`: `npm run check` passes all recursive `.mjs` syntax checks (`bin/`, `src/`, `test/`, `smoke/`) and `67/67` offline tests (`0` failed, `0` skipped), enforcing `<= 250` physical lines per module, JSON/JSONC/TOML/YAML/syntax validity, symlink/traversal defenses, and zero secrets/maintainer leaks (`node smoke/online-smoke.mjs` skips cleanly unless `RUN_ONLINE_SMOKE=1`).
- Live registry `npm install`, target project builds (`next build`, `wrangler`), `expo install --check`, device runs, DB migrations, and live AI IDE discovery require running `RUN_ONLINE_SMOKE=1 npm run test:smoke` in an online environment.

See [GUIDE.bn.md](GUIDE.bn.md) for Bangla instructions and [CHANGELOG.md](CHANGELOG.md) for release notes.
