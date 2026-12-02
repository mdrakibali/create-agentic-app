/**
 * Upfront CLI invocation validation before any disk reads or mutations.
 * @module cli/validate
 */

import { PROFILE_NAME_RE, WINDOWS_RESERVED_RE } from '../constants.mjs';
import { SUPPORTED_CLIENTS, isSupportedClient } from '../catalog/clients.mjs';
import {
  DIMENSION_KEYS,
  isValidDimensionValue,
  listDimensionChoices,
} from '../catalog/dimensions.mjs';
import {
  GENERATION_MODES,
  PROJECT_TYPES,
  normalizeProjectType,
} from '../catalog/project-types.mjs';
import { normalizeCustomTechItem, parseCommaList } from '../utils/text.mjs';
import { COMMANDS, PROFILE_SUBCOMMANDS } from './parser.mjs';

const DIMENSION_FLAGS = [
  'language', 'lang', 'runtime', 'framework', 'architecture', 'arch',
  'styling', 'ui', 'state', 'server-state', 'database', 'db',
  'db-provider', 'orm', 'auth', 'testing', 'deployment', 'deploy',
  'pm', 'custom-tech', 'custom',
];
const OUTPUT_FLAGS = ['json', 'pretty', 'quiet'];
const FLOW_FLAGS = ['yes', 'interactive', 'dry-run', 'force', 'backup'];
const MODULE_FLAGS = ['hono', 'figma', 'experimental', 'hooks', 'no-ci'];

/** Allowed raw flag names per top-level command. */
export const ALLOWED_FLAGS_BY_COMMAND = Object.freeze({
  create: Object.freeze([
    'project-type', 'template', 'mode', 'starter', 'profile', 'config',
    ...DIMENSION_FLAGS, 'clients', ...MODULE_FLAGS, 'install', 'git',
    ...FLOW_FLAGS, ...OUTPUT_FLAGS,
  ]),
  init: Object.freeze([
    'project-type', 'template', 'mode', 'agents-only', 'profile', 'config', 'detect',
    ...DIMENSION_FLAGS, 'clients', ...MODULE_FLAGS, ...FLOW_FLAGS, ...OUTPUT_FLAGS,
  ]),
  update: Object.freeze([
    'add-client', 'dry-run', 'force', 'backup', 'yes', ...OUTPUT_FLAGS,
  ]),
  detect: Object.freeze([...OUTPUT_FLAGS]),
  doctor: Object.freeze([...OUTPUT_FLAGS]),
  check: Object.freeze(['pm', 'dry-run', ...OUTPUT_FLAGS]),
  info: Object.freeze([...OUTPUT_FLAGS]),
  profile: Object.freeze([
    'config', 'mode', 'starter', 'clients', ...DIMENSION_FLAGS, ...MODULE_FLAGS,
    'force', 'yes', 'interactive', 'dry-run', ...OUTPUT_FLAGS,
  ]),
});

/** Package managers that can execute `check` scripts directly. */
export const RUNNABLE_PMS = new Set(['npm', 'pnpm', 'yarn', 'bun']);

function validateFlagMatrix(command, providedFlags) {
  if (!COMMANDS.includes(command)) {
    throw new Error(`Unknown command "${String(command)}".`);
  }
  const allowed = new Set(ALLOWED_FLAGS_BY_COMMAND[command]);
  for (const flagName of providedFlags) {
    if (!allowed.has(flagName)) {
      throw new Error(`Flag --${flagName} is not supported by command "${command}".`);
    }
  }
}

function validateProfileCommand(parsed) {
  const sub = parsed.profileSubcommand;
  if (!sub || !PROFILE_SUBCOMMANDS.includes(sub)) {
    throw new Error(
      `Invalid profile subcommand "${String(sub ?? '')}". Expected: ${PROFILE_SUBCOMMANDS.join(', ')}.`,
    );
  }
  if (sub === 'list' && parsed.target !== undefined) {
    throw new Error('"profile list" does not accept a positional argument.');
  }
  if (['show', 'save', 'delete'].includes(sub) && !parsed.target) {
    throw new Error(`"profile ${sub}" requires a profile name.`);
  }
  if (sub === 'validate' && !parsed.target && !parsed.flags.config) {
    throw new Error('"profile validate" requires a profile name or --config path.');
  }
}

