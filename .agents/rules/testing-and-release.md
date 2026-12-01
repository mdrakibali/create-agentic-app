---
trigger: glob
globs: "test/**/*.mjs, package.json, README.md, GUIDE.bn.md, docs/**/*.md"
description: Testing discipline, coverage parity, npm packaging readiness, and documentation accuracy.
---

# Testing, Packaging & Documentation Standards

- Never weaken assertions, skip failing tests, or falsify validation results. Report exact commands, exit codes, and counts observed after your final edit.
- Add direct unit and CLI integration tests covering new commands, branches, negative cases, security edge cases, idempotency, and conflict handling.
- Syntax-check all `.mjs` files (`node --check bin/cli.mjs src/*.mjs test/*.mjs`), run `npm run check`, inspect `node --test --experimental-test-coverage`, and run `npm pack --dry-run` before release changes.
- Verify `bin/cli.mjs` preserves executable mode (`0755`) and shebang (`#!/usr/bin/env node`), and keep `"private": true` until all release blockers are explicitly resolved and approved.
- Keep CLI `--help`, `README.md`, `GUIDE.bn.md`, and `docs/*.md` accurate to actual implemented behavior and clearly distinguish tested offline behavior from untested registry/live-client flows.

