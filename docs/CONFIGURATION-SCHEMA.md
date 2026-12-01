# Configuration, CLI Flags, Wizard & Manifest Schema — `create-agentic-app`

> **Status:** Schema Specification (`v0.3.0` target, backwards-compatible with `v0.1.0` and `v0.2.0`)  
> **Ground Rules:** Strict JSON validation (never raw uncaught `JSON.parse`), explicit consent defaults, deterministic precedence, and zero prototype-pollution keys (`__proto__`, `constructor`, `prototype`).

---

## 1. Resolution Precedence & Input Sources

Configuration resolves deterministically from **5 layers (lowest -> highest priority)**:

1. **Built-in / Selected Profile (`--profile <name>`, default: `personal` when preset-driven, or `minimal` when `--profile minimal`)**
2. **Read-Only Repo Detector (`detectRepo()` when `init --detect` or `projectType === 'existing-project'`)**
3. **Config File (`--config <path.json>`)**
4. **Direct CLI Flags (`--project-type`, `--mode`, 15 dimension flags, `--clients`, `--hono`, `--figma`, `--custom-tech`, etc.)**
5. **Interactive TTY Wizard Answers** *(invoked only when `stdin.isTTY && stdout.isTTY && !flags.yes` and required selections are missing or `--interactive` is passed)*

After merging all layers, `core/compat.mjs` normalizes conditional defaults (e.g., UI dims default to `none` on `dedicated-backend`; DB/ORM/Auth default to `none` on `web-frontend`/`mobile-frontend`), verifies `supportTier` gates (`--experimental`), and fails fast (`exit 1`) on hard incompatibilities before touching disk.

---

## 2. Canonical `ResolvedConfig` JSON Schema (`schemaVersion: 2`)

```json
{
  "schemaVersion": 2,
  "projectName": "my-app",
  "projectType": "fullstack-web",
  "generationMode": "architecture",
  "profileName": "personal",
  "legacyTemplate": "fullstack-web",
  "clients": ["antigravity", "claude", "codex", "cursor"],
  "dimensions": {
    "language": "typescript",
    "runtime": "cloudflare-workers",
    "framework": "nextjs-hono",
    "architecture": "app-router-layered",
    "styling": "tailwind-v4",
    "uiLibrary": "shadcn-ui",
    "stateManagement": "zustand",
    "serverState": "tanstack-query",
    "database": "postgresql",
    "databaseProvider": "neon",
    "orm": "drizzle",
    "auth": "better-auth",
    "testing": "vitest-playwright",
    "deployment": "opennext-cloudflare",
    "packageManager": "npm"
  },
  "optionalModules": {
    "ci": true,
    "figmaMcp": false,
    "honoAdapter": true,
    "mmkv": false,
    "secureStore": false,
    "playwright": true,
    "hooks": false,
    "pathScopedRules": true,
    "experimental": false
  },
  "conventions": {
    "maxFileLines": 250,
    "strictTypeScript": true,
    "disallowAny": true
  },
  "customTechnologies": [
    {
      "name": "Resend",
      "slug": "resend",
      "category": "optional-modules",
      "origin": "user-specified",
      "notes": "Transactional email delivery"
    }
  ]
}
```

### Canonical Field Validation Rules
- `projectName`: `^[a-z][a-z0-9-]{0,62}$` AND must NOT match `/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i`.
- `projectType`: `'web-frontend' | 'mobile-frontend' | 'dedicated-backend' | 'fullstack-web' | 'existing-project' | 'custom-project'` *(accepts v0.2 aliases `frontend-web`, `frontend-mobile`, `backend`, `web`, `mobile`, `api`, `fullstack`, `existing`, `custom`)*.
- `generationMode`: `'ai-only' | 'architecture' | 'starter'` *(locked to `'ai-only'` for `init` and `update`)*.
- `clients`: non-empty deduplicated array subset of `['antigravity', 'claude', 'codex', 'cursor']`. Comma lists trim whitespace and reject empty tokens (`"claude,"` -> exit `1`).
- `customTechnologies[].slug`: sanitized `/^[a-z0-9][a-z0-9-]{0,40}$/`; display `name` strips control chars, CR/LF, YAML `---`, and backticks (`<= 64` chars).

