# Release Plan — `create-agentic-app`

> **Status:** Release Roadmap & Governance Specification  
> **Current Baseline:** `create-agentic-app@0.3.0` (`"private": true`, `"license": "UNLICENSED"`, zero runtime deps, `96` packaged files / `175.7 kB` packed, `645.3 kB` unpacked)

---

## 1. Three-Milestone Delivery Roadmap

| Milestone | Target Version | Distribution Channel | Scope Included | Mandatory Exit Criteria |
| --- | --- | :--- | --- | --- |
| **M1: Personal Modular Local Release** | `v0.3.0` | Local `npm link`, `npm pack`, `npx --package ./create-agentic-app-0.3.0.tgz create-agentic-app` | Waves 0–5 complete: modular `<= 250`-line ESM layers, 3 modes (`architecture` default), 6 project types, 15 dynamic dims, `personal` + local profiles, read-only `detect`, fixed 4 client adapters, hardened `safePath`/`O_NOFOLLOW`/atomic manifest v2 + `v0.1.0`/`v0.2.0` migration, full unit/wizard/security/artifact suite (`>= 92%` line / `>= 87%` branch), synced `README.md`, `GUIDE.bn.md`, `CHANGELOG.md`. | `"private": true` retained; `npm run check` (`0` fail, `0` skipped); `npm audit` (`0` vulns); `npm pack --dry-run` clean (zero maintainer dotfiles/docs); `bin/cli.mjs` `0755`; Wave 5 independent gates pass (`code-reviewer`, `security-auditor`, `qa-engineer`, `release-engineer`). |
| **M2: Beta Preview** | `v0.4.0` | Local / GitHub release `.tgz` (opt-in beta only) | Online end-to-end validation (`RUN_ONLINE_SMOKE=1 npm run test:smoke`) across generated `web-frontend`, `mobile-frontend`, `dedicated-backend`, `fullstack-web --hono`, `custom-project`, and `existing-project` `detect` + `init`; `npx expo install --check` verification of SDK 57 + NativeWind v5 RC ranges; live discovery smoke checks in Antigravity, Claude Code, Codex, and Cursor; global `agentic` bin collision resolution. | Online `npm install && npm run check` passes cleanly in `os.tmpdir()`; live client config validators pass without warnings; `--experimental` stacks documented cleanly. |
| **M3: Public Open-Source Release** | `v1.0.0` | Public npm registry (`npm publish`) + public GitHub tag (`v1.0.0`) | Production-hardened public CLI scaffolder with clean metadata, OSS license, lean production tarball (no `test/` or `smoke/`), complete English/Bangla docs, verified online smoke logs, and clean public `npx create-agentic-app` onboarding. | **All 11 pre-publish blockers resolved** + **explicit human maintainer approval** before flipping `"private": false`, tagging, pushing, or publishing. |

---

## 2. Pre-Publish Blocker Checklist (Required Before Public `v1.0.0`)

Verified directly against current `package.json`, `package-lock.json`, `README.md`, `GUIDE.bn.md`, and `docs/BASELINE-TEST-REPORT.md`:

- [ ] **1. Human Governance Gate on `"private": true`**
  - *Current state:* `package.json` intentionally sets `"private": true`.
  - *Action:* Retain `"private": true` through `v0.3.0` (M1) and `v0.4.0` (M2). Change to `"private": false` (or remove) **only** in the final M3 release prep after Blockers #2–#10 pass and explicit maintainer approval is granted.
- [ ] **2. OSS License Selection & Root `LICENSE` File**
  - *Current state:* `"license": "UNLICENSED"` and no root `LICENSE` file exists.
  - *Action:* Select OSI license (e.g., `MIT` or `Apache-2.0`), create root `LICENSE`, update `"license"` in `package.json`, include `"LICENSE"` in `"files"`, and sync `package-lock.json`.
- [ ] **3. `package.json` Public Registry Metadata & Lockfile Sync**
  - *Current state:* Missing `"author"`, `"repository"`, `"homepage"`, `"bugs"`, and `"keywords"`.
  - *Action:* Populate metadata (matching `origin git@github.com:mdrakibali/create-agentic-app.git` if published from this repo) and run `npm install --package-lock-only` so `package-lock.json` matches version, license, and normalized `bin`.
