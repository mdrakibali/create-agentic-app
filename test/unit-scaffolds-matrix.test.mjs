import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveConfig } from '../src/core/schema.mjs';
import { assertCompatibleConfig } from '../src/core/compat.mjs';
import { composeGenerationOutputs } from '../src/cli/commands/create.mjs';
import { generateAiFiles } from '../src/adapters/index.mjs';
import { assertSafeId, isHooksOptIn, normalizeList } from '../src/adapters/shared.mjs';
import { assertValidJsonOrJsonc, parseTomlStructural } from './helpers/validators.mjs';

function buildFullStack(opts) {
  const config = resolveConfig({ command: 'create', projectName: opts.projectName || 'demo-app', ...opts });
  const compat = assertCompatibleConfig(config);
  const { packPlan, ir, aiFiles, appFiles } = composeGenerationOutputs(config, {
    compat,
    includeApp: config.generationMode !== 'ai-only',
  });
  return { config, compat, packPlan, ir, aiFiles, appFiles };
}

test('web-frontend covers Vite JS/TS, CSS modules, neutral UI, Playwright, pnpm/yarn', () => {
  const viteTs = buildFullStack({
    projectTypeInput: 'web-frontend',
    modeInput: 'starter',
    flags: {
      framework: 'react-vite',
      styling: 'css-modules',
      uiLibrary: 'none',
      stateManagement: 'none',
      serverState: 'tanstack-query',
      testing: 'vitest-playwright',
      deployment: 'none',
      packageManager: 'pnpm',
      figma: true,
      hooks: true,
    },
  });
  assert.ok(viteTs.appFiles['vite.config.ts']);
  assert.ok(viteTs.appFiles['playwright.config.ts']);
  assert.ok(viteTs.appFiles['src/styles/tokens.css']);
  assert.ok(viteTs.appFiles['tests/ui.test.tsx']);
  assert.match(viteTs.aiFiles['.agents/skills/testing/SKILL.md'], /test:e2e/);
  const pkgTs = assertValidJsonOrJsonc(viteTs.appFiles['package.json']);
  assert.equal(pkgTs.scripts['test:e2e'], 'playwright test');
  assert.match(pkgTs.scripts.check, /^pnpm run /);

  const viteJs = buildFullStack({
    projectTypeInput: 'web-frontend',
    modeInput: 'starter',
    flags: {
      language: 'javascript',
      framework: 'react-vite',
      styling: 'none',
      uiLibrary: 'none',
      testing: 'vitest',
      deployment: 'none',
      packageManager: 'yarn',
    },
  });
  assert.ok(viteJs.appFiles['vite.config.mjs']);
  assert.ok(viteJs.appFiles['src/main.jsx']);
  assert.ok(viteJs.compat.warnings.some((w) => /Yarn Berry/.test(w)));
});

test('mobile-frontend covers StyleSheet fallback, Redux Toolkit, Vitest Expo, and bun', () => {
  const mobile = buildFullStack({
    projectTypeInput: 'mobile-frontend',
    modeInput: 'starter',
    flags: {
      runtime: 'expo-react-native',
      framework: 'expo',
      styling: 'none',
      uiLibrary: 'react-native-paper',
      stateManagement: 'redux-toolkit',
      serverState: 'tanstack-query',
      testing: 'vitest-expo',
      deployment: 'eas',
      packageManager: 'bun',
      experimental: true,
    },
  });
  assert.ok(mobile.appFiles['src/app/_layout.tsx']);
  assert.ok(mobile.appFiles['src/app/index.tsx']);
  assert.ok(mobile.appFiles['src/styles/tokens.ts']);
  assert.ok(mobile.aiFiles['.agents/skills/expo-development/SKILL.md']);
  assert.match(mobile.appFiles['package.json'], /vitest/);
  assert.match(mobile.appFiles['package.json'], /bun run expo/);
});

test('dedicated-backend covers Express + Prisma + Supabase + Auth.js and custom + Kysely + D1', () => {
  const expressApp = buildFullStack({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      language: 'typescript',
      runtime: 'node',
      framework: 'express',
      architecture: 'clean-layered',
      database: 'postgresql',
      databaseProvider: 'supabase',
      orm: 'prisma',
      auth: 'authjs',
      testing: 'vitest',
      deployment: 'node-docker',
      packageManager: 'npm',
      experimental: true,
    },
  });
  assert.ok(expressApp.appFiles['src/app.ts']);
  assert.ok(expressApp.appFiles['src/middleware/cors.ts']);
  assert.ok(expressApp.appFiles['tests/health.test.ts']);
  assert.match(expressApp.appFiles['.env.example'], /AUTH_SECRET/);
  assert.ok(expressApp.aiFiles['.agents/skills/database-operations/SKILL.md']);
  assert.ok(expressApp.aiFiles['.agents/skills/auth-security/SKILL.md']);

  const customNeutral = buildFullStack({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      language: 'javascript',
      runtime: 'node',
      framework: 'none',
      architecture: 'feature-sliced',
      database: 'sqlite',
      databaseProvider: 'cloudflare-d1',
      orm: 'kysely',
      auth: 'better-auth',
      testing: 'vitest',
      deployment: 'cloudflare-workers',
      packageManager: 'npm',
      experimental: true,
    },
  });
  assert.ok(customNeutral.appFiles['src/index.mjs']);
  assert.ok(customNeutral.appFiles['src/app.mjs']);
  assert.ok(customNeutral.appFiles['src/auth.mjs']);
  assert.ok(customNeutral.appFiles['wrangler.jsonc']);
  assert.match(customNeutral.appFiles['.dev.vars.example'], /BETTER_AUTH_SECRET/);
});

