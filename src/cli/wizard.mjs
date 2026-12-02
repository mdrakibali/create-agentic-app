/**
 * Conditional interactive TTY wizard orchestrator for create and init.
 * @module cli/wizard
 */

import path from 'node:path';
import { DIMENSION_KEYS } from '../catalog/dimensions.mjs';
import { PROJECT_TYPE_META, normalizeProjectType } from '../catalog/project-types.mjs';
import { MAX_MANIFEST_BYTES } from '../constants.mjs';
import { assertSafeObject } from '../core/manifest.mjs';
import { detectRepository, detectionToPartialConfig } from '../detect/index.mjs';
import { applyProfileDefaults } from '../presets/builtin-profiles.mjs';
import { listProfiles, loadProfile } from '../presets/profile-store.mjs';
import { readFileNoFollow } from '../utils/fs-safe.mjs';
import { parseJsonSafe } from '../utils/json.mjs';
import { createPrompter, isInteractiveTty } from './prompt-primitives.mjs';
import {
  promptAiAndModules,
  promptConsentConfirm,
  promptCustomizeDimensions,
  promptDetectConfirmation,
  promptProfileAndMode,
  promptProjectName,
  promptProjectType,
} from './wizard-steps.mjs';

function buildNonInteractiveResult(parsed) {
  const flags = parsed.flags ?? {};
  const rawType = flags.projectType ?? flags.template;
  const projectTypeInput = rawType ? normalizeProjectType(rawType) : undefined;
  const modeInput = flags.starter ? 'starter' : flags.mode;

  return {
    targetArg: parsed.target,
    projectTypeInput,
    modeInput,
    profileName: flags.profile,
    detectedReport: null,
    wizardOverrides: null,
    consentInstall: Boolean(flags.install),
    consentGit: Boolean(flags.git),
  };
}

function shouldRunWizard(command, parsed, io) {
  if (command !== 'create' && command !== 'init') {
    return false;
  }
  const flags = parsed.flags ?? {};
  if (!isInteractiveTty(io) || flags.yes) {
    if (command === 'create' && !parsed.target) {
      throw new Error('Supply a project name. See --help.');
    }
    return false;
  }
  if (flags.interactive) {
    return true;
  }
  const hasProjectType = Boolean(flags.projectType || flags.template || flags.config);
  if (command === 'create') {
    return !parsed.target || !hasProjectType;
  }
  return !hasProjectType || Boolean(flags.detect);
}

function loadWizardFileConfig(flags) {
  if (!flags?.config) return null;
  const res = readFileNoFollow(path.resolve(flags.config), { maxBytes: MAX_MANIFEST_BYTES });
  if (!res.exists) throw new Error(`config not found: ${flags.config}`);
  return assertSafeObject(parseJsonSafe(res.content, 'config'), 'config');
}

function resolveBaselineLayer(projectType, profileObj, detectedPartial, fileConfig, flags) {
  const base = applyProfileDefaults(projectType, profileObj);
  const dimensions = { ...base.dimensions };
  for (const partial of [detectedPartial, fileConfig]) {
    if (!partial?.dimensions) continue;
    for (const dim of DIMENSION_KEYS) {
      if (partial.dimensions[dim] !== undefined) dimensions[dim] = partial.dimensions[dim];
    }
  }
  for (const dim of DIMENSION_KEYS) {
    if (flags[dim] !== undefined) dimensions[dim] = flags[dim];
  }
  if (flags.pm !== undefined) dimensions.packageManager = flags.pm;

  const optionalModules = {
    ...base.optionalModules,
    ...(detectedPartial?.optionalModules ?? {}),
    ...(fileConfig?.optionalModules ?? {}),
  };
  if (flags.experimental !== undefined) optionalModules.experimental = flags.experimental;
  if (flags.figma !== undefined) optionalModules.figmaMcp = flags.figma;
  if (flags.hooks !== undefined) optionalModules.hooks = flags.hooks;
  if (flags.hono !== undefined) optionalModules.honoAdapter = flags.hono;
  if (flags.noCi) optionalModules.ci = false;

  const clients = fileConfig?.clients?.length
    ? fileConfig.clients
    : detectedPartial?.clients?.length ? detectedPartial.clients : base.clients;
  return { dimensions, optionalModules, clients };
}

