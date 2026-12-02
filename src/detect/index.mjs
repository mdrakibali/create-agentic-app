/**
 * Repository detection orchestrator combining package.json and filesystem signals.
 * @module detect/index
 */

import { SUPPORTED_CLIENTS } from '../catalog/clients.mjs';
import { DIMENSION_KEYS, getDimensionOption } from '../catalog/dimensions.mjs';
import { validateTargetRoot } from '../utils/fs-safe.mjs';
import { slugify } from '../utils/text.mjs';
import { analyzePackageJson } from './package-json.mjs';
import { analyzeRepoSignals } from './repo-signals.mjs';

const TIER_PRIORITY = Object.freeze({ verified: 3, experimental: 2, generic: 1 });
const RUNTIME_BY_FRAMEWORK = Object.freeze({
  expo: 'expo-react-native',
  'react-vite': 'browser',
  nextjs: 'node',
  'nextjs-hono': 'node',
  hono: 'node',
  express: 'node',
  fastify: 'node',
});
const CUSTOM_HINTS = Object.freeze([
  ['tailwind-v3', 'Tailwind CSS v3', 'tailwind-v3', 'styling'],
  ['nativewind-legacy', 'NativeWind (legacy)', 'nativewind-legacy', 'styling'],
  ['jest', 'Jest', 'jest', 'testing'],
]);

function buildSignalSet(rawSignals) {
  const absorbed = new Map();
  const absorb = (dim, val) => {
    if (!absorbed.has(dim)) absorbed.set(dim, new Set());
    absorbed.get(dim).add(val);
  };
  const has = (dim, val) => rawSignals.some((s) => s.dimension === dim && s.packValue === val);
  const boost = (dim, val, minConf) => {
    for (const s of signals) {
      if (s.dimension === dim && s.packValue === val && s.confidence < minConf) {
        s.confidence = minConf;
        s.score = minConf;
      }
    }
  };
  const signals = rawSignals.map((s) => ({ ...s }));

  if (has('framework', 'nextjs') && has('framework', 'hono')) {
    absorb('framework', 'nextjs');
    absorb('framework', 'hono');
    signals.push({
      category: 'framework',
      dimension: 'framework',
      packValue: 'nextjs-hono',
      supportTier: 'verified',
      confidence: 0.98,
      score: 0.98,
      evidence: 'combined: next + hono',
    });
  }
  if (has('styling', 'nativewind-v5') && has('styling', 'tailwind-v4')) {
    absorb('styling', 'tailwind-v4');
    boost('styling', 'nativewind-v5', 0.95);
  }
  if (has('testing', 'vitest-playwright') && has('testing', 'vitest')) {
    absorb('testing', 'vitest');
    boost('testing', 'vitest-playwright', 0.95);
  }
  if (has('deployment', 'opennext-cloudflare') && has('deployment', 'cloudflare-workers')) {
    absorb('deployment', 'cloudflare-workers');
  }
  return { signals, absorbed };
}

function resolveDimensions(signals, absorbed, warnings) {
  const dimensions = {};
  const winners = {};
  for (const dim of DIMENSION_KEYS) {
    const byValue = new Map();
    for (const sig of signals) {
      if (sig.dimension !== dim || !sig.packValue) continue;
      const cur = byValue.get(sig.packValue);
      if (!cur || sig.confidence > cur.confidence) byValue.set(sig.packValue, { ...sig });
    }
    if (byValue.size === 0) continue;

    const candidates = [...byValue.values()].sort((a, b) => {
      if (b.confidence !== a.confidence) return b.confidence - a.confidence;
      const tierDiff = (TIER_PRIORITY[b.supportTier] ?? 0) - (TIER_PRIORITY[a.supportTier] ?? 0);
      return tierDiff !== 0 ? tierDiff : a.packValue.localeCompare(b.packValue);
    });

    const winner = candidates[0];
    dimensions[dim] = winner.packValue;
    winners[dim] = winner;
    const absorbedSet = absorbed.get(dim);
    for (const runnerUp of candidates.slice(1)) {
      if (absorbedSet?.has(runnerUp.packValue)) continue;
      warnings.push(
        `Multiple ${dim} candidates detected: selected "${winner.packValue}" (${winner.confidence.toFixed(2)}) over "${runnerUp.packValue}" (${runnerUp.confidence.toFixed(2)}).`,
      );
    }
  }
  return { dimensions, winners };
}

function inferProjectType(dimensions, signals, detectedDirs) {
  const fw = dimensions.framework;
  if (fw === 'expo') return 'mobile-frontend';
  const hasNext = fw === 'nextjs' || fw === 'nextjs-hono';
  const hasServer = Boolean(
    dimensions.database || dimensions.databaseProvider || dimensions.orm || dimensions.auth || fw === 'nextjs-hono' ||
    signals.some((s) => s.dimension === 'framework' && ['hono', 'express', 'fastify'].includes(s.packValue)) ||
    detectedDirs.includes('src/server') || detectedDirs.includes('src/modules'),
  );
  if (hasNext && hasServer) return 'fullstack-web';
  if (hasNext || fw === 'react-vite') return 'web-frontend';
  if (['hono', 'express', 'fastify'].includes(fw) || dimensions.deployment === 'cloudflare-workers') {
    return 'dedicated-backend';
  }
  return 'custom-project';
}

