# create-agentic-app v0.2.0

Local-first, dependency-free generator for four application presets and portable AI engineering instructions. Node.js 22+, npm. Private package by default; not published.

## Install locally

From the extracted package directory: `npm link` (or run `node bin/cli.mjs` directly). From the packaged tarball: `npm install -g ./create-agentic-app-0.2.0.tgz`. Global npm installation may need a user-owned prefix on Linux; never use sudo merely to install this CLI.

```bash
create-agentic-app --help
create-agentic-app shop --template frontend-web --figma --install --git
create-agentic-app mobile --template frontend-mobile --install
create-agentic-app api --template backend --install
create-agentic-app full --template fullstack-web --hono --install
```

`--hono` adds a sample Hono handler under the integrated Next.js API, not a second standalone service. Omit for pure Next.js Route Handlers. Generation is offline and `--install` is opt-in. npm downloads dependencies only when requested. `--git` initializes locally, never pushes.

```bash
cd existing-project
agentic init . --template frontend-web --figma --dry-run
agentic init . --template frontend-web --figma
agentic update . --dry-run
agentic update .
agentic doctor .
agentic info .
agentic check .
```

`init` adds AI files/docs only. It does NOT alter existing package scripts, application architecture or CI. Merge existing instructions manually where conflicts are reported (exit 2). `update` refreshes only managed AI files whose contents match the original hash, restores missing managed AI files, and retains modified files. Application files are never updated. Review via Git diff; do not run simultaneous generators in the same workspace. `doctor` checks manifest paths and missing files, not client connectivity or package compatibility. `check` executes the project's actual npm `check` script (inspect it first). `--clients antigravity,claude,codex,cursor` selects clients; all by default. `--no-ci` skips generated CI. `--dry-run` does not write or install. `--pm npm` is the only supported manager in v0.2.0.

## Cursor support (v0.2.0)

New projects include Cursor by default. Use `--clients cursor` for Cursor-only configuration.
For a project generated with v0.1.0, run `agentic update . --add-client cursor --dry-run` followed by `agentic update . --add-client cursor` to add the adapter without changing application files or removing existing clients. Existing edited files and pre-existing Cursor configurations are preserved and reported as conflicts; merge manually. Existing Figma opt-in is retained. The `.cursor/mcp.json` file is created only when Figma was enabled for a UI preset.

Cursor uses `.cursor/rules/engineering.mdc` (always applied), `.cursor/agents/*.md` (specialist roles), and the shared `.agents/skills/*/SKILL.md` directory (no extra skill copies needed). Open the repository in Cursor Agent mode, request concurrent native subagents for independent work, and verify actual session activity. Read-only reviewer metadata does not replace client permission checks. Optional Figma MCP requires account authorization in Settings > Tools & MCP. Hosted Cloud Agents have separate MCP configuration. Native Cursor hooks/plugins are not installed. Live Cursor execution has not been tested.

## Architecture

- `bin/cli.mjs`: argument parsing, dispatch, optional local installation.
- `src/presets.mjs`: common and stack-specific rules, reusable skills and role definitions.
- `src/ai.mjs`: client adapters (Antigravity Markdown rules/agents, Claude Markdown agents/skills, Codex TOML agents, Cursor MDC rules/Markdown agents and shared skills).
- `src/apps.mjs`: common app configuration, lint/test/CI and Hono backend.
- `src/web.mjs`, `src/mobile.mjs`, `src/auth.mjs`: stack-specific application templates.
- `src/files.mjs`: non-destructive generation, hash-based update manifest.
- `test/generator.test.mjs`: offline generator integration tests.

AI clients run agents, not this CLI. Default chat session acts as orchestrator. No global config, credentials, auto-approval, hooks, remote deploy or migrations are installed. Project MCP is opt-in and requires authorization. Skills are generated from one source; Claude has a separate copy for discovery. Restart clients if discovery requires it. Rules are also in root AGENTS.md; Claude imports that via CLAUDE.md. Client-native permissions and version differences remain relevant.

## Validation status

Generator tested with Node 22.16.0, npm 10.9.2. `npm test` exercises all presets, preservation of existing/modified files, updates, dry runs, symlink rejection and client filtering. Registry access was unavailable (EAI_AGAIN), so application installs, builds, native devices, AI client discovery, live MCP/OAuth, auth flows, DB migrations and deployment were not tested. Application version ranges are starting constraints, not a tested lockfile; mobile uses an exact documented NativeWind RC engine pair plus native package tags that need Expo compatibility checking. Run dependency installation and checks locally; commit the resolved lockfile and do not deploy if checks fail. Generated tests are starter smoke tests, not complete product coverage. Web has a local starter button and shadcn registry config, not the complete shadcn catalog. Better Auth includes a basic server handler and schema, not UI or a hardened production auth flow. Optional integrations like payments, Redis, queues, R2, Supabase, hooks, plugins and additional commands are not implemented in this release.

## References checked (2026-12-01)

- https://cursor.com/docs/rules
- https://cursor.com/docs/skills
- https://cursor.com/docs/subagents
- https://cursor.com/docs/mcp
- https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/

- https://antigravity.google/docs/customization-discovery/
- https://antigravity.google/docs/subagents
- https://code.claude.com/docs/en/overview
- https://claude.com/resources/articles/subagents-in-claude-code
- https://learn.chatgpt.com/docs/agent-configuration/subagents
- https://www.nativewind.dev/v5/getting-started/installation
- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://opennext.js.org/cloudflare/get-started
- https://better-auth.com/docs/installation

See GUIDE.bn.md for Bangla usage and release checklist.
