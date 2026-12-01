---
name: interactive-wizard
description: Build and test interactive TTY prompt workflows for create-agentic-app using node:readline/promises with non-TTY safety and input validation.
---

# Interactive Wizard Development

## Prerequisites
- Node.js `>=22` (`node:readline/promises`).
- Read `bin/cli.mjs` and `src/presets.mjs` to inspect current prompt flows and supported options.

## Procedures
1. **Gate on TTY:** Only prompt when `process.stdin.isTTY && process.stdout.isTTY`; in non-interactive shells (`CI`, pipes, tests), fail immediately with an actionable message and exit code `1` if required options are missing.
2. **Isolate prompt logic:** Place prompt helpers in a dedicated module (e.g., `src/prompt.mjs` or `src/wizard.mjs`) taking injected `input`/`output` streams so unit tests can simulate interactive sessions deterministically without a real TTY.
3. **Validate each answer:** Trim input, enforce valid defaults, accept numbered selection or canonical slug for templates/clients, and re-prompt or throw clear validation errors on invalid entries.
4. **Prompt optional capabilities cleanly:** Keep prompts concise (project name, template, AI clients, optional `--hono`/`--figma`/`--install`/`--git` confirmations — never auto-enabling `--install` or `--git` by default).
5. **Always clean up `readline`:** Close the `readline/promises` interface in a `finally` block (including on Ctrl+C / `AbortError`) so the process never hangs.

## Best Practices
- Support dependency-injected streams (`Readable`/`Writable`) for `createInterface` to achieve 100% branch coverage on wizard prompts.
- Preserve non-interactive flag overrides so CI/automation callers bypass every prompt when flags are passed.

## Anti-Patterns
- Calling `readline` when `stdin` is piped or non-TTY.
- Defaulting `--install` or `--git` prompts to auto-run without explicit user confirmation.
- Embedding prompt UI loops directly inside `bin/cli.mjs` command routing.

## Validation Steps
```bash
node --check bin/cli.mjs src/*.mjs test/*.mjs
npm test
```
Verify both TTY-mocked interactive unit tests and non-TTY error-exit tests pass.

## Acceptance Criteria
- Wizard prompts close cleanly on valid input, invalid input, and abort signals.
- Non-TTY invocations without required flags fail deterministically with exit `1`.
- Unit tests cover numeric selection, slug selection, defaults, and cancellation branches.

## Official References
- Node.js `readline/promises`: https://nodejs.org/api/readline.html#promises-api

