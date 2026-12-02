#!/usr/bin/env node
/**
 * Executable CLI entrypoint for `create-agentic-app` and `agentic`.
 * Delegates argument parsing, validation, wizards, and execution to `src/cli/router.mjs`.
 */

import { EXIT } from '../src/constants.mjs';
import { runCli } from '../src/cli/router.mjs';

async function main() {
  process.exitCode = await runCli(process.argv.slice(2));
}

main().catch((err) => {
  const message = err?.message || String(err);
  process.stderr.write(`${message}\n`);
  process.exitCode = Number.isInteger(err?.exitCode) && err.exitCode > 0
    ? err.exitCode
    : EXIT.ERROR;
});
