import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  MAX_MANIFEST_BYTES,
  PROFILE_NAME_RE,
  WINDOWS_RESERVED_RE,
} from '../constants.mjs';
import { isValidDimensionValue } from '../catalog/dimensions.mjs';
import { GENERATION_MODES, PROJECT_TYPES } from '../catalog/project-types.mjs';
import {
  assertSafeObject,
  isPlainObject,
  normalizeClients,
  validateConventionsMap,
  validateDimensionsMap,
  validateOptionalModulesMap,
} from '../core/manifest.mjs';
import { getBuiltinProfile, listBuiltinProfiles } from './builtin-profiles.mjs';
import {
  ensureDirNoSymlink,
  readFileNoFollow,
  safePath,
  statRegularFileNoFollow,
  writeFileNoFollow,
} from '../utils/fs-safe.mjs';
import { formatJson, parseJsonSafe } from '../utils/json.mjs';
import { normalizeCustomTechItem } from '../utils/text.mjs';

const ALLOWED_PROFILE_KEYS = new Set([
  'schemaVersion',
  'name',
  'label',
  'description',
  'generationMode',
  'clients',
  'packageManager',
  'defaults',
  'dimensions',
  'byProjectType',
  'optionalModules',
  'conventions',
  'customTechnologies',
  'createdAt',
  'updatedAt',
]);

function assertValidProfileName(name) {
  if (typeof name !== 'string' || !PROFILE_NAME_RE.test(name) || WINDOWS_RESERVED_RE.test(name)) {
    throw new Error(
      `Invalid profile name "${String(name)}". Use lowercase letters, numbers, and hyphens (max 40 chars).`,
    );
  }
  return name;
}

function assertWritableProfileName(name) {
  assertValidProfileName(name);
  if (getBuiltinProfile(name)) {
    throw new Error(`Built-in profile "${name}" cannot be modified or deleted.`);
  }
}

function validateSection(raw, label) {
  if (!isPlainObject(raw)) {
    throw new Error(`Invalid ${label}: expected plain object.`);
  }
  const out = {};
  if (raw.generationMode !== undefined) {
    if (!GENERATION_MODES.includes(raw.generationMode)) {
      throw new Error(`Invalid ${label}.generationMode: "${String(raw.generationMode)}".`);
    }
    out.generationMode = raw.generationMode;
  }
  if (raw.clients !== undefined) {
    out.clients = normalizeClients(raw.clients, `${label}.clients`);
  }
  if (raw.packageManager !== undefined) {
    if (!isValidDimensionValue('packageManager', raw.packageManager)) {
      throw new Error(`Invalid ${label}.packageManager: "${String(raw.packageManager)}".`);
    }
    out.packageManager = raw.packageManager;
  }
  if (raw.defaults !== undefined) {
    out.defaults = validateDimensionsMap(raw.defaults, `${label}.defaults`);
  }
  if (raw.dimensions !== undefined) {
    out.dimensions = validateDimensionsMap(raw.dimensions, `${label}.dimensions`);
  }
  if (raw.optionalModules !== undefined) {
    out.optionalModules = validateOptionalModulesMap(raw.optionalModules, `${label}.optionalModules`);
  }
  if (raw.conventions !== undefined) {
    out.conventions = validateConventionsMap(raw.conventions, `${label}.conventions`);
  }
  if (raw.customTechnologies !== undefined) {
    if (!Array.isArray(raw.customTechnologies)) {
      throw new Error(`Invalid ${label}.customTechnologies: expected array.`);
    }
    out.customTechnologies = raw.customTechnologies.map((item) => normalizeCustomTechItem(item));
  }
  return out;
}

/** Resolves the OS-appropriate user profiles directory without creating it on disk. */
export function resolveProfilesDir({
  env = process.env,
  platform = process.platform,
  homedir = os.homedir(),
} = {}) {
  const pathImpl = platform === 'win32' ? path.win32 : path.posix;
  const base =
    platform === 'win32'
      ? env?.APPDATA || pathImpl.join(homedir, 'AppData', 'Roaming')
      : env?.XDG_CONFIG_HOME || pathImpl.join(homedir, '.config');
  if (typeof base !== 'string' || base.length === 0 || base.includes('\0')) {
    throw new Error('Invalid profiles base directory.');
  }
  return pathImpl.join(base, 'create-agentic-app', 'profiles');
}

