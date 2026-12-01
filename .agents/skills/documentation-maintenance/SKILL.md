---
name: documentation-maintenance
description: Keep CLI --help, README.md, GUIDE.bn.md, and docs/*.md synchronized with implemented CLI behavior, client support, and verified test status.
---

# Documentation Maintenance

## Prerequisites
- Read `bin/cli.mjs`, `README.md`, `GUIDE.bn.md`, and `docs/*.md`.
- Run actual CLI/validation commands before updating documented outputs or status claims.

## Procedures
1. **Cross-check CLI help vs parser:** Compare `bin/cli.mjs --help` against `parseArgs` options, command aliases (`--agents-only`), valid flags per command, and exit codes (`0`, `1`, `2`).
2. **Sync user docs (`README.md` & `GUIDE.bn.md`):**
   - Keep command signatures, preset folder layouts, generated AI files, MCP instructions, and limitations consistent across both English (`README.md`) and Bangla (`GUIDE.bn.md`).
   - Document exact validation scope honestly (offline generator checks vs untested registry installs or live client runs).
3. **Sync maintainer docs (`docs/*.md`):**
   - `docs/REPOSITORY-AUDIT.md`: update when architectural or security findings are resolved.
   - `docs/AI-CLIENT-COMPATIBILITY.md`: update when official vendor schemas change.
   - `docs/DEVELOPMENT-WORKFLOW.md`: update when root rules, skills, agents, hooks, or MCP templates change.
   - `docs/BASELINE-TEST-REPORT.md`: update with verbatim command outputs, exit codes, and coverage after major milestones.
4. **Verify markdown links & accuracy:** Ensure every cited path, flag, command, and URL actually exists and was verified.

## Best Practices
- Maintain accurate Bangla terminology in `GUIDE.bn.md` matching English technical behavior without omitting newly added flags or files.
- Separate internal maintainer documentation (`docs/*.md`, `AGENTS.md`) from user-facing package docs (`README.md`, `GUIDE.bn.md`).

## Anti-Patterns
- Documenting flags or preservation guarantees that contradict actual code (e.g., claiming `create` tracks only AI files when `.agentic/manifest.json` tracks all `files`).
- Leaving stale reference URLs or claiming live client testing occurred without running it.

## Validation Steps
```bash
node bin/cli.mjs --help
npm run check
npm pack --dry-run
```
Inspect every file path and flag mentioned across `bin/cli.mjs`, `README.md`, `GUIDE.bn.md`, and `docs/*.md` against actual code.

## Acceptance Criteria
- Zero drift between `--help`, `README.md`, `GUIDE.bn.md`, `docs/*.md`, and actual CLI behavior.
- Validation claims strictly reflect observed tool outputs.

## Official References
- Repository Docs (`README.md`, `GUIDE.bn.md`, `docs/*.md`)

