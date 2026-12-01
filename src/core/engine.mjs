import fs from 'node:fs';
import path from 'node:path';
import { BACKUP_DIR, MANIFEST_PATH, PROTO_POLLUTION_KEYS, VERSION } from '../constants.mjs';
import { V01_DEFAULT_CLIENTS } from '../catalog/clients.mjs';
import {
  ensureDirNoSymlink,
  readFileNoFollow,
  safePath,
  writeAtomicTempRename,
  writeFileNoFollow,
} from '../utils/fs-safe.mjs';
import { formatJson } from '../utils/json.mjs';
import { sha256 } from '../utils/text.mjs';
import { isManagedPath, isPlainObject } from './manifest.mjs';

function assertRootSafe(resolvedRoot) {
  let st = null;
  try {
    st = fs.lstatSync(resolvedRoot);
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }
  if (st && (st.isSymbolicLink() || !st.isDirectory())) {
    throw new Error(`Target must be a real directory: ${resolvedRoot}`);
  }
}

function assertNoPathPrefixCollisions(keys) {
  const prefixes = new Set();
  for (const rel of keys) {
    const parts = rel.split(/[\\/]/);
    for (let i = 1; i < parts.length; i += 1) prefixes.add(parts.slice(0, i).join('/'));
  }
  for (const rel of keys) {
    if (prefixes.has(rel.replace(/\\/g, '/'))) {
      throw new Error(`Path collision: "${rel}" is both a file and a directory prefix.`);
    }
  }
}

function hasOwn(obj, key) {
  return obj != null && Object.prototype.hasOwnProperty.call(obj, key);
}

/** Preflights all target paths and computes create/update/conflict/unchanged plan. */
export function planApply(root, files, { previousManaged = {}, update = false, force = false } = {}) {
  if (typeof root !== 'string' || root.length === 0 || root.includes('\0')) {
    throw new Error('Invalid target root path.');
  }
  if (!isPlainObject(files)) throw new Error('Files map must be a plain object.');

  const resolvedRoot = path.resolve(root);
  assertRootSafe(resolvedRoot);
  safePath(resolvedRoot, MANIFEST_PATH);

  const keys = Object.keys(files);
  for (const rel of keys) {
    if (PROTO_POLLUTION_KEYS.has(rel) || rel === MANIFEST_PATH) {
      throw new Error(`Refusing reserved or unsafe target key: "${rel}".`);
    }
  }
  assertNoPathPrefixCollisions(keys);

  const targets = new Map();
  for (const rel of keys) {
    const body = files[rel];
    if (body !== undefined && body !== null && typeof body !== 'string' && !Buffer.isBuffer(body)) {
      throw new TypeError(`Invalid file body for "${rel}".`);
    }
    targets.set(rel, safePath(resolvedRoot, rel));
  }

  const changes = [];
  const conflicts = [];
  const unchanged = [];
  const skipped = [];

  for (const rel of keys) {
    const body = files[rel];
    if (body === undefined || body === null) {
      skipped.push(rel);
      continue;
    }
    const target = targets.get(rel);
    const wanted = sha256(body);
    const existing = readFileNoFollow(target, { encoding: null });
    const current = existing.exists ? sha256(existing.content) : null;
    const prevHash = hasOwn(previousManaged, rel) ? previousManaged[rel] : undefined;

    if (current === wanted) {
      unchanged.push(rel);
    } else if (!existing.exists) {
      changes.push({ rel, target, body, action: 'create', wanted });
    } else if (update && prevHash === current) {
      changes.push({ rel, target, body, action: 'update', wanted });
    } else if (force) {
      changes.push({ rel, target, body, action: 'overwrite', wanted, existingContent: existing.content });
    } else {
      conflicts.push(rel);
    }
  }

  return { changes, conflicts, unchanged, skipped };
}

function uniqueBackupStamp(resolvedRoot) {
  const base = new Date().toISOString().replace(/[:.]/g, '-');
  let stamp = base;
  let seq = 1;
  while (true) {
    try {
      fs.lstatSync(path.join(resolvedRoot, BACKUP_DIR, stamp));
      stamp = `${base}-${seq}`;
      seq += 1;
    } catch (err) {
      if (err?.code === 'ENOENT') return stamp;
      throw err;
    }
  }
}

