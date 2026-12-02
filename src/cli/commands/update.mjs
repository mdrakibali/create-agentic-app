import path from 'node:path';
import { EXIT } from '../../constants.mjs';
import { assertCompatibleConfig } from '../../core/compat.mjs';
import { executeApply } from '../../core/engine.mjs';
import {
  buildManifestV2,
  normalizeLegacyManifest,
  readManifest,
} from '../../core/manifest.mjs';
import { resolveConfig } from '../../core/schema.mjs';
import { getBuiltinProfile } from '../../presets/builtin-profiles.mjs';
import { validateTargetRoot } from '../../utils/fs-safe.mjs';
import { parseCommaList } from '../../utils/text.mjs';
import { writeStdout } from '../output.mjs';
import {
  composeGenerationOutputs,
  emitApplyOutput,
  pickSafeProjectName,
} from './create.mjs';
import { resolveProfileByName } from './profile.mjs';

function extractLegacyOptionalModules(prevNorm) {
  if (prevNorm.optionalModules) return prevNorm.optionalModules;
  const legacyOpts = prevNorm.options;
  if (!legacyOpts || typeof legacyOpts !== 'object') return undefined;
  return {
    ...(legacyOpts.hono !== undefined ? { honoAdapter: Boolean(legacyOpts.hono) } : {}),
    ...(legacyOpts.figma !== undefined ? { figmaMcp: Boolean(legacyOpts.figma) } : {}),
    ...(legacyOpts.ci !== undefined ? { ci: Boolean(legacyOpts.ci) } : {}),
  };
}

function resolveUpdateProfile(prevNorm, hasV2Dimensions, io) {
  const profileName = prevNorm.profile ?? (!hasV2Dimensions ? 'personal' : undefined);
  if (!profileName) {
    return { profileName: undefined, profileObj: undefined };
  }
  const builtin = getBuiltinProfile(profileName);
  if (builtin) {
    return { profileName: builtin.name, profileObj: builtin };
  }
  try {
    const custom = resolveProfileByName(profileName, io);
    return { profileName: custom.name ?? profileName, profileObj: custom };
  } catch {
    return {
      profileName,
      profileObj: { ...getBuiltinProfile('minimal'), name: profileName },
    };
  }
}

function resolveAddedClients(flags) {
  const raw = flags.addClients ?? flags.addClient ?? flags['add-client'];
  if (raw === undefined) return [];
  return Array.isArray(raw) ? raw : parseCommaList(raw, 'add-client');
}

/**
 * Executes `agentic update [dir]` to safely regenerate unmodified AI files and migrate v1 manifests.
 *
 * @param {{ parsed: object, io?: object }} ctx Command execution context.
 * @returns {number} CLI exit code (`0` on success, `2` when user-edited/existing files conflict).
 */
export function runUpdateCommand({ parsed, io = {} }) {
  const flags = parsed?.flags ?? {};
  const target = parsed?.target ?? '.';
  const { root } = validateTargetRoot(target, 'update');

  const loaded = readManifest(root);
  if (!loaded.exists) {
    throw new Error('No .agentic/manifest.json found. Run init or create first.');
  }

  const { manifest: prevNorm, isLegacy, migratedPaths } = normalizeLegacyManifest(loaded.manifest);
  const addedClients = resolveAddedClients(flags);
  const nextClients = [...new Set([...prevNorm.clients, ...addedClients])];

  const hasV2Dimensions = Boolean(
    prevNorm.dimensions && Object.keys(prevNorm.dimensions).length > 0,
  );
  const { profileName, profileObj } = resolveUpdateProfile(prevNorm, hasV2Dimensions, io);
  const optionalModules = extractLegacyOptionalModules(prevNorm);

  const storedConfig = {
    projectType: prevNorm.projectType,
    clients: nextClients,
    ...(hasV2Dimensions ? { dimensions: prevNorm.dimensions } : {}),
    ...(optionalModules ? { optionalModules } : {}),
    ...(prevNorm.conventions ? { conventions: prevNorm.conventions } : {}),
    ...(prevNorm.customTechnologies?.length
      ? { customTechnologies: prevNorm.customTechnologies }
      : {}),
  };

  const config = resolveConfig({
    command: 'update',
    projectName: pickSafeProjectName(prevNorm.projectName ?? path.basename(root)),
    projectTypeInput: prevNorm.projectType,
    modeInput: 'ai-only',
    profileObj,
    profileName,
    fileConfig: storedConfig,
  });

  const compat = assertCompatibleConfig(config);
  const { aiFiles } = composeGenerationOutputs(config, { compat, includeApp: false });
  const result = executeApply(root, {
    appFiles: {},
    aiFiles,
    update: true,
    dry: Boolean(flags.dryRun),
    force: Boolean(flags.force),
    backup: flags.backup !== false,
    previous: prevNorm,
    buildManifest: ({ managed, scaffolded, previous }) =>
      buildManifestV2({ command: 'update', config, managed, scaffolded, previous }),
  });

  if (isLegacy && !flags.json) {
    writeStdout(
      io,
      `Migrated legacy manifest to v2 (${migratedPaths.length} non-AI path(s) moved to scaffolded).\n`,
    );
  }

  emitApplyOutput(io, {
    command: 'update',
    root,
    config,
    compat,
    result,
    flags,
    extra: { isLegacy, migratedPaths },
  });

  return result.conflicts.length > 0 && !flags.force ? EXIT.CONFLICT : EXIT.OK;
}