test('fullstack-web without Hono and stateless Better Auth generate expected slices', () => {
  const statelessFull = buildFullStack({
    projectTypeInput: 'fullstack-web',
    modeInput: 'starter',
    flags: {
      runtime: 'node',
      framework: 'nextjs',
      styling: 'tailwind-v4',
      uiLibrary: 'shadcn-ui',
      database: 'none',
      databaseProvider: 'none',
      orm: 'none',
      auth: 'better-auth',
      deployment: 'none',
      packageManager: 'pnpm',
      ci: false,
    },
  });
  assert.ok(statelessFull.appFiles['src/app/api/auth/[...all]/route.ts']);
  assert.ok(!statelessFull.appFiles['src/app/api/hono/[[...route]]/route.ts']);
  assert.ok(!statelessFull.appFiles['.github/workflows/ci.yml']);
  assert.ok(statelessFull.compat.warnings.some((w) => /stateless/.test(w)));

  const prismaFull = buildFullStack({
    projectTypeInput: 'fullstack-web',
    modeInput: 'architecture',
    flags: {
      runtime: 'node',
      framework: 'nextjs',
      database: 'postgresql',
      databaseProvider: 'supabase',
      orm: 'prisma',
      auth: 'none',
      deployment: 'none',
      experimental: true,
    },
  });
  assert.ok(!prismaFull.appFiles['src/app/api/health/route.ts']);
  assert.ok(prismaFull.appFiles['tsconfig.json']);
  assert.ok(prismaFull.aiFiles['.agents/skills/database-operations/SKILL.md']);
});

test('adapters handle shared validation, custom roles/extensions, and TOML output cleanly', () => {
  assert.equal(assertSafeId('valid-id_1'), 'valid-id_1');
  assert.throws(() => assertSafeId('con', 'role'), /Invalid role/);
  assert.throws(() => assertSafeId('../bad', 'rule'), /Invalid rule/);
  assert.throws(() => normalizeList('bad'), TypeError);
  assert.throws(() => normalizeList([123]), TypeError);
  assert.throws(() => normalizeList([{ id: 'dup' }, { id: 'dup' }]), /Duplicate/);
  assert.equal(isHooksOptIn({ qualityGates: { hooksOptIn: false } }), false);
  assert.equal(isHooksOptIn({ capabilities: { hooks: true } }), true);

  assert.throws(() => generateAiFiles({ meta: { projectName: 'x', clients: ['unknown'] } }), /Unsupported AI client/);

  const customRoleFiles = generateAiFiles({
    meta: {
      projectName: 'demo-x',
      clients: ['antigravity', 'claude', 'codex', 'cursor'],
      capabilities: { ui: false, figma: false, hooks: true },
    },
    qualityGates: { strictTypeScript: true, disallowAny: true, hooksOptIn: true },
    rules: [
      { id: 'eng', title: 'Eng', scope: 'always_on', bullets: ['Keep clean'] },
      { id: 'cmd', title: 'Cmd', kind: 'command_safety', allow: ['npm test'], ask: ['git push'], deny: ['rm -rf'] },
    ],
    skills: [{ id: 'testing', title: 'Testing', description: 'Run tests', body: '# Testing\n' }],
    roles: [{
      id: 'sec-audit',
      name: 'sec-audit',
      description: 'Auditor',
      readOnly: true,
      instructions: 'Inspect only.',
      extensions: { claude: { maxTurns: 8 }, cursor: { model: 'inherit' } },
    }],
    docs: { 'docs/requirements.md': '# Req\n' },
  });

  const toml = parseTomlStructural(customRoleFiles['.codex/agents/sec-audit.toml']);
  assert.equal(toml.features.shell_tool, false);
  assert.match(customRoleFiles['.claude/agents/sec-audit.md'], /disallowedTools: "Edit, Write, Bash"/);
  const claudeSettings = assertValidJsonOrJsonc(customRoleFiles['.claude/settings.json']);
  assert.ok(claudeSettings.permissions.allow.some((s) => s.includes('npm test')));
});
