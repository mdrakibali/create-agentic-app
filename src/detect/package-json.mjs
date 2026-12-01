/**
 * Read-only package.json and lockfile analyzer for stack signal detection.
 * @module detect/package-json
 */

import path from 'node:path';
import { MAX_DETECT_BYTES, PROTO_POLLUTION_KEYS } from '../constants.mjs';
import { getDimensionOption } from '../catalog/dimensions.mjs';
import { readFileNoFollow, safePath, statRegularFileNoFollow } from '../utils/fs-safe.mjs';
import { parseJsonSafe } from '../utils/json.mjs';

const LOCKFILE_PM = Object.freeze({
  'package-lock.json': 'npm',
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
});
const SUPPORTED_PMS = new Set(['npm', 'pnpm', 'yarn', 'bun']);

const DEP_RULES = Object.freeze([
  ['typescript', 'language', 'typescript', 0.95],
  ['next', 'framework', 'nextjs', 0.95],
  ['hono', 'framework', 'hono', 0.90],
  ['express', 'framework', 'express', 0.90],
  ['fastify', 'framework', 'fastify', 0.90],
  ['zustand', 'stateManagement', 'zustand', 0.90],
  ['@reduxjs/toolkit', 'stateManagement', 'redux-toolkit', 0.90],
  ['jotai', 'stateManagement', 'jotai', 0.90],
  ['@tanstack/react-query', 'serverState', 'tanstack-query', 0.90],
  ['swr', 'serverState', 'swr', 0.90],
  ['@neondatabase/serverless', 'databaseProvider', 'neon', 0.95],
  ['@neondatabase/serverless', 'database', 'postgresql', 0.85],
  ['pg', 'database', 'postgresql', 0.85],
  ['postgres', 'database', 'postgresql', 0.85],
  ['better-sqlite3', 'database', 'sqlite', 0.90],
  ['better-sqlite3', 'databaseProvider', 'local-sqlite', 0.75],
  ['@libsql/client', 'databaseProvider', 'turso', 0.90],
  ['@libsql/client', 'database', 'sqlite', 0.85],
  ['@supabase/supabase-js', 'databaseProvider', 'supabase', 0.90],
  ['@supabase/supabase-js', 'database', 'postgresql', 0.75],
  ['kysely', 'orm', 'kysely', 0.95],
  ['better-auth', 'auth', 'better-auth', 0.95],
  ['next-auth', 'auth', 'authjs', 0.90],
  ['@auth/core', 'auth', 'authjs', 0.90],
  ['@opennextjs/cloudflare', 'deployment', 'opennext-cloudflare', 0.95],
  ['wrangler', 'deployment', 'cloudflare-workers', 0.85],
]);

function signal(category, dimension, packValue, confidence, evidence, supportTier) {
  const tier = supportTier ?? (dimension && packValue ? getDimensionOption(dimension, packValue)?.tier ?? 'generic' : 'generic');
  return { category, dimension, packValue, supportTier: tier, confidence, score: confidence, evidence };
}

function toStringMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!PROTO_POLLUTION_KEYS.has(k) && typeof v === 'string') out[k] = v;
  }
  return out;
}

function extractWorkspaces(raw) {
  if (Array.isArray(raw)) return raw.filter((item) => typeof item === 'string');
  if (raw && typeof raw === 'object' && Array.isArray(raw.packages)) {
    return raw.packages.filter((item) => typeof item === 'string');
  }
  return [];
}

function extractMajor(spec) {
  if (typeof spec !== 'string') return null;
  const cleaned = spec.trim().replace(/^workspace:/i, '');
  const m = cleaned.match(/^(?:[\^~>=<v\s]*)(\d+)(?:\.\d|\.[xX*]|-|[\s|]|$)/);
  return m ? Number.parseInt(m[1], 10) : null;
}

function detectLockfiles(resolvedRoot, warnings) {
  const lockfiles = [];
  for (const file of Object.keys(LOCKFILE_PM)) {
    const status = statRegularFileNoFollow(path.join(resolvedRoot, file));
    if (status === 'file') lockfiles.push(file);
    else if (status === 'symlink') warnings.push(`Ignored symlink lockfile: ${file}.`);
    else if (status !== 'missing') warnings.push(`Ignored non-regular lockfile: ${file}.`);
  }
  if (lockfiles.length > 1) {
    warnings.push(`Multiple lockfiles detected (${lockfiles.join(', ')}); package manager confidence reduced.`);
  }
  return lockfiles;
}

