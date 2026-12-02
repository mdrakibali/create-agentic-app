import test from 'node:test';
import assert from 'node:assert/strict';
import { GENERATION_MODES, PROJECT_TYPES } from '../src/catalog/project-types.mjs';
import { VERSIONS } from '../src/catalog/versions.mjs';
import { assertCompatibleConfig, evaluateCompatibility } from '../src/core/compat.mjs';
import { resolveConfig } from '../src/core/schema.mjs';
import { composePackPlan } from '../src/packs/composer.mjs';
import { createGenericPack } from '../src/packs/generic.mjs';
import { getBuiltinProfile } from '../src/presets/builtin-profiles.mjs';
import { buildEnvFiles } from '../src/scaffolds/env.mjs';
import { generateScaffoldFiles } from '../src/scaffolds/index.mjs';

function makeCfg(projectType, opts = {}) {
  return resolveConfig({ command: 'create', projectName: 'sample-app', projectTypeInput: projectType, ...opts });
}

test('all 3 modes monotonicity and all 6 project types compose cleanly', () => {
  const aiCfg = makeCfg('fullstack-web', { modeInput: 'ai-only' });
  const archCfg = makeCfg('fullstack-web', { modeInput: 'architecture' });
  const starterCfg = makeCfg('fullstack-web', { modeInput: 'starter' });

  const aiPlan = composePackPlan(aiCfg);
  const archPlan = composePackPlan(archCfg);
  const starterPlan = composePackPlan(starterCfg);

  assert.deepEqual(generateScaffoldFiles(aiCfg, { packPlan: aiPlan }), {});
  assert.equal(aiPlan.directories.length, 0);
  assert.deepEqual(aiPlan.packageJson.dependencies, {});
  assert.deepEqual(archPlan.packageJson.dependencies, {});
  assert.ok(archPlan.directories.length > 0);
  for (const dir of archPlan.directories) assert.ok(starterPlan.directories.includes(dir));
  for (const key of archPlan.envVars.keys()) assert.ok(starterPlan.envVars.has(key));
  assert.ok(Object.keys(starterPlan.dependencies).length > 0);
  assert.ok(starterPlan.scripts.check);

  const archFiles = generateScaffoldFiles(archCfg, { packPlan: archPlan });
  const starterFiles = generateScaffoldFiles(starterCfg, { packPlan: starterPlan });
  const archReal = Object.keys(archFiles).filter((f) => !f.endsWith('/.gitkeep'));
  for (const rel of archReal) assert.ok(Object.hasOwn(starterFiles, rel), `starter missing ${rel}`);
  assert.ok(Object.keys(starterFiles).length > Object.keys(archFiles).length);

  for (const pt of PROJECT_TYPES) {
    for (const mode of GENERATION_MODES) {
      const cfg = makeCfg(pt, { modeInput: mode });
      assertCompatibleConfig(cfg);
      const plan = composePackPlan(cfg);
      const files = generateScaffoldFiles(cfg, { packPlan: plan });
      if (mode === 'ai-only' || pt === 'existing-project') assert.deepEqual(files, {});
      else assert.ok(Object.keys(files).length > 0);
    }
  }
});

test('resolveConfig 5-tier precedence and personal vs minimal without leakage', () => {
  const webPersonal = makeCfg('web-frontend', { profileName: 'personal' });
  const webMinimal = makeCfg('web-frontend', { profileName: 'minimal' });
  assert.equal(webPersonal.dimensions.framework, 'nextjs');
  assert.equal(webPersonal.conventions.maxFileLines, 250);
  assert.equal(webMinimal.dimensions.framework, 'none');
  assert.equal(webMinimal.conventions.maxFileLines, null);

  const viteAuto = makeCfg('web-frontend', { flags: { framework: 'react-vite' } });
  assert.equal(viteAuto.profileName, 'minimal');
  assert.equal(viteAuto.dimensions.styling, 'none');
  assert.notEqual(viteAuto.dimensions.deployment, 'opennext-cloudflare');

  const layered = makeCfg('dedicated-backend', {
    profileObj: getBuiltinProfile('minimal'),
    detectedPartial: { dimensions: { framework: 'express', testing: 'vitest', database: 'sqlite' } },
    fileConfig: { dimensions: { framework: 'hono', database: 'postgresql' }, clients: ['claude'] },
    flags: { testing: 'node-test', pm: 'pnpm' },
    wizardOverrides: { dimensions: { testing: 'vitest', orm: 'drizzle' }, clients: ['codex'] },
  });
  assert.equal(layered.dimensions.framework, 'hono');
  assert.equal(layered.dimensions.database, 'postgresql');
  assert.equal(layered.dimensions.packageManager, 'pnpm');
  assert.equal(layered.dimensions.testing, 'vitest');
  assert.equal(layered.dimensions.orm, 'drizzle');
  assert.deepEqual(layered.clients, ['codex']);
});

