---
name: filesystem-security
description: Enforce path traversal defense, symlink and TOCTOU safety, manifest integrity, non-destructive user file preservation, and command execution security in create-agentic-app.
---

# Filesystem Security

## Prerequisites
- Read `src/files.mjs`, `bin/cli.mjs`, and `docs/REPOSITORY-AUDIT.md`.
- Understand POSIX and Windows path semantics in Node.js `node:path` and `node:fs`.

## Procedures
1. **Validate target root first:**
   - Replace `fs.existsSync(root)` + `fs.lstatSync(root)` with a single `lstatSync` inside `try/catch` so dangling symlinks are caught and rejected explicitly (`Target must be a real directory.`).
   - Enforce `/^[a-z][a-z0-9-]{0,62}$/` on `create` names and reject Windows reserved device names (`con`, `prn`, `aux`, `nul`, `com1`-`com9`, `lpt1`-`lpt9`).
   - Check intermediate parent directories when creating nested target paths if non-existent.
2. **Harden `safePath(root, rel)`:**
   - Reject null bytes (`\0`), `:` (drive-relative/ADS), `path.isAbsolute(rel)`, and segments `''`, `'.'`, `'..'`.
   - Handle filesystem root (`/` or `C:\`) without breaking `root + path.sep` prefix comparisons (or verify `!relResolved.startsWith('..') && !path.isAbsolute(relResolved)` using `path.relative`).
   - Split on `/[\\/]/` when walking every intermediate path segment with `fs.lstatSync` so Windows backslashes cannot bypass symlink checks.
3. **Reduce TOCTOU & EISDIR hazards:**
   - Open target files for read/write with `O_NOFOLLOW` flags where supported and verify `fstatSync(fd).isFile()`.
   - Reject existing directories colliding with target file paths cleanly before writing.
4. **Validate manifest schema:**
   - Parse `.agentic/manifest.json` safely, validate object shape (`managed` plain object, `options.clients` array), and wrap corrupt JSON errors clearly.
5. **Enforce preservation & consent gates:**
   - Never overwrite pre-existing user files during `init` or modified managed files during `update` (record conflicts and exit `2`).
   - Never run `npm install`, `git init`, `git push`, or `npm publish` without explicit flags/approval, and always pass `shell: false` to `spawnSync`.

## Best Practices
- Preflight every target path and manifest path before writing any file to disk.
- Keep `.env.example` / `.dev.vars.example` free of real tokens or default passwords.

## Anti-Patterns
- Checking `fs.existsSync()` before `fs.lstatSync()` (misses dangling symlinks).
- Splitting on `'/'` in symlink walks while splitting on `/[\\/]/` in segment validation.
- Running `readManifest(root)` before checking `create` emptiness or `check` prerequisites.
- Passing user-controlled values into shell strings (`shell: true`).

## Validation Steps
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
```
Verify unit tests for `..`, `\`, `\0`, `'.'`, dangling symlinks, intermediate symlinks, colliding directories, malformed manifests, and exit code `2` conflict preservation.

## Acceptance Criteria
- Every path escape, traversal, dangling symlink, and intermediate symlink vector fails closed before writing disk.
- Pre-existing and user-edited files are never overwritten.
- `npm audit` reports `0` vulnerabilities and zero secrets appear in templates or logs.

## Official References
- Node.js `fs` & `O_NOFOLLOW`: https://nodejs.org/api/fs.html
- Node.js `child_process.spawnSync`: https://nodejs.org/api/child_process.html