function detectPackageManager(pkgJson, lockfiles, signals, warnings) {
  let fieldPm = null;
  if (typeof pkgJson?.packageManager === 'string') {
    const pm = pkgJson.packageManager.trim().toLowerCase().split('@')[0];
    if (SUPPORTED_PMS.has(pm)) {
      fieldPm = pm;
      signals.push(signal('packageManager', 'packageManager', pm, 0.95, `package.json#packageManager (${pkgJson.packageManager})`));
    }
  }
  const distinctLockPms = [...new Set(lockfiles.map((file) => LOCKFILE_PM[file]))];
  const mismatch = fieldPm !== null && distinctLockPms.some((pm) => pm !== fieldPm);
  if (mismatch) {
    warnings.push(`packageManager field (${fieldPm}) conflicts with lockfiles (${lockfiles.join(', ')}).`);
  }
  const lockConf = lockfiles.length > 1 || mismatch ? 0.60 : 0.90;
  for (const file of lockfiles) {
    signals.push(signal('packageManager', 'packageManager', LOCKFILE_PM[file], lockConf, file));
  }
  return fieldPm ?? (distinctLockPms.length === 1 ? distinctLockPms[0] : null);
}

function collectCompoundDeps(deps, signals, warnings) {
  if (Object.hasOwn(deps, 'vite') && Object.hasOwn(deps, 'react')) {
    signals.push(signal('framework', 'framework', 'react-vite', 0.90, 'package.json: vite + react'));
  }
  if (Object.hasOwn(deps, 'expo')) {
    const hasRouter = Object.hasOwn(deps, 'expo-router');
    signals.push(signal('framework', 'framework', 'expo', hasRouter ? 0.95 : 0.85, hasRouter ? 'package.json: expo + expo-router' : 'package.json: expo'));
  }
  if (Object.hasOwn(deps, 'tailwindcss')) {
    const spec = deps.tailwindcss;
    if ((extractMajor(spec) ?? 0) >= 4) {
      signals.push(signal('styling', 'styling', 'tailwind-v4', 0.90, `package.json: tailwindcss@${spec}`));
    } else {
      warnings.push(`Tailwind CSS (${spec}) is not v4; recorded as generic custom technology tailwind-v3.`);
      signals.push(signal('styling', 'styling', 'custom', 0.80, `package.json: tailwindcss@${spec} (tailwind-v3)`, 'generic'));
    }
  }
  if (Object.hasOwn(deps, 'nativewind')) {
    const spec = deps.nativewind;
    if ((extractMajor(spec) ?? 0) >= 5) {
      signals.push(signal('styling', 'styling', 'nativewind-v5', 0.90, `package.json: nativewind@${spec}`));
    } else {
      warnings.push(`NativeWind (${spec}) is not v5; recorded as generic custom technology.`);
      signals.push(signal('styling', 'styling', 'custom', 0.80, `package.json: nativewind@${spec} (nativewind-legacy)`, 'generic'));
    }
  }
  const radixKey = Object.keys(deps).find((name) => name.startsWith('@radix-ui/'));
  const hasCva = Object.hasOwn(deps, 'class-variance-authority');
  if (hasCva && radixKey) signals.push(signal('uiLibrary', 'uiLibrary', 'shadcn-ui', 0.90, `package.json: class-variance-authority + ${radixKey}`));
  else if (radixKey) signals.push(signal('uiLibrary', 'uiLibrary', 'radix', 0.85, `package.json: ${radixKey}`));
  else if (hasCva) signals.push(signal('uiLibrary', 'uiLibrary', 'shadcn-ui', 0.80, 'package.json: class-variance-authority'));

  if (Object.hasOwn(deps, 'drizzle-orm')) {
    const spec = deps['drizzle-orm'];
    const isRc = /-(?:rc|beta)/i.test(spec) || (extractMajor(spec) ?? 0) >= 1;
    signals.push(signal('orm', 'orm', isRc ? 'drizzle-rc' : 'drizzle', 0.95, `package.json: drizzle-orm@${spec}`));
  }
  const prismaPkg = Object.hasOwn(deps, 'prisma') ? 'prisma' : Object.hasOwn(deps, '@prisma/client') ? '@prisma/client' : null;
  if (prismaPkg) signals.push(signal('orm', 'orm', 'prisma', 0.95, `package.json: ${prismaPkg}@${deps[prismaPkg]}`));
  const clerkPkg = Object.keys(deps).find((name) => name.startsWith('@clerk/'));
  if (clerkPkg) signals.push(signal('auth', 'auth', 'clerk', 0.95, `package.json: ${clerkPkg}@${deps[clerkPkg]}`));

  const hasVitest = Object.hasOwn(deps, 'vitest');
  const hasPlaywright = Object.hasOwn(deps, '@playwright/test');
  if (hasVitest && hasPlaywright) signals.push(signal('testing', 'testing', 'vitest-playwright', 0.95, 'package.json: vitest + @playwright/test'));
  else if (hasVitest) signals.push(signal('testing', 'testing', 'vitest', 0.90, 'package.json: vitest'));
  else if (hasPlaywright) signals.push(signal('testing', 'testing', 'vitest-playwright', 0.80, 'package.json: @playwright/test'));
  if (Object.hasOwn(deps, '@testing-library/react')) signals.push(signal('testing', null, null, 0.75, 'package.json: @testing-library/react', 'verified'));
  if (Object.hasOwn(deps, 'jest-expo')) signals.push(signal('testing', 'testing', 'jest-expo', 0.95, 'package.json: jest-expo'));
  else if (Object.hasOwn(deps, 'jest')) {
    warnings.push('Jest detected without jest-expo; recorded as generic custom testing runner.');
    signals.push(signal('testing', 'testing', 'custom', 0.80, `package.json: jest@${deps.jest}`, 'generic'));
  }
}

