/**
 * Conditional interactive wizard step handlers for create and init flows.
 * @module cli/wizard-steps
 */

import path from 'node:path';
import { CLIENT_META, SUPPORTED_CLIENTS } from '../catalog/clients.mjs';
import { getDimensionOption, listDimensionChoices } from '../catalog/dimensions.mjs';
import {
  PROJECT_TYPES,
  PROJECT_TYPE_ALIASES,
  PROJECT_TYPE_META,
  normalizeProjectType,
} from '../catalog/project-types.mjs';
import { validateProjectName } from '../utils/fs-safe.mjs';
import { normalizeCustomTechItem, parseCommaList } from '../utils/text.mjs';
import { formatDetectSummary } from './output.mjs';
import { RUNNABLE_PMS } from './validate.mjs';

const BRANCH_DIMS = {
  core: [['language', 'Language'], ['runtime', 'Runtime'], ['framework', 'Framework'], ['architecture', 'Architecture']],
  ui: [['styling', 'Styling'], ['uiLibrary', 'UI Library'], ['stateManagement', 'Client State'], ['serverState', 'Server State']],
  data: [['database', 'Database'], ['databaseProvider', 'Database Provider'], ['orm', 'ORM / Query Layer'], ['auth', 'Authentication']],
  tail: [['testing', 'Testing'], ['deployment', 'Deployment'], ['packageManager', 'Package Manager']],
};

const MODE_CHOICES = [
  { id: 'architecture', label: 'Architecture layout, configs & AI files' },
  { id: 'starter', label: 'Full runnable starter app, configs & AI files' },
  { id: 'ai-only', label: 'AI instructions, rules, skills & subagents only' },
];

function aliasesForProjectType(pt) {
  return Object.entries(PROJECT_TYPE_ALIASES)
    .filter(([, canonical]) => canonical === pt)
    .map(([alias]) => alias);
}

/** Step 1: Prompts and validates project directory name on `create` when missing. */
export async function promptProjectName(prompter, command, parsedTarget) {
  if (command !== 'create') return parsedTarget ?? '.';
  if (parsedTarget) {
    if (typeof parsedTarget !== 'string' || parsedTarget.includes('\0') || !parsedTarget.trim()) {
      throw new Error('Invalid target directory path.');
    }
    validateProjectName(path.basename(path.resolve(parsedTarget)));
    return parsedTarget;
  }
  return prompter.askText('Project name', { validate: validateProjectName });
}

/** Step 2: Resolves canonical project type when not explicitly given via CLI flags. */
export async function promptProjectType(prompter, flags) {
  const explicit = flags.projectType ?? flags.template;
  if (explicit) return normalizeProjectType(explicit);
  const choices = PROJECT_TYPES.map((id) => ({
    id,
    label: PROJECT_TYPE_META[id].label,
    aliases: aliasesForProjectType(id),
  }));
  return prompter.selectOne('Project type', choices, { defaultIndex: 0 });
}

/** Step 3: Runs read-only stack detection for `existing-project` or `init --detect`. */
export async function promptDetectConfirmation(
  prompter,
  { command, projectType, targetArg, flags, detectFn },
) {
  const shouldDetect = projectType === 'existing-project' || (command === 'init' && Boolean(flags.detect));
  if (!shouldDetect || typeof detectFn !== 'function') {
    return { detectedReport: null, accepted: false, rejected: false };
  }
  let detectedReport = null;
  try {
    detectedReport = detectFn(targetArg || '.');
  } catch (err) {
    if (command === 'create' && /Existing directory required/i.test(err?.message ?? '')) {
      prompter.write('Target directory does not exist yet; skipping detection.');
      return { detectedReport: null, accepted: false, rejected: false };
    }
    throw err;
  }
  prompter.write(formatDetectSummary(detectedReport));
  const accepted = await prompter.confirmYesNo('Accept detected stack?', { defaultYes: true });
  return { detectedReport, accepted, rejected: !accepted };
}

/** Step 4: Selects stack profile and generation mode (init locks `ai-only`). */
export async function promptProfileAndMode(
  prompter,
  { command, projectType, detectedAccepted, flags, listProfilesFn, loadProfileFn },
) {
  let profileName = flags.profile;
  if (!profileName) {
    const choices = listProfilesFn().map((p) => ({ id: p.name, label: p.label ?? p.name }));
    const preferMinimal =
      projectType === 'existing-project' || projectType === 'custom-project' || detectedAccepted;
    const minIdx = choices.findIndex((c) => c.id === 'minimal');
    const defaultIndex = preferMinimal && minIdx !== -1 ? minIdx : 0;
    profileName = await prompter.selectOne('Stack profile', choices, { defaultIndex });
  }
  const profileObj = loadProfileFn(profileName);

  let modeInput;
  if (command === 'init') {
    modeInput = 'ai-only';
  } else if (flags.starter || flags.mode) {
    modeInput = flags.starter ? 'starter' : flags.mode;
  } else {
    modeInput = await prompter.selectOne('Generation mode', MODE_CHOICES, { defaultIndex: 0 });
  }
  return { profileName, profileObj, modeInput };
}

