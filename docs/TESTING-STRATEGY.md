# Testing Strategy — `create-agentic-app` Next-Gen Architecture

> **Status:** QA Architecture Specification (`v0.2.0` baseline -> `v0.3.0+` modular architecture)  
> **Ground Rules:** Zero third-party test packages (`node:test` + `node:assert/strict` only), `<= 250` physical lines per test/helper file (zero single-line packing), 100% offline default suite (`skipped: 0`), real filesystem testing in `os.tmpdir()` (zero repo working-tree writes).

---

## 1. Baseline Benchmark vs. Target Coverage Gates

From `docs/BASELINE-TEST-REPORT.md` (`v0.2.0` under `Node v24.18.0`):

| Scope | `v0.2.0` Measured Baseline | `v0.3.0+` Target Gate | Strategy Change |
| --- | ---: | ---: | --- |
| Aggregate (`bin/` + `src/`) | `99.69%` line / `64.00%` branch / `92.31%` funcs | **`>= 92%` line / `>= 87%` branch** | Replace 1-line packing (`bin/cli.mjs:1`–`54`, `src/*.mjs`) with readable modules + exhaustive branch tests |
| CLI Parser, Wizard & Commands (`bin/cli.mjs`, `src/cli/`) | `98.15%` line / **`20.00%` branch** / `71.43%` funcs | **`>= 90%` line / `>= 85%` branch / `>= 95%` funcs** | Add dependency-injected TTY wizard tests, flag validation matrix tests, and `--install`/`--git`/`check` shim tests |
| Security, FS, Manifest & Engine (`src/utils/fs-safe.mjs`, `src/core/`) | `100.00%` line / `88.46%` branch | **`>= 95%` line / `>= 90%` branch** | Test every traversal vector, backslash/intermediate symlinks, colliding dirs (`EISDIR`), `O_NOFOLLOW`, v0.1/v0.2 upgrades |
| Detect, Packs & Scaffolds (`src/detect/`, `src/packs/`, `src/scaffolds/`) | `100.00%` line / `80.00%` branch (`presets.mjs`) | **`>= 90%` line / `>= 85%` branch** | Exercise all 3 modes, 6 project types, compatibility errors/warnings, generic packs, and `detect` fixtures |
| AI Client Adapters (`src/adapters/`) | `100.00%` line / `100.00%` branch *(packed)* | **`>= 90%` line / `>= 85%` branch** | Assert schema rules, read-only mechanisms, `@AGENTS.md`, budgets, and opt-in hooks per client |
| Default Suite Status (`npm test`) | `14` tests (`14` pass, `0` fail, `0` skipped) | **`0` fail, `0` skipped, `0` todo** | Keep online `npm install` smoke suite strictly outside `test/` |

---

## 2. Modular Test Pyramid (`<= 250` Physical Lines Each)

Every file runs cleanly via `node --test` (note: `"scripts.test"` should explicitly target `node --test test/*.test.mjs` if non-test helpers sit inside `test/helpers/`, or helper modules inside `test/helpers/` export utilities cleanly with zero failing top-level code):