---

## 3. Allowed Values Across All 15 Selection Dimensions

| # | Dimension Key | Canonical Values (Exact Slug) | Notes |
| ---: | --- | --- | --- |
| 1 | `language` | `typescript`, `javascript`, `python`, `go`, `rust`, `custom` | `python`/`go`/`rust` map to `generic` packs |
| 2 | `runtime` | `node`, `cloudflare-workers`, `expo-react-native`, `bun`, `deno`, `browser`, `none`, `custom` | `bun`/`deno` are `experimental` |
| 3 | `framework` | `nextjs`, `nextjs-hono`, `react-vite`, `expo`, `hono`, `express`, `fastify`, `none`, `custom` | `express` on Workers is `experimental`; `fastify` on Workers is `generic` |
| 4 | `architecture` | `app-router-layered`, `clean-layered`, `feature-sliced`, `modular-monolith`, `hexagonal`, `minimal`, `custom` | `layered-250` (`maxFileLines: 250`) activates only when opted in or via `personal` |
| 5 | `styling` | `tailwind-v4`, `nativewind-v5`, `css-modules`, `vanilla-css`, `none`, `custom` | `nativewind-v5` is `experimental` (pins `lightningcss@1.30.1`) |
| 6 | `uiLibrary` | `shadcn-ui`, `radix`, `react-native-primitives`, `react-native-paper`, `unistyles-v3`, `none`, `custom` | `unistyles-v3` is `experimental` and conflicts w/ `nativewind-v5` |
| 7 | `stateManagement` | `zustand`, `redux-toolkit`, `jotai`, `context`, `none`, `custom` | `zustand` `^5.0.0` |
| 8 | `serverState` | `tanstack-query`, `swr`, `rtk-query`, `fetch-native`, `none`, `custom` | `rtk-query` requires `stateManagement === 'redux-toolkit'` |
| 9 | `database` | `postgresql`, `sqlite`, `mysql`, `mongodb`, `none`, `custom` | `mysql` on Workers is `experimental`; `mongodb` is `generic` |
| 10 | `databaseProvider` | `neon`, `cloudflare-d1`, `supabase`, `local-postgres`, `local-sqlite`, `turso`, `none`, `custom` | Requires `database !== 'none'` |
| 11 | `orm` | `drizzle`, `drizzle-rc`, `prisma`, `kysely`, `raw-sql`, `none`, `custom` | `drizzle-rc`, `prisma`/`kysely` on Workers are `experimental` |
| 12 | `auth` | `better-auth`, `clerk`, `supabase-auth`, `authjs`, `jwt-custom`, `none`, `custom` | `authjs` emits maintenance-only warning; `better-auth` enforces `>=32` char secret |
| 13 | `testing` | `vitest-playwright`, `vitest`, `jest-expo`, `vitest-expo`, `node-test`, `pytest`, `none`, `custom` | `vitest-expo` is `experimental`; `playwright` blocked as mobile native tester |
| 14 | `deployment` | `opennext-cloudflare`, `cloudflare-workers`, `vercel`, `eas`, `node-docker`, `none`, `custom` | `opennext-cloudflare` requires Next.js; `eas` requires Expo |
| 15 | `packageManager` | `npm`, `pnpm`, `yarn`, `bun`, `none`, `custom` | `pnpm` emits Expo hoisted note; `yarn` blocks PnP w/ Expo or OpenNext |

---

## 4. Custom Developer Profiles & Built-in `personal` Profile

