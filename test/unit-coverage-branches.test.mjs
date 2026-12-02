import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { runCli } from '../src/cli/router.mjs';
import { resolveConfig } from '../src/core/schema.mjs';
import { assertCompatibleConfig } from '../src/core/compat.mjs';
import { composeGenerationOutputs } from '../src/cli/commands/create.mjs';
import { generateCustomScaffold } from '../src/scaffolds/custom.mjs';
import { createSandbox, readTreeFile, writeTree } from './helpers/sandbox.mjs';

function makeIo(sb) {
  let out = '';
  let err = '';
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  stdout.on('data', (c) => { out += c.toString('utf8'); });
  stderr.on('data', (c) => { err += c.toString('utf8'); });
  return {
    io: { stdout, stderr, env: sb.env, homedir: sb.homeDir, platform: 'linux' },
    getStdout: () => out,
    getStderr: () => err,
  };
}

function build(opts) {
  const config = resolveConfig({ command: 'create', projectName: 'cov-app', ...opts });
  const compat = assertCompatibleConfig(config);
  return { config, compat, ...composeGenerationOutputs(config, { compat, includeApp: true }) };
}

test('mobile JS + architecture mode + Unistyles v3 generate expected tokens and rules', () => {
  const jsArch = build({
    projectTypeInput: 'mobile-frontend',
    modeInput: 'architecture',
    flags: {
      language: 'javascript',
      framework: 'expo',
      styling: 'none',
      uiLibrary: 'unistyles-v3',
      testing: 'node-test',
      deployment: 'eas',
      packageManager: 'pnpm',
      experimental: true,
    },
  });
  assert.ok(jsArch.appFiles['src/styles/tokens.mjs']);
  assert.ok(jsArch.appFiles['src/app/_layout.jsx']);
  assert.ok(!jsArch.appFiles['src/stores/ui-store.js']);
  assert.match(jsArch.aiFiles['.agents/skills/expo-development/SKILL.md'], /Unistyles/i);
});

test('database-auth covers supabase postgres.js, node-postgres pg, cloudflare-d1, and sqlite', () => {
  const supa = build({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      runtime: 'node',
      framework: 'hono',
      database: 'postgresql',
      databaseProvider: 'supabase',
      orm: 'drizzle',
      auth: 'better-auth',
      deployment: 'node-docker',
    },
  });
  assert.match(supa.appFiles['src/database/client.ts'], /postgres/);

  const pgLocal = build({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      runtime: 'node',
      framework: 'hono',
      database: 'postgresql',
      databaseProvider: 'local-postgres',
      orm: 'drizzle',
      auth: 'none',
      deployment: 'node-docker',
    },
  });
  assert.match(pgLocal.appFiles['src/database/client.ts'], /Pool/);

  const d1 = build({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      runtime: 'cloudflare-workers',
      framework: 'hono',
      database: 'sqlite',
      databaseProvider: 'cloudflare-d1',
      orm: 'drizzle',
      auth: 'better-auth',
      deployment: 'cloudflare-workers',
    },
  });
  assert.match(d1.appFiles['drizzle.config.ts'], /d1-http/);
  assert.match(d1.appFiles['src/database/schema.ts'], /sqliteTable/);

  const sq = build({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      runtime: 'node',
      framework: 'hono',
      database: 'sqlite',
      databaseProvider: 'local-sqlite',
      orm: 'drizzle',
      auth: 'none',
      deployment: 'none',
    },
  });
  assert.match(sq.appFiles['src/database/client.ts'], /drizzle-orm\/better-sqlite3/);

  const mysqlFallback = build({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      runtime: 'node',
      framework: 'hono',
      database: 'mysql',
      databaseProvider: 'none',
      orm: 'drizzle',
      auth: 'none',
      deployment: 'none',
    },
  });
  assert.match(mysqlFallback.appFiles['src/database/client.ts'], /Missing database/);
});

