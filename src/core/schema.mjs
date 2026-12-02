import { DIMENSION_KEYS, isValidDimensionValue } from '../catalog/dimensions.mjs';
import {
  GENERATION_MODES,
  PROJECT_TYPE_META,
  PROJECT_TYPES,
  normalizeProjectType,
  toLegacyTemplate,
} from '../catalog/project-types.mjs';
import { applyProfileDefaults, getBuiltinProfile } from '../presets/builtin-profiles.mjs';
import { validateProjectName } from '../utils/fs-safe.mjs';
import { normalizeCustomTechItem, parseCommaList } from '../utils/text.mjs';
import {
  isPlainObject,
  normalizeClients,
  validateConventionsMap,
  validateOptionalModulesMap,
} from './manifest.mjs';

const UI_BRANCH_DIMS = ['styling', 'uiLibrary', 'stateManagement', 'serverState'];
const DATA_BRANCH_DIMS = ['database', 'databaseProvider', 'orm', 'auth'];
const FLAG_OPTIONAL_ALIASES = [
  ['figmaMcp', 'figma'],
  ['honoAdapter', 'hono'],
  ['hooks', 'hooks'],
  ['pathScopedRules', 'pathScopedRules'],
  ['experimental', 'experimental'],
  ['playwright', 'playwright'],
  ['mmkv', 'mmkv'],
  ['secureStore', 'secureStore'],
];

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

function resolveProjectType(opts) {
  const candidates = [
    ['--type', opts.projectTypeInput],
    ['wizard', opts.wizardOverrides?.projectType],
    ['flags', opts.flags?.projectType ?? opts.flags?.template],
    ['config', opts.fileConfig?.projectType ?? opts.fileConfig?.template],
    ['detected', opts.detectedPartial?.projectType],
  ];
  for (const [source, raw] of candidates) {
    if (raw === undefined || raw === null || raw === '') continue;
    const normalized = normalizeProjectType(raw);
    if (!normalized) {
      throw new Error(`Unknown project type "${raw}" from ${source}. Valid: ${PROJECT_TYPES.join(', ')}.`);
    }
    return normalized;
  }
  if (opts.command === 'init') return 'custom-project';
  throw new Error(`Project type is required. Valid types: ${PROJECT_TYPES.join(', ')}.`);
}

function applyDimensionLayer(dimensions, explicitDims, layer, isFlags = false) {
  if (!isPlainObject(layer)) return;
  for (const src of [layer.dimensions, layer]) {
    if (!isPlainObject(src)) continue;
    for (const key of DIMENSION_KEYS) {
      if (src[key] !== undefined) {
        dimensions[key] = src[key];
        explicitDims.add(key);
      }
    }
  }
  if (isFlags && layer.pm !== undefined) {
    dimensions.packageManager = layer.pm;
    explicitDims.add('packageManager');
  }
}

function parseClientsValue(raw) {
  if (typeof raw === 'string') return parseCommaList(raw, 'clients');
  if (Array.isArray(raw)) return raw;
  throw new Error('Invalid clients: expected array or comma-separated list.');
}

function resolveClients(baseClients, layers, flags) {
  let current = [...baseClients];
  for (const layer of layers) {
    if (layer?.clients !== undefined) current = parseClientsValue(layer.clients);
  }
  const extraRaw = flags?.addClients ?? flags?.['add-client'];
  if (extraRaw !== undefined) current = [...current, ...parseClientsValue(extraRaw)];
  return normalizeClients(current, 'clients');
}

function resolveGenerationMode({ command, modeInput, meta, fileConfig, flags, wizardOverrides }) {
  if (flags?.starter && modeInput && modeInput !== 'starter') {
    throw new Error('Conflicting flags: --starter cannot be combined with a different --mode.');
  }
  const explicitMode = modeInput ?? (flags?.starter ? 'starter' : flags?.mode);
  if (command === 'init' || command === 'update') {
    if (explicitMode !== undefined && explicitMode !== 'ai-only') {
      throw new Error(`Command "${command}" only supports generation mode "ai-only".`);
    }
    return 'ai-only';
  }
  const mode = explicitMode ?? wizardOverrides?.generationMode ?? fileConfig?.generationMode ?? meta.defaultMode;
  if (!GENERATION_MODES.includes(mode)) {
    throw new Error(`Invalid generation mode "${String(mode)}". Expected: ${GENERATION_MODES.join(', ')}.`);
  }
  return mode;
}

function applyOptionalLayer(target, layer, isFlags = false) {
  if (!isPlainObject(layer)) return;
  if (layer.optionalModules !== undefined) {
    Object.assign(target, validateOptionalModulesMap(layer.optionalModules, 'optionalModules'));
  }
  if (!isFlags) return;
  if (layer.ci === true && layer['no-ci'] === true) throw new Error('Cannot combine --ci and --no-ci.');
  if (layer['no-ci'] === true) target.ci = false;
  if (layer.ci !== undefined) {
    if (typeof layer.ci !== 'boolean') throw new Error('Invalid flag "ci": expected boolean.');
    target.ci = layer.ci;
  }
  for (const [key, alias] of FLAG_OPTIONAL_ALIASES) {
    const val = layer[key] !== undefined ? layer[key] : layer[alias];
    if (val !== undefined) {
      if (typeof val !== 'boolean') throw new Error(`Invalid flag "${key}": expected boolean.`);
      target[key] = val;
    }
  }
}

