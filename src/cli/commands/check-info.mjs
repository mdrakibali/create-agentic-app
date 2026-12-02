import fs from 'node:fs';
import path from 'node:path';
import { EXIT, MAX_DETECT_BYTES } from '../../constants.mjs';
import { assertSafeObject, readManifest } from '../../core/manifest.mjs';
import { execCommand } from '../../utils/exec.mjs';
import {
  readFileNoFollow,
  safePath,
  statRegularFileNoFollow,
  validateTargetRoot,
} from '../../utils/fs-safe.mjs';
import { formatJson, parseJsonSafe } from '../../utils/json.mjs';
import { writeStdout } from '../output.mjs';

const JS_PACKAGE_MANAGERS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const LOCKFILE_TO_PM = Object.freeze([
  ['package-lock.json', 'npm'],
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
]);

function normalizeJsPm(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const candidate = raw.trim().toLowerCase().split('@')[0];
  return JS_PACKAGE_MANAGERS.has(candidate) ? candidate : null;
}

function resolveCheckPackageManager(root, pkg, flags) {
  if (flags.pm !== undefined) {
    const requested = normalizeJsPm(flags.pm);
    if (!requested) {
      throw new Error(
        `Package manager "${flags.pm}" cannot execute "check". Use npm, pnpm, yarn, or bun.`,
      );
    }
    return requested;
  }

  const fromPkg = normalizeJsPm(pkg.packageManager);
  if (fromPkg) return fromPkg;

  const lockPms = new Set();
  for (const [lockfile, pm] of LOCKFILE_TO_PM) {
    if (statRegularFileNoFollow(path.join(root, lockfile)) === 'file') {
      lockPms.add(pm);
    }
  }
  if (lockPms.size === 1) {
    return [...lockPms][0];
  }

  try {
    const loaded = readManifest(root);
    const fromManifest = normalizeJsPm(loaded.manifest?.dimensions?.packageManager);
    if (fromManifest) return fromManifest;
  } catch {
    // Ignore unrelated/uninitialized manifest errors when running package check.
  }

  return 'npm';
}

function formatInfoSummary(manifest, root) {
  const lines = [
    `Workspace: ${root}`,
    `Schema Version: ${manifest.schemaVersion ?? 1}`,
    `Project Type: ${manifest.projectType}`,
    `Generation Mode: ${manifest.generationMode ?? manifest.mode ?? 'ai-only'}`,
    `Profile: ${manifest.profile ?? 'personal'}`,
    `Clients: ${(manifest.clients || []).join(', ')}`,
    `Managed AI Files: ${Object.keys(manifest.managed || {}).length}`,
    `Scaffolded Files: ${(manifest.scaffolded || []).length}`,
  ];
  if (manifest.updatedAt) lines.push(`Updated: ${manifest.updatedAt}`);
  return `${lines.join('\n')}\n`;
}

/**
 * Validates and runs `scripts.check` in a target repository with an explicit trust notice.
 *
 * @param {{ parsed: object, io?: object }} ctx Command execution context.
 * @returns {number} CLI exit code.
 */
export function runCheckCommand({ parsed, io = {} }) {
  const flags = parsed?.flags ?? {};
  const target = parsed?.target ?? '.';
  const { root } = validateTargetRoot(target, 'check');

  const pkgPath = safePath(root, 'package.json');
  const pkgRes = readFileNoFollow(pkgPath, { maxBytes: MAX_DETECT_BYTES });
  if (!pkgRes.exists) {
    throw new Error('No package.json found in target directory.');
  }
  const pkg = parseJsonSafe(pkgRes.content, 'package.json');
  assertSafeObject(pkg, 'package.json');

  const checkScript = pkg.scripts?.check;
  if (typeof checkScript !== 'string' || checkScript.trim().length === 0) {
    throw new Error('package.json is missing a non-empty "scripts.check" entry.');
  }

  const pm = resolveCheckPackageManager(root, pkg, flags);
  const trimmedCmd = checkScript.trim();

  if (flags.json && flags.dryRun) {
    writeStdout(
      io,
      formatJson({
        dryRun: true,
        packageManager: pm,
        command: `${pm} run check`,
        script: trimmedCmd,
        root,
      }),
    );
    return EXIT.OK;
  }

  writeStdout(io, `Running target script "check": ${trimmedCmd} in ${root}\n`);
  if (flags.dryRun) {
    return EXIT.OK;
  }

  const execFn = io.execCommand ?? execCommand;
  const execOpts = {
    ...(io.env ? { env: io.env } : {}),
    ...(io.stdio ? { stdio: io.stdio } : {}),
  };
  execFn(pm, ['run', 'check'], fs.realpathSync(root), execOpts);
  return EXIT.OK;
}

/**
 * Prints `.agentic/manifest.json` or `{ status: "not initialized" }` for a workspace.
 *
 * @param {{ parsed: object, io?: object }} ctx Command execution context.
 * @returns {number} CLI exit code.
 */
export function runInfoCommand({ parsed, io = {} }) {
  const flags = parsed?.flags ?? {};
  const target = parsed?.target ?? '.';
  const { root } = validateTargetRoot(target, 'info');
  const loaded = readManifest(root);

  if (!loaded.exists) {
    writeStdout(io, formatJson({ status: 'not initialized' }));
    return EXIT.OK;
  }

  if (flags.pretty && !flags.json) {
    writeStdout(io, formatInfoSummary(loaded.manifest, root));
    return EXIT.OK;
  }

  writeStdout(io, formatJson(loaded.manifest));
  return EXIT.OK;
}
