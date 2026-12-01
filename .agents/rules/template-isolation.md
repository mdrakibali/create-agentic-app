---
trigger: glob
globs: "src/**/*.mjs, bin/**/*.mjs, test/**/*.mjs"
description: Strict separation between root maintainer AI configs and end-user generated templates/adapters.
---

# Configuration & Template Separation

- Root `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agents/`, `.claude/`, `.codex/`, `.cursor/`, and `docs/` exist solely to develop `create-agentic-app` itself.
- Never read, copy, bundle, or reference repository-root AI customizations inside `bin/` or `src/` generators.
- Generated end-user AI files must be constructed strictly from `src/` modules and reflect the target project's selected `--template`, `--clients`, `--hono`, and `--figma` options.
- Keep `package.json` `"files"` scoped so maintainer dotfiles and internal docs are not inadvertently published in the npm tarball.
- Never run test scaffolding inside the repository working tree; always use `os.tmpdir()` sandboxes cleaned up on teardown so client config discovery never bleeds across boundaries.

