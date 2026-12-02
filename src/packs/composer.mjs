/**
 * Deterministic 18-category pack resolver and monotonic PackPlan composer.
 * @module packs/composer
 */

import { GENERATION_MODES, PROJECT_TYPE_META, normalizeProjectType } from '../catalog/project-types.mjs';
import { PM_ADAPTERS, VERSIONS } from '../catalog/versions.mjs';
import { PROTO_POLLUTION_KEYS } from '../constants.mjs';
import { BACKEND_PACKS } from './backend-packs.mjs';
import { CORE_PACKS, definePack } from './core-packs.mjs';
import { MOBILE_PACKS } from './mobile-packs.mjs';
import { MODULE_PACKS } from './module-packs.mjs';
import { WEB_PACKS } from './web-packs.mjs';

export const CATEGORY_ORDER = Object.freeze([
  'project-type', 'language', 'package-manager', 'runtime', 'architecture', 'framework',
  'styling', 'ui-library', 'state-management', 'server-state', 'database', 'db-provider',
  'orm', 'auth', 'testing', 'deployment', 'optional-modules', 'custom',
]);
export const ALL_PACKS = Object.freeze({ ...CORE_PACKS, ...WEB_PACKS, ...MOBILE_PACKS, ...BACKEND_PACKS, ...MODULE_PACKS });

const DIM_CAT = {
  language: 'language', packageManager: 'package-manager', runtime: 'runtime', architecture: 'architecture',
  framework: 'framework', styling: 'styling', uiLibrary: 'ui-library', stateManagement: 'state-management',
  serverState: 'server-state', database: 'database', databaseProvider: 'db-provider', orm: 'orm',
  auth: 'auth', testing: 'testing', deployment: 'deployment',
};
const OPT_FLAGS = { ci: 'module:ci', figmaMcp: 'module:figma', honoAdapter: 'module:hono-routes', hooks: 'module:hooks', mmkv: 'module:mmkv', secureStore: 'module:secure-store' };
const STAGES = { 'ai-only': ['ai-only'], architecture: ['ai-only', 'architecture'], starter: ['ai-only', 'architecture', 'starter'] };
const sortMap = (m) => Object.fromEntries([...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, v.spec]));
const pushUnique = (arr, items = []) => { for (const x of items) if (!arr.includes(x)) arr.push(x); };

function customPack(id, name, category, description, provides, guidance = []) {
  return definePack({ id, name, category, supportTier: 'generic', description, provides, modeContributions: { 'ai-only': { tags: [id], guidance } } });
}

function topoSortPacks(packs) {
  const rank = new Map(CATEGORY_ORDER.map((c, i) => [c, i]));
  const ordered = [...packs].sort((a, b) => (rank.get(a.category) ?? 99) - (rank.get(b.category) ?? 99) || a.id.localeCompare(b.id));
  const byCap = new Map();
  for (const p of ordered) for (const cap of [p.id, ...p.provides]) byCap.set(cap, [...(byCap.get(cap) ?? []), p]);
  const done = new Set(), active = new Set(), out = [];
  const visit = (pack) => {
    if (done.has(pack.id)) return;
    if (active.has(pack.id)) throw new Error(`Cyclic pack dependency involving "${pack.id}".`);
    active.add(pack.id);
    for (const req of pack.requires) for (const dep of byCap.get(req) ?? []) if (dep.id !== pack.id) visit(dep);
    active.delete(pack.id);
    done.add(pack.id);
    out.push(pack);
  };
  for (const p of ordered) visit(p);
  return out;
}