/** Validates and normalizes parsed user profile JSON. */
export function validateProfileData(data) {
  assertSafeObject(data, 'profile');
  for (const key of Object.keys(data)) {
    if (!ALLOWED_PROFILE_KEYS.has(key)) {
      throw new Error(`Unknown profile property "${key}".`);
    }
  }
  if (data.schemaVersion !== undefined && data.schemaVersion !== 1 && data.schemaVersion !== 2) {
    throw new Error(`Unsupported profile schemaVersion: ${String(data.schemaVersion)}.`);
  }
  if (data.name !== undefined) {
    assertValidProfileName(data.name);
  }
  const normalized = { schemaVersion: 2, ...validateSection(data, 'profile') };
  for (const textKey of ['name', 'label', 'description', 'createdAt', 'updatedAt']) {
    if (data[textKey] !== undefined) {
      if (typeof data[textKey] !== 'string') {
        throw new Error(`Invalid profile.${textKey}: expected string.`);
      }
      normalized[textKey] = data[textKey];
    }
  }
  if (data.byProjectType !== undefined) {
    if (!isPlainObject(data.byProjectType)) {
      throw new Error('Invalid profile.byProjectType: expected plain object.');
    }
    const byType = {};
    for (const [pt, cfg] of Object.entries(data.byProjectType)) {
      if (!PROJECT_TYPES.includes(pt)) {
        throw new Error(`Unknown project type "${pt}" in profile.byProjectType.`);
      }
      byType[pt] = validateSection(cfg, `profile.byProjectType.${pt}`);
    }
    normalized.byProjectType = byType;
  }
  return normalized;
}

function lstatDirOrNull(dirPath) {
  try {
    const st = fs.lstatSync(dirPath);
    if (st.isSymbolicLink() || !st.isDirectory()) {
      throw new Error(`Profiles directory must be a real directory: ${dirPath}`);
    }
    return st;
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

/** Lists built-in and saved user profiles without creating any config directories. */
export function listProfiles(opts = {}) {
  const entries = listBuiltinProfiles().map((p) => ({
    name: p.name,
    label: p.label,
    description: p.description,
    source: 'builtin',
    builtin: true,
  }));
  const profilesDir = resolveProfilesDir(opts);
  if (!lstatDirOrNull(profilesDir)) return entries;

  const custom = [];
  for (const dirent of fs.readdirSync(profilesDir, { withFileTypes: true })) {
    if (dirent.isSymbolicLink() || !dirent.isFile() || !dirent.name.endsWith('.json')) continue;
    const name = dirent.name.slice(0, -5);
    if (!PROFILE_NAME_RE.test(name) || WINDOWS_RESERVED_RE.test(name) || getBuiltinProfile(name)) {
      continue;
    }
    const filePath = safePath(profilesDir, dirent.name);
    const res = readFileNoFollow(filePath, { maxBytes: MAX_MANIFEST_BYTES });
    if (!res.exists) continue;
    const parsed = validateProfileData(parseJsonSafe(res.content, `profile "${name}"`));
    custom.push({
      name,
      label: parsed.label ?? name,
      description: parsed.description ?? 'User-saved profile',
      source: 'custom',
      builtin: false,
      path: filePath,
    });
  }
  custom.sort((a, b) => a.name.localeCompare(b.name));
  return [...entries, ...custom];
}

/** Loads a built-in or user-saved profile by name without creating directories. */
export function loadProfile(name, opts = {}) {
  assertValidProfileName(name);
  const builtin = getBuiltinProfile(name);
  if (builtin) return builtin;

  const profilesDir = resolveProfilesDir(opts);
  if (!lstatDirOrNull(profilesDir)) throw new Error(`Profile "${name}" not found.`);
  const filePath = safePath(profilesDir, `${name}.json`);
  const res = readFileNoFollow(filePath, { maxBytes: MAX_MANIFEST_BYTES });
  if (!res.exists) throw new Error(`Profile "${name}" not found.`);
  const parsed = validateProfileData(parseJsonSafe(res.content, `profile "${name}"`));
  return { ...parsed, name, builtin: false };
}

/** Validates and saves a custom user profile into the profiles directory. */
export function saveProfile(name, profileObj, opts = {}) {
  assertWritableProfileName(name);
  const validated = validateProfileData({ ...(isPlainObject(profileObj) ? profileObj : {}), name });
  const profilesDir = resolveProfilesDir(opts);
  ensureDirNoSymlink(profilesDir, '.');
  const filePath = safePath(profilesDir, `${name}.json`);
  writeFileNoFollow(filePath, formatJson(validated));
  return { saved: true, name, path: filePath, profile: validated };
}

/** Deletes a saved custom user profile; rejects built-ins and symlinks. */
export function deleteProfile(name, opts = {}) {
  assertWritableProfileName(name);
  const profilesDir = resolveProfilesDir(opts);
  if (!lstatDirOrNull(profilesDir)) throw new Error(`Profile "${name}" not found.`);
  const filePath = safePath(profilesDir, `${name}.json`);
  const kind = statRegularFileNoFollow(filePath);
  if (kind === 'missing') throw new Error(`Profile "${name}" not found.`);
  if (kind !== 'file') throw new Error(`Refusing non-regular profile file: ${filePath}`);
  fs.unlinkSync(filePath);
  return { deleted: true, name, path: filePath };
}
