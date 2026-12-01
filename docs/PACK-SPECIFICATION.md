# Composable Pack, Compatibility Matrix & Stack Detection Specification — `create-agentic-app`

> **Status:** Design Specification (`v0.3.0` target, grounded in `docs/REPOSITORY-AUDIT.md`, `docs/AI-CLIENT-COMPATIBILITY.md`, and live technology research `2026-12-01`)  
> **Ground Rules:** Offline-first `node:*` built-ins only; every `src/` file `<= 250` lines; zero `'latest'` tags in `verified`/`experimental` packs; zero fabricated dependencies or code in `generic` packs; strict separation from repo-root maintainer dotfiles.

---

## 1. 18-Category Pack Taxonomy & Support Tiers

| Order | Category Slug | Cardinality | Canonical Pack ID Examples |
| ---: | :--- | :--- | :--- |
| 1 | `project-type` | `single` | `project-type:web-frontend`, `project-type:mobile-frontend`, `project-type:dedicated-backend`, `project-type:fullstack-web`, `project-type:existing-project`, `project-type:custom-project` |
| 2 | `language` | `single` | `language:typescript`, `language:javascript`, `generic:language:python` |
| 3 | `package-manager` | `single` | `package-manager:npm`, `package-manager:pnpm`, `package-manager:yarn`, `package-manager:bun` |
| 4 | `runtime` | `single` | `runtime:node`, `runtime:cloudflare-workers`, `runtime:expo-react-native`, `runtime:bun`, `runtime:deno`, `runtime:browser` |
| 5 | `framework` | `single` | `framework:nextjs`, `framework:nextjs-hono`, `framework:react-vite`, `framework:expo`, `framework:hono`, `framework:express`, `framework:fastify`, `framework:none` |
| 6 | `architecture` | `single` | `architecture:app-router-layered`, `architecture:clean-layered`, `architecture:feature-sliced`, `architecture:modular-monolith`, `architecture:hexagonal`, `architecture:minimal` |
| 7 | `styling` | `single` | `styling:tailwind-v4`, `styling:nativewind-v5`, `styling:css-modules`, `styling:vanilla-css`, `styling:none` |
| 8 | `ui-library` | `single` | `ui-library:shadcn-ui`, `ui-library:radix`, `ui-library:react-native-primitives`, `ui-library:react-native-paper`, `ui-library:unistyles-v3`, `ui-library:none` |
| 9 | `state-management` | `single` | `state-management:zustand`, `state-management:redux-toolkit`, `state-management:jotai`, `state-management:context`, `state-management:none` |
| 10 | `server-state` | `single` | `server-state:tanstack-query`, `server-state:swr`, `server-state:rtk-query`, `server-state:fetch-native`, `server-state:none` |
| 11 | `database` | `single` | `database:postgresql`, `database:sqlite`, `database:mysql`, `database:none` |
| 12 | `db-provider` | `single` | `db-provider:neon`, `db-provider:cloudflare-d1`, `db-provider:supabase`, `db-provider:local-postgres`, `db-provider:local-sqlite`, `db-provider:turso`, `db-provider:none` |
| 13 | `orm` | `single` | `orm:drizzle`, `orm:drizzle-rc`, `orm:prisma`, `orm:kysely`, `orm:raw-sql`, `orm:none` |
| 14 | `auth` | `single` | `auth:better-auth`, `auth:clerk`, `auth:supabase-auth`, `auth:authjs`, `auth:jwt-custom`, `auth:none` |
| 15 | `testing` | `multi` | `testing:vitest`, `testing:playwright`, `testing:testing-library-react`, `testing:jest-expo`, `testing:vitest-expo`, `testing:node-test`, `testing:none` |
| 16 | `deployment` | `single` | `deployment:opennext-cloudflare`, `deployment:cloudflare-workers`, `deployment:vercel`, `deployment:eas`, `deployment:node-docker`, `deployment:none` |
| 17 | `optional-modules` | `multi` | `module:ci`, `module:figma`, `module:hono-routes`, `module:hooks`, `module:workflows`, `module:forms-rhf`, `module:mobile-storage`, `module:layered-250` |
| 18 | `generic` | `multi` | `generic:<targetCategory>:<slug>` (custom user techs or recognized external ecosystems) |