/** Resolves and validates ordered pack definitions for a resolved configuration. */
export function resolveSelectedPacks(config) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new TypeError('resolveSelectedPacks requires a resolved configuration object.');
  const projectType = normalizeProjectType(config.projectType);
  if (!projectType) throw new Error(`Unknown projectType "${String(config.projectType)}".`);

  const selected = [ALL_PACKS[`project-type:${projectType}`]];
  const dims = config.dimensions ?? {};
  for (const [dimKey, cat] of Object.entries(DIM_CAT)) {
    const val = dims[dimKey];
    if (!val || val === 'none') continue;
    if (val === 'custom') {
      selected.push(customPack(`${cat}:custom`, `${dimKey} (Custom)`, cat, `User-specified custom ${cat}.`, [`custom:${cat}`, ...(cat === 'database' ? ['has-database'] : [])]));
      continue;
    }
    const pack = ALL_PACKS[`${cat}:${val}`];
    if (!pack) throw new Error(`Unknown pack "${cat}:${val}".`);
    selected.push(pack);
  }
  const om = config.optionalModules ?? {};
  for (const [flag, packId] of Object.entries(OPT_FLAGS)) if (om[flag] === true) selected.push(ALL_PACKS[packId]);
  if (config.conventions?.maxFileLines === 250) selected.push(ALL_PACKS['module:layered-250']);
  for (const item of config.customTechnologies ?? []) {
    selected.push(customPack(`custom:${item.slug}`, item.name, 'custom', item.notes || `User-specified (${item.category}).`, [`custom:${item.slug}`], item.notes ? [`${item.name} (${item.category}): ${item.notes}`] : []));
  }
  const idSet = new Set(selected.map((p) => p.id));
  const capSet = new Set(selected.flatMap((p) => [p.id, ...p.provides]));
  for (const pack of selected) {
    for (const bad of pack.conflictsWith) if (idSet.has(bad)) throw new Error(`Pack conflict between "${pack.id}" and "${bad}".`);
    for (const req of pack.requires) if (!capSet.has(req)) throw new Error(`Pack "${pack.id}" requires "${req}".`);
  }
  return topoSortPacks(selected);
}

function expandTokens(text, pm, isWeb) {
  if (typeof text !== 'string') return text;
  return text
    .replaceAll('{{authBaseUrl}}', isWeb ? 'http://localhost:3000' : 'http://localhost:8787')
    .replaceAll('{{pm.install}}', pm.install)
    .replaceAll('{{pm.ciInstall}}', pm.ciInstall)
    .replace(/\{\{pm\.(run|exec|dlx):([^}]+)\}\}/g, (_, method, raw) => {
      const [bin, ...rest] = raw.trim().split(/\s+/);
      return method === 'run' ? pm.run(raw.trim()) : pm[method](bin, rest.join(' '));
    });
}

function mergePkgMap(target, source, pack, kind, opposite) {
  if (!source) return;
  for (const [pkg, spec] of Object.entries(source)) {
    if (PROTO_POLLUTION_KEYS.has(pkg)) throw new Error(`Forbidden package key "${pkg}".`);
    if (typeof spec !== 'string' || !spec.trim()) throw new Error(`Invalid version for "${pkg}" in "${pack.id}".`);
    if (spec.trim().toLowerCase() === 'latest' && pack.supportTier !== 'generic') throw new Error(`Forbidden "latest" tag for "${pkg}" in ${pack.supportTier} pack "${pack.id}".`);
    const assertSame = (entry) => { if (entry && entry.spec !== spec) throw new Error(`Conflicting semver ranges for "${pkg}": "${entry.spec}" vs "${spec}".`); };
    if (opposite?.has(pkg)) {
      assertSame(opposite.get(pkg));
      if (kind === 'dependencies') opposite.delete(pkg);
      else continue;
    }
    assertSame(target.get(pkg));
    target.set(pkg, { spec, packId: pack.id });
  }
}

