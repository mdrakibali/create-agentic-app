---
name: automated-testing
description: Author and run offline unit, CLI integration, security, idempotency, and V8 coverage tests using node:test and isolated temporary sandboxes.
---

# Automated Testing

## Prerequisites
- Node.js `>=22` (`node:test`, `node:assert/strict`, `--experimental-test-coverage`).
- Read `test/generator.test.mjs`, `docs/BASELINE-TEST-REPORT.md`, and `AGENTS.md`.

## Procedures
1. **Isolate every test:** Create sandboxes strictly inside `os.tmpdir()` (`fs.mkdtempSync`) and remove them via `t.after(...)` so repo-root AI customizations never leak into tests.
2. **Test unit & CLI layers:**
   - Unit-test pure functions (`safePath`, `applyFiles`, `readManifest`, `selectPreset`, `aiFiles`, CLI validators, wizard stream helpers) directly.
   - Integration-test `bin/cli.mjs` via `spawnSync(process.execPath, [cli, ...args])` checking `status`, `stdout`, `stderr`, and filesystem state.
3. **Cover missing branches & negative paths:**
   - All 4 presets (`frontend-web`, `frontend-mobile`, `backend`, `fullstack-web` with & without `--hono`).
   - All 4 clients individually and combined, `--figma` gating, `--add-client`, and v0.1 manifest fallback.
   - Error branches: invalid names, traversal (`..`, `\`, `\0`, `.`), dangling/intermediate symlinks, colliding directories, malformed manifests, `doctor` missing files (exit `1`), `check` failures, incompatible flags, non-TTY missing args, interactive TTY wizard via mock streams.
   - Manifest lifecycle: `init` conflict preservation (exit `2`), `update` unmodified refresh (`action: 'update'`), modified file preservation (exit `2`), missing file restore.
4. **Validate generated configs:** Parse generated `.json`/`.jsonc` files, validate generated `.mjs` via `node --check`, and verify TOML/YAML frontmatter structure in test assertions.
5. **Measure real coverage:** Run `node --test --experimental-test-coverage` and inspect branch % alongside line %.

## Best Practices
- Write readable, single-assertion-per-line tests (never pack multiple unrelated assertions onto one line).
- Assert both presence and absence of client-gated and preset-gated files.

## Anti-Patterns
- Weakening assertions, skipping tests, or mocking away real filesystem/path bugs.
- Creating test output directories inside the repository working tree.
- Reporting offline generator passes as proof of live `npm install` or AI client runtime execution.

## Validation Steps
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
node --test --experimental-test-coverage
```

## Acceptance Criteria
- All tests pass deterministically offline without network dependencies.
- `bin/cli.mjs` and `src/*.mjs` achieve high branch coverage across validation, error, security, and manifest-update paths.
- Verbatim test counts, branch coverage, and any offline/untested scopes are reported accurately.

## Official References
- Node.js Test Runner: https://nodejs.org/api/test.html
- Node.js Assert: https://nodejs.org/api/assert.html