| Layer | File Path | Max Lines | Verification Focus |
| --- | --- | ---: | --- |
| **Helper** | `test/helpers/sandbox.mjs` | `<= 120` | `createSandbox(t)` (`os.tmpdir()` + `t.after` cleanup), `runCli()`, `writeTree()`, `createMockTty()`, `withFakePathBin()` + `HOME`/`XDG_CONFIG_HOME` isolation |
| **Helper** | `test/helpers/validators.mjs` | `<= 220` | Pure offline parsers/checks: JSON/JSONC, structural TOML, YAML frontmatter, `node --check`, `<= 250`-line cap scanner, zero-secret & zero-maintainer-leakage assertions |
| **Unit** | `test/unit-cli-parser.test.mjs` | `<= 220` | Subcommand disambiguation, 15 dimension flags, `--agents-only` conflict errors, per-command flag matrix, trimmed comma lists, Windows reserved device names |
| **Unit** | `test/unit-compat-and-packs.test.mjs` | `<= 230` | All 3 modes (`ai-only` <= `architecture` <= `starter`), 6 project types, compat hard errors & warnings, `personal` vs `minimal` profile, additive `.env.example`, mobile SDK 57 pin check (no `'latest'`), sanitized `generic` packs |
| **Unit** | `test/unit-stack-detector.test.mjs` | `<= 200` | Read-only heuristics across Next/OpenNext, Expo/NativeWind, Hono/Workers, Express, Python/Go, monorepos, ambiguous lockfiles, malformed JSON, mtime non-mutation invariant |
| **Unit** | `test/unit-ai-adapters.test.mjs` | `<= 240` | Per-client isolation (`antigravity`, `claude`, `codex`, `cursor`), native read-only enforcement (no `run_command` + `off`, `tools: Read, Grep, Glob`, `[features] shell_tool = false`, `readonly: true`), `@AGENTS.md`, `globs` comma format, zero always-on dupe, `AGENTS.md` size caps |
| **Unit** | `test/unit-files-security.test.mjs` | `<= 230` | `safePath()` (`..`, `\`, `\0`, `:`, `.`, root `/`, backslash symlinks, trailing space/dot, Windows device names), `validateTargetRoot` (dangling symlinks, parent symlinks), `O_NOFOLLOW`/EISDIR, corrupt manifests, `managed` vs `scaffolded` split |
| **Unit** | `test/unit-wizard.test.mjs` | `<= 210` | Dependency-injected TTY streams: numeric/slug choices, defaults, conditional branch skipping (UI skipped on backend, DB/auth skipped on web/mobile frontend), `experimental` confirmation, `install`/`git` default `No`, Ctrl+C `AbortError` cleanup, non-TTY immediate `exit 1` |
| **CLI / E2E** | `test/cli-scaffolding.test.mjs` | `<= 240` | Subprocess `create` across modes & project types, `--dry-run`, `--profile` (sandboxed `XDG_CONFIG_HOME`), `--custom-tech`, `--help`/`--version`, `PATH` shim `--install` & `--git` consent gates |
| **CLI / Lifecycle** | `test/cli-lifecycle.test.mjs` | `<= 240` | `init` (`0`/`2`/`1`), `init --detect`, `detect --json`, `update` (`action:'update'`, no-op, modified AI conflict `exit 2`, `--force --backup`, `--add-client`), `v0.1.0`/`v0.2.0` manifest migration (`doctor` exits `0` after editing/deleting app files!), `check` (`0`/`1`/trust notice), `info`, `profile` CRUD |
| **Security E2E** | `test/cli-negative-security.test.mjs` | `<= 230` | Non-empty `create`, dangling symlink targets, file-as-target, intermediate `.agents` symlink, Windows reserved project names, invalid `--clients` (`"claude,"`), `--figma` on `dedicated-backend` (`exit 1`), corrupt manifests, `init` collision `exit 1` w/ zero partial writes |
| **Artifacts Gate** | `test/generated-artifacts.test.mjs` | `<= 230` | Full matrix validation across generated files (JSON/JSONC/TOML/YAML/`node --check`), repo + generated `<= 250`-line enforcement, zero static imports from repo `.agents/`/`.claude/`/`.codex/`/`.cursor/`/`docs/`, zero secrets |
| **Online Smoke** | `smoke/online-smoke.mjs` | `<= 220` | **Outside `test/`** (`RUN_ONLINE_SMOKE=1 npm run test:smoke`). Executes real `npm install --no-audit --no-fund` + `npm run check` across starter outputs + runs installed `claude`/`codex`/`agy` validators when present on `PATH`. |

---

## 3. Mandatory QA Discipline & Verification Protocol

1. **Real FS Boundaries:** Never mock away `safePath`, `readFileNoFollow`, symlink detection, or `EISDIR` collisions — run them on real files/symlinks in `os.tmpdir()`. Only `PATH` binaries (`npm`/`git` shims) and TTY `Readable`/`Writable` streams may be simulated in offline tests.
2. **Conflict & Exit-Code Precision:** Every lifecycle test asserts exact exit codes (`0` clean, `1` validation/error/missing managed AI file, `2` preserved user conflict) **and** byte-for-byte preservation of user-edited files.
3. **Honest Reporting:** Default `npm run check` validates offline generation, static JS/JSON/JSONC/TOML/YAML syntax, security invariants, and line ceilings. Live `npm install`, Next/Expo/Wrangler compilation, and IDE client runtime loading require `RUN_ONLINE_SMOKE=1 npm run test:smoke` in an online environment and must be reported separately as online-gated checks.

