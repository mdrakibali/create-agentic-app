/**
 * Read-only package.json and lockfile analyzer for stack signal detection.
 * @module detect/package-json
 */

import path from 'node:path';
import { MAX_DETECT_BYTES, PROTO_POLLUTION_KEYS } from '../constants.mjs';
import { getDimensionOption } from '../catalog/dimensions.mjs';
import { readFileNoFollow, safePath, statRegularFileNoFollow } from '../utils/fs-safe.mjs';
import { parseJsonSafe } from '../utils/json.mjs';

const LOCKFILE_PM_MAP = Object.freeze({
  'package-lock.json': 'npm',
  'pnpm-lock.yaml': 'pnpm',
  'yarn.lock': 'yarn',
  'bun.lock': 'bun',
  'bun.lockb': 'bun',
});

const SUPPORTED_PMS = new Set(['npm', 'pnpm', 'yarn', 'bun']);

const SIMPLE_DEP_RULES = Object.freeze([
  { pkg: 'typescript', category: 'language', dimension: 'language', packValue: 'typescript', confidence: 0.95 },
  { pkg: 'next', category: 'framework', dimension: 'framework', packValue: 'nextjs', confidence: 0.95 },
  { pkg: 'hono', category: 'framework', dimension: 'framework', packValue: 'hono', confidence: 0.90 },
  { pkg: 'express', category: 'framework', dimension: 'framework', packValue: 'express', confidence: 0.90 },
  { pkg: 'fastify', category: 'framework', dimension: 'framework', packValue: 'fastify', confidence: 0.90 },
  { pkg: 'zustand', category: 'stateManagement', dimension: 'stateManagement', packValue: 'zustand', confidence: 0.90 },
  { pkg: '@reduxjs/toolkit', category: 'stateManagement', dimension: 'stateManagement', packValue: 'redux-toolkit', confidence: 0.90 },
  { pkg: 'jotai', category: 'stateManagement', dimension: 'stateManagement', packValue: 'jotai', confidence: 0.90 },
  { pkg: '@tanstack/react-query', category: 'serverState', dimension: 'serverState', packValue: 'tanstack-query', confidence: 0.90 },
  { pkg: 'swr', category: 'serverState', dimension: 'serverState', packValue: 'swr', confidence: 0.90 },
  { pkg: '@neondatabase/serverless', category: 'databaseProvider', dimension: 'databaseProvider', packValue: 'neon', confidence: 0.95 },
  { pkg: '@neondatabase/serverless', category: 'database', dimension: 'database', packValue: 'postgresql', confidence: 0.85 },
  { pkg: 'pg', category: 'database', dimension: 'database', packValue: 'postgresql', confidence: 0.85 },
  { pkg: 'postgres', category: 'database', dimension: 'database', packValue: 'postgresql', confidence: 0.85 },
  { pkg: 'better-sqlite3', category: 'database', dimension: 'database', packValue: 'sqlite', confidence: 0.90 },
  { pkg: 'better-sqlite3', category: 'databaseProvider', dimension: 'databaseProvider', packValue: 'local-sqlite', confidence: 0.75 },
  { pkg: '@libsql/client', category: 'databaseProvider', dimension: 'databaseProvider', packValue: 'turso', confidence: 0.90 },
  { pkg: '@libsql/client', category: 'database', dimension: 'database', packValue: 'sqlite', confidence: 0.85 },
  { pkg: '@supabase/supabase-js', category: 'databaseProvider', dimension: 'databaseProvider', packValue: 'supabase', confidence: 0.90 },
  { pkg: '@supabase/supabase-js', category: 'database', dimension: 'database', packValue: 'postgresql', confidence: 0.75 },
  { pkg: 'kysely', category: 'orm', dimension: 'orm', packValue: 'kysely', confidence: 0.95 },
  { pkg: 'better-auth', category: 'auth', dimension: 'auth', packValue: 'better-auth', confidence: 0.95 },
  { pkg: 'next-auth', category: 'auth', dimension: 'auth', packValue: 'authjs', confidence: 0.90 },
  { pkg: '@auth/core', category: 'auth', dimension: 'auth', packValue: 'authjs', confidence: 0.90 },
  { pkg: '@opennextjs/cloudflare', category: 'deployment', dimension: 'deployment', packValue: 'opennext-cloudflare', confidence: 0.95 },
  { pkg: 'wrangler', category: 'deployment', dimension: 'deployment', packValue: 'cloudflare-workers', confidence: 0.85 },
]);

