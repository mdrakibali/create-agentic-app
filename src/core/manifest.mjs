import path from 'node:path';
import {
  MANIFEST_PATH,
  MAX_MANIFEST_BYTES,
  PROTO_POLLUTION_KEYS,
  SHA256_RE,
  VERSION,
  WINDOWS_RESERVED_RE,
} from '../constants.mjs';
import { isSupportedClient, V01_DEFAULT_CLIENTS } from '../catalog/clients.mjs';
import { DIMENSION_KEYS, isValidDimensionValue } from '../catalog/dimensions.mjs';
import { GENERATION_MODES, normalizeProjectType } from '../catalog/project-types.mjs';
import { OPTIONAL_MODULE_KEYS } from '../presets/builtin-profiles.mjs';
import { readFileNoFollow, safePath } from '../utils/fs-safe.mjs';
import { parseJsonSafe } from '../utils/json.mjs';
import { normalizeCustomTechItem, sha256 } from '../utils/text.mjs';

const DOCS_MD_RE = /^docs\/[^/]+\.md$/;
const MANAGED_PREFIXES = ['.agents/', '.claude/', '.codex/', '.cursor/'];

/** Checks whether a value is a non-null plain object (not an array). */
export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Recursively rejects prototype-pollution keys across parsed JSON objects. */
export function assertSafeObject(value, label = 'object', seen = new Set()) {
  if (!isPlainObject(value)) throw new Error(`Invalid ${label}: expected plain object.`);
  if (seen.has(value)) return value;
  seen.add(value);
  for (const key of Object.getOwnPropertyNames(value)) {
    if (PROTO_POLLUTION_KEYS.has(key)) throw new Error(`Invalid ${label}: forbidden key "${key}".`);
    const child = value[key];
    if (isPlainObject(child)) assertSafeObject(child, `${label}.${key}`, seen);
    if (Array.isArray(child)) {
      for (let i = 0; i < child.length; i += 1) {
        if (isPlainObject(child[i])) assertSafeObject(child[i], `${label}.${key}[${i}]`, seen);
      }
    }
  }
  return value;
}

/** Validates and deduplicates an array of supported AI client identifiers. */
export function normalizeClients(raw, label = 'clients') {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error(`Invalid ${label}: expected non-empty client array.`);
  }
  const seen = new Set();
  const out = [];
  for (const client of raw) {
    if (!isSupportedClient(client)) throw new Error(`Unknown AI client "${String(client)}".`);
    if (!seen.has(client)) {
      seen.add(client);
      out.push(client);
    }
  }
  return out;
}

/** Validates a dimension overrides map against DIMENSION_KEYS and allowed options. */
export function validateDimensionsMap(raw, label = 'dimensions') {
  if (!isPlainObject(raw)) throw new Error(`Invalid ${label}: expected plain object.`);
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!DIMENSION_KEYS.includes(k) || !isValidDimensionValue(k, v)) {
      throw new Error(`Invalid ${label} entry "${k}": "${String(v)}".`);
    }
    out[k] = v;
  }
  return out;
}

/** Validates an optionalModules boolean map against known module keys. */
export function validateOptionalModulesMap(raw, label = 'optionalModules') {
  if (!isPlainObject(raw)) throw new Error(`Invalid ${label}: expected plain object.`);
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!OPTIONAL_MODULE_KEYS.includes(k) || typeof v !== 'boolean') {
      throw new Error(`Invalid ${label} flag "${k}": expected boolean.`);
    }
    out[k] = v;
  }
  return out;
}

/** Validates a conventions block (maxFileLines, strictTypeScript, disallowAny). */
export function validateConventionsMap(raw, label = 'conventions') {
  if (!isPlainObject(raw)) throw new Error(`Invalid ${label}: expected plain object.`);
  const out = {};
  if (raw.maxFileLines !== undefined) {
    if (raw.maxFileLines !== null && (!Number.isInteger(raw.maxFileLines) || raw.maxFileLines < 1)) {
      throw new Error(`Invalid ${label}.maxFileLines: expected null or positive integer.`);
    }
    out.maxFileLines = raw.maxFileLines;
  }
  for (const flag of ['strictTypeScript', 'disallowAny']) {
    if (raw[flag] !== undefined) {
      if (typeof raw[flag] !== 'boolean') throw new Error(`Invalid ${label}.${flag}: expected boolean.`);
      out[flag] = raw[flag];
    }
  }
  return out;
}

function assertSafeRelKey(rel, root) {
  if (typeof rel !== 'string' || rel.length === 0 || rel === MANIFEST_PATH) {
    throw new Error(`Invalid manifest tracked path: "${String(rel)}".`);
  }
  if (root) {
    safePath(root, rel);
    return rel;
  }
  if (rel.includes('\0') || rel.includes(':') || rel.includes('\\') || path.posix.isAbsolute(rel)) {
    throw new Error(`Unsafe manifest path: "${rel}".`);
  }
  for (const part of rel.split('/')) {
    if (!part || part === '.' || part === '..' || WINDOWS_RESERVED_RE.test(part.split('.')[0])) {
      throw new Error(`Unsafe manifest path: "${rel}".`);
    }
  }
  return rel;
}

/** Returns true ONLY for managed AI configuration and planning paths. */
export function isManagedPath(rel) {
  if (typeof rel !== 'string' || rel.length === 0) return false;
  if (rel.includes('\0') || rel.includes('\\') || rel.includes(':') || rel.startsWith('/')) return false;
  for (const part of rel.split('/')) {
    if (!part || part === '.' || part === '..') return false;
  }
  if (rel === 'AGENTS.md' || rel === 'CLAUDE.md') return true;
  if (MANAGED_PREFIXES.some((prefix) => rel.startsWith(prefix))) return true;
  return DOCS_MD_RE.test(rel);
}