/**
 * Inspect `<root>/package.json` and root lockfiles safely without executing anything.
 *
 * @param {string} root Target directory path.
 * @returns {{ present: boolean, packageManager: string | null, lockfiles: string[], dependencies: Record<string, string>, devDependencies: Record<string, string>, scripts: Record<string, string>, workspaces: string[], signals: object[], warnings: string[] }}
 */
export function analyzePackageJson(root) {
  if (typeof root !== 'string' || root.trim() === '' || root.includes('\0')) {
    throw new Error('Invalid target directory path.');
  }
  const resolvedRoot = path.resolve(root);
  const warnings = [];
  const signals = [];
  const lockfiles = detectLockfiles(resolvedRoot, warnings);
  let parsed = null;
  let present = false;

  try {
    const pkgPath = safePath(resolvedRoot, 'package.json');
    const { exists, content } = readFileNoFollow(pkgPath, { maxBytes: MAX_DETECT_BYTES });
    if (exists && content !== null) {
      const candidate = parseJsonSafe(content, 'package.json');
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsed = candidate;
        present = true;
      } else {
        warnings.push('Malformed package.json: root value must be a JSON object.');
      }
    }
  } catch (err) {
    warnings.push(`Skipped package.json: ${err.message}`);
  }

  const dependencies = toStringMap(parsed?.dependencies);
  const devDependencies = toStringMap(parsed?.devDependencies);
  const scripts = toStringMap(parsed?.scripts);
  const workspaces = extractWorkspaces(parsed?.workspaces);
  const packageManager = detectPackageManager(parsed, lockfiles, signals, warnings);

  if (present) {
    const allDeps = { ...devDependencies, ...dependencies };
    for (const [pkg, dim, val, conf] of DEP_RULES) {
      if (Object.hasOwn(allDeps, pkg)) signals.push(signal(dim, dim, val, conf, `package.json: ${pkg}@${allDeps[pkg]}`));
    }
    collectCompoundDeps(allDeps, signals, warnings);
  }

  return { present, packageManager, lockfiles, dependencies, devDependencies, scripts, workspaces, signals, warnings };
}
