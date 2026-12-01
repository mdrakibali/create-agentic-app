---
name: tech-compatibility-research
description: Verify official documentation, schemas, version constraints, and deprecations for Node.js, application stacks, and supported AI coding clients before changing templates or adapters.
---

# Technology Compatibility Research

## Prerequisites
- Read `docs/AI-CLIENT-COMPATIBILITY.md` and `docs/REPOSITORY-AUDIT.md` to identify current baseline assumptions and gaps.
- Network/search access (`search_web` or official docs fetch) when verifying live documentation.

## Procedures
1. **Identify official primary sources:**
   - Antigravity: `https://antigravity.google/docs/` (`llms.txt`, `.md` mirrors, `/schemas/v1/*.json`)
   - Claude Code: `https://code.claude.com/docs/` (`llms.txt`, `/docs/en/*.md`)
   - Codex: `https://developers.openai.com/codex/` (redirects to `https://learn.chatgpt.com/docs/`, plus `https://developers.openai.com/plugins/`)
   - Cursor / Grok Build: `https://cursor.com/docs` (redirects to `https://docs.grok.com/build/`)
   - Stack vendors: Next.js, OpenNext Cloudflare, Cloudflare Workers/Wrangler, Expo, NativeWind v5, Drizzle ORM, Better Auth, Hono, Vitest, Playwright, Zod.
2. **Verify exact paths, schemas, and behavior:** Check file paths, frontmatter keys, YAML vs TOML vs JSON types (e.g., string vs array for globs), precedence, trust gating, and surface incompatibilities (IDE vs CLI vs Cloud).
3. **Check version pinning & deprecations:** Flag unpinned `"latest"` tags, RC/prerelease pairings (such as NativeWind v5 RC + React Native + Reanimated + LightningCSS), and deprecated configs (`.cursorrules`, legacy workflows, Codex `[profiles]` in `config.toml`).
4. **Document evidence:** Record exact verified URLs, observation date, supported vs unsupported features, and any remaining unverified runtime behaviors.

## Best Practices
- Never assume one client's schema works on another (`paths:` in Claude vs `globs:` string in Antigravity vs `prefix_rule` Starlark in Codex vs `.mdc` vs `.md` across Cursor surfaces).
- Re-verify links for HTTP redirects and canonical targets before writing adapter code or docs.

## Anti-Patterns
- Relying on memory or outdated blog posts when official `.md` docs or JSON schemas are available.
- Claiming live client discovery or `npm install` compatibility without running actual verification.

## Validation Steps
Confirm every compatibility claim in `docs/AI-CLIENT-COMPATIBILITY.md` or template docs includes a primary vendor URL and distinguishes tested facts from offline/untested items.

## Acceptance Criteria
- Compatibility findings cite exact current vendor URLs and schema constraints.
- Breaking changes, redirects, surface discrepancies, and unsupported capabilities are explicitly documented.

## Official References
- Antigravity Docs Index: https://antigravity.google/llms.txt
- Claude Code Docs Index: https://code.claude.com/docs/llms.txt
- Codex Docs Index: https://developers.openai.com/codex/llms.txt
- Cursor / Grok Build Docs Index: https://cursor.com/llms.txt

