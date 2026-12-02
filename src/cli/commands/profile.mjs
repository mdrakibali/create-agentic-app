import path from 'node:path';
import { EXIT, MAX_MANIFEST_BYTES } from '../../constants.mjs';
import { DIMENSION_KEYS } from '../../catalog/dimensions.mjs';
import { assertSafeObject } from '../../core/manifest.mjs';
import { OPTIONAL_MODULE_KEYS, getBuiltinProfile } from '../../presets/builtin-profiles.mjs';
import {
  deleteProfile,
  listProfiles,
  loadProfile,
  saveProfile,
  validateProfileData,
} from '../../presets/profile-store.mjs';
import { readFileNoFollow } from '../../utils/fs-safe.mjs';
import { formatJson, parseJsonSafe } from '../../utils/json.mjs';
import { parseCommaList } from '../../utils/text.mjs';
import { formatProfileSummary, writeStdout } from '../output.mjs';

const OPTIONAL_FLAG_ALIASES = Object.freeze({
  figmaMcp: 'figma',
  honoAdapter: 'hono',
});

/** Extract profile-store directory options (env/platform/homedir) from CLI I/O context. */
export function buildProfileStoreOpts(io = {}) {
  return {
    ...(io.env ? { env: io.env } : {}),
    ...(io.platform ? { platform: io.platform } : {}),
    ...(io.homedir ? { homedir: io.homedir } : {}),
  };
}

/** Read, parse, and validate a JSON file safely without following symlinks. */
export function readSafeJsonFile(filePath, label = 'JSON file', maxBytes = MAX_MANIFEST_BYTES) {
  if (typeof filePath !== 'string' || !filePath.trim() || filePath.includes('\0')) {
    throw new Error(`Invalid ${label} path.`);
  }
  const res = readFileNoFollow(path.resolve(filePath), { maxBytes });
  if (!res.exists) {
    throw new Error(`${label} not found: ${filePath}`);
  }
  const parsed = parseJsonSafe(res.content, label);
  assertSafeObject(parsed, label);
  return parsed;
}

/** Resolve a built-in or saved user profile by name. */
export function resolveProfileByName(name, io = {}) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error('Profile name must be a non-empty string.');
  }
  return getBuiltinProfile(name) ?? loadProfile(name, buildProfileStoreOpts(io));
}

function requireTargetName(target, usage) {
  if (!target || !target.trim()) {
    throw new Error(`Profile name is required: ${usage}`);
  }
  return target;
}

function assertWritableTarget(name) {
  if (getBuiltinProfile(name)) {
    throw new Error(`Built-in profile "${name}" cannot be modified or deleted.`);
  }
}

function buildProfileFromFlags(flags = {}) {
  const payload = { schemaVersion: 2 };
  const mode = flags.starter ? 'starter' : flags.mode;
  if (mode !== undefined) payload.generationMode = mode;
  if (flags.clients !== undefined) {
    payload.clients = Array.isArray(flags.clients)
      ? flags.clients
      : parseCommaList(flags.clients, 'clients');
  }
  if (flags.pm !== undefined) payload.packageManager = flags.pm;

  const dimensions = {};
  for (const key of DIMENSION_KEYS) {
    if (flags[key] !== undefined) dimensions[key] = flags[key];
  }
  if (Object.keys(dimensions).length > 0) payload.dimensions = dimensions;

  const optionalModules = {};
  if (flags.noCi === true || flags['no-ci'] === true) optionalModules.ci = false;
  if (flags.ci !== undefined) optionalModules.ci = Boolean(flags.ci);
  for (const key of OPTIONAL_MODULE_KEYS) {
    if (key === 'ci') continue;
    const alias = OPTIONAL_FLAG_ALIASES[key];
    const val = flags[key] !== undefined ? flags[key] : (alias ? flags[alias] : undefined);
    if (val !== undefined) optionalModules[key] = Boolean(val);
  }
  if (Object.keys(optionalModules).length > 0) payload.optionalModules = optionalModules;

  if (flags.custom !== undefined) {
    payload.customTechnologies = Array.isArray(flags.custom)
      ? flags.custom
      : parseCommaList(flags.custom, 'custom');
  }
  return payload;
}

function isFileTarget(target) {
  return (
    target.endsWith('.json') ||
    target.includes('/') ||
    target.includes('\\') ||
    target.startsWith('.')
  );
}

function emitProfileResult(io, flags, jsonPayload, profilesList, detail) {
  writeStdout(
    io,
    flags.json ? formatJson(jsonPayload) : formatProfileSummary(profilesList, detail),
  );
}

function validateProfileTarget(candidate, io) {
  if (isFileTarget(candidate)) {
    const profile = validateProfileData(readSafeJsonFile(candidate, 'profile file'));
    return { valid: true, source: 'file', target: candidate, name: profile.name ?? null, profile };
  }
  const profile = resolveProfileByName(candidate, io);
  if (!profile.builtin) validateProfileData(profile);
  return {
    valid: true,
    source: profile.builtin ? 'builtin' : 'custom',
    target: candidate,
    name: profile.name,
    profile,
  };
}

/** Execute `agentic profile <list|show|save|delete|validate>`. */
export function runProfileCommand({ parsed, io = {} }) {
  const flags = parsed?.flags ?? {};
  const sub = parsed?.profileSubcommand;
  const target = parsed?.target;
  const storeOpts = buildProfileStoreOpts(io);

  if (sub === 'list') {
    const profiles = listProfiles(storeOpts);
    emitProfileResult(io, flags, profiles, profiles);
    return EXIT.OK;
  }
  if (sub === 'show') {
    const name = requireTargetName(target, 'agentic profile show <name>.');
    const profile = resolveProfileByName(name, io);
    emitProfileResult(io, flags, profile, null, profile);
    return EXIT.OK;
  }
  if (sub === 'save') {
    const name = requireTargetName(target, 'agentic profile save <name> [--config <file>].');
    const payload = flags.config
      ? readSafeJsonFile(flags.config, 'profile config')
      : buildProfileFromFlags(flags);
    if (flags.dryRun) {
      assertWritableTarget(name);
      const profile = validateProfileData({ ...payload, name });
      emitProfileResult(io, flags, { dryRun: true, saved: false, name, profile }, null, profile);
      return EXIT.OK;
    }
    const saved = saveProfile(name, payload, storeOpts);
    emitProfileResult(io, flags, saved, null, saved);
    return EXIT.OK;
  }
  if (sub === 'delete') {
    const name = requireTargetName(target, 'agentic profile delete <name>.');
    if (flags.dryRun) {
      assertWritableTarget(name);
      loadProfile(name, storeOpts);
      const dry = { dryRun: true, deleted: false, name };
      emitProfileResult(io, flags, dry, null, { name, ...dry });
      return EXIT.OK;
    }
    const deleted = deleteProfile(name, storeOpts);
    emitProfileResult(io, flags, deleted, null, deleted);
    return EXIT.OK;
  }
  if (sub === 'validate') {
    const candidate = requireTargetName(
      target ?? flags.config,
      'agentic profile validate <name|file>.',
    );
    const validation = validateProfileTarget(candidate, io);
    emitProfileResult(io, flags, validation, null, validation);
    return EXIT.OK;
  }

  throw new Error(
    `Unknown profile subcommand "${String(sub)}". Expected: list, show, save, delete, validate.`,
  );
}
