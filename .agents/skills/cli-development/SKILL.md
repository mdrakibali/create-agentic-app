---
name: cli-development
description: Design, refactor, or extend create-agentic-app CLI commands, argument parsing, validation, and modular ESM architecture under Node.js 22+ with zero runtime dependencies.
---

# CLI Development

## Prerequisites
- Node.js `>=22` and npm available (`node --version && npm --version`).
- Read `AGENTS.md`, `docs/REPOSITORY-AUDIT.md`, and `bin/cli.mjs` before editing.
- Confirm whether the change touches command routing, flags, validation, or exit codes.

## Procedures
1. **Separate concerns:** Keep `bin/cli.mjs` focused on entrypoint dispatch; extract parsing, validation, interactive prompting, and command handlers into focused `src/*.mjs` modules (<= 250 physical lines each).
2. **Parse flags strictly:** Use `node:util` `parseArgs` (`strict: true`) with explicit options, aliases (`-t`, `-h`), and clear mutual-exclusivity checks (e.g., reject incompatible flags per subcommand rather than ignoring them after early returns).
3. **Validate upfront:** Validate subcommands, `--pm`, `--template`, `--clients` / `--add-client` (trim whitespace, reject empty tokens), project names (including Windows reserved device names), and target directory state before reading manifests or mutating files.
4. **Centralize metadata & helpers:** Read CLI version from `package.json` or one shared constants module; reuse shared JSON formatting and client registries across modules.
5. **Preserve exit-code semantics:** Return `0` on success, `1` on validation/runtime errors or missing `doctor` files, and `2` when pre-existing or user-modified files are preserved as conflicts.

## Best Practices
- Format code readably across multiple lines instead of packing statements onto one line to game line-count limits.
- Keep zero runtime dependencies (`node:*` built-ins only).
- Handle Windows `npm.cmd` execution safely if `--install` or `check` runs on `win32`, without passing unsanitized strings to a shell.

## Anti-Patterns
- Packing multi-branch logic onto single lines (masks branch coverage gaps in V8 coverage reports).
- Silently ignoring incompatible flags on `info`, `doctor`, `check`, or `update`.
- Hardcoding `'0.2.0'` or client lists in multiple files.
- Running `npm install` or `git init` without explicit user flags (`--install`, `--git`).

## Validation Steps
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
node --test --experimental-test-coverage
node bin/cli.mjs --help
node bin/cli.mjs --version
```

## Acceptance Criteria
- Every modified `.mjs` file is `<= 250` physical lines and readable.
- All CLI commands (`create`, `init`, `update`, `doctor`, `check`, `info`) validate inputs before filesystem writes.
- `--help`, `--version`, `README.md`, and `GUIDE.bn.md` match implemented flags and behavior.
- All syntax checks and `npm run check` pass with `0` failures.

## Official References
- Node.js `util.parseArgs`: https://nodejs.org/api/util.html#utilparseargsconfig
- Node.js ESM & built-in test runner: https://nodejs.org/api/test.html

