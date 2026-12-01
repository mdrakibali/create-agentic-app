---
trigger: model_decision
description: Coordinate concurrent Antigravity subagents, Swarm workers, or workflows with exclusive file ownership and independent verification.
---

# Multi-Agent Orchestration Rules

- For multi-part tasks with 2+ independent workstreams, launch actual concurrent subagents (`invoke_subagent`) instead of executing sequentially or simulating parallelism.
- Use `research` or read-only custom agents with `Workspace: "inherit"` for analysis; use `Workspace: "branch"` or `"share"` whenever multiple writers edit files concurrently.
- Assign exclusive file paths per worker; keep shared files (`package.json`, manifests, central registries) owned by a single integrator.
- Pass exact target paths, engineering constraints, skills, and acceptance criteria explicitly in each worker prompt.
- After integration, run independent `code-reviewer`, `security-auditor`, and `qa-engineer` verification passes before presenting final completion.

