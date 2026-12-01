# create-agentic-app Development Workflow

This document explains how the root-level AI engineering environment is structured to develop `create-agentic-app` itself across **Google Antigravity**, **Claude Code**, **OpenAI Codex**, and **Cursor / Grok Build**, while keeping generated end-user templates strictly isolated.

---

## 1. Strict Configuration Separation

| Zone | Paths | Purpose | Shipped in `npm pack`? |
| --- | --- | --- | --- |
| **Maintainer AI Dev Environment** | `AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `.mcp.example.json`, `.cursorignore`, `.gitignore`, `docs/*.md` | Rules, skills, specialists, hooks, optional MCP templates, and audit docs used by contributors developing `create-agentic-app` | **No** (excluded by `package.json` `"files"`) |
| **CLI Product & End-User Templates** | `bin/cli.mjs`, `src/*.mjs`, `test/*.mjs`, `README.md`, `GUIDE.bn.md`, `package.json` | Distributed CLI package and self-contained project/AI template generators | **Yes** |

**Hard boundary rules:**
- `bin/` and `src/` **never** read, import, copy, or reference root `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `docs/*.md`.
- Automated tests **always** generate projects in `os.tmpdir()` sandboxes cleaned up on teardown, never inside the repository tree (which would collide with upward config discovery).

---

## 2. Multi-Client Root Configuration Layout

```text
.
├── AGENTS.md                         # Canonical shared engineering guide (Antigravity, Codex, Cursor, Claude @import)
├── GEMINI.md                         # Antigravity-specific orchestration & budget notes (no AGENTS.md duplication)
├── CLAUDE.md                         # Imports @AGENTS.md + Claude Code orchestration notes
├── .gitignore                        # Ignores local personal AI state, temp sandboxes, coverage, tarballs
├── .cursorignore                     # Protects .env* / temp artifacts from Cursor context
├── .mcp.example.json                 # Optional Claude Code MCP template (copy to .mcp.json when needed)
├── .agents/
│   ├── hooks.json                    # Antigravity optional PreToolUse safety gate & PostToolUse JS check (opt-in)
│   ├── mcp_config.example.json       # Optional Antigravity MCP template (disabled by default)
│   ├── hooks/
│   │   ├── guard-command.mjs         # Shared cross-client PreToolUse safety guard (blocks push/publish/destructive rm)
│   │   └── check-js-module.mjs       # Shared post-edit ESM syntax + 250-line advisory checker
│   ├── rules/*.md                    # 5 Antigravity glob / model_decision rules
│   ├── skills/<name>/SKILL.md        # 12 shared skills (Antigravity + Codex + Cursor)
│   └── agents/<role>.md              # 9 Antigravity specialist subagents (explicit native tool allowlists)
├── .claude/
│   ├── settings.json                 # Shared Claude permissions + PreToolUse/PostToolUse hooks
│   ├── rules/*.md                    # 4 Claude path-scoped rules (paths: frontmatter)
│   ├── skills/<name>/SKILL.md        # 12 Claude skills (Claude does not scan .agents/skills/)
│   └── agents/<role>.md              # 9 Claude specialist subagents (tools / disallowedTools)
├── .codex/
│   ├── config.toml                   # Codex project defaults, [agents] concurrency, commented optional MCP
│   ├── hooks.json                    # Codex PreToolUse/PostToolUse hooks (requires /hooks hash approval)
│   ├── rules/cli-safety.rules        # Starlark prefix_rule execution policy (trusted workspaces)
│   └── agents/<role>.toml            # 9 Codex specialist agents ([features] shell_tool = false on read-only roles)
└── .cursor/
    ├── hooks.json                    # Cursor v1 hooks (beforeShellExecution + afterFileEdit)
    ├── permissions.json              # Safe command allowlist + autoRun guidance
    ├── worktrees.json                # Safe worktree setup (node --version; no auto npm install)
    ├── mcp.example.json              # Optional Cursor MCP template (copy to .cursor/mcp.json when needed)
    ├── rules/*.mdc                   # 5 Cursor scoped / intelligent MDC rules
    └── agents/<role>.md              # 9 Cursor specialist subagents (readonly: true on read-only roles)
```

---

## 3. Rules, Skills & Specialist Roles

### Domain Rules (Loaded Progressively, Zero `AGENTS.md` Duplication)
- `cli-architecture`: `bin/**/*.mjs`, `src/**/*.mjs`, `package.json` — 250-line ceiling without line packing, modular ESM, centralized helpers, upfront validation.
- `filesystem-security`: `src/files.mjs`, `bin/**/*.mjs`, `src/**/*.mjs` — traversal, Windows separators, dangling symlinks, `O_NOFOLLOW`, manifest safety, consent gates.
- `template-isolation`: `src/**/*.mjs`, `bin/**/*.mjs`, `test/**/*.mjs` — strict isolation from root maintainer configs and `os.tmpdir()` test sandboxes.
- `testing-and-release`: `test/**/*.mjs`, `package.json`, `README.md`, `GUIDE.bn.md`, `docs/**/*.md` — honest reporting, no weakened tests, coverage, `npm pack` checks.
- `multi-agent-orchestration`: Antigravity `model_decision` & Cursor `Apply Intelligently` guidance (plus Codex `.codex/rules/cli-safety.rules` Starlark command policy).

### Reusable Skills (12 Skills)
Shared in `.agents/skills/<name>/SKILL.md` (Antigravity, Codex, Cursor) and mirrored natively in `.claude/skills/<name>/SKILL.md` (Claude Code):
1. `cli-development` — Modular CLI design, flags, validation, exit codes
2. `interactive-wizard` — TTY `readline/promises` prompts, stream testing, non-TTY fallback
3. `tech-compatibility-research` — Official vendor doc & version-compatibility checks
4. `composable-pack-development` — Capability profiles, stack packs, rule/skill composition
5. `project-architecture-generation` — Web, mobile, backend, fullstack, auth template generation
6. `ai-client-adapter-development` — Official client schema rendering across all 4 clients
7. `filesystem-security` — `safePath`, symlink/TOCTOU defense, manifest preservation
8. `parallel-agent-development` — Dependency graphs, exclusive ownership, concurrent workers, verification
9. `code-review` — Read-only review for 250-line rule, modularity, duplication, separation
10. `automated-testing` — `node:test`, V8 coverage, negative/security/conflict tests
11. `npm-packaging-release` — `package.json`, `0755` bin checks, `npm pack --dry-run`, release gates
12. `documentation-maintenance` — Syncing `--help`, `README.md`, `GUIDE.bn.md`, and `docs/*.md`

### Specialist Subagents (9 Roles)

| Role | Access Mode | Ownership / Purpose |
| --- | --- | --- |
| `cli-architect` | Read-only | Module boundaries, option contracts, backwards-compatible manifest designs |
| `cli-developer` | Read-write (`bin/`, `src/`) | CLI parsing, wizard, validation, core utilities within 250 lines |
| `technology-researcher` | Read-only + Web | Primary vendor docs & package compatibility verification |
| `template-pack-engineer` | Read-write (`src/`) | Composable stack presets & app template modules |
| `ai-client-integration-engineer` | Read-write (`src/`) | AI client adapter rendering & schema compliance in `src/` |
| `security-auditor` | Read-only | Path traversal, symlinks, TOCTOU, consent, secrets, supply chain audit |
| `code-reviewer` | Read-only | Correctness, 250-line compliance, duplication, boundary separation review |
| `qa-engineer` | Read-write (`test/`) | Offline unit/integration/coverage tests & verbatim validation runs |
| `release-engineer` | Verification-only | `npm pack --dry-run`, `0755` bin check, doc parity, release blocker audit |

---

## 4. Parallel Multi-Agent Execution Playbook

1. **Plan & Dependency Graph:** Read affected code, audit findings, and compatibility constraints before writing code. Partition work into dependency-ordered slices with **exclusive file ownership** (one integrator owns `package.json`, shared registries, and final doc sync).
2. **Concurrent Dispatch:**
   - **Antigravity:** Launch concurrent `invoke_subagent` calls (`Workspace: "inherit"` for read-only; `"branch"` or `"share"` for parallel writers), or `/swarm` / `run_workflow` for wide fan-outs.
   - **Claude Code:** Launch concurrent `Agent` calls in one turn (`isolation: "worktree"` for concurrent writers).
   - **Codex:** Mark the repo trusted (`~/.codex/config.toml`) and launch concurrent subagents (`codex --worktree` or `/worktree` when isolating edits).
   - **Cursor:** Launch parallel native subagents (or `/best-of-n` / worktrees configured in `.cursor/worktrees.json`).
3. **Independent Verification Gate:** After integrating worker branches/diffs, run read-only `code-reviewer`, read-only `security-auditor`, and `qa-engineer` (`node --check bin/cli.mjs src/*.mjs test/*.mjs`, `npm run check`, `node --test --experimental-test-coverage`, `npm pack --dry-run`) before completing.

---

## 5. Safe Optional Hooks & Optional MCP Templates

- **Hooks (`guard-command.mjs` & `check-js-module.mjs`):**
  - `guard-command.mjs` blocks `npm publish`, `git push`, and destructive root/home `rm -rf`, and asks confirmation on `npm install`/`ci`/`link`/`unlink` while delegating all other commands cleanly to each client's permission model.
  - `check-js-module.mjs` runs non-blocking `node --check` and physical `<= 250` line advisories on edited `bin/`, `src/`, and `test/` `.mjs` files (enabled for Claude/Codex/Cursor `PostToolUse`/`afterFileEdit`; disabled by default in `.agents/hooks.json` since Antigravity `PostToolUse` discards stdout).
  - Both hooks in `.agents/hooks.json` ship with `"enabled": false` by default (opt-in) so teams can enable `"safety-gate"` explicitly after verifying how their Antigravity runtime version interprets `"decision": "allow"` vs `"auto_approve"`. Codex requires trusting the workspace and approving hook hashes via `/hooks`.
- **Optional MCP Templates (Disabled / Example-Only by Default):**
  - **Antigravity:** Copy `.agents/mcp_config.example.json` -> `.agents/mcp_config.json` and set `"disabled": false`.
  - **Claude Code:** Copy `.mcp.example.json` -> `.mcp.json` and authorize in session.
  - **Codex:** Uncomment `[mcp_servers.figma]` in `.codex/config.toml` (`enabled = true`) in a trusted workspace.
  - **Cursor:** Copy `.cursor/mcp.example.json` -> `.cursor/mcp.json` and authorize in **Settings > Tools & MCP**.
  - Never commit API keys, bearer tokens, or personal credentials into any `.mcp*` or `config.toml` file.