function collectCustomTechnologies(dimensions, winners, signals) {
  const bySlug = new Map();
  const add = (entry) => {
    if (!bySlug.has(entry.slug)) bySlug.set(entry.slug, entry);
  };
  for (const [dim, value] of Object.entries(dimensions)) {
    if (value === 'custom') continue;
    const option = getDimensionOption(dim, value);
    if (option?.tier === 'generic') {
      add({ name: option.label, slug: option.id, category: dim, supportTier: 'generic', origin: 'detected', evidence: winners[dim]?.evidence ?? dim });
    }
  }
  for (const sig of signals) {
    if (sig.packValue !== 'custom') continue;
    const hint = CUSTOM_HINTS.find(([needle]) => sig.evidence.includes(needle));
    if (hint) add({ name: hint[1], slug: hint[2], category: hint[3], supportTier: 'generic', origin: 'detected', evidence: sig.evidence });
    else add({ name: sig.category || 'Custom Tech', slug: slugify(sig.category || 'custom-tech') || 'custom-tech', category: sig.category || 'optional-modules', supportTier: 'generic', origin: 'detected', evidence: sig.evidence });
  }
  return [...bySlug.values()];
}

/**
 * Perform read-only detection across package.json and repository markers.
 *
 * @param {string} root Target directory path.
 * @returns {object} Structured DetectionReport.
 */
export function detectRepository(root) {
  const { root: resolvedRoot } = validateTargetRoot(root, 'detect');
  const pkg = analyzePackageJson(resolvedRoot);
  const repo = analyzeRepoSignals(resolvedRoot);
  const warnings = [...pkg.warnings, ...repo.warnings];
  const { signals, absorbed } = buildSignalSet([...pkg.signals, ...repo.signals]);
  const { dimensions, winners } = resolveDimensions(signals, absorbed, warnings);

  if (!dimensions.language && pkg.present) dimensions.language = 'javascript';
  if (!dimensions.runtime) {
    if (['opennext-cloudflare', 'cloudflare-workers'].includes(dimensions.deployment)) dimensions.runtime = 'cloudflare-workers';
    else if (dimensions.framework && RUNTIME_BY_FRAMEWORK[dimensions.framework]) dimensions.runtime = RUNTIME_BY_FRAMEWORK[dimensions.framework];
  }
  if (!dimensions.database) {
    if (['neon', 'supabase', 'local-postgres'].includes(dimensions.databaseProvider)) dimensions.database = 'postgresql';
    else if (['cloudflare-d1', 'local-sqlite', 'turso'].includes(dimensions.databaseProvider)) dimensions.database = 'sqlite';
    else if (['drizzle', 'drizzle-rc', 'prisma', 'kysely'].includes(dimensions.orm)) {
      dimensions.database = 'postgresql';
      warnings.push(`Detected ORM (${dimensions.orm}) without explicit database driver; assuming postgresql for AI context.`);
    }
  }
  if (dimensions.serverState === 'rtk-query' && !dimensions.stateManagement) {
    dimensions.stateManagement = 'redux-toolkit';
  }

  const monorepoMarkers = [...repo.monorepo.markers, ...(pkg.workspaces.length > 0 ? ['package.json#workspaces'] : [])];
  const monorepo = { detected: monorepoMarkers.length > 0, markers: monorepoMarkers, workspaces: pkg.workspaces };
  const projectType = inferProjectType(dimensions, signals, repo.detectedDirectories);
  const optionalModules = [
    ...(dimensions.framework === 'nextjs-hono' ? ['hono'] : []),
    ...(signals.some((s) => /playwright/i.test(s.evidence)) ? ['playwright'] : []),
    ...(repo.ciDetected ? ['ci'] : []),
    ...(monorepo.detected ? ['monorepo'] : []),
  ];
  const customTechnologies = collectCustomTechnologies(dimensions, winners, signals);
  const action = repo.existingAgentic ? 'update' : 'init';
  const recommendedClients = repo.existingAiClients.length > 0 ? [...repo.existingAiClients] : [...SUPPORTED_CLIENTS];
  const clientArg = recommendedClients.join(',');

  return {
    root: resolvedRoot,
    git: repo.git,
    monorepo,
    packageManager: dimensions.packageManager ?? pkg.packageManager ?? null,
    existingAgentic: repo.existingAgentic,
    existingAiClients: repo.existingAiClients,
    detectedDirectories: repo.detectedDirectories,
    detectedScripts: pkg.scripts,
    projectType,
    dimensions,
    optionalModules,
    customTechnologies,
    signals,
    warnings,
    recommendation: {
      action,
      mode: 'ai-only',
      recommendedClients,
      conflictRisks: [...repo.conflictRisks],
      previewCommand: action === 'update'
        ? 'agentic update . --dry-run'
        : `agentic init . --project-type ${projectType} --mode ai-only --clients ${clientArg} --dry-run`,
      applyCommand: action === 'update'
        ? 'agentic update .'
        : `agentic init . --project-type ${projectType} --mode ai-only --clients ${clientArg}`,
    },
  };
}

/**
 * Converts a DetectionReport into a partial config object accepted by resolveConfig().
 *
 * @param {object} report Output from detectRepository().
 * @returns {object} Partial configuration compatible with schema.resolveConfig().
 */
export function detectionToPartialConfig(report) {
  if (!report || typeof report !== 'object') return {};
  const flags = new Set(Array.isArray(report.optionalModules) ? report.optionalModules : []);
  const clients = report.existingAiClients?.length > 0 ? report.existingAiClients : undefined;
  return {
    projectType: report.projectType,
    dimensions: { ...(report.dimensions || {}) },
    optionalModules: {
      honoAdapter: flags.has('hono'),
      playwright: flags.has('playwright'),
      ci: flags.has('ci'),
    },
    ...(clients ? { clients: [...clients] } : {}),
    ...(Array.isArray(report.customTechnologies) && report.customTechnologies.length > 0
      ? { customTechnologies: report.customTechnologies }
      : {}),
  };
}
