---
name: project-architecture-generation
description: Implement and verify stack application templates (Next.js, OpenNext, Expo/NativeWind, Hono/Workers, Drizzle, Better Auth, Vitest, ESLint, CI) inside src/.
---

# Project Architecture Generation

## Prerequisites
- Read `src/apps.mjs`, `src/web.mjs`, `src/mobile.mjs`, `src/auth.mjs`, and `docs/REPOSITORY-AUDIT.md`.
- Verify target dependency compatibility (`tech-compatibility-research`) before changing package versions.

## Procedures
1. **Align module ownership:** Keep shared workspace config (`package.json`, `.gitignore`, `eslint.config.mjs`, `.prettierrc.json`, `.github/workflows/ci.yml`) in `src/apps.mjs`, and isolate stack generators (`web.mjs`, `mobile.mjs`, `backend.mjs`, `auth.mjs`).
2. **Compose dependencies & env deterministically:** Merge dependencies, scripts, and `.env.example` / `.dev.vars.example` entries rather than mutating or overwriting keys silently; replace unpinned `"latest"` tags in `mobile.mjs` with explicit SDK-compatible ranges.
3. **Align tooling configs:** Ensure generated `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`, `playwright.config.ts`, `drizzle.config.ts`, `wrangler.jsonc`, and `app.json` actually support the installed packages (e.g., JSX/jsdom/path aliases for React component tests, `cf:types` included by `tsconfig.json`, no conflicting ESLint flat-config plugin redefinitions).
4. **Preserve manifest boundaries:** Ensure `create` distinguishes immutable AI/workflow files from user-editable starter app code (`src/app/page.tsx`, `src/index.ts`) so `agentic doctor` and `agentic update` behave cleanly as documented.
5. **Respect consent gates:** Never install packages, run migrations, initialize Git, or deploy generated apps unless explicit flags (`--install`, `--git`) were supplied.

## Best Practices
- Avoid creating `.gitkeep` inside directories that already contain generated source/test files.
- Include `android/`, `ios/`, `playwright-report/`, `test-results/`, and `worker-configuration.d.ts` in generated `.gitignore` where applicable.
- Keep generated starter files within the same 250-line ceiling enforced by the generated `eslint.config.mjs`.

## Anti-Patterns
- Hardcoding `"latest"` for native mobile dependencies alongside fixed `expo` and RC `nativewind` versions.
- Exporting only `GET`/`POST` in `--hono` Next.js catch-all handlers or calling `getCloudflareContext` unconditionally without handling `next start`.
- Overwriting existing user files during `init`.

## Validation Steps
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
```
Verify generated `package.json`, `tsconfig.json`, `wrangler.jsonc`, `app.json`, `eas.json`, and `components.json` parse as valid JSON in temporary sandbox tests.

## Acceptance Criteria
- Every preset generates consistent, conflict-free configs, scripts, and `.env.example` entries.
- No starter application file falsely breaks `agentic doctor` after normal user edits.
- All automated tests pass without network assumptions.

## Official References
- Next.js on Cloudflare (OpenNext): https://opennext.js.org/cloudflare/get-started
- NativeWind v5 Installation: https://www.nativewind.dev/v5/getting-started/installation
- Better Auth Installation: https://better-auth.com/docs/installation
- Hono Documentation: https://hono.dev/docs/