- [ ] **4. Tarball `"files"` Cleanup & Dotfile Leak Audit**
  - *Current state:* `package.json` `"files"` keeps `"test"` alongside `"CHANGELOG.md"` for M1/M2 verification (`["bin", "src", "README.md", "GUIDE.bn.md", "CHANGELOG.md", "test"]`). Root dotfiles, `docs/`, and `smoke/` are excluded (`96` tarball entries audited via `npm pack --dry-run` / `tar -tvf`).
  - *Action:* Trim `"files"` for public `v1.0.0` to `["bin", "src", "README.md", "GUIDE.bn.md", "CHANGELOG.md", "LICENSE"]`. Verify via `npm pack --dry-run`.
- [ ] **5. Secondary Global Binary Collision Check (`agentic`)**
  - *Current state:* `"bin"` exports both `"create-agentic-app"` and generic `"agentic"`.
  - *Action:* Evaluate global `PATH` / npm collision risk for `"agentic"` prior to public launch; either drop/rename the alias to an unambiguous name or document the collision tradeoff explicitly upon maintainer sign-off.
- [ ] **6. Binary Path Normalization & Tarball Permission Verification**
  - *Current state:* `"bin"` uses `"bin/cli.mjs"` without leading `"./"`.
  - *Action:* Normalize to `"./bin/cli.mjs"`, preserve `chmod 0755 bin/cli.mjs` and `#!/usr/bin/env node`, and inspect actual tarball permissions via `npm pack --pack-destination /tmp && tar -tvf /tmp/create-agentic-app-*.tgz` (deleting temp `.tgz` afterward).
- [ ] **7. Live npm Registry Package Name Ownership Check**
  - *Current state:* Offline sandbox (`EAI_AGAIN`) prevented verifying `create-agentic-app` availability on `npmjs.org` (`GUIDE.bn.md` warns about this).
  - *Action:* From an authenticated online environment, run `npm view create-agentic-app`. If unavailable, migrate to a scoped package (`@<scope>/create-agentic-app`) or verified unscoped name across CLI help, templates, and docs before `v1.0.0`.
- [x] **8. `CHANGELOG.md` Creation & Migration Notes (M1 Complete; extend at M2/M3)**
  - *Current state:* Root `CHANGELOG.md` created covering `v0.1.0`, `v0.2.0`, and `v0.3.0`, documenting breaking `architecture` default (`--starter` opt-in) and automatic `v0.2.0 -> v0.3.0` manifest migration.
  - *Action:* Append `v0.4.0` and `v1.0.0` release sections before M2/M3 tags.
- [ ] **9. Live Online Generated-Project & Client Smoke Verification**
  - *Current state:* Offline `v0.3.0` generation, unit, security, and artifact checks pass (`67/67`), while live `npm install`, `expo install --check`, `drizzle-kit`, `next build`, Playwright E2E, and live IDE discovery remain unverified online (`smoke/online-smoke.mjs` skips cleanly offline).
  - *Action:* Run `RUN_ONLINE_SMOKE=1 npm run test:smoke` in an online environment covering all verified presets and installed AI CLIs (`agy`, `claude`, `codex`), recording exact results cleanly in `docs/BASELINE-TEST-REPORT.md`.
- [ ] **10. CLI `--help` / Docs / QA / Security Parity Gate**
  - *Action:* Confirm offline suite (`0` failures, `0` skipped, `>= 92%` line coverage — `v0.3.0` reaches `96.63%` line / `79.96%` branch — work toward `>= 87%` branch prior to M3 public release) and `0` npm audit vulns, then update public install sections in `README.md` and `GUIDE.bn.md` when ready for `v1.0.0`.
- [ ] **11. Explicit Human Sign-Off Before `git tag`, `git push`, or `npm publish`**
  - *Hard rule:* AI agents MUST NEVER execute `git push`, `git tag`, or `npm publish`. Present all Wave 5 reports, `npm pack --dry-run` / `tar -tvf` output, and online smoke logs to the maintainer for final manual execution or explicit authorization.

