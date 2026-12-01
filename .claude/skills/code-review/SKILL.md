---
name: code-review
description: Perform thorough read-only code reviews checking correctness, 250-line limits, modularity, duplication, security boundaries, and documentation parity.
allowed-tools: Read, Grep, Glob
---

# Code Review

## Prerequisites
- Read `AGENTS.md`, `docs/REPOSITORY-AUDIT.md`, and the target diff or files under review.
- Operate strictly read-only unless explicitly instructed to implement fixes separately.

## Procedures
1. **Check line budgets & readability:** Run `wc -l` (or inspect line counts) and max line lengths; flag any handwritten `.mjs` file exceeding 250 physical lines or cramming multiple statements onto single lines.
2. **Check modularity & duplication:** Verify clear separation of CLI parsing, validation, filesystem engine, preset data, stack templates, and client adapters; flag duplicated JSON serializers, hardcoded versions, or repeated constants.
3. **Verify correctness & edge cases:** Check input validation, flag mutual exclusions, error handling, non-zero exit codes, and backwards-compatible manifest handling.
4. **Verify configuration separation:** Confirm nothing in `bin/` or `src/` reads, imports, or copies root `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, or `docs/`.
5. **Verify tests & doc parity:** Confirm new behaviors and negative paths have tests in `test/` and that `--help`, `README.md`, `GUIDE.bn.md`, and `docs/*.md` agree with actual code.

## Best Practices
- Rank findings by severity (`Critical`, `High`, `Medium`, `Low`) with exact `file:line`, concrete evidence, and minimal actionable remediation.
- Verify every cited path, symbol, and line number directly from files read.

## Anti-Patterns
- Approving changes with untested branches, weakened test assertions, or unverified claims.
- Editing files while acting as a read-only reviewer.
- Nitpicking formatting while missing correctness, security, or boundary bugs.

## Validation Steps
```bash
wc -l bin/cli.mjs src/*.mjs test/*.mjs
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
```

## Acceptance Criteria
- Every finding includes severity, exact `file:line`, impact, and concrete fix.
- All 250-line, separation-of-concerns, configuration-separation, and test-parity criteria are explicitly verified.

## Official References
- Repository Engineering Standards (`AGENTS.md`)
- Repository Audit (`docs/REPOSITORY-AUDIT.md`)

