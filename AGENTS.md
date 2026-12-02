# create-agentic-app Development Guide

Repository: `create-agentic-app` v0.3.0 — local-first, zero-runtime-dependency Node.js (`>=22`) ESM CLI scaffolder and AI engineering customization generator.

## Repository Layout & Configuration Separation

Keep a **strict boundary** between maintainer-only AI customizations and end-user generated templates:

- **Maintainer AI dev environment (this repo only):** `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `.mcp.example.json`, `smoke/`, and `docs/*.md`.
- **Distributed CLI package (`package.json` `"files"`):** `bin/`, `src/`, `test/`, `README.md`, `GUIDE.bn.md`, `CHANGELOG.md`.
- **Never** read, import, copy, or reference root `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `docs/` files inside `bin/` or `src/` generators. All end-user templates must remain self-contained inside `src/` and clearly distinguishable from internal maintainer instructions.

## Mandatory Engineering Standards

- **250-line ceiling:** Maximum **250 physical lines** per handwritten source file (including blank lines and comments). Split modules by single responsibility instead of packing multiple statements onto one line.
- **Modularity & clarity:** Separate CLI parsing/UX, validation, filesystem engine, preset/stack data, template generators, and AI client adapters into small, focused ESM modules. Reuse shared helpers (`json`, validation, path safety); eliminate duplicated constants and logic.
- **Input & filesystem safety:** Validate all CLI flags, arguments, preset names, and client identifiers before mutating disk. Prevent path traversal, null-byte/Windows-separator escapes, dangling or intermediate symlink traversal (`lstatSync`), and TOCTOU races. Preserve pre-existing and user-modified files via manifest hash checks.
- **Explicit consent gates:** Never install generated-application dependencies (`npm install`), initialize Git, modify remote state, or run `git push` / `npm publish` without explicit user consent.
- **Secrets & integrity:** Never commit, log, or hardcode real credentials, tokens, or personal data. Never fabricate command output or weaken/skip tests to pass checks.
- **Documentation parity:** Keep `bin/cli.mjs --help`, `README.md`, `GUIDE.bn.md`, and `docs/*.md` synchronized with actual CLI behavior.

## Main-Agent Multi-Agent Orchestration Protocol

The default session acts as **Coordinator / Orchestrator** for non-trivial changes:

1. **Plan & dependency graph first:** Inspect relevant files, requirements, and compatibility constraints before coding. Break large work into dependency-ordered slices and assign **exclusive file ownership** (never let concurrent workers edit the same file or `package.json`).
2. **Real concurrent execution:** For 2+ independent workstreams, launch **actual concurrent subagent sessions** via the client's native delegation mechanism. Never claim or simulate parallel execution unless real subagent sessions ran. For small single-file edits or simple queries, work directly.
3. **Explicit worker context & isolation:** Pass exact target paths, rules, skills, and acceptance criteria to each worker. Use isolated Git worktrees (`branch`/`share`/`worktree`) whenever multiple subagents modify code concurrently.
4. **Independent verification gates:** After integration, run independent read-only **code review** (`code-reviewer`) and **security audit** (`security-auditor`) plus **QA validation** (`qa-engineer`) before finalizing.

## Validation Commands

Run from repository root:

- `find bin src test smoke -name '*.mjs' -exec node --check {} +`
- `npm run check`
- `npm test`
- `npm run test:coverage` *(alias for `node --test --experimental-test-coverage test/*.test.mjs`)*
- `npm pack --dry-run`

## Repository Reference Docs

- [docs/REPOSITORY-AUDIT.md](docs/REPOSITORY-AUDIT.md) — Current codebase, template, adapter, and security audit findings
- [docs/AI-CLIENT-COMPATIBILITY.md](docs/AI-CLIENT-COMPATIBILITY.md) — Official compatibility matrix across Antigravity, Claude Code, Codex, and Cursor
- [docs/DEVELOPMENT-WORKFLOW.md](docs/DEVELOPMENT-WORKFLOW.md) — Root dev setup, skills, specialist roles, hooks, and multi-agent workflow
- [docs/BASELINE-TEST-REPORT.md](docs/BASELINE-TEST-REPORT.md) — Verbatim baseline validation outputs and coverage metrics