### Profile Storage Location & Management
- **Built-in read-only profiles:** `personal` and `minimal`.
- **User profiles directory:** `${XDG_CONFIG_HOME || '~/.config'}/create-agentic-app/profiles/<name>.json` on POSIX; `%APPDATA%\create-agentic-app\profiles\<name>.json` on Windows.
- **Name constraint:** `^[a-z][a-z0-9-]{0,39}$`; built-in names (`personal`, `minimal`) cannot be overwritten or deleted (`exit 1`).
- **Privacy / Isolation rule:** The CLI **never** writes to the user home config directory automatically during `create`/`init`/`update`/`detect` — only explicit `agentic profile save|delete` mutates user profiles, and tests override `HOME`/`XDG_CONFIG_HOME` in `os.tmpdir()`.

### Built-in `personal` Profile Specification

Preserves every maintainer preference declaratively without coupling core code:

```json
{
  "schemaVersion": 2,
  "name": "personal",
  "description": "Default personal engineering stack across Web, Mobile, Backend, Full-Stack, 250-line ceiling, and all 4 AI clients",
  "defaults": {
    "generationMode": "architecture",
    "clients": ["antigravity", "claude", "codex", "cursor"],
    "packageManager": "npm",
    "conventions": { "maxFileLines": 250, "strictTypeScript": true, "disallowAny": true },
    "optionalModules": { "ci": true, "figmaMcp": false, "hooks": false, "pathScopedRules": true, "experimental": false }
  },
  "byProjectType": {
    "web-frontend": {
      "dimensions": {
        "language": "typescript", "runtime": "node", "framework": "nextjs",
        "architecture": "app-router-layered", "styling": "tailwind-v4", "uiLibrary": "shadcn-ui",
        "stateManagement": "zustand", "serverState": "tanstack-query",
        "database": "none", "databaseProvider": "none", "orm": "none", "auth": "none",
        "testing": "vitest-playwright", "deployment": "opennext-cloudflare", "packageManager": "npm"
      },
      "optionalModules": { "playwright": true }
    },
    "mobile-frontend": {
      "dimensions": {
        "language": "typescript", "runtime": "expo-react-native", "framework": "expo",
        "architecture": "feature-sliced", "styling": "nativewind-v5", "uiLibrary": "react-native-primitives",
        "stateManagement": "zustand", "serverState": "tanstack-query",
        "database": "none", "databaseProvider": "none", "orm": "none", "auth": "none",
        "testing": "vitest", "deployment": "eas", "packageManager": "npm"
      },
      "optionalModules": { "mmkv": true, "secureStore": true, "experimental": true }
    },
    "dedicated-backend": {
      "dimensions": {
        "language": "typescript", "runtime": "cloudflare-workers", "framework": "hono",
        "architecture": "clean-layered", "styling": "none", "uiLibrary": "none",
        "stateManagement": "none", "serverState": "none",
        "database": "postgresql", "databaseProvider": "neon", "orm": "drizzle", "auth": "better-auth",
        "testing": "vitest", "deployment": "cloudflare-workers", "packageManager": "npm"
      }
    },
    "fullstack-web": {
      "dimensions": {
        "language": "typescript", "runtime": "cloudflare-workers", "framework": "nextjs-hono",
        "architecture": "app-router-layered", "styling": "tailwind-v4", "uiLibrary": "shadcn-ui",
        "stateManagement": "zustand", "serverState": "tanstack-query",
        "database": "postgresql", "databaseProvider": "neon", "orm": "drizzle", "auth": "better-auth",
        "testing": "vitest-playwright", "deployment": "opennext-cloudflare", "packageManager": "npm"
      },
      "optionalModules": { "honoAdapter": true, "playwright": true }
    }
  }
}
```

---

## 5. CLI Subcommands & Flag Matrix

