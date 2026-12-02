import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { runCli } from '../src/cli/router.mjs';
import { assertSafeObject } from '../src/core/manifest.mjs';
import { assertCompatibleConfig } from '../src/core/compat.mjs';
import { resolveConfig } from '../src/core/schema.mjs';
import { composeGenerationOutputs } from '../src/cli/commands/create.mjs';
import { createSandbox, writeTree } from './helpers/sandbox.mjs';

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
  const config = resolveConfig({ command: 'create', projectName: 'rem-app', ...opts });
  const compat = assertCompatibleConfig(config);
  return { config, compat, ...composeGenerationOutputs(config, { compat, includeApp: true }) };
}

test('W5 remediations: standalone Hono server guards, CORS allowlist, Prisma/Mongo/D1/JS scaffolds', () => {
  const honoNode = build({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      language: 'javascript',
      runtime: 'node',
      framework: 'hono',
      database: 'mongodb',
      databaseProvider: 'none',
      orm: 'prisma',
      auth: 'none',
      deployment: 'node-docker',
    },
  });
  assert.ok(honoNode.appFiles['src/index.mjs']);
  assert.match(honoNode.appFiles['src/index.mjs'], /MAX_BODY_BYTES/);
  assert.match(honoNode.appFiles['src/index.mjs'], /PAYLOAD_TOO_LARGE/);
  assert.match(honoNode.appFiles['src/index.mjs'], /BAD_REQUEST/);
  assert.match(honoNode.appFiles['src/index.mjs'], /appendHeader/);
  assert.match(honoNode.appFiles['src/index.mjs'], /headersSent/);
  assert.match(honoNode.appFiles['src/middleware/cors.mjs'], /resolveAllowedOrigin/);
  assert.match(honoNode.appFiles['src/middleware/cors.mjs'], /Vary/);
  assert.match(honoNode.appFiles['.env.example'], /MONGODB_URI=/);
  assert.match(honoNode.appFiles['prisma/schema.prisma'], /provider = "mongodb"/);
  assert.match(honoNode.appFiles['prisma/schema.prisma'], /env\("MONGODB_URI"\)/);
  assert.match(honoNode.aiFiles['docs/database.md'], /npm run db:generate/);
  assert.equal(honoNode.appFiles['drizzle/.gitkeep'], undefined);

  const localSqlite = build({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      runtime: 'node',
      framework: 'hono',
      database: 'sqlite',
      databaseProvider: 'local-sqlite',
      orm: 'drizzle',
      auth: 'better-auth',
      deployment: 'node-docker',
    },
  });
  assert.match(localSqlite.appFiles['src/database/client.ts'], /drizzle-orm\/better-sqlite3/);
  assert.match(localSqlite.appFiles['src/auth.ts'], /drizzleAdapter/);

  const bareSqlite = build({
    projectTypeInput: 'dedicated-backend',
    modeInput: 'starter',
    flags: {
      runtime: 'node',
      framework: 'hono',
      database: 'sqlite',
      databaseProvider: 'none',
      orm: 'drizzle',
      auth: 'better-auth',
      deployment: 'node-docker',
    },
  });
  assert.doesNotMatch(bareSqlite.appFiles['src/auth.ts'], /drizzleAdapter/);

  const d1Full = build({
    projectTypeInput: 'fullstack-web',
    modeInput: 'starter',
    flags: {
      language: 'javascript',
      runtime: 'cloudflare-workers',
      framework: 'nextjs-hono',
      database: 'sqlite',
      databaseProvider: 'cloudflare-d1',
      orm: 'drizzle-rc',
      auth: 'better-auth',
      deployment: 'opennext-cloudflare',
      experimental: true,
    },
  });
  assert.match(d1Full.appFiles['src/server/auth.mjs'], /trim\(\)\.length < 32/);
  assert.match(d1Full.appFiles['src/app/api/auth/[...all]/route.js'], /DB: bindings\.DB/);
  assert.match(d1Full.appFiles['src/app/page.jsx'], /\.\.\/components\/ui\/button\.jsx/);

  const noDbFull = build({
    projectTypeInput: 'fullstack-web',
    modeInput: 'architecture',
    flags: {
      framework: 'nextjs',
      database: 'none',
      databaseProvider: 'none',
      orm: 'none',
      auth: 'none',
      deployment: 'none',
    },
  });
  assert.equal(noDbFull.appFiles['src/server/database/.gitkeep'], undefined);
  assert.equal(noDbFull.appFiles['drizzle/.gitkeep'], undefined);
});

test('W5 remediations: nested-array prototype pollution check & doctor symlink diagnostic report', async (t) => {
  const polluted = JSON.parse('{"nested":[[{"__proto__":{}}]]}');
  assert.throws(() => assertSafeObject(polluted, 'payload'), /Forbidden key "__proto__"/);

  const sb = createSandbox(t);
  const app = path.join(sb.tmpRoot, 'doc-diag');
  assert.equal(await runCli(['create', app, '-p', 'web-frontend', '--quiet'], makeIo(sb).io), 0);
  fs.unlinkSync(path.join(app, 'AGENTS.md'));
  fs.symlinkSync('/etc/passwd', path.join(app, 'AGENTS.md'));

  const docCtx = makeIo(sb);
  assert.equal(await runCli(['doctor', app, '--json'], docCtx.io), 1);
  const report = JSON.parse(docCtx.getStdout());
  assert.equal(report.ok, false);
  assert.ok(report.invalid.some((e) => e.path === 'AGENTS.md' && e.kind === 'symlink'));

  const readmeExpress = path.join(sb.tmpRoot, 'readme-express');
  assert.equal(
    await runCli(
      [
        'create', readmeExpress, '-p', 'dedicated-backend',
        '--framework', 'express', '--db', 'postgresql', '--db-provider', 'supabase', '--orm', 'prisma',
        '--dry-run', '--quiet',
      ],
      makeIo(sb).io,
    ),
    0,
  );
  const outsideParent = path.join(sb.tmpRoot, 'outside-parent');
  const linkedParent = path.join(sb.tmpRoot, 'sym-parent');
  writeTree(outsideParent, { 'repo/package.json': '{}' });
  fs.symlinkSync(outsideParent, linkedParent);
  assert.equal(
    await runCli(['init', path.join(linkedParent, 'repo'), '-p', 'existing-project', '--quiet'], makeIo(sb).io),
    1,
  );
});

