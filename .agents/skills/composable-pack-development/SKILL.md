---
name: composable-pack-development
description: Design and maintain composable stack presets, capability profiles, rule fragments, skill packs, and role definitions in src/ without duplication.
---

# Composable Pack Development

## Prerequisites
- Read `src/presets.mjs`, `src/ai.mjs`, `src/apps.mjs`, and `docs/REPOSITORY-AUDIT.md`.
- Confirm target stack capabilities (`web`, `mobile`, `backend`, `hono`, `figma`, `ci`) and compatibility constraints.

## Procedures
1. **Model capabilities declaratively:** Define preset capability flags (`web`, `mobile`, `backend`, `hono`, `ui`, etc.) and stack metadata in a focused data module instead of scattering conditional strings across generators.
2. **Decompose pack data cleanly:** Separate shared engineering rules, stack-specific rule fragments, skill descriptors, and role descriptors into small focused modules (each `<= 250` physical lines).
3. **Avoid wrong-stack bleed:** Gate skills and rules accurately to the selected preset (e.g., avoid coupling `frontend-web` to `cloudflare-worker` or `hono-api` unless enabled; include `hono-api` rules when Hono is active).
4. **Support structured role metadata:** Declare explicit `readOnly` booleans, recommended tools/skills, and stack-aware guidance per role so client adapters enforce read-only constraints uniformly rather than matching a hardcoded array of role names.
5. **Keep maintainer environment isolated:** Author all pack data strictly inside `src/`; never import or read files from repo-root `.agents/`, `.claude/`, `.codex/`, `.cursor/`, or `docs/`.

## Best Practices
- Parameterize shared starter utilities (`ui-store.ts`, `ui.ts`, `.env.example` composition) so web, mobile, and fullstack packs compose cleanly without overwriting each other's keys.
- Make rules concise and actionable to respect Antigravity's 24 KB/file and 20k-token budget as well as Codex's 32 KiB `project_doc_max_bytes` limit.

## Anti-Patterns
- Packing 13+ KB of prose and logic into a single `src/presets.mjs` file.
- Overwriting `.env.example` keys from earlier packs (e.g., `authFiles` clobbering `webApp`'s `NEXT_PUBLIC_API_BASE_URL`).
- Duplicating role bodies or generic instructions disconnected from generated scripts (`npm run check`, `npm run expo:check`, `npm run db:generate`).

## Validation Steps
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
wc -l src/*.mjs
```

## Acceptance Criteria
- Every pack module is `<= 250` lines and cleanly separated by concern.
- All four presets (`frontend-web`, `frontend-mobile`, `backend`, `fullstack-web` with and without `--hono`) compose with zero overwritten `.env.example` keys or spurious skills.
- No references to root maintainer customizations exist in `src/`.

## Official References
- Repository Audit (`docs/REPOSITORY-AUDIT.md`)
- AI Client Compatibility Matrix (`docs/AI-CLIENT-COMPATIBILITY.md`)