function applyConventions(target, layer) {
  if (!isPlainObject(layer)) return;
  if (isPlainObject(layer.conventions)) {
    Object.assign(target, validateConventionsMap(layer.conventions, 'conventions'));
    return;
  }
  const flat = {};
  for (const k of ['maxFileLines', 'strictTypeScript', 'disallowAny']) {
    if (layer[k] !== undefined) flat[k] = layer[k];
  }
  if (Object.keys(flat).length > 0) Object.assign(target, validateConventionsMap(flat, 'conventions'));
}

function resolveCustomTechnologies(baseList, layers, flags) {
  const bySlug = new Map();
  const addItems = (items) => {
    const list = typeof items === 'string' ? parseCommaList(items, 'custom') : items;
    if (!Array.isArray(list)) throw new Error('customTechnologies must be an array.');
    for (const item of list) {
      const normalized = normalizeCustomTechItem(item);
      bySlug.set(normalized.slug, normalized);
    }
  };
  if (baseList.length > 0) addItems(baseList);
  for (const layer of layers) {
    const items = layer?.customTechnologies ?? (layer === flags ? flags?.custom : undefined);
    if (items !== undefined) addItems(items);
  }
  return [...bySlug.values()];
}

function chooseDefaultProfileName({ command, projectType, detectedPartial, profileName, profileObj, flags, fileConfig }) {
  if (profileName !== undefined && profileName !== null) return profileName;
  if (profileObj?.name) return profileObj.name;
  if (projectType === 'existing-project' || projectType === 'custom-project') return 'minimal';
  if (command === 'init' && detectedPartial) return 'minimal';
  const requestedFramework = flags?.framework ?? fileConfig?.dimensions?.framework;
  if (requestedFramework && !['nextjs', 'nextjs-hono', 'expo', 'hono'].includes(requestedFramework)) {
    return 'minimal';
  }
  return 'personal';
}

function clearIncompatibleDefaultDims(dimensions, explicitDims) {
  if (!explicitDims.has('deployment')) {
    if (dimensions.deployment === 'opennext-cloudflare' && !['nextjs', 'nextjs-hono'].includes(dimensions.framework)) {
      dimensions.deployment = 'none';
    } else if (dimensions.deployment === 'eas' && dimensions.framework !== 'expo') {
      dimensions.deployment = 'none';
    }
  }
  if (dimensions.framework !== 'expo' && dimensions.styling === 'nativewind-v5' && !explicitDims.has('styling')) {
    dimensions.styling = 'none';
  }
}

/** Resolves and validates a frozen v2 configuration from 5 precedence layers. */
export function resolveConfig(opts = {}) {
  const { command = 'create', projectName, projectTypeInput, modeInput } = opts;
  const { profileObj, profileName, detectedPartial, fileConfig, flags, wizardOverrides } = opts;
  const validatedName =
    projectName !== undefined && projectName !== null ? validateProjectName(projectName) : null;
  const projectType = resolveProjectType({
    command, projectTypeInput, detectedPartial, fileConfig, flags, wizardOverrides,
  });
  const effectiveProfileName = chooseDefaultProfileName({
    command, projectType, detectedPartial, profileName, profileObj, flags, fileConfig,
  });
  const resolvedProfile = profileObj ?? getBuiltinProfile(effectiveProfileName);
  if (!resolvedProfile) throw new Error(`Unknown profile "${effectiveProfileName}".`);

  const base = applyProfileDefaults(projectType, resolvedProfile);
  const meta = PROJECT_TYPE_META[projectType];
  const layers = [detectedPartial, fileConfig, flags, wizardOverrides];

  const dimensions = { ...base.dimensions };
  const explicitDims = new Set();
  for (const layer of layers) applyDimensionLayer(dimensions, explicitDims, layer, layer === flags);
  if (!profileName && !profileObj) clearIncompatibleDefaultDims(dimensions, explicitDims);

  if (!meta.hasUiBranch) {
    for (const dim of UI_BRANCH_DIMS) if (!explicitDims.has(dim)) dimensions[dim] = 'none';
  }
  if (!meta.hasDataBranch) {
    for (const dim of DATA_BRANCH_DIMS) if (!explicitDims.has(dim)) dimensions[dim] = 'none';
  }
  for (const dim of DIMENSION_KEYS) {
    if (!isValidDimensionValue(dim, dimensions[dim])) {
      throw new Error(`Invalid value "${String(dimensions[dim])}" for dimension "${dim}".`);
    }
  }

  const optionalModules = { ...base.optionalModules };
  const conventions = { ...base.conventions };
  for (const layer of layers) {
    applyOptionalLayer(optionalModules, layer, layer === flags);
    applyConventions(conventions, layer);
  }
  if (!profileName && !profileObj && projectType === 'fullstack-web'
    && dimensions.framework === 'nextjs' && !flags?.hono && !flags?.honoAdapter) {
    optionalModules.honoAdapter = false;
  }

  return deepFreeze({
    schemaVersion: 2,
    projectName: validatedName,
    projectType,
    generationMode: resolveGenerationMode({ command, modeInput, meta, fileConfig, flags, wizardOverrides }),
    profileName: effectiveProfileName,
    legacyTemplate: toLegacyTemplate(projectType),
    clients: resolveClients(base.clients, layers, flags),
    dimensions,
    optionalModules,
    conventions,
    customTechnologies: resolveCustomTechnologies(base.customTechnologies, layers, flags),
  });
}
