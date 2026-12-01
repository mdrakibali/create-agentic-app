@AGENTS.md

# Claude Code Maintainer Instructions

This file extends `@AGENTS.md` with Claude Code–specific orchestration and customization conventions.

## Main-Agent Orchestration in Claude Code

- **Concurrent delegation:** Launch multiple native `Agent` tool calls in the same turn for independent exploration, implementation, review, security, and QA tasks.
- **Worktree isolation:** Pass `isolation: "worktree"` on concurrent writer `Agent` calls so parallel code changes stay isolated until merged and verified.
- **Specialist definitions & skills:**
  - Specialist subagents live under `.claude/agents/<role>.md` with explicit `tools` / `disallowedTools` scoping.
  - Project skills live under `.claude/skills/<name>/SKILL.md` (Claude Code does not scan `.agents/skills/`).
  - Path-scoped rules live under `.claude/rules/*.md` using `paths:` glob arrays.
- **Permissions, hooks, & optional MCP:**
  - Shared project permissions and safe lifecycle hooks are configured in `.claude/settings.json` (invoking shared Node ESM guards in `.agents/hooks/`).
  - Optional MCP configuration template lives at `.mcp.example.json` (copy to `.mcp.json` only when opting in).