### Support Tiers
| `supportTier` | Definition | Mode Output Guarantees |
| --- | --- | --- |
| **`verified`** | Stable documented stack, pinned semver ranges (zero `'latest'`), aligned configs (`tsconfig`, `vitest`, `eslint`), verified AI rules & skills | Emits full `ai-only`, `architecture`, and `starter` outputs deterministically |
| **`experimental`** | Prerelease/RC (e.g., NativeWind v5 RC, Drizzle `1.0.0-rc`, `vitest-expo`, Unistyles v3), maintenance-only (`authjs`), or complex runtime bridge (`express`/Prisma/Kysely on CF Workers, Bun/Deno runtimes) | Requires `--experimental` flag or interactive confirmation; injects `[experimental]` warnings & verification commands in `README.md`/`docs/*.md` |
| **`generic`** | Custom `--custom-tech` entries, non-JS languages, or frameworks without a runnable starter (`fastify` on Workers, MongoDB, etc.) | Emits `[generic]` AI rules, `docs/architecture.md` + `docs/custom-stack.md` checklists, and `.env.example` comment groups; **never** invents fake deps, versions, or SDK code (`starter` emits `architecture` doc stub only) |

---

## 2. `PackDefinition` Interface & Mode Inheritance (`ai-only` <= `architecture` <= `starter`)

```js
/**
 * @typedef {Object} PackDefinition
 * @property {string} id                         // '<category>:<slug>'
 * @property {string} name
 * @property {PackCategory} category
 * @property {'verified'|'experimental'|'generic'} supportTier
 * @property {string} description
 * @property {Partial<Capabilities>} [provides]  // boolean OR merged across active packs
 * @property {PackRequirement[]} [requires]      // enforced + auto-resolvable single reqs
 * @property {PackRequirement[]} [conflictsWith] // symmetric fail-closed checks
 * @property {Object} [modeContributions]
 * @property {ContributionEntry} [modeContributions['ai-only']]
 * @property {ContributionEntry} [modeContributions.architecture]
 * @property {ContributionEntry} [modeContributions.starter]
 */
```

- **Monotonic Mode Accumulation:**
  - `ai-only`: evaluates only `modeContributions['ai-only']` (AI rules, skills, roles, docs, client configs, zero app file writes).
  - `architecture` *(default on `create`)*: evaluates `'ai-only'` + `'architecture'` (layer folders, non-redundant `.gitkeep`, toolchain configs, merged env templates, CI, type contracts, minimal compilable shells so `npm run check` passes).
  - `starter` *(opt-in)*: evaluates `'ai-only'` + `'architecture'` + `'starter'` (adds sample UI components/pages, sample Zustand `ui-store.ts`, `/health` & `/api/auth` & `/api/hono` routes, Drizzle auth tables, MMKV/SecureStore helpers, `e2e/home.spec.ts`).

---

## 3. Technology Compatibility & Incompatibility Matrix (`2026-12-01` Research Verified)

### A. Hard Errors (`core/compat.mjs` Blocks Before Any Disk Write — Exit `1`)

| Combination | Reason & Technical Cause |
| --- | --- |
| `styling:nativewind-v5` + Web/Backend (`nextjs`, `react-vite`, `hono`, `express`) | NativeWind + `react-native-css` require Metro `withNativewind` + React Native (`reanimated`, `worklets`); web uses Tailwind v4 (`@tailwindcss/postcss` or `@tailwindcss/vite`). |
| `ui-library:unistyles-v3` + `styling:nativewind-v5` (or any non-Expo project) | Both rewrite JSX/Babel transforms (`Pressable` / style compilers) and collide in Metro/Babel. Unistyles v3 also requires RN/Nitro/C++ prebuild. |
| `ui-library:shadcn-ui` / `radix` / CSS styling + `mobile-frontend` / `dedicated-backend` | Depend on React DOM and browser CSS variables / stylesheets. |
| `deployment:opennext-cloudflare` + non-Next.js framework | `@opennextjs/cloudflare` compiles Next.js build output for `workerd` (`cloudflare-workers` handles standalone Workers/Hono). |
| `deployment:eas` + non-Expo framework | EAS Build targets React Native/Expo iOS & Android binaries only. |
| `runtime:cloudflare-workers` + `local-sqlite` (`better-sqlite3`) or un-proxied `local-postgres`/`mysql` TCP | Workers V8 isolates cannot load native C++ addons, write local SQLite `fs`, or connect directly to `localhost` TCP pools without Hyperdrive / HTTP / D1 / Turso Web. |
| `runtime:cloudflare-workers` + standard Prisma binary engine | Rust binary engines fail on `workerd`; requires explicit `experimental` Driver Adapter (`@prisma/adapter-d1`/`neon`/`pg` + `nodejs_compat`) or Prisma Accelerate. |
| `orm != none` or `db-provider != none` + `database:none` | ORMs and providers require an active SQL dialect. |
| `server-state:rtk-query` + `state-management != redux-toolkit` | RTK Query requires Redux Toolkit store configuration. |
| `module:figma` + `dedicated-backend` (no UI capability) | Fixes `v0.2.0` silent no-op bug (`bin/cli.mjs` saved `options.figma: true` while emitting zero Figma files). |
| `module:hono-routes` + non-`fullstack-web` (or missing `--hono` context) | `--hono` mounts Next.js App Router API adapter routes only in `fullstack-web` (standalone backend already uses `framework:hono`). |
| `testing:playwright` as sole native tester on `mobile-frontend` | Playwright drives web browsers, not native iOS/Android binaries (use `jest-expo` / EAS). |
| `package-manager:yarn` (Berry PnP) + Expo or OpenNext | Yarn PnP breaks Metro native autolinking and OpenNext file tracing; requires `nodeLinker: node-modules`. |