function validateCustomTechInput(raw) {
  if (!raw.trim()) return '';
  for (const item of parseCommaList(raw, 'custom-tech')) normalizeCustomTechItem(item);
  return raw;
}

async function promptBranch(prompter, branchDims, nextDims, flags) {
  for (const [dim, label] of branchDims) {
    if (flags[dim] !== undefined) continue;
    if ((dim === 'databaseProvider' || dim === 'orm') && nextDims.database === 'none') {
      nextDims[dim] = 'none';
      continue;
    }
    const choices = listDimensionChoices(dim);
    const currentIdx = choices.findIndex((c) => c.id === nextDims[dim]);
    nextDims[dim] = await prompter.selectOne(label, choices, {
      defaultIndex: currentIdx >= 0 ? currentIdx : 0,
    });
  }
}

/** Step 5: Conditionally customizes stack dimensions by active branch and confirms experimental tiers. */
export async function promptCustomizeDimensions(
  prompter,
  { projectType, hasUiBranch, hasDataBranch, rejectedDetect, baselineDims, baselineOptional, flags },
) {
  const autoCustomize = projectType === 'custom-project' || rejectedDetect;
  const customize =
    autoCustomize || (await prompter.confirmYesNo('Customize stack dimensions?', { defaultYes: false }));
  if (!customize) {
    return { dimensions: { ...baselineDims }, customTechnologies: undefined, experimentalConfirmed: false };
  }

  const nextDims = { ...baselineDims };
  await promptBranch(prompter, BRANCH_DIMS.core, nextDims, flags);
  if (hasUiBranch) await promptBranch(prompter, BRANCH_DIMS.ui, nextDims, flags);
  if (hasDataBranch) await promptBranch(prompter, BRANCH_DIMS.data, nextDims, flags);
  await promptBranch(prompter, BRANCH_DIMS.tail, nextDims, flags);

  let customTechnologies;
  if (flags.custom === undefined) {
    const rawCustom = await prompter.askText(
      'Custom technologies (comma-separated "Name[:category]", blank to skip)',
      { defaultValue: '', validate: validateCustomTechInput },
    );
    if (rawCustom.trim() !== '') {
      customTechnologies = parseCommaList(rawCustom, 'custom-tech').map(normalizeCustomTechItem);
    }
  }

  let experimentalConfirmed = false;
  const expSelected = Object.entries(nextDims)
    .map(([dim, val]) => ({ dim, opt: getDimensionOption(dim, val) }))
    .filter(({ opt }) => opt?.tier === 'experimental');
  if (expSelected.length > 0 && !flags.experimental && !baselineOptional.experimental) {
    const list = expSelected.map(({ dim, opt }) => `${dim}=${opt.id}`).join(', ');
    const ok = await prompter.confirmYesNo(`Confirm [experimental] selection(s) (${list})?`, { defaultYes: false });
    if (!ok) throw new Error('Experimental options require confirmation (--experimental).');
    experimentalConfirmed = true;
  }

  return { dimensions: nextDims, customTechnologies, experimentalConfirmed };
}

/** Step 6: Selects AI clients and conditional optional modules (Figma only if UI branch). */
export async function promptAiAndModules(
  prompter,
  { hasUiBranch, modeInput, baselineClients, baselineOptional, flags },
) {
  const clients = flags.clients
    ? parseCommaList(flags.clients, 'clients')
    : await prompter.selectMulti(
        'Select AI coding clients',
        SUPPORTED_CLIENTS.map((id) => ({ id, label: CLIENT_META[id].label })),
        { defaults: baselineClients },
      );

  const optionalModules = { ...baselineOptional };
  if (hasUiBranch && flags.figma === undefined) {
    optionalModules.figmaMcp = await prompter.confirmYesNo('Enable optional Figma MCP configuration?', {
      defaultYes: false,
    });
  }
  if (flags.hooks === undefined) {
    optionalModules.hooks = await prompter.confirmYesNo('Enable optional workspace AI hooks?', {
      defaultYes: false,
    });
  }
  if (modeInput !== 'ai-only' && !flags.noCi) {
    optionalModules.ci = await prompter.confirmYesNo('Generate CI workflow?', { defaultYes: true });
  }
  return { clients, optionalModules };
}

/** Step 7: Requests explicit non-defaulted consent for `git init` and `<pm> install`. */
export async function promptConsentConfirm(
  prompter,
  { command, modeInput, packageManager, flags },
) {
  if (command !== 'create' || modeInput === 'ai-only') {
    return { consentGit: Boolean(flags.git), consentInstall: Boolean(flags.install) };
  }
  const consentGit =
    flags.git !== undefined
      ? Boolean(flags.git)
      : await prompter.confirmYesNo('Initialize a Git repository (git init)?', { defaultYes: false });

  const canInstall = RUNNABLE_PMS.has(packageManager);
  const consentInstall =
    flags.install !== undefined
      ? Boolean(flags.install)
      : canInstall
        ? await prompter.confirmYesNo(`Install dependencies now (${packageManager} install)?`, {
            defaultYes: false,
          })
        : false;
  return { consentGit, consentInstall };
}