/** Validates raw parsed manifest JSON against v1 (legacy) or v2 schema rules. */
export function validateManifest(raw, root) {
  assertSafeObject(raw, 'manifest');
  const rawVer = raw.schemaVersion;
  let schemaVersion = 1;
  if (rawVer !== undefined && rawVer !== null) {
    if (rawVer !== 1 && rawVer !== 2) throw new Error(`Unsupported manifest schemaVersion: ${String(rawVer)}.`);
    schemaVersion = rawVer;
  }

  const projectType = normalizeProjectType(raw.projectType ?? raw.template);
  if (!projectType) throw new Error('Invalid manifest: missing or unknown projectType/template.');

  const rawClients = raw.clients ?? raw.options?.clients;
  const clients =
    rawClients === undefined && schemaVersion === 1
      ? [...V01_DEFAULT_CLIENTS]
      : normalizeClients(rawClients, 'manifest.clients');

  const mode = raw.generationMode ?? raw.mode;
  if (mode !== undefined && mode !== null) {
    const allowedLegacy = schemaVersion === 1 && (mode === 'create' || mode === 'init');
    if (!allowedLegacy && !GENERATION_MODES.includes(mode)) {
      throw new Error(`Invalid manifest generationMode: "${String(mode)}".`);
    }
  }
  if (raw.dimensions !== undefined) validateDimensionsMap(raw.dimensions, 'manifest.dimensions');
  if (raw.optionalModules !== undefined) validateOptionalModulesMap(raw.optionalModules, 'manifest.optionalModules');
  if (raw.conventions !== undefined) validateConventionsMap(raw.conventions, 'manifest.conventions');

  const customTechnologies = [];
  if (raw.customTechnologies !== undefined) {
    if (!Array.isArray(raw.customTechnologies)) throw new Error('Invalid manifest.customTechnologies.');
    for (const item of raw.customTechnologies) customTechnologies.push(normalizeCustomTechItem(item));
  }

  if (!isPlainObject(raw.managed)) throw new Error('Invalid manifest: "managed" must be a plain object.');
  const managed = Object.create(null);
  for (const [key, hash] of Object.entries(raw.managed)) {
    assertSafeRelKey(key, root);
    if (typeof hash !== 'string' || !SHA256_RE.test(hash)) throw new Error(`Invalid manifest hash for "${key}".`);
    managed[key] = hash;
  }

  const rawScaffolded = raw.scaffolded ?? raw.scaffoldedOnce ?? [];
  if (!Array.isArray(rawScaffolded)) throw new Error('Invalid manifest: "scaffolded" must be an array.');
  const scaffolded = [...new Set(rawScaffolded.map((rel) => assertSafeRelKey(rel, root)))];

  return { ...raw, schemaVersion, projectType, clients, customTechnologies, managed, scaffolded };
}

/** Reads and validates .agentic/manifest.json safely without following symlinks. */
export function readManifest(root) {
  const resolvedRoot = path.resolve(root);
  const res = readFileNoFollow(safePath(resolvedRoot, MANIFEST_PATH), { maxBytes: MAX_MANIFEST_BYTES });
  if (!res.exists) return { exists: false, manifest: null };
  return { exists: true, manifest: validateManifest(parseJsonSafe(res.content, MANIFEST_PATH), resolvedRoot) };
}

/** Partitions legacy v1 manifest managed entries so non-AI paths move to scaffolded in memory. */
export function normalizeLegacyManifest(manifest) {
  const isLegacy = !manifest.schemaVersion || manifest.schemaVersion < 2;
  const nextManaged = Object.create(null);
  const scaffoldSet = new Set(Array.isArray(manifest.scaffolded) ? manifest.scaffolded : []);
  const migratedPaths = [];
  for (const [rel, hash] of Object.entries(manifest.managed || {})) {
    if (!isLegacy || isManagedPath(rel)) {
      nextManaged[rel] = hash;
    } else {
      migratedPaths.push(rel);
      scaffoldSet.add(rel);
    }
  }
  return {
    manifest: { ...manifest, schemaVersion: 2, managed: nextManaged, scaffolded: [...scaffoldSet] },
    migratedPaths,
    isLegacy,
  };
}

/** Builds a schemaVersion 2 manifest record containing only AI managed hashes and scaffolded paths. */
export function buildManifestV2({
  command,
  config,
  aiFiles = {},
  scaffoldFiles = {},
  managed,
  scaffolded,
  previous,
  now,
} = {}) {
  const timestamp = (now instanceof Date ? now : new Date(now ?? Date.now())).toISOString();
  const nextManaged = Object.create(null);
  if (managed) {
    for (const [rel, hash] of Object.entries(managed)) nextManaged[rel] = hash;
  } else {
    for (const [rel, body] of Object.entries(aiFiles)) nextManaged[rel] = sha256(body);
  }
  const nextScaffolded = [
    ...new Set([
      ...(Array.isArray(previous?.scaffolded) ? previous.scaffolded : []),
      ...(Array.isArray(scaffolded) ? scaffolded : Object.keys(scaffoldFiles)),
    ]),
  ];
  return {
    schemaVersion: 2,
    generatorVersion: VERSION,
    command: command ?? previous?.command ?? config.generationMode,
    projectType: config.projectType,
    generationMode: config.generationMode,
    profile: config.profileName ?? 'personal',
    template: config.legacyTemplate ?? null,
    clients: [...config.clients],
    dimensions: { ...config.dimensions },
    optionalModules: { ...config.optionalModules },
    conventions: { ...config.conventions },
    customTechnologies: [...(config.customTechnologies ?? [])],
    managed: nextManaged,
    scaffolded: nextScaffolded,
    createdAt: previous?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };
}