function mergeTsconfig(acc, patch) {
  if (!patch) return;
  if (patch.extends) acc.extends = patch.extends;
  for (const [k, v] of Object.entries(patch.compilerOptions ?? {})) {
    if (k === 'types' || k === 'plugins') {
      acc.compilerOptions[k] ??= [];
      for (const item of v) {
        const key = typeof item === 'string' ? item : item.name;
        if (!acc.compilerOptions[k].some((x) => (typeof x === 'string' ? x : x.name) === key)) acc.compilerOptions[k].push(item);
      }
    } else if (k === 'paths') acc.compilerOptions.paths = { ...(acc.compilerOptions.paths ?? {}), ...v };
    else acc.compilerOptions[k] = v;
  }
  pushUnique(acc.include, patch.include);
  pushUnique(acc.exclude, patch.exclude);
}

function addEnvVar(envVars, spec, pm, isWeb, isCloudflare) {
  if (envVars.has(spec.key)) return;
  const targets = (spec.targets ?? ['dotenv']).filter((t) => t !== 'dev-vars' || isCloudflare);
  envVars.set(spec.key, {
    key: spec.key,
    defaultValue: expandTokens(spec.defaultValue ?? '', pm, isWeb),
    comment: spec.comment ?? '',
    group: spec.group ?? 'general',
    targets: targets.length ? targets : ['dotenv'],
  });
}

