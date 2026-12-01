---
name: ai-client-adapter-development
description: Build and maintain src/ adapters generating valid end-user configurations for Google Antigravity, Claude Code, OpenAI Codex, and Cursor.
---

# AI Client Adapter Development

## Prerequisites
- Read `docs/AI-CLIENT-COMPATIBILITY.md`, `src/ai.mjs`, and `src/presets.mjs`.
- Confirm each target client's current official paths, frontmatter/TOML/JSON schemas, and tool-restriction semantics.

## Procedures
1. **Centralize client registry:** Define supported client keys (`antigravity`, `claude`, `codex`, `cursor`) and capabilities in one shared module imported by both `bin/cli.mjs` and `src/ai.mjs`.
2. **Share common artifacts cleanly:**
   - Emit `AGENTS.md` as the single shared project instruction baseline (imported via `@AGENTS.md` in `CLAUDE.md`).
   - Emit `.agents/skills/<name>/SKILL.md` once for Antigravity, Codex, and Cursor; emit `.claude/skills/<name>/SKILL.md` only when `claude` is enabled.
   - Avoid duplicating full `AGENTS.md` prose verbatim inside always-on `.agents/rules/*.md` or `.cursor/rules/*.mdc` when `AGENTS.md` is already loaded.
3. **Render client-accurate schemas:**
   - **Antigravity:** `.agents/rules/*.md` (`trigger: always_on|glob|model_decision|manual`, comma-separated `globs`), `.agents/agents/*.md` (explicit native `tools`; omit `edit_file`, `write_file`, and `run_command` + set `commandExecutionPolicy: off` on read-only analyzers), `.agents/mcp_config.json` (`url` for Streamable HTTP).
   - **Claude Code:** `CLAUDE.md` (`@AGENTS.md`), `.claude/rules/*.md` (`paths:` array), `.claude/agents/*.md` (`tools: Read, Grep, Glob` for read-only), `.mcp.json` (`type: "http"`, `url`).
   - **Codex:** `AGENTS.md`, `.codex/agents/*.toml` (`name`, `description`, `developer_instructions`, `[features] shell_tool = false` for read-only analyzers; never rely on `sandbox_mode` inside custom agent TOML), `.codex/config.toml` (`[mcp_servers.<name>]`).
   - **Cursor:** `.cursor/rules/*.mdc` (`alwaysApply`, `globs`, `description`), `.cursor/agents/*.md` (`readonly: true` on read-only roles), `.cursor/mcp.json` (`url`).
4. **Keep `docs/agentic-workflow.md` client-scoped:** Document only the clients actually selected by `--clients` (or clearly note selected vs omitted clients).
5. **Enforce configuration separation:** Never read from repo-root `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `docs/` inside `src/`.

## Best Practices
- Validate generated JSON files with `JSON.parse` and generated TOML/YAML syntax in unit tests.
- Keep opt-in integrations (like `--figma` MCP) free of embedded tokens and document client OAuth authorization.

## Anti-Patterns
- Giving Antigravity read-only auditors `run_command` in `tools:` (`src/ai.mjs:18` bug).
- Using `sandbox_mode = "read-only"` inside Codex `.codex/agents/*.toml` expecting it to override parent session sandbox (`subagents.md` states it does not).
- Duplicating `.cursor/skills/` alongside `.agents/skills/` or omitting `"type": "http"` in Claude `.mcp.json`.

## Validation Steps
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
```
Verify client-filtered outputs (`--clients antigravity`, `claude`, `codex`, `cursor`, and `--add-client`) in sandbox tests.

## Acceptance Criteria
- Each client adapter produces only valid, documented paths and schema fields for that client.
- Read-only roles enforce read-only restrictions using each client's actual native mechanism.
- Client filtering and `update --add-client` preserve custom user files and update manifests cleanly.

## Official References
- Antigravity Customizations & Subagents: https://antigravity.google/docs/customization-discovery , https://antigravity.google/docs/subagents
- Claude Code Memory, Skills & Subagents: https://code.claude.com/docs/en/memory , https://code.claude.com/docs/en/sub-agents
- Codex Subagents & Skills: https://learn.chatgpt.com/docs/agent-configuration/subagents , https://learn.chatgpt.com/docs/build-skills
- Cursor / Grok Build Rules, Skills & Subagents: https://docs.grok.com/build/agents-window/rules , https://docs.grok.com/build/agents-window/subagents

