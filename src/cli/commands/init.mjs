import path from 'node:path';
import { EXIT } from '../../constants.mjs';
import { assertCompatibleConfig } from '../../core/compat.mjs';
import { executeApply } from '../../core/engine.mjs';
import { buildManifestV2, readManifest } from '../../core/manifest.mjs';
import { resolveConfig } from '../../core/schema.mjs';
import { detectRepository, detectionToPartialConfig } from '../../detect/index.mjs';
import { validateTargetRoot } from '../../utils/fs-safe.mjs';
import {
  composeGenerationOutputs,
  emitApplyOutput,
  pickSafeProjectName,
  resolveRequestedProfile,
  toSchemaFlags,
} from './create.mjs';
import { readSafeJsonFile } from './profile.mjs';

/**
 * Executes `agentic init [dir]` to add AI-only configuration inside an existing workspace.
 *
 * @param {{ parsed: object, wizardResult?: object, io?: object }} ctx Command execution context.
 * @returns {number} CLI exit code (`0` on success, `2` when pre-existing files conflict).
 */
export function runInitCommand({ parsed, wizardResult = {}, io = {} }) {
  const flags = parsed?.flags ?? {};
  const target = wizardResult.targetArg ?? parsed?.target ?? '.';
  const { root } = validateTargetRoot(target, 'init');

  if (readManifest(root).exists) {
    throw new Error('Already initialized. Run update instead.');
  }

  const fileConfig = flags.config ? readSafeJsonFile(flags.config, 'config') : null;
  const { profileName, profileObj } = resolveRequestedProfile({
    wizard: wizardResult,
    flags,
    fileConfig,
    io,
  });

  const hasExplicitType = Boolean(
    wizardResult.projectTypeInput ??
      wizardResult.wizardOverrides?.projectType ??
      flags.projectType ??
      flags.template ??
      fileConfig?.projectType ??
      fileConfig?.template,
  );
  const detection =
    wizardResult.detectedReport ??
    (flags.detect || !hasExplicitType ? detectRepository(root) : null);

  const config = resolveConfig({
    command: 'init',
    projectName: pickSafeProjectName(path.basename(root)),
    projectTypeInput: wizardResult.projectTypeInput ?? flags.projectType ?? flags.template,
    modeInput: wizardResult.modeInput ?? (flags.starter ? 'starter' : flags.mode) ?? 'ai-only',
    profileObj,
    profileName,
    detectedPartial: detection ? detectionToPartialConfig(detection) : null,
    fileConfig,
    flags: toSchemaFlags(flags),
    wizardOverrides: wizardResult.wizardOverrides,
  });

  const compat = assertCompatibleConfig(config);
  const { aiFiles } = composeGenerationOutputs(config, {
    compat,
    detection,
    includeApp: false,
  });

  const result = executeApply(root, {
    appFiles: {},
    aiFiles,
    init: true,
    dry: Boolean(flags.dryRun),
    force: Boolean(flags.force),
    backup: flags.backup !== false,
    buildManifest: ({ managed, scaffolded }) =>
      buildManifestV2({ command: 'init', config, managed, scaffolded }),
  });

  emitApplyOutput(io, { command: 'init', root, config, compat, result, flags });
  return result.conflicts.length > 0 && !flags.force ? EXIT.CONFLICT : EXIT.OK;
}
