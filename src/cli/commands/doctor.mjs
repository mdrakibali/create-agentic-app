import { CLIENT_META } from '../../catalog/clients.mjs';
import { EXIT, MAX_MANIFEST_BYTES } from '../../constants.mjs';
import { normalizeLegacyManifest, readManifest } from '../../core/manifest.mjs';
import {
  readFileNoFollow,
  safePath,
  statRegularFileNoFollow,
  validateTargetRoot,
} from '../../utils/fs-safe.mjs';
import { formatJson } from '../../utils/json.mjs';
import { sha256 } from '../../utils/text.mjs';
import { formatDoctorSummary, writeStdout } from '../output.mjs';

function classifyPathError(err) {
  if (err?.code === 'ELOOP') return 'symlink';
  if (err?.code === 'EISDIR') return 'dir';
  return 'other';
}

function inspectManagedFiles(root, managed) {
  const missing = [];
  const invalid = [];
  const modified = [];

  for (const [rel, expectedHash] of Object.entries(managed || {})) {
    let filePath;
    try {
      filePath = safePath(root, rel);
    } catch (err) {
      const kind = classifyPathError(err);
      missing.push(rel);
      invalid.push({ path: rel, kind, reason: err.message });
      continue;
    }

    const kind = statRegularFileNoFollow(filePath);
    if (kind !== 'file') {
      missing.push(rel);
      invalid.push({ path: rel, kind, reason: `Expected regular file, found ${kind}.` });
      continue;
    }

    const readRes = readFileNoFollow(filePath, {
      encoding: null,
      maxBytes: MAX_MANIFEST_BYTES,
    });
    if (!readRes.exists) {
      missing.push(rel);
      invalid.push({ path: rel, kind: 'missing', reason: 'File no longer exists.' });
      continue;
    }

    if (sha256(readRes.content) !== expectedHash) {
      modified.push(rel);
    }
  }

  return { missing, invalid, modified };
}

function collectDoctorWarnings(root, manifest, missing, modified, isLegacy, migratedPaths) {
  const warnings = [];
  if (isLegacy) {
    warnings.push(
      migratedPaths.length > 0
        ? `Legacy manifest detected: ${migratedPaths.length} non-AI path(s) moved to scaffolded; run \`agentic update\`.`
        : 'Legacy v1 manifest detected; run `agentic update` to upgrade to schemaVersion 2.',
    );
  }

  const missingSet = new Set(missing);
  if (
    manifest.clients.includes('claude') &&
    Object.hasOwn(manifest.managed, 'CLAUDE.md') &&
    !missingSet.has('CLAUDE.md')
  ) {
    const claudeRes = readFileNoFollow(safePath(root, 'CLAUDE.md'), {
      maxBytes: MAX_MANIFEST_BYTES,
    });
    if (claudeRes.exists && !claudeRes.content.includes('@AGENTS.md')) {
      warnings.push('CLAUDE.md is missing @AGENTS.md import; Claude Code may skip root rules.');
    }
  }

  if (Object.hasOwn(manifest.managed, 'AGENTS.md') && !missingSet.has('AGENTS.md')) {
    const agentsRes = readFileNoFollow(safePath(root, 'AGENTS.md'), {
      encoding: null,
      maxBytes: MAX_MANIFEST_BYTES,
    });
    if (agentsRes.exists) {
      const caps = manifest.clients
        .map((id) => CLIENT_META[id]?.maxInstructionBytes)
        .filter((n) => typeof n === 'number' && n > 0);
      const minCap = caps.length > 0 ? Math.min(...caps) : null;
      if (minCap && agentsRes.content.length > minCap) {
        warnings.push(
          `AGENTS.md (${agentsRes.content.length} bytes) exceeds client cap (${minCap} bytes).`,
        );
      }
    }
  }

  if (modified.length > 0) {
    warnings.push(
      `${modified.length} managed AI file(s) locally modified (preserved on update).`,
    );
  }
  return warnings;
}

/**
 * Validates managed AI/doc files without failing on user-edited app files.
 *
 * @param {{ parsed: object, io?: object }} ctx Command execution context.
 * @returns {number} CLI exit code (`0` when healthy, `1` when managed files are missing/unsafe).
 */
export function runDoctorCommand({ parsed, io = {} }) {
  const flags = parsed?.flags ?? {};
  const target = parsed?.target ?? '.';
  const { root } = validateTargetRoot(target, 'doctor');

  const loaded = readManifest(root);
  if (!loaded.exists) {
    throw new Error('No .agentic/manifest.json found. Run agentic init or create first.');
  }

  const { manifest, isLegacy, migratedPaths } = normalizeLegacyManifest(loaded.manifest);
  const { missing, invalid, modified } = inspectManagedFiles(root, manifest.managed);
  const warnings = collectDoctorWarnings(
    root,
    manifest,
    missing,
    modified,
    isLegacy,
    migratedPaths,
  );

  const report = {
    ok: missing.length === 0,
    nodeVersion: process.version,
    root,
    projectType: manifest.projectType,
    generationMode: manifest.generationMode ?? manifest.mode ?? 'ai-only',
    clients: manifest.clients,
    trackedCount: Object.keys(manifest.managed || {}).length,
    scaffoldedCount: manifest.scaffolded.length,
    missing,
    invalid,
    modified,
    warnings,
    isLegacy,
    migratedPaths,
  };

  if (flags.json) {
    writeStdout(io, formatJson(report));
  } else {
    writeStdout(io, formatDoctorSummary(report));
  }

  return missing.length > 0 ? EXIT.ERROR : EXIT.OK;
}
