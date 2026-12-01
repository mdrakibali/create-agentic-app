---
name: npm-packaging-release
description: Validate npm package metadata, bin executable permissions, tarball contents via npm pack --dry-run, and release gates without unauthorized publishing or pushing.
---

# npm Packaging & Release Validation

## Prerequisites
- Read `package.json`, `package-lock.json`, `README.md`, `GUIDE.bn.md`, and `docs/BASELINE-TEST-REPORT.md`.
- Node.js `>=22` and npm installed.

## Procedures
1. **Inspect `package.json` & lockfile:**
   - Verify `name`, `version`, `engines.node`, `type: "module"`, `bin` (`create-agentic-app`, `agentic`), `"files"`, `"private"`, `"license"`, and zero runtime dependencies (`npm audit`).
   - Flag intentional public-release blockers (`"private": true`, `"license": "UNLICENSED"`, missing `LICENSE`, `repository`, `author`, `keywords`, `bugs`, `homepage`, `CHANGELOG.md`, `test/` inclusion in `"files"`).
2. **Verify CLI binary integrity:** Confirm `bin/cli.mjs` starts with `#!/usr/bin/env node` and carries mode `0755` (`-rwxr-xr-x`), and verify the packed tarball preserves `0755` via `npm pack --pack-destination /tmp` + `tar -tvf` (cleaning up `/tmp/*.tgz` afterward).
3. **Audit tarball boundaries:** Run `npm pack --dry-run` and verify **only** intended package files are packed (zero root `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/`, or local temp/env files leak into the tarball).
4. **Run pre-release checks:** Execute `node --check bin/cli.mjs src/*.mjs test/*.mjs`, `npm run check`, `node bin/cli.mjs --version`, and `node bin/cli.mjs --help`.
5. **Enforce release approval gate:** Never flip `"private": true`, run `npm publish`, create git tags, or run `git push` without explicit user approval.

## Best Practices
- Normalize `bin` paths (e.g., `./bin/cli.mjs`) and check registry name availability manually before removing `"private": true`.
- Keep `README.md`, `GUIDE.bn.md`, and `CHANGELOG.md` synchronized with release version and validation boundaries.

## Anti-Patterns
- Running `npm publish` or `git push` from an automated agent turn.
- Shipping maintainer dotfiles, `.env*`, or internal audit docs in `"files"`.
- Marking a package release-ready when branch coverage or generated-app smoke tests remain unverified.

## Validation Steps
```bash
ls -la bin/cli.mjs
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
npm audit
npm pack --dry-run
```

## Acceptance Criteria
- `npm pack --dry-run` contains zero unintended files or maintainer configs.
- `bin/cli.mjs` has `#!/usr/bin/env node` and executable `0755` mode inside the tarball.
- Every release blocker is clearly reported; no publish or push occurs without approval.

## Official References
- npm `package.json` Reference: https://docs.npmjs.com/cli/v10/configuring-npm/package-json
- npm `npm-pack`: https://docs.npmjs.com/cli/v10/commands/npm-pack

