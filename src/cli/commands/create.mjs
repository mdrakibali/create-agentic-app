import fs from 'node:fs';
import path from 'node:path';
import { generateAiFiles } from '../../adapters/index.mjs';
import { EXIT, PROJECT_NAME_RE, WINDOWS_RESERVED_RE } from '../../constants.mjs';
import { assertCompatibleConfig } from '../../core/compat.mjs';
import { executeApply } from '../../core/engine.mjs';
import { buildManifestV2 } from '../../core/manifest.mjs';
import { resolveConfig } from '../../core/schema.mjs';
import { detectRepository, detectionToPartialConfig } from '../../detect/index.mjs';
import { composePackPlan } from '../../packs/composer.mjs';
import { buildAiIr } from '../../packs/ir.mjs';
import { generateScaffoldFiles } from '../../scaffolds/index.mjs';
import { execCommand } from '../../utils/exec.mjs';
import { validateTargetRoot } from '../../utils/fs-safe.mjs';
import { formatJson } from '../../utils/json.mjs';
import { formatApplySummary, writeStdout } from '../output.mjs';
import { readSafeJsonFile, resolveProfileByName } from './profile.mjs';

/** Return a valid lowercase project slug or undefined for non-slug directory names. */
export function pickSafeProjectName(name) {
  if (typeof name !== 'string') return undefined;
  return PROJECT_NAME_RE.test(name) && !WINDOWS_RESERVED_RE.test(name) ? name : undefined;
}

/** Adapt normalized parser flags to optional keys expected by core/schema.mjs. */
export function toSchemaFlags(flags = {}) {
  if (!flags || typeof flags !== 'object') return flags;
  if (flags.noCi === true && flags['no-ci'] === undefined) {
    return { ...flags, 'no-ci': true };
  }
  return flags;
}

/** Normalize PackPlan rows to the shape consumed by buildAiIr and doc builders. */
export function toIrPackRows(packRows) {
  return (packRows ?? []).map((row) => ({
    ...row,
    label: row.label ?? row.name ?? row.id,
    value:
      row.value ??
      (typeof row.id === 'string' && row.id.includes(':')
        ? row.id.split(':').slice(1).join(':')
        : row.id),
    notes: row.notes ?? row.description ?? '',
  }));
}

/** Resolve an optional profile object and canonical name from wizard, flags, or config. */
export function resolveRequestedProfile({ wizard = {}, flags = {}, fileConfig = null, io = {} }) {
  const requested = wizard.profileName ?? flags.profile ?? fileConfig?.profile;
  if (!requested) {
    return { profileName: undefined, profileObj: undefined };
  }
  const profileObj = resolveProfileByName(requested, io);
  return { profileName: profileObj.name ?? requested, profileObj };
}

/** Compose PackPlan, AiIr, AI files, and optional app scaffold files. */
export function composeGenerationOutputs(
  config,
  { compat, detection = null, includeApp = false } = {},
) {
  const packPlan = composePackPlan(config);
  const ir = buildAiIr(config, {
    compat,
    detection,
    packRows: toIrPackRows(packPlan.packRows),
  });
  const aiFiles = generateAiFiles(ir);
  const appFiles = includeApp ? generateScaffoldFiles(config, { packPlan, detection }) : {};
  return { packPlan, ir, aiFiles, appFiles };
}

/** Write structured JSON or human-readable apply summary output. */
export function emitApplyOutput(
  io,
  { command, root, config, compat, result, flags = {}, extra = {} },
) {
  if (flags.json) {
    writeStdout(
      io,
      formatJson({
        command,
        root,
        projectType: config.projectType,
        generationMode: config.generationMode,
        profile: config.profileName,
        clients: config.clients,
        warnings: compat?.warnings ?? [],
        ...extra,
        ...result,
      }),
    );
    return;
  }

  writeStdout(io, formatApplySummary({ command, root, config, compat, result }));
}

function runPostCreateConsentActions({ root, config, flags, wizard, io }) {
  if (flags.dryRun || config.generationMode === 'ai-only') return;
  const wantsGit = Boolean(flags.git || wizard.consentGit);
  const wantsInstall = Boolean(flags.install || wizard.consentInstall);
  if (!wantsGit && !wantsInstall) return;

  const realRoot = fs.realpathSync(root);
  const execFn = io.execCommand ?? execCommand;
  const execOpts = {
    ...(io.env ? { env: io.env } : {}),
    ...(io.stdio ? { stdio: io.stdio } : {}),
  };

  if (wantsGit) {
    execFn('git', ['init'], realRoot, execOpts);
  }
  if (wantsInstall) {
    const pm = config.dimensions.packageManager;
    const runnablePm = pm === 'none' || pm === 'custom' ? 'npm' : pm;
    execFn(runnablePm, ['install'], realRoot, execOpts);
  }
}

/** Execute `agentic create <dir>` to scaffold a new workspace and AI files. */
export function runCreateCommand({ parsed, wizardResult = {}, io = {} }) {
  const flags = parsed?.flags ?? {};
  const target = wizardResult.targetArg ?? parsed?.target;
  const { root, existed } = validateTargetRoot(target, 'create');

  const fileConfig = flags.config ? readSafeJsonFile(flags.config, 'config') : null;
  const { profileName, profileObj } = resolveRequestedProfile({
    wizard: wizardResult,
    flags,
    fileConfig,
    io,
  });
  const detection =
    wizardResult.detectedReport ?? (flags.detect && existed ? detectRepository(root) : null);

  const config = resolveConfig({
    command: 'create',
    projectName: path.basename(root),
    projectTypeInput: wizardResult.projectTypeInput ?? flags.projectType ?? flags.template,
    modeInput: wizardResult.modeInput ?? (flags.starter ? 'starter' : flags.mode),
    profileObj,
    profileName,
    detectedPartial: detection ? detectionToPartialConfig(detection) : null,
    fileConfig,
    flags: toSchemaFlags(flags),
    wizardOverrides: wizardResult.wizardOverrides,
  });

  const compat = assertCompatibleConfig(config);
  const warnings = [...compat.warnings];
  if (config.projectType === 'existing-project' && config.generationMode !== 'ai-only') {
    warnings.push(
      'existing-project skips application scaffolding; use --mode ai-only or run agentic init.',
    );
  }
  const compatWithNotes = { ...compat, warnings };

  const { aiFiles, appFiles } = composeGenerationOutputs(config, {
    compat: compatWithNotes,
    detection,
    includeApp: config.generationMode !== 'ai-only',
  });

  const result = executeApply(root, {
    appFiles,
    aiFiles,
    dry: Boolean(flags.dryRun),
    force: Boolean(flags.force),
    backup: flags.backup !== false,
    buildManifest: ({ managed, scaffolded }) =>
      buildManifestV2({ command: 'create', config, managed, scaffolded }),
  });

  emitApplyOutput(io, {
    command: 'create',
    root,
    config,
    compat: compatWithNotes,
    result,
    flags,
  });
  runPostCreateConsentActions({ root, config, flags, wizard: wizardResult, io });

  return result.conflicts.length > 0 && !flags.force ? EXIT.CONFLICT : EXIT.OK;
}