function validateProjectTypeFlags(flags, providedFlags) {
  const hasPt = providedFlags.has('project-type') || flags.projectType !== undefined;
  const hasTpl = providedFlags.has('template') || flags.template !== undefined;
  let ptCanonical = null;
  let tplCanonical = null;

  if (hasPt) {
    ptCanonical = normalizeProjectType(flags.projectType);
    if (!ptCanonical) {
      throw new Error(
        `Unknown --project-type "${String(flags.projectType)}". Valid: ${PROJECT_TYPES.join(', ')}.`,
      );
    }
  }
  if (hasTpl) {
    tplCanonical = normalizeProjectType(flags.template);
    if (!tplCanonical) {
      throw new Error(
        `Unknown --template "${String(flags.template)}". Valid: ${PROJECT_TYPES.join(', ')}.`,
      );
    }
  }
  if (ptCanonical && tplCanonical && ptCanonical !== tplCanonical) {
    throw new Error(
      `Conflicting flags: --project-type (${ptCanonical}) and --template (${tplCanonical}) differ.`,
    );
  }
}

function validateModeFlags(command, flags, providedFlags) {
  if (flags.starter && flags.mode && flags.mode !== 'starter') {
    throw new Error('Conflicting flags: --starter cannot be combined with a different --mode.');
  }
  if (providedFlags.has('mode') || flags.mode !== undefined) {
    if (!GENERATION_MODES.includes(flags.mode)) {
      throw new Error(
        `Invalid --mode "${String(flags.mode)}". Valid: ${GENERATION_MODES.join(', ')}.`,
      );
    }
    if (command === 'init' && flags.mode !== 'ai-only') {
      throw new Error('Command "init" only supports generation mode "ai-only".');
    }
  }
}

function validateClientFlags(flags, providedFlags) {
  const checks = [
    ['clients', flags.clients, providedFlags.has('clients')],
    ['add-client', flags.addClient, providedFlags.has('add-client')],
  ];
  for (const [label, raw, wasProvided] of checks) {
    if (!wasProvided && raw === undefined) {
      continue;
    }
    for (const client of parseCommaList(raw, label)) {
      if (!isSupportedClient(client)) {
        throw new Error(
          `Unknown AI client "${client}". Supported: ${SUPPORTED_CLIENTS.join(', ')}.`,
        );
      }
    }
  }
}

function validateDimensionAndExtraFlags(command, flags, providedFlags) {
  if (providedFlags.has('pm') || flags.pm !== undefined) {
    if (!isValidDimensionValue('packageManager', flags.pm)) {
      throw new Error(`Invalid package manager "${String(flags.pm)}".`);
    }
    if (command === 'check' && !RUNNABLE_PMS.has(flags.pm)) {
      throw new Error(
        `Command "check" requires a runnable package manager (npm, pnpm, yarn, bun), got "${flags.pm}".`,
      );
    }
  }
  for (const dim of DIMENSION_KEYS) {
    if (dim === 'packageManager' || flags[dim] === undefined) {
      continue;
    }
    if (!isValidDimensionValue(dim, flags[dim])) {
      const allowed = listDimensionChoices(dim).map((entry) => entry.id).join(', ');
      throw new Error(`Invalid value "${String(flags[dim])}" for ${dim}. Allowed: ${allowed}.`);
    }
  }
  if (providedFlags.has('custom-tech') || providedFlags.has('custom') || flags.custom !== undefined) {
    for (const entry of parseCommaList(flags.custom, 'custom-tech')) {
      normalizeCustomTechItem(entry);
    }
  }
  if (providedFlags.has('config') || flags.config !== undefined) {
    if (typeof flags.config !== 'string' || !flags.config.trim() || flags.config.includes('\0')) {
      throw new Error('Invalid --config path.');
    }
  }
  if (providedFlags.has('profile') || flags.profile !== undefined) {
    const valid =
      typeof flags.profile === 'string' &&
      PROFILE_NAME_RE.test(flags.profile) &&
      !WINDOWS_RESERVED_RE.test(flags.profile);
    if (!valid) {
      throw new Error(`Invalid profile name "${String(flags.profile)}".`);
    }
  }
  if (flags.yes && flags.interactive) {
    throw new Error('Cannot combine --yes and --interactive.');
  }
}

/**
 * Validates a parsed CLI invocation upfront before reading manifests or writing disk.
 */
export function validateParsedInvocation(parsed) {
  if (!parsed || typeof parsed !== 'object') {
    throw new TypeError('validateParsedInvocation expects a parsed CLI object.');
  }
  if (parsed.action === 'help' || parsed.action === 'version') {
    return parsed;
  }

  const providedFlags = parsed.providedFlags ?? new Set();
  const flags = parsed.flags ?? {};

  validateFlagMatrix(parsed.command, providedFlags);
  if (parsed.command === 'profile') {
    validateProfileCommand(parsed);
  }
  validateProjectTypeFlags(flags, providedFlags);
  validateModeFlags(parsed.command, flags, providedFlags);
  validateClientFlags(flags, providedFlags);
  validateDimensionAndExtraFlags(parsed.command, flags, providedFlags);

  return parsed;
}
