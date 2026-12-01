/**
 * Read-only repository filesystem signal detector (no secret reads or child processes).
 * @module detect/repo-signals
 */

import fs from 'node:fs';
import path from 'node:path';
import { MANIFEST_PATH, MAX_DETECT_BYTES } from '../constants.mjs';
import { SUPPORTED_CLIENTS } from '../catalog/clients.mjs';
import { getDimensionOption } from '../catalog/dimensions.mjs';
import { readFileNoFollow, safePath, statRegularFileNoFollow } from '../utils/fs-safe.mjs';
import { parseJsonSafe } from '../utils/json.mjs';

const MONOREPO_MARKERS = Object.freeze(['pnpm-workspace.yaml', 'turbo.json', 'nx.json']);
const DIRECTORY_MARKERS = Object.freeze(['src/app', 'src/server', 'src/modules', 'app', 'pages', 'tests', 'e2e', 'src']);

const FILE_GROUPS = Object.freeze([
  [['tsconfig.json'], 'language', 'language', 0.90, 'typescript'],
  [['next.config.ts', 'next.config.mjs', 'next.config.js', 'next.config.cjs'], 'framework', 'framework', 0.85, 'nextjs'],
  [['vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vite.config.mjs'], 'tooling', null, 0.80, null],
  [['open-next.config.ts', 'open-next.config.mjs', 'open-next.config.js'], 'deployment', 'deployment', 0.90, 'opennext-cloudflare'],
  [['wrangler.jsonc', 'wrangler.toml', 'wrangler.json'], 'deployment', 'deployment', 0.85, 'cloudflare-workers'],
  [['eas.json'], 'deployment', 'deployment', 0.95, 'eas'],
  [['drizzle.config.ts', 'drizzle.config.js', 'drizzle.config.mjs'], 'orm', 'orm', 0.90, 'drizzle'],
  [['components.json'], 'uiLibrary', 'uiLibrary', 0.95, 'shadcn-ui'],
  [['vitest.config.ts', 'vitest.config.mts', 'vitest.config.js'], 'testing', 'testing', 0.85, 'vitest'],
  [['playwright.config.ts', 'playwright.config.js'], 'testing', 'testing', 0.85, 'vitest-playwright'],
  [['pyproject.toml', 'requirements.txt'], 'language', 'language', 0.90, 'python'],
  [['go.mod'], 'language', 'language', 0.90, 'go'],
  [['Cargo.toml'], 'language', 'language', 0.90, 'rust'],
]);

const AI_FILES = Object.freeze([['AGENTS.md', null], ['CLAUDE.md', 'claude'], ['GEMINI.md', 'antigravity'], ['.cursorignore', 'cursor'], ['.mcp.json', 'claude']]);
const AI_DIRS = Object.freeze([['.agents', 'antigravity'], ['.claude', 'claude'], ['.codex', 'codex'], ['.cursor', 'cursor']]);
const PRISMA_DB = Object.freeze({ postgresql: 'postgresql', postgres: 'postgresql', cockroachdb: 'postgresql', sqlite: 'sqlite', mysql: 'mysql', mongodb: 'mongodb' });

function signal(category, dimension, packValue, confidence, evidence) {
  const supportTier = dimension && packValue ? getDimensionOption(dimension, packValue)?.tier ?? 'generic' : 'verified';
  return { category, dimension, packValue, supportTier, confidence, score: confidence, evidence };
}

function lstatSafe(targetPath) {
  try {
    return fs.lstatSync(targetPath);
  } catch (err) {
    if (err?.code === 'ENOENT') return null;
    throw err;
  }
}

function probeRegularFile(resolvedRoot, rel, warnings) {
  try {
    const target = safePath(resolvedRoot, rel);
    return statRegularFileNoFollow(target) === 'file' ? target : null;
  } catch (err) {
    if (err?.code === 'ELOOP') warnings.push(`Ignored symlink path: ${rel}.`);
    return null;
  }
}

function probeDir(resolvedRoot, rel, warnings) {
  let current = resolvedRoot;
  for (const part of rel.split('/')) {
    if (!part || part === '.' || part === '..') return false;
    current = path.join(current, part);
    const st = lstatSafe(current);
    if (!st) return false;
    if (st.isSymbolicLink()) {
      warnings.push(`Ignored symlink directory: ${rel}.`);
      return false;
    }
    if (!st.isDirectory()) return false;
  }
  return true;
}

function detectGit(resolvedRoot, warnings) {
  const st = lstatSafe(path.join(resolvedRoot, '.git'));
  if (!st) return { detected: false, isWorktree: false };
  if (st.isSymbolicLink()) {
    warnings.push('Ignored symlink .git.');
    return { detected: false, isWorktree: false };
  }
  if (st.isDirectory()) return { detected: true, isWorktree: false };
  if (st.isFile()) return { detected: true, isWorktree: true };
  return { detected: false, isWorktree: false };
}