### Subcommands
| Command | Mutates App Code? | Default Mode | Allowed Flags |
| --- | --- | --- | --- |
| `create [dir]` *(default if arg0 not a command)* | Yes (`architecture`/`starter`) | `architecture` | `--project-type`/`-t`/`-p`, `--mode`/`-m`, `--starter`, `--agents-only`, `--profile`, `--config`/`-c`, 15 dimension flags, `--custom-tech`, `--clients`, `--hono`, `--figma`, `--experimental`, `--hooks`, `--no-ci`, `--install`, `--git`, `--yes`/`-y`, `--dry-run`, `--json`, `--quiet`/`-q` |
| `init [dir]` | **No** | `ai-only` (locked) | `--detect`, `--project-type`/`-t`, `--profile`, `--config`, dimension flags, `--custom-tech`, `--clients`, `--hono`, `--figma`, `--experimental`, `--hooks`, `--yes`, `--dry-run`, `--json`, `--quiet` |
| `update [dir]` | **No** (managed AI/docs only) | `ai-only` (locked) | `--add-client`, `--force`, `--backup`, `--dry-run`, `--json`, `--quiet` |
| `detect [dir]` | **No** (read-only) | Read-only | `--json`, `--quiet` |
| `doctor [dir]` | **No** (read-only) | Read-only | `--json`, `--quiet` |
| `check [dir]` | Runs repo `check` script | Read/exec | `--pm`, `--dry-run`, `--quiet` |
| `info [dir]` | **No** (read-only) | Read-only | `--json` (default JSON parity w/ v0.2.0), `--pretty`, `--quiet` |
| `profile <sub>` | Profile store only (`list\|show\|save\|delete\|validate`) | Profile ops | `--config`, `--json`, `--quiet` |

> **Flag Validation Fix (`v0.2.0` -> `v0.3.0`):** `--agents-only` is rejected (`exit 1`) when explicitly combined with `doctor`, `check`, `info`, `detect`, `update`, or `profile`. Every command checks its allowed-flag matrix **before** any early return or disk read.

---

## 6. Conditional Interactive Wizard State Machine (`src/cli/wizard.mjs`)

1. **TTY Gate:** Requires `input.isTTY && output.isTTY && !flags.yes`. Missing required arguments in non-TTY fail immediately (`exit 1`) without opening `readline`. `readline/promises` always closes in `finally` (handling `AbortError`/Ctrl+C cleanly).
2. **`NAME`** *(on `create` if missing)*: validate regex + reserved Windows device names.
3. **`PROJECT_TYPE`** *(if omitted)*: pick `1..6` (`web-frontend`, `mobile-frontend`, `dedicated-backend`, `fullstack-web`, `existing-project`, `custom-project`).
4. **`DETECT`** *(if `existing-project` or `init --detect`)*: run `detectRepo(root)`, print confidence table, prompt `"Accept detected stack? [Y/n]"`.
5. **`PROFILE_AND_MODE`**: choose profile (`personal`, `minimal`, or saved user profile); on `create`, choose generation mode (`architecture` [default], `starter`, `ai-only`).
6. **`CUSTOMIZE_GATE`**: `"Customize stack technologies? [y/N]"` (auto-yes for `custom-project` or rejected detection):
   - Core: `language` -> `runtime` -> `framework` -> `architecture` -> `packageManager`
   - **UI branch** *(skipped for `dedicated-backend`)*: `styling` -> `uiLibrary` -> `stateManagement` -> `serverState`
   - **Data branch** *(skipped for `web-frontend` / `mobile-frontend`)*: `honoAdapter` (`fullstack-web` only) -> `database` -> (`databaseProvider` + `orm` only if `database !== 'none'`) -> `auth`
   - Quality/Deploy: `testing` -> `deployment` -> optional `customTechnologies`
   - If any selection is `experimental`, display caveat and ask confirmation before proceeding.
7. **`AI_AND_MODULES`**: select `clients` (`antigravity,claude,codex,cursor`), optional Figma MCP *(skipped on `dedicated-backend`)*, optional hooks (`[y/N]` default `No`), CI workflow *(skipped in `ai-only`)*.
8. **`CONSENT_CONFIRM`** *(on `create` if not passed)*: summarize planned counts and prompt explicit `[y/N]` for `npm install` and `git init` (strictly defaulting to `No`).

