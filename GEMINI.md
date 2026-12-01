# Antigravity Maintainer Instructions

This file supplements `AGENTS.md` (which Antigravity loads cumulatively) with Antigravity-specific orchestration and customization rules. Do not duplicate `AGENTS.md` content here.

## Main-Agent Orchestration in Antigravity

- **Concurrent subagents:** Use `invoke_subagent` to launch independent workers concurrently.
  - Use `research` for read-only codebase exploration.
  - Use custom specialist agents in `.agents/agents/<role>.md` (or `self` when full parent capabilities are required).
  - Use `Workspace: "inherit"` for read-only auditors/researchers; use `Workspace: "branch"` or `"share"` when multiple writers edit files in parallel.
  - Communicate follow-ups with `send_message`; inspect active workers with `manage_subagents`.
- **Wide parallel fan-outs:** Use `/swarm` (shared board with `@verifier` and `@monitor`) or `run_workflow` only when explicitly invoked or when orchestrating many independent slices/pipelines.
- **Verification before completion:** Always run `npm run check` and `node --check bin/cli.mjs src/*.mjs test/*.mjs` directly after edits and report verbatim results.

## Antigravity Customization Notes

- **Rules budget:** Keep `AGENTS.md` and `GEMINI.md` concise (24 KB/file cap, 20,000-token aggregate always-on rules budget). Domain rules in `.agents/rules/*.md` use `trigger: glob` (comma-separated `globs` string) or `trigger: model_decision` for progressive disclosure.
- **Custom agent tool lists:** Every `.agents/agents/*.md` file declares explicit native tool names (`read_file`, `edit_file`, `write_file`, `run_command`, `manage_task`, `search_web`, `send_message`). Never add unmapped or misspelled tool names; omit `edit_file`, `write_file`, and `run_command` for pure read-only roles.
- **Hooks & optional MCP:** Safe workspace hooks live in `.agents/hooks.json` (using top-level hook keys, never a Claude-style `"hooks"` wrapper). Optional MCP servers are templated in `.agents/mcp_config.example.json` and remain disabled until copied/enabled by the developer.

