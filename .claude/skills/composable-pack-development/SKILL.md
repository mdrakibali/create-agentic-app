---
name: composable-pack-development
description: Design and maintain composable stack presets, capability profiles, rule fragments, skill packs, and role definitions in src/ without duplication.
---

# Composable Pack Development

## Prerequisites
- Read `src/presets.mjs`, `src/ai.mjs`, `src/apps.mjs`, and `docs/REPOSITORY-AUDIT.md`.
- Confirm target stack capabilities (`web`, `mobile`, `backend`, `hono`, `figma`, `ci`) and compatibility constraints.

## Procedures
1. **Model capabilities declaratively:** Define preset capability flags and stack metadata in a focused data module instead of scattering conditional strings across generators.
2. **Decompose pack data cleanly:** Separate shared rules, stack-specific rule fragments, skill descriptors, and role descriptors into small modules (`<= 250` physical lines each).
3. **Avoid wrong-stack bleed:** Gate skills and rules accurately to the selected preset (e.g., avoid coupling `frontend-web` to `cloudflare-worker` or `hono-api` unless enabled).
4. **Support structured role metadata:** Declare explicit `readOnly` booleans, tool/skill capabilities, and stack-aware guidance per role so client adapters enforce read-only restrictions uniformly.
5. **Keep maintainer environment isolated:** Author all pack data strictly inside `src/`; never import or read repo-root `.agents/`, `.claude/`, `.codex/`, `.cursor/`, or `docs/`.

## Best Practices
- Parameterize shared starter utilities (`ui-store.ts`, `ui.ts`, `.env.example` composition) so web, mobile, and fullstack packs compose without overwriting earlier keys.
- Keep rules concise and targeted to respect Antigravity's 24 KB/file and 20k-token budget as well as Codex's 32 KiB `project_doc_max_bytes` limit.

## Anti-Patterns
- Packing 13+ KB of prose and logic into a single `src/presets.mjs` file.
- Overwriting `.env.example` keys from earlier packs.
- Duplicating role bodies or generic instructions disconnected from generated scripts.

## Validation Steps
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm run check
wc -l src/*.mjs
```

## Acceptance Criteria
- Every pack module is `<= 250` lines and cleanly separated by concern.
- All four presets compose with zero overwritten `.env.example` keys or spurious skills.
- No references to root maintainer customizations exist in `src/`.

## Official References
- Repository Audit (`docs/REPOSITORY-AUDIT.md`)
- AI Client Compatibility Matrix (`docs/AI-CLIENT-COMPATIBILITY.md`)