test('custom scaffolds cover rust, go, and js custom with node-test package.json', () => {
  for (const [lang, pattern] of [['rust', /target\//], ['go', /coverage\.out/]]) {
    const cfg = resolveConfig({
      command: 'create',
      projectName: 'c-app',
      projectTypeInput: 'custom-project',
      flags: { language: lang, runtime: 'custom', framework: 'custom', packageManager: 'none' },
    });
    const out = generateCustomScaffold(cfg);
    assert.match(out['.gitignore'], pattern);
    assert.equal(out['package.json'], undefined);
  }

  const jsCustom = resolveConfig({
    command: 'create',
    projectName: 'c-js',
    projectTypeInput: 'custom-project',
    flags: {
      language: 'javascript',
      runtime: 'node',
      framework: 'fastify',
      testing: 'node-test',
      packageManager: 'npm',
      customTechnologies: [{ name: 'Fastify', category: 'framework', notes: 'Fast HTTP' }],
    },
  });
  const jsOut = generateCustomScaffold(jsCustom, { packPlan: { directories: ['src/routes'] } });
  assert.match(jsOut['package.json'], /node --test/);
  assert.equal(jsOut['src/routes/.gitkeep'], '');
  assert.match(jsOut['README.md'], /Fast HTTP/);
});

test('in-process runCli covers init --detect, update migration/--add-client/--force, and doctor traps', async (t) => {
  const sb = createSandbox(t);
  const existing = path.join(sb.tmpRoot, 'ext-next');
  writeTree(existing, {
    'package.json': JSON.stringify({
      name: 'ext-next',
      dependencies: { next: '16.0.0', react: '19.0.0' },
      scripts: { check: 'node -v' },
    }),
    'pnpm-lock.yaml': 'lockfileVersion: 9.0\n',
    'AGENTS.md': 'team custom rules\n',
  });

  const initConflict = makeIo(sb);
  assert.equal(await runCli(['init', existing, '--detect', '--json'], initConflict.io), 2);
  assert.match(readTreeFile(existing, 'AGENTS.md'), /team custom rules/);

  const repoV1 = path.join(sb.tmpRoot, 'legacy-v1');
  writeTree(repoV1, {
    '.agentic/manifest.json': JSON.stringify({
      version: '0.2.0',
      template: 'backend',
      mode: 'create',
      options: { clients: ['claude'], figma: false, ci: true },
      managed: { 'AGENTS.md': '0'.repeat(64), 'src/user-app.ts': '0'.repeat(64) },
    }),
    'AGENTS.md': '# Edited by user\n',
    'src/user-app.ts': 'export const ok = true;\n',
  });

  const docLegacy = makeIo(sb);
  assert.equal(await runCli(['doctor', repoV1, '--json'], docLegacy.io), 0);
  const docJson = JSON.parse(docLegacy.getStdout());
  assert.ok(docJson.warnings.some((w) => w.includes('Legacy manifest')));

  const updForce = makeIo(sb);
  assert.equal(
    await runCli(['update', repoV1, '--add-client', 'cursor', '--force', '--backup', '--dry-run'], updForce.io),
    0,
  );
  assert.match(updForce.getStdout(), /\[dry-run\] update/);

  const updReal = makeIo(sb);
  assert.equal(
    await runCli(['update', repoV1, '--add-client', 'cursor', '--force', '--backup', '--json'], updReal.io),
    0,
  );
  const updOut = JSON.parse(updReal.getStdout());
  assert.equal(updOut.isLegacy, true);
  assert.deepEqual(updOut.migratedPaths, ['src/user-app.ts']);
  assert.ok(fs.existsSync(path.join(repoV1, '.cursorignore')));
  assert.ok(fs.existsSync(path.join(repoV1, '.cursor/agents/code-reviewer.md')));

  fs.mkdirSync(path.join(sb.tmpRoot, 'uninit-doc'));
  const uninitDoc = makeIo(sb);
  assert.equal(await runCli(['doctor', path.join(sb.tmpRoot, 'uninit-doc')], uninitDoc.io), 1);
  assert.match(uninitDoc.getStderr(), /manifest\.json found/);
});