### B. Conditional Warnings & Experimental Guardrails

| Combination | Tier | Advisory / Generated Config Behavior |
| --- | --- | --- |
| `NativeWind v5 RC` + `Expo SDK 57` | `experimental` | Requires pinned `nativewind: "5.0.0-rc.0"`, `react-native-css: "3.1.0-rc.0"`, `lightningcss: "1.30.1"` (`overrides`), `postcss.config.mjs`, and SDK-57 pinned Expo packages (`~57.0.x`, zero `'latest'`). Requires `--experimental` or interactive ack (auto-enabled on `personal` mobile profile with explicit notice). |
| `React Native MMKV v4` + `Expo` | `verified` (w/ caveat) | `react-native-mmkv` v4 (`^4.3.0`) + `react-native-nitro-modules` requires `expo prebuild` + custom `expo-dev-client` (incompatible with Expo Go); uses `createMMKV()` & `.remove()`. |
| `Neon HTTP` (`drizzle-orm/neon-http`) | `verified` (w/ caveat) | Stateless Workers/Node driver does **not** support interactive `db.transaction()`; `docs/database.md` notes switching to `neon-serverless` (WebSocket `Pool`) when interactive transactions are needed. |
| `Cloudflare D1` (`drizzle-orm/d1`) | `verified` (w/ caveat) | D1 does not support SQL `BEGIN`/`SAVEPOINT`; `docs/database.md` warns `db.transaction()` lacks rollback guarantees. |
| `Supabase Transaction Pooler (:6543)` | `verified` (w/ caveat) | `postgres-js` must disable prepared statements (`{ prepare: false }`); on Workers prefer `@supabase/supabase-js` HTTP or Hyperdrive. |
| `Better Auth` (`^1.4.0`–`1.7.x`) + CF Workers | `verified` | Requires `nodejs_compat`, `cf-connecting-ip` header forwarding, `trustedOrigins`, runtime `BETTER_AUTH_SECRET.length >= 32` check, and safe `process.env` fallback outside Cloudflare context (`next start`). |
| `Better Auth` + `database:none` | `experimental` | Stateless cookie-only mode (`v1.4+`) cannot support DB-backed plugins (multi-tenant orgs, 2FA tables, session revocation). |
| `Auth.js / NextAuth` (`v4` / `v5-beta`) | `experimental` | Maintenance-only since Sept 2025 (Better Auth team stewardship); requires split `auth.config.ts` Edge-safe setup when combined with Prisma/TCP DB. |
| `Express` on Cloudflare Workers | `experimental` | Unsupported with `app.listen()`; requires `nodejs_compat` + `cloudflare:node` `httpServerHandler`, breaking disk/native middleware. Hono recommended. |
| `Drizzle 1.0.0-rc`, `Bun`, `Deno`, `vitest-expo` | `experimental` | Gated behind `--experimental`; docs highlight breaking changes / permission flags (`deno`). |
| `pnpm` + `Expo` | `verified` (w/ caveat) | Automatically generates/documents `.npmrc` `node-linker=hoisted` advisory so Metro & native autolinking resolve cleanly. |

---

## 4. Structured Composition Engine & Audit Defect Resolutions

All multi-pack files flow through typed field mergers in `src/packs/ir.mjs` & `src/scaffolds/*` rather than string overwrites:

