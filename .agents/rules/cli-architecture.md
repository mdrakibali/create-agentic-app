---
trigger: glob
globs: "bin/**/*.mjs, src/**/*.mjs, package.json"
description: CLI architecture, 250-line ceiling, ESM modularity, and input validation standards for create-agentic-app.
---

# CLI Architecture & Module Standards

- Keep every handwritten `.mjs` source file at or below **250 physical lines** (including blank lines and comments) without packing multiple statements onto single lines.
- Separate concerns cleanly: CLI parsing/UX, validation, filesystem engine, preset definitions, stack template builders, and AI client adapters.
- Centralize shared helpers (`json` serialization, client registries, preset profiles, path checks) instead of duplicating logic across modules.
- Derive package metadata (such as `VERSION` from `package.json`) from `src/constants.mjs` rather than repeating literal strings across files.
- Validate all CLI flags, positional arguments, template names, client lists, and project names before touching the filesystem, and return explicit non-zero exit codes on invalid input.
- Keep `create-agentic-app` zero-runtime-dependency using Node.js `>=22` built-in `node:*` ESM APIs unless a new dependency is explicitly justified and approved.