/**
 * Runs the 7-step interactive wizard only when TTY and required inputs/flags permit.
 *
 * @param {object} params Wizard orchestration inputs.
 * @returns {Promise<object>} Normalized target, wizard overrides, and consent booleans.
 */
export async function runConditionalWizard({
  command,
  parsed,
  io = {},
  detectFn = detectRepository,
  listProfilesFn = listProfiles,
  loadProfileFn = loadProfile,
} = {}) {
  const flags = parsed?.flags ?? {};
  if (!shouldRunWizard(command, parsed, io)) {
    return buildNonInteractiveResult(parsed);
  }

  const fileConfig = loadWizardFileConfig(flags);
  const prompter = createPrompter(io);
  try {
    const mergedFlags = fileConfig?.projectType && !flags.projectType && !flags.template
      ? { ...flags, projectType: fileConfig.projectType }
      : flags;
    const targetArg = await promptProjectName(prompter, command, parsed.target);
    const chosenType = await promptProjectType(prompter, mergedFlags);

    const { detectedReport, accepted, rejected } = await promptDetectConfirmation(prompter, {
      command,
      projectType: chosenType,
      targetArg,
      flags,
      detectFn,
    });

    const detectedPartial = accepted ? detectionToPartialConfig(detectedReport) : null;
    const effectiveType =
      accepted && chosenType === 'existing-project' && detectedReport?.projectType
        ? detectedReport.projectType
        : chosenType;

    const effectiveProfileFlags = fileConfig?.profile && !flags.profile ? { ...flags, profile: fileConfig.profile } : flags;
    const { profileName, profileObj, modeInput } = await promptProfileAndMode(prompter, {
      command,
      projectType: effectiveType,
      detectedAccepted: accepted,
      flags: effectiveProfileFlags,
      listProfilesFn,
      loadProfileFn,
    });

    const meta = PROJECT_TYPE_META[effectiveType];
    const hasUiBranch = effectiveType === 'existing-project' ? rejected : meta.hasUiBranch;
    const hasDataBranch = effectiveType === 'existing-project' ? rejected : meta.hasDataBranch;
    const baseline = resolveBaselineLayer(effectiveType, profileObj, detectedPartial, fileConfig, flags);

    const { dimensions, customTechnologies, experimentalConfirmed } =
      await promptCustomizeDimensions(prompter, {
        projectType: effectiveType,
        hasUiBranch,
        hasDataBranch,
        rejectedDetect: rejected,
        baselineDims: baseline.dimensions,
        baselineOptional: baseline.optionalModules,
        flags,
      });

    const { clients, optionalModules } = await promptAiAndModules(prompter, {
      hasUiBranch,
      modeInput,
      baselineClients: baseline.clients,
      baselineOptional: {
        ...baseline.optionalModules,
        ...(experimentalConfirmed ? { experimental: true } : {}),
      },
      flags,
    });

    const { consentGit, consentInstall } = await promptConsentConfirm(prompter, {
      command,
      modeInput,
      packageManager: dimensions.packageManager,
      flags,
    });

    return {
      targetArg,
      projectTypeInput: effectiveType,
      modeInput,
      profileName,
      detectedReport,
      wizardOverrides: {
        projectType: effectiveType,
        generationMode: modeInput,
        clients,
        dimensions,
        optionalModules,
        ...(customTechnologies ? { customTechnologies } : {}),
      },
      consentInstall,
      consentGit,
    };
  } finally {
    prompter.close();
  }
}
