# Baseline Test & Release Readiness Report

Recorded on `2026-12-01` in `/home/rakib/Downloads/create-agentic-app` (before any CLI product code modifications).

- **Node.js:** `v24.18.0`
- **npm:** `11.16.0`
- **Package:** `create-agentic-app@0.2.0` (`"private": true`, `"license": "UNLICENSED"`)

---

## 1. Validation Commands — Verbatim Results

### `node --check bin/cli.mjs src/*.mjs test/*.mjs` (Exit code: `0`)
```text
OK: bin/cli.mjs
OK: src/ai.mjs
OK: src/apps.mjs
OK: src/auth.mjs
OK: src/files.mjs
OK: src/mobile.mjs
OK: src/presets.mjs
OK: src/web.mjs
OK: test/generator.test.mjs
```

### `npm run check` (Exit code: `0`)
```text
> create-agentic-app@0.2.0 check
> node --check bin/cli.mjs && node --test

✔ generate frontend-web (154.308006ms)
✔ generate frontend-mobile (135.230922ms)
✔ generate backend (148.362398ms)
✔ generate fullstack-web (150.101472ms)
✔ init preserves existing files and does not add app code (78.220878ms)
✔ update preserves edited managed file (158.734294ms)
✔ update restores missing AI file but not app file (138.73224ms)
✔ dry-run makes no directory (64.694322ms)
✔ reject nonempty create and symlink destinations (111.887541ms)
✔ client filtering and opt-in Figma (63.915999ms)
✔ Cursor-only configuration uses native rules, agents and shared skills (69.454969ms)
✔ Cursor is default for all presets and Figma is opt-in for UI only (301.375205ms)
✔ add Cursor to managed projects without changing existing source or clients (326.192481ms)
✔ adding Cursor preserves custom Cursor settings and rules (185.498161ms)
ℹ tests 14
ℹ suites 0
ℹ pass 14
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2191.366857
```

### `node --test --experimental-test-coverage` (Exit code: `0`)
```text
✔ generate frontend-web (157.724894ms)
✔ generate frontend-mobile (157.501831ms)
✔ generate backend (185.611636ms)
✔ generate fullstack-web (215.725287ms)
✔ init preserves existing files and does not add app code (93.554894ms)
✔ update preserves edited managed file (178.228459ms)
✔ update restores missing AI file but not app file (176.351607ms)
✔ dry-run makes no directory (91.257623ms)
✔ reject nonempty create and symlink destinations (161.353691ms)
✔ client filtering and opt-in Figma (113.405665ms)
✔ Cursor-only configuration uses native rules, agents and shared skills (135.645962ms)
✔ Cursor is default for all presets and Figma is opt-in for UI only (468.614361ms)
✔ add Cursor to managed projects without changing existing source or clients (402.425069ms)
✔ adding Cursor preserves custom Cursor settings and rules (236.181929ms)
ℹ tests 14
ℹ suites 0
ℹ pass 14
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 2886.365543
ℹ start of coverage report
ℹ -------------------------------------------------------------
ℹ file         | line % | branch % | funcs % | uncovered lines
ℹ -------------------------------------------------------------
ℹ bin          |        |          |         | 
ℹ  cli.mjs     |  98.15 |    20.00 |   71.43 | 12
ℹ src          |        |          |         | 
ℹ  ai.mjs      | 100.00 |   100.00 |  100.00 | 
ℹ  apps.mjs    | 100.00 |   100.00 |  100.00 | 
ℹ  auth.mjs    | 100.00 |   100.00 |  100.00 | 
ℹ  files.mjs   | 100.00 |    88.46 |  100.00 | 
ℹ  mobile.mjs  | 100.00 |   100.00 |  100.00 | 
ℹ  presets.mjs | 100.00 |    80.00 |  100.00 | 
ℹ  web.mjs     | 100.00 |   100.00 |  100.00 | 
ℹ -------------------------------------------------------------
ℹ all files    |  99.69 |    64.00 |   92.31 | 
ℹ -------------------------------------------------------------
ℹ end of coverage report
```