function makeSignal({ category, dimension = null, packValue = null, confidence, evidence, supportTier }) {
  const tier = supportTier ?? (dimension && packValue ? getDimensionOption(dimension, packValue)?.tier ?? 'generic' : 'generic');
  return { category, dimension, packValue, supportTier: tier, confidence, score: confidence, evidence };
}

function toSafeStringMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, val] of Object.entries(raw)) {
    if (!PROTO_POLLUTION_KEYS.has(key) && typeof val === 'string') out[key] = val;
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

function extractMajorVersion(spec) {
  if (typeof spec !== 'string') return null;
  const cleaned = spec.trim().replace(/^workspace:/i, '');
  const match = cleaned.match(/^(?:[\^~>=<v\s]*)(\d+)(?:\.\d|\.[xX*]|-|[\s|]|$)/);
  return match ? Number.parseInt(match[1], 10) : null;
}

function detectLockfiles(resolvedRoot, warnings) {
  const lockfiles = [];
  for (const file of Object.keys(LOCKFILE_PM_MAP)) {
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
    const candidate = pkgJson.packageManager.trim().toLowerCase().split('@')[0];
    if (SUPPORTED_PMS.has(candidate)) {
      fieldPm = candidate;
      signals.push(makeSignal({
        category: 'packageManager',
        dimension: 'packageManager',
        packValue: fieldPm,
        confidence: 0.95,
        evidence: `package.json#packageManager (${pkgJson.packageManager})`,
      }));
    }
  }
  const lockPms = lockfiles.map((file) => LOCKFILE_PM_MAP[file]);
  const distinctLockPms = [...new Set(lockPms)];
  const fieldMismatch = fieldPm !== null && distinctLockPms.some((pm) => pm !== fieldPm);
  if (fieldMismatch) {
    warnings.push(`packageManager field (${fieldPm}) conflicts with lockfiles (${lockfiles.join(', ')}).`);
  }
  const hasConflict = lockfiles.length > 1 || fieldMismatch;
  for (const file of lockfiles) {
    signals.push(makeSignal({
      category: 'packageManager',
      dimension: 'packageManager',
      packValue: LOCKFILE_PM_MAP[file],
      confidence: hasConflict ? 0.60 : 0.90,
      evidence: file,
    }));
  }
  return fieldPm ?? (distinctLockPms.length === 1 ? distinctLockPms[0] : null);
}

function collectDependencySignals(allDeps, signals, warnings) {
  for (const rule of SIMPLE_DEP_RULES) {
    if (Object.hasOwn(allDeps, rule.pkg)) {
      signals.push(makeSignal({ ...rule, evidence: `package.json: ${rule.pkg}@${allDeps[rule.pkg]}` }));
    }
  }
  if (Object.hasOwn(allDeps, 'vite') && Object.hasOwn(allDeps, 'react')) {
    signals.push(makeSignal({ category: 'framework', dimension: 'framework', packValue: 'react-vite', confidence: 0.90, evidence: 'package.json: vite + react' }));
  }
  if (Object.hasOwn(allDeps, 'expo')) {
    const hasRouter = Object.hasOwn(allDeps, 'expo-router');
    signals.push(makeSignal({
      category: 'framework',
      dimension: 'framework',
      packValue: 'expo',
      confidence: hasRouter ? 0.95 : 0.85,
      evidence: hasRouter ? 'package.json: expo + expo-router' : 'package.json: expo',
    }));
  }
  if (Object.hasOwn(allDeps, 'tailwindcss')) {
    const spec = allDeps.tailwindcss;
    if ((extractMajorVersion(spec) ?? 0) >= 4) {
      signals.push(makeSignal({ category: 'styling', dimension: 'styling', packValue: 'tailwind-v4', confidence: 0.90, evidence: `package.json: tailwindcss@${spec}` }));
    } else {
      warnings.push(`Tailwind CSS (${spec}) is not v4; recorded as generic custom technology tailwind-v3.`);
      signals.push(makeSignal({ category: 'styling', dimension: 'styling', packValue: 'custom', supportTier: 'generic', confidence: 0.80, evidence: `package.json: tailwindcss@${spec} (tailwind-v3)` }));
    }
  }
  if (Object.hasOwn(allDeps, 'nativewind')) {
    const spec = allDeps.nativewind;
    if ((extractMajorVersion(spec) ?? 0) >= 5) {
      signals.push(makeSignal({ category: 'styling', dimension: 'styling', packValue: 'nativewind-v5', confidence: 0.90, evidence: `package.json: nativewind@${spec}` }));
    } else {
      warnings.push(`NativeWind (${spec}) is not v5; recorded as generic custom technology.`);
      signals.push(makeSignal({ category: 'styling', dimension: 'styling', packValue: 'custom', supportTier: 'generic', confidence: 0.80, evidence: `package.json: nativewind@${spec} (nativewind-legacy)` }));
    }
  }
  const radixKey = Object.keys(allDeps).find((name) => name.startsWith('@radix-ui/'));
  const hasCva = Object.hasOwn(allDeps, 'class-variance-authority');
  if (hasCva && radixKey) {
    signals.push(makeSignal({ category: 'uiLibrary', dimension: 'uiLibrary', packValue: 'shadcn-ui', confidence: 0.90, evidence: `package.json: class-variance-authority + ${radixKey}` }));
  } else if (radixKey) {
    signals.push(makeSignal({ category: 'uiLibrary', dimension: 'uiLibrary', packValue: 'radix', confidence: 0.85, evidence: `package.json: ${radixKey}` }));
  } else if (hasCva) {
    signals.push(makeSignal({ category: 'uiLibrary', dimension: 'uiLibrary', packValue: 'shadcn-ui', confidence: 0.80, evidence: 'package.json: class-variance-authority' }));
  }
  if (Object.hasOwn(allDeps, 'drizzle-orm')) {
    const spec = allDeps['drizzle-orm'];
    const isRc = /-(?:rc|beta)/i.test(spec) || (extractMajorVersion(spec) ?? 0) >= 1;
    signals.push(makeSignal({ category: 'orm', dimension: 'orm', packValue: isRc ? 'drizzle-rc' : 'drizzle', confidence: 0.95, evidence: `package.json: drizzle-orm@${spec}` }));
  }
  if (Object.hasOwn(allDeps, 'prisma') || Object.hasOwn(allDeps, '@prisma/client')) {
    const pkgName = Object.hasOwn(allDeps, 'prisma') ? 'prisma' : '@prisma/client';
    signals.push(makeSignal({ category: 'orm', dimension: 'orm', packValue: 'prisma', confidence: 0.95, evidence: `package.json: ${pkgName}@${allDeps[pkgName]}` }));
  }
  const clerkKey = Object.keys(allDeps).find((name) => name.startsWith('@clerk/'));
  if (clerkKey) {
    signals.push(makeSignal({ category: 'auth', dimension: 'auth', packValue: 'clerk', confidence: 0.95, evidence: `package.json: ${clerkKey}@${allDeps[clerkKey]}` }));
  }
  const hasVitest = Object.hasOwn(allDeps, 'vitest');
  const hasPlaywright = Object.hasOwn(allDeps, '@playwright/test');
  if (hasVitest && hasPlaywright) {
    signals.push(makeSignal({ category: 'testing', dimension: 'testing', packValue: 'vitest-playwright', confidence: 0.95, evidence: 'package.json: vitest + @playwright/test' }));
  } else if (hasVitest) {
    signals.push(makeSignal({ category: 'testing', dimension: 'testing', packValue: 'vitest', confidence: 0.90, evidence: 'package.json: vitest' }));
  } else if (hasPlaywright) {
    signals.push(makeSignal({ category: 'testing', dimension: 'testing', packValue: 'vitest-playwright', confidence: 0.80, evidence: 'package.json: @playwright/test' }));
  }
  if (Object.hasOwn(allDeps, '@testing-library/react')) {
    signals.push(makeSignal({ category: 'testing', supportTier: 'verified', confidence: 0.75, evidence: 'package.json: @testing-library/react' }));
  }
  if (Object.hasOwn(allDeps, 'jest-expo')) {
    signals.push(makeSignal({ category: 'testing', dimension: 'testing', packValue: 'jest-expo', confidence: 0.95, evidence: 'package.json: jest-expo' }));
  } else if (Object.hasOwn(allDeps, 'jest')) {
    warnings.push('Jest detected without jest-expo; recorded as generic custom testing runner.');
    signals.push(makeSignal({ category: 'testing', dimension: 'testing', packValue: 'custom', supportTier: 'generic', confidence: 0.80, evidence: `package.json: jest@${allDeps.jest}` }));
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

  const dependencies = toSafeStringMap(parsed?.dependencies);
  const devDependencies = toSafeStringMap(parsed?.devDependencies);
  const scripts = toSafeStringMap(parsed?.scripts);
  const workspaces = extractWorkspaces(parsed?.workspaces);
  const packageManager = detectPackageManager(parsed, lockfiles, signals, warnings);

  if (present) {
    collectDependencySignals({ ...devDependencies, ...dependencies }, signals, warnings);
  }

  return { present, packageManager, lockfiles, dependencies, devDependencies, scripts, workspaces, signals, warnings };
}
