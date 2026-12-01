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

const FILE_SIGNAL_GROUPS = Object.freeze([
  { files: ['tsconfig.json'], category: 'language', dimension: 'language', packValue: 'typescript', confidence: 0.90 },
  { files: ['next.config.ts', 'next.config.mjs', 'next.config.js', 'next.config.cjs'], category: 'framework', dimension: 'framework', packValue: 'nextjs', confidence: 0.85 },
  { files: ['vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vite.config.mjs'], category: 'tooling', dimension: null, packValue: null, confidence: 0.80 },
  { files: ['open-next.config.ts', 'open-next.config.mjs', 'open-next.config.js'], category: 'deployment', dimension: 'deployment', packValue: 'opennext-cloudflare', confidence: 0.90 },
  { files: ['wrangler.jsonc', 'wrangler.toml', 'wrangler.json'], category: 'deployment', dimension: 'deployment', packValue: 'cloudflare-workers', confidence: 0.85 },
  { files: ['eas.json'], category: 'deployment', dimension: 'deployment', packValue: 'eas', confidence: 0.95 },
  { files: ['drizzle.config.ts', 'drizzle.config.js', 'drizzle.config.mjs'], category: 'orm', dimension: 'orm', packValue: 'drizzle', confidence: 0.90 },
  { files: ['components.json'], category: 'uiLibrary', dimension: 'uiLibrary', packValue: 'shadcn-ui', confidence: 0.95 },
  { files: ['vitest.config.ts', 'vitest.config.mts', 'vitest.config.js'], category: 'testing', dimension: 'testing', packValue: 'vitest', confidence: 0.85 },
  { files: ['playwright.config.ts', 'playwright.config.js'], category: 'testing', dimension: 'testing', packValue: 'vitest-playwright', confidence: 0.85 },
  { files: ['pyproject.toml', 'requirements.txt'], category: 'language', dimension: 'language', packValue: 'python', confidence: 0.90 },
  { files: ['go.mod'], category: 'language', dimension: 'language', packValue: 'go', confidence: 0.90 },
  { files: ['Cargo.toml'], category: 'language', dimension: 'language', packValue: 'rust', confidence: 0.90 },
]);

const AI_FILE_MARKERS = Object.freeze([
  { rel: 'AGENTS.md', client: null },
  { rel: 'CLAUDE.md', client: 'claude' },
  { rel: 'GEMINI.md', client: 'antigravity' },
  { rel: '.cursorignore', client: 'cursor' },
  { rel: '.mcp.json', client: 'claude' },
]);

const AI_DIR_MARKERS = Object.freeze([
  { rel: '.agents', client: 'antigravity' },
  { rel: '.claude', client: 'claude' },
  { rel: '.codex', client: 'codex' },
  { rel: '.cursor', client: 'cursor' },
]);

const PRISMA_PROVIDER_MAP = Object.freeze({
  postgresql: 'postgresql',
  postgres: 'postgresql',
  cockroachdb: 'postgresql',
  sqlite: 'sqlite',
  mysql: 'mysql',
  mongodb: 'mongodb',
});

function makeSignal({ category, dimension = null, packValue = null, confidence, evidence, supportTier }) {
  const tier = supportTier ?? (dimension && packValue ? getDimensionOption(dimension, packValue)?.tier ?? 'generic' : 'verified');
  return { category, dimension, packValue, supportTier: tier, confidence, score: confidence, evidence };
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
  const parts = rel.split('/');
  let current = resolvedRoot;
  for (const part of parts) {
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
      signals.push(makeSignal({ category: 'framework', dimension: 'framework', packValue: 'expo', confidence: 0.85, evidence: 'app.json#expo' }));
    }
  } catch (err) {
    warnings.push(`Skipped app.json inspection: ${err.message}`);
  }
}

function inspectPrismaSchema(resolvedRoot, signals, warnings) {
  const schemaPath = probeRegularFile(resolvedRoot, 'prisma/schema.prisma', warnings);
  if (!schemaPath) return;
  signals.push(makeSignal({ category: 'orm', dimension: 'orm', packValue: 'prisma', confidence: 0.90, evidence: 'prisma/schema.prisma' }));
  try {
    const { exists, content } = readFileNoFollow(schemaPath, { maxBytes: MAX_DETECT_BYTES });
    if (!exists || typeof content !== 'string') return;
    const match = content.match(/datasource\s+[A-Za-z_][A-Za-z0-9_]*\s*\{[\s\S]*?\bprovider\s*=\s*["']([A-Za-z0-9_-]+)["']/i);
    const providerKey = match?.[1]?.toLowerCase();
    const mappedDb = providerKey ? PRISMA_PROVIDER_MAP[providerKey] : null;
    if (mappedDb) {
      signals.push(makeSignal({
        category: 'database',
        dimension: 'database',
        packValue: mappedDb,
        confidence: 0.95,
        evidence: `prisma/schema.prisma: provider=${providerKey}`,
      }));
    }
  } catch (err) {
    warnings.push(`Skipped prisma/schema.prisma inspection: ${err.message}`);
  }
}

function inspectAiMarkers(resolvedRoot, existingAgentic, warnings) {
  const clientSet = new Set();
  const existingAiFiles = [];
  for (const marker of AI_FILE_MARKERS) {
    if (probeRegularFile(resolvedRoot, marker.rel, warnings)) {
      existingAiFiles.push(marker.rel);
      if (marker.client) clientSet.add(marker.client);
    }
  }
  for (const marker of AI_DIR_MARKERS) {
    if (probeDir(resolvedRoot, marker.rel, warnings)) {
      existingAiFiles.push(marker.rel);
      if (marker.client) clientSet.add(marker.client);
    }
  }
  const existingAiClients = SUPPORTED_CLIENTS.filter((client) => clientSet.has(client));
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
      signals.push(makeSignal({ category: 'monorepo', confidence: 0.90, evidence: marker }));
      if (marker === 'pnpm-workspace.yaml') {
        signals.push(makeSignal({ category: 'packageManager', dimension: 'packageManager', packValue: 'pnpm', confidence: 0.85, evidence: marker }));
      }
    }
  }

  for (const group of FILE_SIGNAL_GROUPS) {
    const matched = group.files.find((rel) => probeRegularFile(resolvedRoot, rel, warnings));
    if (matched) signals.push(makeSignal({ ...group, evidence: matched }));
  }

  inspectAppJson(resolvedRoot, signals, warnings);
  inspectPrismaSchema(resolvedRoot, signals, warnings);

  const ciDetected = probeDir(resolvedRoot, '.github/workflows', warnings);
  if (ciDetected) {
    signals.push(makeSignal({ category: 'ci', confidence: 0.95, evidence: '.github/workflows' }));
  }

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