### `npm pack --dry-run` (Exit code: `0`) & Binary Permissions
```text
npm notice
npm notice 📦  create-agentic-app@0.2.0
npm notice Tarball Contents
npm notice 11.9kB GUIDE.bn.md
npm notice 6.4kB README.md
npm notice 6.4kB bin/cli.mjs
npm notice 410B package.json
npm notice 6.9kB src/ai.mjs
npm notice 5.6kB src/apps.mjs
npm notice 4.3kB src/auth.mjs
npm notice 2.0kB src/files.mjs
npm notice 4.3kB src/mobile.mjs
npm notice 13.1kB src/presets.mjs
npm notice 6.6kB src/web.mjs
npm notice 7.8kB test/generator.test.mjs
npm notice Tarball Details
npm notice name: create-agentic-app
npm notice version: 0.2.0
npm notice filename: create-agentic-app-0.2.0.tgz
npm notice package size: 25.7 kB
npm notice unpacked size: 75.8 kB
npm notice shasum: fd9f2e4ea3ee3cfb8da6777ebf6a24bc2bc4401f
npm notice integrity: sha512-dflulwYB8kNvx[...]tv3lvQkc3Jddg==
npm notice total files: 12
npm notice
create-agentic-app-0.2.0.tgz
```
- `ls -la bin/cli.mjs`: `-rwxr-xr-x 1 rakib rakib 6446 Dec 1 15:29 bin/cli.mjs` (shebang `#!/usr/bin/env node`, mode `0755` preserved in tarball).
- `npm audit`: `found 0 vulnerabilities` (zero dependencies).
- `node bin/cli.mjs --version` -> `0.2.0` (exit `0`).
- `node bin/cli.mjs --help` -> prints help banner (exit `0`).

---

## 2. Coverage & Test Gap Analysis (`test/generator.test.mjs`)

Although V8 reports `99.69%` line coverage across `bin/` + `src/`, **`bin/cli.mjs` branch coverage is only `20.00%` (`71.43%` functions)** because multi-branch guards and the interactive wizard are packed onto single lines.

### Untested Areas
1. **CLI commands & flags:** `info`, `check`, clean exit-`0` `init`, `--agents-only`, `--help`/`-h`, `--version`, `-t`, `--pm`, `--install`, `--git`, `--add-client` on non-`update`, incompatible-flag rejections, `doctor` failure exit `1`, interactive TTY wizard (`bin/cli.mjs:19`).
2. **Manifest & update paths:** Actual managed-file content refresh (`action: 'update'` in `src/files.mjs:22`), unmodified no-op `update`, v0.1.0 manifest upgrade fallback (`['antigravity','claude','codex']`), corrupt `.agentic/manifest.json`, and `stdout`/`stderr` assertions.
3. **Security unit tests:** Direct `safePath()` tests for `..`, `\`, `\0`, `'.'`, root `'/'`, dangling symlinks, intermediate directory symlinks, colliding directories, and invalid project names.
4. **Client & preset negative checks:** `antigravity`-only, `claude`-only, `fullstack-web` without `--hono` (verifying absence of Hono files/skill/dep), `--figma` with `frontend-mobile` and `fullstack-web`, generated JSON/TOML/MJS syntax validation, and read-only enforcement checks in `.agents/agents/*.md` / `.claude/agents/*.md` / `.codex/agents/*.toml`.
5. **Runtime / live environment (out of offline scope):** Generated app `npm install`, `lint`, `typecheck`, `vitest`, `next build`, Playwright E2E, Expo/NativeWind native builds, Better Auth / Neon migrations, Cloudflare Wrangler preview, and live AI client discovery/MCP OAuth.

---

## 3. Release Readiness Verdict

- **Local / tarball distribution (`npm link`, `npm install -g ./create-agentic-app-0.2.0.tgz`):** Ready (`14/14` offline tests pass, zero dependencies, `0755` binary mode preserved).
- **Public npm publication:** **Blocked / Not Ready** due to intentional `"private": true`, `"license": "UNLICENSED"`, missing `LICENSE`, `repository`, `author`, `keywords`, `bugs`, `homepage`, `CHANGELOG.md`, `"test"` included in `"files"`, low CLI branch coverage (`20.00%`), unverified generated-app installs/builds, and generic `agentic` binary collision risk.