| `v0.2.0` Defect (`docs/REPOSITORY-AUDIT.md`) | Spec Resolution in `v0.3.0` Packs |
| --- | --- |
| `authFiles` overwrote `.env.example`, erasing `NEXT_PUBLIC_API_BASE_URL` | Additive keyed `EnvVarSpec` map merges Web, DB, Auth, and custom keys across `.env.example` & `.dev.vars.example`. |
| 10 `'latest'` dependencies in `src/mobile.mjs` | Version catalog pins SDK-57-compatible semver ranges (`expo-router: '~57.0.10'`, `expo-linking: '~57.0.13'`, `expo-constants: '~57.0.22'`, `expo-status-bar: '~57.0.1'`, `expo-secure-store: '~57.0.1'`, `expo-system-ui: '~57.0.2'`, `expo-dev-client: '~57.0.0'`, `react-native-screens: '~4.26.0'`, verified `5.x` `react-native-safe-area-context` range, `react-native-mmkv: '^4.3.0'`, `react-native-nitro-modules: '^0.37.0'`) + CI test rejecting `'latest'` in `verified`/`experimental`. |
| `src/apps.mjs` emitted `.gitkeep` inside non-empty folders (`tests/`, `src/utils/`) | `<dir>/.gitkeep` emits iff zero files exist under `<dir>/`. |
| `vitest.config.ts` missed `.tsx`, `jsdom`, JSX plugin & `@/` alias | `VitestFragment` configures `@vitejs/plugin-react`, `vite-tsconfig-paths`, `jsdom`, and `**/*.test.{ts,tsx}` when UI testing is active, plus mobile `vitest.config.ts` / `jest-expo`. |
| `eslint.config.mjs` risked duplicate `@typescript-eslint` plugin with `eslint-config-next` v16 | ESLint composer uses Next 16 `defineConfig` + `eslint-config-next/core-web-vitals` + `eslint-config-next/typescript` cleanly without re-registering duplicate `@typescript-eslint`, adds `android/**`/`ios/**`/`playwright-report/**`/`test-results/**` ignores, and gates `max-lines: 250` on `module:layered-250`. |
| `--hono` route exported only `GET`/`POST` via `hono/vercel`; `auth/[...all]` broke on `next start` | Next Hono route exports `GET, POST, PUT, PATCH, DELETE, OPTIONS` passing `getCloudflareContext({ async: true })` (with safe Node `process.env` fallback) and `dynamic = 'force-dynamic'`; auth route uses the same fallback. |
| `mobile` `app.json` omitted `web: { bundler: 'metro', output: 'static' }` | Added to `mobile` `app.json` to match `expo export --platform web`. |
| `backend` `tsconfig.json` excluded `worker-configuration.d.ts` | Cloudflare deployment packs append `'worker-configuration.d.ts'` to `tsconfig.include` and `.gitignore`. |
| `globals.css` missing shadcn semantic tokens | `ui-library:shadcn-ui` emits complete `new-york` `--card`, `--popover`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, and `.dark` / `@theme inline` tokens. |

---

## 5. Read-Only Project Detection Engine (`src/detect/`) & Custom (`generic`) Packs

### Read-Only Stack Detector (`agentic detect [dir]` / `init --detect`)
- **Zero mutations:** Never creates directories, spawns package managers, executes project code, or reads `.env*`/`.dev.vars*`. Bounded `1 MiB` reads via `safePath` + `readFileNoFollow`.
- **Inspects:**
  - `.git` (repo / worktree), monorepo files (`package.json#workspaces`, `pnpm-workspace.yaml`, `turbo.json`, `nx.json`)
  - Lockfiles (`package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`/`bun.lockb`) + `package.json#packageManager` (flags conflicting multiple lockfiles)
  - Frameworks & configs (`next.config.*`, `vite.config.*`, `app.json`/`app.config.*`, `open-next.config.*`, `wrangler.*`, `eas.json`, `drizzle.config.*`, `prisma/schema.prisma`, `components.json`, `vitest.config.*`, `playwright.config.*`, `tsconfig.json`, `.github/workflows/*.{yml,yaml}`)
  - Non-JS signals (`pyproject.toml`/`requirements.txt`, `go.mod`, `Cargo.toml`) -> mapped as `generic` project/language packs
  - Existing AI files (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/`, `.codex/`, `.cursor/`, `.agentic/manifest.json`) -> populates `conflictRisks[]` and `recommendedClients`.
- **Outputs:** Structured `DetectionReport` JSON (`--json`) or terminal table recommending **`ai-only`** (`init --detect` or `update`), never recommending `create`/`starter` over existing user code.

### Sanitized `createGenericPack()` (`src/packs/generic.mjs`)
- Strips control chars, newlines, backticks, and `---` fences from user `--custom-tech` inputs (`<= 64` chars, normalized slug `/^[a-z0-9][a-z0-9-]{0,40}$/`).
- Emits `[generic]` AI rules instructing agents to verify official vendor docs and installed repo files rather than guessing SDKs, generates `docs/custom-stack.md` manual checklists, and emits **zero** `dependencies`, `devDependencies`, `scripts`, or fabricated code files.

