import { readFileSync } from 'node:fs';

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);

/** Package version sourced once from package.json. */
export const VERSION = typeof pkg.version === 'string' ? pkg.version : '0.0.0';

/** Standard CLI process exit codes. */
export const EXIT = Object.freeze({
  OK: 0,
  ERROR: 1,
  CONFLICT: 2,
});

/** Relative workspace tracking directories and manifest path. */
export const MANIFEST_PATH = '.agentic/manifest.json';
export const BACKUP_DIR = '.agentic/backups';
export const TMP_DIR = '.agentic/tmp';

/** Validation regular expressions for names, slugs, and SHA-256 digests. */
export const PROJECT_NAME_RE = /^[a-z][a-z0-9-]{0,62}$/;
export const PROFILE_NAME_RE = /^[a-z][a-z0-9-]{0,39}$/;
export const CUSTOM_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
export const SHA256_RE = /^[0-9a-f]{64}$/;
export const WINDOWS_RESERVED_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** Safety limits for file sizes and physical source line counts. */
export const MAX_FILE_LINES = 250;
export const MAX_DETECT_BYTES = 1024 * 1024;
export const MAX_MANIFEST_BYTES = 2 * 1024 * 1024;

/** Keys rejected when validating or merging untrusted object maps. */
export const PROTO_POLLUTION_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);

/** Binaries permitted for child-process execution without a shell. */
export const ALLOWLISTED_BINARIES = new Set([
  'npm',
  'pnpm',
  'yarn',
  'bun',
  'git',
]);