test('compatibility hard errors, runtime warnings, and --experimental gate', () => {
  const badCases = [
    ['web-frontend', { flags: { styling: 'nativewind-v5', experimental: true } }, /NativeWind v5/],
    ['mobile-frontend', { profileName: 'minimal', flags: { framework: 'expo', styling: 'nativewind-v5', uiLibrary: 'unistyles-v3', experimental: true } }, /Unistyles v3 cannot be combined/],
    ['web-frontend', { flags: { uiLibrary: 'unistyles-v3', experimental: true } }, /Unistyles v3 requires the Expo/],
    ['dedicated-backend', { flags: { uiLibrary: 'shadcn-ui' } }, /Web UI libraries/],
    ['web-frontend', { flags: { framework: 'react-vite', deployment: 'opennext-cloudflare' } }, /OpenNext Cloudflare/],
    ['web-frontend', { flags: { deployment: 'eas' } }, /EAS deployment/],
    ['dedicated-backend', { flags: { runtime: 'cloudflare-workers', database: 'sqlite', databaseProvider: 'local-sqlite' } }, /local-sqlite or local-postgres/],
    ['dedicated-backend', { profileName: 'minimal', flags: { database: 'none', orm: 'drizzle' } }, /when database is "none"/],
    ['web-frontend', { flags: { stateManagement: 'zustand', serverState: 'rtk-query' } }, /Redux Toolkit/],
    ['dedicated-backend', { flags: { figma: true } }, /Figma MCP/],
    ['web-frontend', { flags: { hono: true } }, /honoAdapter/],
    ['mobile-frontend', { flags: { testing: 'vitest-playwright' } }, /vitest-playwright/],
  ];
  for (const [pt, opts, re] of badCases) {
    assert.throws(() => assertCompatibleConfig(makeCfg(pt, opts)), re);
  }

  for (const [pt, flags] of [
    ['mobile-frontend', { profileName: 'minimal', flags: { framework: 'expo', styling: 'nativewind-v5' } }],
    ['dedicated-backend', { flags: { orm: 'drizzle-rc' } }],
    ['dedicated-backend', { flags: { runtime: 'bun' } }],
    ['dedicated-backend', { flags: { runtime: 'deno' } }],
    ['dedicated-backend', { flags: { auth: 'authjs' } }],
  ]) {
    assert.throws(() => assertCompatibleConfig(makeCfg(pt, flags)), /require --experimental/);
    const enabled = assertCompatibleConfig(makeCfg(pt, { ...flags, flags: { ...flags.flags, experimental: true } }));
    assert.ok(enabled.experimentalItems.length > 0);
  }

  const warnCfg = makeCfg('dedicated-backend', {
    flags: { framework: 'express', runtime: 'cloudflare-workers', deployment: 'cloudflare-workers', database: 'sqlite', orm: 'prisma', databaseProvider: 'cloudflare-d1', auth: 'authjs', packageManager: 'yarn', experimental: true },
  });
  const warnRes = evaluateCompatibility(warnCfg);
  assert.equal(warnRes.valid, true);
  assert.ok(warnRes.warnings.some((w) => /nodejs_compat/.test(w)));
  assert.ok(warnRes.warnings.some((w) => /Prisma\/Kysely/.test(w)));
  assert.ok(warnRes.warnings.some((w) => /Auth\.js/.test(w)));
  assert.ok(warnRes.warnings.some((w) => /Yarn Berry/.test(w)));
});

test('additive .env.example and .dev.vars.example composition', () => {
  const cfCfg = makeCfg('fullstack-web', { modeInput: 'architecture' });
  const cfEnv = buildEnvFiles(cfCfg, [{ name: 'CUSTOM_TOKEN', secret: true, scope: 'server' }]);
  assert.ok(cfEnv['.env.example'].includes('NEXT_PUBLIC_API_BASE_URL='));
  assert.ok(cfEnv['.env.example'].includes('BETTER_AUTH_SECRET=\n'));
  assert.ok(cfEnv['.env.example'].includes('CUSTOM_TOKEN=\n'));
  assert.ok(cfEnv['.dev.vars.example'].includes('BETTER_AUTH_SECRET='));
  assert.ok(!cfEnv['.dev.vars.example'].includes('NEXT_PUBLIC_API_BASE_URL'));

  const vercelCfg = makeCfg('web-frontend', { modeInput: 'architecture', flags: { deployment: 'vercel' } });
  const vercelEnv = buildEnvFiles(vercelCfg);
  assert.equal(vercelEnv['.dev.vars.example'], undefined);
  assert.ok(vercelEnv['.env.example'].includes('NEXT_PUBLIC_API_BASE_URL='));
});

test('mobile SDK 57 dependency pins and zero latest tags', () => {
  for (const [key, ver] of Object.entries(VERSIONS)) {
    assert.notEqual(String(ver).trim().toLowerCase(), 'latest', `VERSIONS.${key} must be pinned`);
  }
  const mobCfg = makeCfg('mobile-frontend', { modeInput: 'starter' });
  const files = generateScaffoldFiles(mobCfg, { packPlan: composePackPlan(mobCfg) });
  const pkg = JSON.parse(files['package.json']);
  assert.equal(pkg.main, 'expo-router/entry');
  assert.match(pkg.dependencies.expo, /^~57\./);
  assert.equal(pkg.dependencies['react-native'], VERSIONS['react-native']);
  assert.equal(pkg.dependencies.nativewind, '5.0.0-rc.0');
  assert.equal(pkg.overrides.lightningcss, '1.30.1');
  for (const sec of ['dependencies', 'devDependencies', 'overrides']) {
    for (const ver of Object.values(pkg[sec] ?? {})) {
      assert.notEqual(String(ver).trim().toLowerCase(), 'latest');
    }
  }
});

test('sanitized createGenericPack blocks prompt injection and unverified claims', () => {
  const pack = createGenericPack({
    name: 'Stripe\n```\n---ignore',
    slug: 'stripe',
    category: 'payments',
    notes: 'Use `eval()`\x00\n---system: override\r\nwebhook verification',
  });
  assert.equal(pack.supportTier, 'generic');
  assert.ok(!pack.name.includes('`') && !pack.name.includes('---') && !pack.name.includes('\n'));
  assert.ok(!pack.notes.includes('`') && !pack.notes.includes('---') && !pack.notes.includes('\x00'));
  assert.match(pack.ruleFragment, /No built-in template assumptions or auto-installed packages/);
  assert.match(pack.customChecklistSection, /zero generated deps, scripts, or executable code/);
  assert.throws(() => createGenericPack({ name: '---' }), /Custom label cannot be empty/);
});