/** Composes selected packs monotonically into a deterministic PackPlan. */
export function composePackPlan(config) {
  const selectedPacks = resolveSelectedPacks(config);
  const projectType = normalizeProjectType(config.projectType);
  const mode = config.generationMode ?? PROJECT_TYPE_META[projectType].defaultMode;
  if (!GENERATION_MODES.includes(mode)) throw new Error(`Invalid generationMode "${String(mode)}".`);

  const dims = config.dimensions ?? {};
  const pm = PM_ADAPTERS[Object.hasOwn(PM_ADAPTERS, dims.packageManager) ? dims.packageManager : 'npm'];
  const capSet = new Set(selectedPacks.flatMap((p) => [p.id, ...p.provides]));
  const isWeb = capSet.has('web-ui') || projectType === 'web-frontend' || projectType === 'fullstack-web';
  const isMobile = capSet.has('mobile-ui') || projectType === 'mobile-frontend';
  const isCloudflare = capSet.has('cloudflare');
  const isTS = dims.language === 'typescript';
  const hasVitest = capSet.has('vitest');
  const hasJs = isTS || dims.language === 'javascript' || isWeb || isMobile || capSet.has('backend-api');

  const deps = new Map(), devDeps = new Map(), overrides = new Map();
  const scripts = {}, gates = new Map(), envVars = new Map(), fallbacks = [], directories = [];
  const gitignore = new Set(), gitignoreSections = new Map();
  const ai = { rules: [], skills: [], roles: [], docs: [], tags: [], guidance: [] };
  const ts = { compilerOptions: {}, include: [], exclude: [] };
  const es = { ignores: [], usesNextFlatPreset: false, enforce250Lines: false, disallowAny: Boolean(config.conventions?.disallowAny), isTypeScript: isTS };
  let vitest = hasVitest ? { jsx: false, environment: 'node', aliasAt: false, include: ['tests/**/*.test.ts'] } : null;

  for (const pack of selectedPacks) {
    for (const stage of STAGES[mode]) {
      const c = pack.modeContributions?.[stage];
      if (!c) continue;
      if (stage === 'ai-only') {
        for (const k of Object.keys(ai)) pushUnique(ai[k], c[k]);
      } else if (stage === 'architecture') {
        pushUnique(directories, c.directories);
        for (const [sec, items] of Object.entries(c.gitignore ?? {})) {
          if (!gitignoreSections.has(sec)) gitignoreSections.set(sec, new Set());
          for (const item of items) { gitignore.add(item); gitignoreSections.get(sec).add(item); }
        }
        for (const ev of c.envVars ?? []) addEnvVar(envVars, ev, pm, isWeb, isCloudflare);
        fallbacks.push(...(c.fallbackEnvVars ?? []));
        if (isTS) mergeTsconfig(ts, c.tsconfig);
        if (c.eslintConfig) {
          pushUnique(es.ignores, c.eslintConfig.ignores);
          if (c.eslintConfig.usesNextFlatPreset) es.usesNextFlatPreset = true;
          if (c.eslintConfig.enforce250Lines) es.enforce250Lines = true;
        }
        if (vitest && c.vitestConfig) vitest = { ...vitest, ...c.vitestConfig, include: c.vitestConfig.include ?? vitest.include };
        for (const g of c.qualityGates ?? []) if (!gates.has(g.id)) gates.set(g.id, { ...g, command: expandTokens(g.command, pm, isWeb) });
      } else {
        mergePkgMap(deps, c.dependencies, pack, 'dependencies', devDeps);
        mergePkgMap(devDeps, c.devDependencies, pack, 'devDependencies', deps);
        if (hasVitest) mergePkgMap(devDeps, c.vitestDevDependencies, pack, 'devDependencies', deps);
        if (capSet.has('vite')) mergePkgMap(devDeps, c.viteDevDependencies, pack, 'devDependencies', deps);
        mergePkgMap(overrides, c.overrides, pack, 'overrides');
        for (const [sk, cmd] of Object.entries(c.scripts ?? {})) scripts[sk] = expandTokens(cmd, pm, isWeb);
      }
    }
  }
  if (mode !== 'ai-only') {
    if (!dims.databaseProvider || dims.databaseProvider === 'none') for (const ev of fallbacks) addEnvVar(envVars, ev, pm, isWeb, isCloudflare);
    if (config.optionalModules?.playwright && !capSet.has('playwright')) {
      pushUnique(directories, ['e2e']);
      if (!gates.has('e2e')) gates.set('e2e', { id: 'e2e', label: 'E2E', script: 'test:e2e', command: pm.run('test:e2e') });
      if (mode === 'starter') {
        mergePkgMap(devDeps, { '@playwright/test': VERSIONS['@playwright/test'] }, ALL_PACKS['testing:vitest-playwright'], 'devDependencies', deps);
        scripts['test:e2e'] = 'playwright test';
      }
    }
    if (isTS) ts.compilerOptions.strict = config.conventions?.strictTypeScript !== false;
    if (isTS && isCloudflare) pushUnique(ts.include, ['worker-configuration.d.ts']);
  }
  if (mode === 'starter') {
    const checkParts = ['lint', 'typecheck', 'test', 'build'].filter((s) => Object.hasOwn(scripts, s));
    if (checkParts.length > 0 && !Object.hasOwn(scripts, 'check')) scripts.check = checkParts.map((s) => pm.run(s)).join(' && ');
  }
  const dependencies = sortMap(deps), devDependencies = sortMap(devDeps), ovObj = sortMap(overrides);
  const packageJson = mode === 'starter'
    ? { name: config.projectName || 'agentic-app', version: '0.1.0', private: true, ...(isMobile ? { main: 'expo-router/entry' } : { type: 'module' }), engines: { node: '>=22' }, scripts, dependencies, devDependencies, ...(Object.keys(ovObj).length ? { overrides: ovObj } : {}) }
    : { dependencies: {}, devDependencies: {}, overrides: {}, scripts: {} };
  return {
    config, projectType, generationMode: mode, selectedPacks, packIds: selectedPacks.map((p) => p.id),
    packRows: selectedPacks.map(({ category, id, name, supportTier, description }) => ({ category, id, name, supportTier, description })),
    packageManager: pm, dependencies, devDependencies, overrides: ovObj, scripts, packageJson,
    qualityGates: [...gates.values()], envVars,
    tsconfig: mode !== 'ai-only' && isTS ? ts : null,
    eslintConfig: mode !== 'ai-only' && hasJs ? es : null,
    vitestConfig: mode !== 'ai-only' && vitest ? { jsx: Boolean(vitest.jsx), environment: vitest.environment, aliasAt: Boolean(vitest.aliasAt), include: [...vitest.include] } : null,
    gitignore, gitignoreSections, directories, aiContributions: ai,
  };
}