function backupOverwrites(resolvedRoot, changes) {
  const overwrites = changes.filter((c) => c.action === 'overwrite');
  if (overwrites.length === 0) return [];
  const safeTs = uniqueBackupStamp(resolvedRoot);
  const backedUp = [];
  for (const item of overwrites) {
    const backupRel = `${BACKUP_DIR}/${safeTs}/${item.rel}`;
    const backupTarget = safePath(resolvedRoot, backupRel);
    ensureDirNoSymlink(resolvedRoot, path.posix.dirname(backupRel));
    writeFileNoFollow(backupTarget, item.existingContent);
    backedUp.push({ rel: item.rel, backupRel });
  }
  return backedUp;
}

function buildFallbackManifest({ managed, scaffolded, previous, update }) {
  const nowIso = new Date().toISOString();
  return {
    schemaVersion: 2,
    generatorVersion: VERSION,
    projectType: previous?.projectType ?? 'custom-project',
    generationMode: previous?.generationMode ?? (update ? 'ai-only' : 'architecture'),
    clients: [...(previous?.clients ?? V01_DEFAULT_CLIENTS)],
    managed,
    scaffolded,
    createdAt: previous?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}

/** Applies scaffolded app files and managed AI files safely, writing manifest atomically last. */
export function executeApply(root, opts = {}) {
  const {
    appFiles = {},
    aiFiles = {},
    buildManifest,
    dry = false,
    init = false,
    update = false,
    force = false,
    backup = true,
    previous,
  } = opts;
  if (!isPlainObject(appFiles) || !isPlainObject(aiFiles)) {
    throw new Error('appFiles and aiFiles must be plain objects.');
  }
  const resolvedRoot = path.resolve(root);
  assertRootSafe(resolvedRoot);

  const appKeys = Object.keys(appFiles);
  const aiKeys = Object.keys(aiFiles);
  for (const rel of appKeys) {
    if (hasOwn(aiFiles, rel)) throw new Error(`Overlap between appFiles and aiFiles for "${rel}".`);
  }
  assertNoPathPrefixCollisions([...appKeys, ...aiKeys]);

  const previousManaged = previous?.managed || {};
  const appPlan = planApply(resolvedRoot, appFiles, { previousManaged: {}, update: false, force: false });
  const aiPlan = planApply(resolvedRoot, aiFiles, { previousManaged, update: init ? false : update, force });

  const created = [...appPlan.changes, ...aiPlan.changes].filter((c) => c.action === 'create').map((c) => c.rel);
  const updated = aiPlan.changes.filter((c) => c.action !== 'create').map((c) => c.rel);
  const conflicts = [...appPlan.conflicts, ...aiPlan.conflicts];
  const unchanged = [...appPlan.unchanged, ...aiPlan.unchanged];
  const skipped = [...unchanged, ...appPlan.skipped, ...aiPlan.skipped];

  if (dry) {
    return {
      dry: true, created, updated, backedUp: [], conflicts, unchanged, skipped,
      totalAppFiles: appKeys.length, totalAiFiles: aiKeys.length,
    };
  }

  ensureDirNoSymlink(resolvedRoot, '.');
  const backedUp = force && backup ? backupOverwrites(resolvedRoot, aiPlan.changes) : [];
  for (const item of [...appPlan.changes, ...aiPlan.changes]) {
    const relDir = path.posix.dirname(item.rel);
    if (relDir !== '.') ensureDirNoSymlink(resolvedRoot, relDir);
    writeFileNoFollow(item.target, item.body);
  }

  const nextManaged = Object.create(null);
  for (const [rel, hash] of Object.entries(previousManaged)) {
    if (!hasOwn(appFiles, rel) && (isManagedPath(rel) || hasOwn(aiFiles, rel))) nextManaged[rel] = hash;
  }
  for (const item of aiPlan.changes) nextManaged[item.rel] = item.wanted;
  for (const rel of aiPlan.unchanged) nextManaged[rel] = sha256(aiFiles[rel]);

  const nextScaffolded = [...new Set([...(previous?.scaffolded || []), ...appKeys])];
  const manifest =
    typeof buildManifest === 'function'
      ? buildManifest({ aiFiles, appFiles, managed: nextManaged, scaffolded: nextScaffolded, previous })
      : buildFallbackManifest({ managed: nextManaged, scaffolded: nextScaffolded, previous, update });

  writeAtomicTempRename(resolvedRoot, MANIFEST_PATH, formatJson(manifest));
  return {
    dry: false, created, updated, backedUp, conflicts, unchanged, skipped,
    totalAppFiles: appKeys.length, totalAiFiles: aiKeys.length, manifest,
  };
}