---

## 7. `.agentic/manifest.json` v2 Schema & `v0.1.0`/`v0.2.0` Migration Rules

```json
{
  "schemaVersion": 2,
  "generatorVersion": "0.3.0",
  "command": "create",
  "generationMode": "architecture",
  "projectType": "fullstack-web",
  "legacyTemplate": "fullstack-web",
  "profileName": "personal",
  "createdAt": "2026-12-01T10:00:00.000Z",
  "updatedAt": "2026-12-01T10:00:00.000Z",
  "config": {
    "clients": ["antigravity", "claude", "codex", "cursor"],
    "optionalModules": { "ci": true, "figmaMcp": false, "honoAdapter": true, "hooks": false, "experimental": false },
    "conventions": { "maxFileLines": 250, "strictTypeScript": true, "disallowAny": true },
    "dimensions": { "language": "typescript", "runtime": "cloudflare-workers", "framework": "nextjs-hono", "architecture": "app-router-layered", "styling": "tailwind-v4", "uiLibrary": "shadcn-ui", "stateManagement": "zustand", "serverState": "tanstack-query", "database": "postgresql", "databaseProvider": "neon", "orm": "drizzle", "auth": "better-auth", "testing": "vitest-playwright", "deployment": "opennext-cloudflare", "packageManager": "npm" },
    "customTechnologies": []
  },
  "managed": {
    "AGENTS.md": "64-hex-sha256",
    "CLAUDE.md": "64-hex-sha256",
    "docs/architecture.md": "64-hex-sha256"
  },
  "scaffolded": [
    "package.json",
    "tsconfig.json",
    "src/app/layout.tsx"
  ]
}
```

### Mandatory Migration & Integrity Rules
1. **Reading `v0.1.0` / `v0.2.0` (`!raw.schemaVersion`):**
   - Map `raw.template` via aliases (`frontend-web` -> `web-frontend`, `frontend-mobile` -> `mobile-frontend`, `backend` -> `dedicated-backend`, `fullstack-web` -> `fullstack-web`), preserving `legacyTemplate`.
   - If `raw.version.startsWith('0.1.')` and `raw.options.clients === undefined`, restore legacy fallback `['antigravity', 'claude', 'codex']`; otherwise validate `raw.options.clients`.
   - Map `hono`, `figma`, `ci` flags and fill remaining dimensions from `personal` profile for that `projectType`.
2. **Fixing Leaked Starter App Paths on `update` & `doctor`:**
   - Legacy `v0.2.0` `create` wrote starter paths (`src/app/page.tsx`, `src/index.ts`, `package.json`) inside `managed`.
   - `update` partitions `previous.managed` against `isManagedPath(rel)` (`AGENTS.md`, `CLAUDE.md`, `.agents/**`, `.claude/**`, `.codex/**`, `.cursor/**`, `docs/*.md`):
     - Managed AI/doc files update cleanly when unmodified or stay preserved (`exit 2` conflict) if modified by the user.
     - Leaked non-AI app/config paths move out of `managed` into `scaffolded` **without** touching, overwriting, or restoring files on disk!
   - `doctor` on an un-migrated `v0.1.0`/`v0.2.0` manifest ignores missing non-AI leaked paths and emits a clear notice recommending `agentic update`, failing (`exit 1`) only if managed AI/doc files are missing or converted into symlinks/directories.
3. **Opt-in Conflict Overwrite (`--force --backup`):**
   - Without `--force`, any pre-existing or user-modified conflict returns `exit 2` and keeps disk untouched for that path.
   - With `--force`, backups of overwritten AI files are written first under `.agentic/backups/<iso-ts>/<rel>` (validated by `safePath` + `O_NOFOLLOW`), and `--force` still **never** overwrites application code (`src/**`, `package.json`, `.env*`).