function inspectAppJson(resolvedRoot, signals, warnings) {
  const appJsonPath = probeRegularFile(resolvedRoot, 'app.json', warnings);
  if (!appJsonPath) return;
  try {
    const { exists, content } = readFileNoFollow(appJsonPath, { maxBytes: MAX_DETECT_BYTES });
    if (!exists || content === null) return;
    const parsed = parseJsonSafe(content, 'app.json');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Object.hasOwn(parsed, 'expo')) {
      signals.push(signal('framework', 'framework', 'expo', 0.85, 'app.json#expo'));
    }
  } catch (err) {
    warnings.push(`Skipped app.json inspection: ${err.message}`);
  }
}

function inspectPrismaSchema(resolvedRoot, signals, warnings) {
  const schemaPath = probeRegularFile(resolvedRoot, 'prisma/schema.prisma', warnings);
  if (!schemaPath) return;
  signals.push(signal('orm', 'orm', 'prisma', 0.90, 'prisma/schema.prisma'));
  try {
    const { exists, content } = readFileNoFollow(schemaPath, { maxBytes: MAX_DETECT_BYTES });
    if (!exists || typeof content !== 'string') return;
    const match = content.match(/datasource\s+[A-Za-z_][A-Za-z0-9_]*\s*\{[\s\S]*?\bprovider\s*=\s*["']([A-Za-z0-9_-]+)["']/i);
    const providerKey = match?.[1]?.toLowerCase();
    const mappedDb = providerKey ? PRISMA_DB[providerKey] : null;
    if (mappedDb) signals.push(signal('database', 'database', mappedDb, 0.95, `prisma/schema.prisma: provider=${providerKey}`));
  } catch (err) {
    warnings.push(`Skipped prisma/schema.prisma inspection: ${err.message}`);
  }
}

function inspectAiMarkers(resolvedRoot, existingAgentic, warnings) {
  const clients = new Set();
  const existingAiFiles = [];
  for (const [rel, client] of AI_FILES) {
    if (probeRegularFile(resolvedRoot, rel, warnings)) {
      existingAiFiles.push(rel);
      if (client) clients.add(client);
    }
  }
  for (const [rel, client] of AI_DIRS) {
    if (probeDir(resolvedRoot, rel, warnings)) {
      existingAiFiles.push(rel);
      if (client) clients.add(client);
    }
  }
  const existingAiClients = SUPPORTED_CLIENTS.filter((client) => clients.has(client));
  const conflictRisks = existingAgentic
    ? []
    : existingAiFiles.map((rel) => `Existing ${rel} detected without .agentic/manifest.json; review or back up before init.`);
  return { existingAiClients, existingAiFiles, conflictRisks };
}

/**
 * Inspect non-secret repository marker files, directory structure, and AI client markers.
 *
 * @param {string} root Target directory path.
 * @returns {{ git: { detected: boolean, isWorktree: boolean }, monorepo: { detected: boolean, markers: string[] }, ciDetected: boolean, existingAgentic: boolean, existingAiClients: string[], existingAiFiles: string[], detectedDirectories: string[], conflictRisks: string[], signals: object[], warnings: string[] }}
 */
export function analyzeRepoSignals(root) {
  if (typeof root !== 'string' || root.trim() === '' || root.includes('\0')) {
    throw new Error('Invalid target directory path.');
  }
  const resolvedRoot = path.resolve(root);
  const warnings = [];
  const signals = [];
  const git = detectGit(resolvedRoot, warnings);

  const monorepoMarkers = [];
  for (const marker of MONOREPO_MARKERS) {
    if (probeRegularFile(resolvedRoot, marker, warnings)) {
      monorepoMarkers.push(marker);
      signals.push(signal('monorepo', null, null, 0.90, marker));
      if (marker === 'pnpm-workspace.yaml') signals.push(signal('packageManager', 'packageManager', 'pnpm', 0.85, marker));
    }
  }
  for (const [files, category, dim, conf, val] of FILE_GROUPS) {
    const matched = files.find((rel) => probeRegularFile(resolvedRoot, rel, warnings));
    if (matched) signals.push(signal(category, dim, val, conf, matched));
  }

  inspectAppJson(resolvedRoot, signals, warnings);
  inspectPrismaSchema(resolvedRoot, signals, warnings);

  const ciDetected = probeDir(resolvedRoot, '.github/workflows', warnings);
  if (ciDetected) signals.push(signal('ci', null, null, 0.95, '.github/workflows'));

  const detectedDirectories = DIRECTORY_MARKERS.filter((dir) => probeDir(resolvedRoot, dir, warnings));
  const existingAgentic = probeRegularFile(resolvedRoot, MANIFEST_PATH, warnings) !== null;
  const { existingAiClients, existingAiFiles, conflictRisks } = inspectAiMarkers(resolvedRoot, existingAgentic, warnings);

  return {
    git,
    monorepo: { detected: monorepoMarkers.length > 0, markers: monorepoMarkers },
    ciDetected,
    existingAgentic,
    existingAiClients,
    existingAiFiles,
    detectedDirectories,
    conflictRisks,
    signals,
    warnings,
  };
}
