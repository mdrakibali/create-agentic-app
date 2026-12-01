---
name: parallel-agent-development
description: Plan, decompose, and execute multi-workstream changes using actual concurrent subagents, exclusive file ownership, isolated worktrees, and independent verification.
---

# Parallel Agent Development

## Prerequisites
- Read `AGENTS.md`, `docs/DEVELOPMENT-WORKFLOW.md`, and `docs/AI-CLIENT-COMPATIBILITY.md`.
- Confirm which AI client is running (`Antigravity`, `Claude Code`, `Codex`, or `Cursor`) and use its native delegation tool.

## Procedures
1. **Inspect & design dependency graph:** Read requirements and affected files first. Identify independent slices vs shared files (`package.json`, shared registries, manifest schemas) that require sequential integration.
2. **Assign exclusive file ownership:** Give every concurrent writer a disjoint set of file paths. Assign shared files to a single integrator pass.
3. **Pass explicit worker context:** Include exact file paths, constraints (<= 250 lines/file, configuration separation), skill names, and acceptance criteria in every subagent prompt.
4. **Launch real concurrent sessions with isolation:**
   - **Antigravity:** Multiple `invoke_subagent` calls in one turn (`Workspace: "inherit"` for read-only; `"branch"` or `"share"` for parallel writers), or `/swarm` / `run_workflow` for wide fan-outs.
   - **Claude Code:** Multiple `Agent` calls in one turn (`isolation: "worktree"` for concurrent writers).
   - **Codex:** Concurrent `spawn_agent` threads (`codex --worktree` or `/worktree` when isolating edits).
   - **Cursor:** Parallel native subagent `Task` calls (or `/best-of-n` / `.cursor/worktrees.json` isolated worktrees).
5. **Integrate & run independent verification gates:** Merge worker changes, resolve conflicts, and launch read-only `code-reviewer`, read-only `security-auditor`, and `qa-engineer` validation.

## Best Practices
- Never claim or simulate parallel execution unless real subagent sessions ran.
- Do not allow multiple writers to edit the same file or `package.json` simultaneously.
- Use read-only subagent definitions for research, code review, and security audits.

## Anti-Patterns
- Launching subagents sequentially when independent workstreams could run concurrently.
- Leaving subagent prompts vague without exact file paths, rules, or acceptance criteria.
- Skipping independent review/security/QA checks after merging concurrent branches.

## Validation Steps
After integrating all worker outputs:
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
node --test --experimental-test-coverage
```

## Acceptance Criteria
- Every parallel writer worked within exclusive paths or an isolated worktree.
- Independent `code-reviewer`, `security-auditor`, and `qa-engineer` checks completed with unresolved blockers resolved or reported.
- Final integrated checks passed on the actual workspace state.

## Official References
- Antigravity Subagents & Swarm: https://antigravity.google/docs/subagents , https://antigravity.google/docs/swarm
- Claude Code Subagents & Worktrees: https://code.claude.com/docs/en/sub-agents , https://code.claude.com/docs/en/worktrees
- Codex Subagents & Worktrees: https://learn.chatgpt.com/docs/agent-configuration/subagents , https://learn.chatgpt.com/docs/environments/git-worktrees
- Cursor / Grok Build Subagents & Worktrees: https://docs.grok.com/build/agents-window/subagents , https://docs.grok.com/build/agents-window/configuration/worktrees

