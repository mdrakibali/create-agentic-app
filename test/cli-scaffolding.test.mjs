import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  createSandbox,
  existsInTree,
  readTreeFile,
  runCliSubprocess,
  withFakePathBin,
} from './helpers/sandbox.mjs';

const readJson = (dir, rel) => JSON.parse(readTreeFile(dir, rel));

function runOk(args, opts) {
  const res = runCliSubprocess(args, opts);
  assert.equal(res.status, 0, `Expected exit 0 for [${args.join(' ')}]: ${res.stderr}`);
  return res;
}

function assertExists(dir, ...rels) {
  for (const rel of rels) assert.equal(existsInTree(dir, rel), true, `Expected ${rel}`);
}

function assertAbsent(dir, ...rels) {
  for (const rel of rels) assert.equal(existsInTree(dir, rel), false, `Expected absent ${rel}`);
}

function findBinCalls(calls, binName) {
  return calls.filter((entry) => {
    if (typeof entry === 'string') return entry === binName || entry.startsWith(`${binName} `);
    return (entry?.bin ?? entry?.cmd ?? entry?.command ?? entry?.name) === binName;
  });
}

function callArgs(entry) {
  if (typeof entry === 'string') return entry.split(/\s+/).slice(1);
  return Array.isArray(entry?.args) ? entry.args : [];
}

test('CLI --version and --help document v0.3.0 commands, modes, types, and flags', (t) => {
  const sb = createSandbox(t);
  const ver = runOk(['--version'], { cwd: sb.tmpRoot, env: sb.env });
  assert.equal(ver.stdout.trim(), '0.3.0');

  const help = runOk(['--help'], { cwd: sb.tmpRoot, env: sb.env });
  for (const token of [
    'create-agentic-app 0.3.0',
    'create', 'init', 'update', 'detect', 'doctor', 'check', 'info', 'profile',
    'ai-only', 'architecture', 'starter',
    'web-frontend', 'mobile-frontend', 'dedicated-backend',
    'fullstack-web', 'existing-project', 'custom-project',
    '--profile', '--custom-tech', '--experimental', '--hooks', '--install', '--git',
  ]) {
    assert.ok(help.stdout.includes(token), `Help missing "${token}"`);
  }
});

test('create modes: default architecture, ai-only, --starter, and --mode starter', (t) => {
  const sb = createSandbox(t);
  const opts = { cwd: sb.tmpRoot, env: sb.env };

  const archDir = path.join(sb.tmpRoot, 'arch-web');
  runOk(['create', archDir, '-p', 'web-frontend', '--profile', 'personal'], opts);
  assert.equal(readJson(archDir, '.agentic/manifest.json').generationMode, 'architecture');
  assertExists(archDir, 'package.json', 'src/app/page.tsx');
  assertAbsent(archDir, 'src/components/ui/button.tsx', 'e2e/home.spec.ts');

  const aiDir = path.join(sb.tmpRoot, 'ai-only-web');
  runOk(['create', aiDir, '-p', 'web-frontend', '--mode', 'ai-only'], opts);
  assert.equal(readJson(aiDir, '.agentic/manifest.json').generationMode, 'ai-only');
  assertExists(aiDir, 'AGENTS.md', 'CLAUDE.md', 'docs/architecture.md');
  assertAbsent(aiDir, 'package.json', 'src', '.github');

  const starterFlagDir = path.join(sb.tmpRoot, 'starter-flag');
  runOk(['create', starterFlagDir, '-p', 'fullstack-web', '--hono', '--starter'], opts);
  assert.equal(readJson(starterFlagDir, '.agentic/manifest.json').generationMode, 'starter');
  assertExists(
    starterFlagDir,
    'src/components/ui/button.tsx',
    'src/app/api/hono/[[...route]]/route.ts',
    'e2e/home.spec.ts',
  );

  const starterModeDir = path.join(sb.tmpRoot, 'starter-mode');
  runOk(['create', starterModeDir, '-p', 'web-frontend', '--mode', 'starter'], opts);
  assert.equal(readJson(starterModeDir, '.agentic/manifest.json').generationMode, 'starter');
  assertExists(starterModeDir, 'src/components/ui/button.tsx', 'tests/ui.test.tsx');
});

test('create supports all project types with expected stack files and pins', (t) => {
  const sb = createSandbox(t);
  const opts = { cwd: sb.tmpRoot, env: sb.env };

  const nextDir = path.join(sb.tmpRoot, 'web-next');
  runOk(['create', nextDir, '-p', 'web-frontend', '--profile', 'personal'], opts);
  assert.ok(readJson(nextDir, 'package.json').dependencies.next);
  assertExists(nextDir, 'components.json', 'wrangler.jsonc', 'open-next.config.ts');

  const viteDir = path.join(sb.tmpRoot, 'web-vite');
  runOk(['create', viteDir, '-p', 'web-frontend', '--framework', 'react-vite', '--starter'], opts);
  assert.equal(readJson(viteDir, '.agentic/manifest.json').profile, 'minimal');
  assertExists(viteDir, 'vite.config.ts', 'index.html', 'src/app/App.tsx');
  assertAbsent(viteDir, 'next.config.ts');

  const mobDir = path.join(sb.tmpRoot, 'mob-expo');
  runOk(['create', mobDir, '-p', 'mobile-frontend', '--profile', 'personal', '--experimental', '--starter'], opts);
  const mobPkg = readJson(mobDir, 'package.json');
  assert.equal(mobPkg.dependencies.expo, '~57.0.22');
  assert.equal(mobPkg.dependencies.nativewind, '5.0.0-rc.0');
  assert.equal(mobPkg.devDependencies.lightningcss, '1.30.1');
  assert.equal(mobPkg.overrides.lightningcss, '1.30.1');
  assertExists(mobDir, 'src/styles/global.css', 'metro.config.js');

  const apiDir = path.join(sb.tmpRoot, 'api-hono');
  runOk(['create', apiDir, '-p', 'dedicated-backend', '--profile', 'personal', '--starter'], opts);
  const apiPkg = readJson(apiDir, 'package.json');
  assert.ok(apiPkg.dependencies.hono);
  assert.ok(apiPkg.dependencies['drizzle-orm']);
  assert.ok(apiPkg.dependencies['@neondatabase/serverless']);
  assert.ok(apiPkg.dependencies['better-auth']);
  assertExists(apiDir, 'wrangler.jsonc', 'src/auth.ts', 'tests/health.test.ts');

  const fullDir = path.join(sb.tmpRoot, 'full-hono');
  runOk(['create', fullDir, '-p', 'fullstack-web', '--hono', '--starter'], opts);
  assertExists(
    fullDir,
    'src/app/api/health/route.ts',
    'src/app/api/auth/[...all]/route.ts',
    'src/app/api/hono/[[...route]]/route.ts',
    'drizzle.config.ts',
  );

  const customDir = path.join(sb.tmpRoot, 'custom-py');
  runOk(
    [
      'create', customDir, '-p', 'custom-project',
      '--language', 'python', '--runtime', 'custom', '--framework', 'custom',
      '--pm', 'none', '--testing', 'pytest', '--custom-tech', 'FastAPI:framework,Polars:data',
    ],
    opts,
  );
  assertAbsent(customDir, 'package.json');
  assert.match(readTreeFile(customDir, 'docs/custom-stack.md'), /FastAPI/);
  assert.match(readTreeFile(customDir, 'docs/custom-stack.md'), /Polars/);
  assert.match(readTreeFile(customDir, '.gitignore'), /\.venv\//);

  const existingDir = path.join(sb.tmpRoot, 'existing-ai');
  const existingRes = runOk(['create', existingDir, '-p', 'existing-project', '--json'], opts);
  assert.equal(JSON.parse(existingRes.stdout).generationMode, 'ai-only');
  assertExists(existingDir, 'AGENTS.md', '.agentic/manifest.json');
  assertAbsent(existingDir, 'package.json', 'src');

  const existingWarnDir = path.join(sb.tmpRoot, 'existing-warn');
  const warnRes = runOk(
    ['create', existingWarnDir, '-p', 'existing-project', '--mode', 'architecture', '--json'],
    opts,
  );
  assert.ok(JSON.parse(warnRes.stdout).warnings.some((w) => w.includes('ai-only')));
  assertAbsent(existingWarnDir, 'package.json', 'src');
});

test('dry-run creates zero files, sandboxed custom profile applies, and client filters isolate outputs', (t) => {
  const sb = createSandbox(t);
  const opts = { cwd: sb.tmpRoot, env: sb.env };

  const dryTarget = path.join(sb.tmpRoot, 'never-created');
  const dryRes = runOk(['create', dryTarget, '-p', 'web-frontend', '--dry-run', '--json'], opts);
  assert.equal(fs.existsSync(dryTarget), false);
  assert.equal(JSON.parse(dryRes.stdout).dry, true);

  runOk(
    ['profile', 'save', 'team-vite', '--framework', 'react-vite', '--clients', 'codex', '--pm', 'pnpm', '--no-ci'],
    opts,
  );
  const profFile = path.join(sb.xdgConfigHome, 'create-agentic-app', 'profiles', 'team-vite.json');
  assert.equal(fs.existsSync(profFile), true);

  const profTarget = path.join(sb.tmpRoot, 'from-profile');
  runOk(['create', profTarget, '-p', 'web-frontend', '--profile', 'team-vite'], opts);
  const profManifest = readJson(profTarget, '.agentic/manifest.json');
  assert.equal(profManifest.profile, 'team-vite');
  assert.deepEqual(profManifest.clients, ['codex']);
  assert.equal(profManifest.dimensions.packageManager, 'pnpm');
  assertExists(profTarget, '.codex/config.toml');
  assertAbsent(profTarget, '.claude', '.cursor', '.github');

  const cursorTarget = path.join(sb.tmpRoot, 'cursor-only');
  runOk(['create', cursorTarget, '-p', 'web-frontend', '--clients', 'cursor', '--figma', '--no-ci'], opts);
  assertExists(
    cursorTarget,
    '.cursor/rules/web-frontend.mdc',
    '.cursor/rules/parallel-orchestration.mdc',
    '.cursor/agents/qa-engineer.md',
    '.cursor/mcp.json',
    '.cursorignore',
    '.agents/skills/figma-to-web/SKILL.md',
  );
  assertAbsent(cursorTarget, '.agents/rules', '.claude', '.codex');
});

test('consent gates skip git/npm by default and invoke shims only when explicitly requested', (t) => {
  const sb = createSandbox(t);
  const binDir = path.join(sb.tmpRoot, 'fake-bin');
  fs.mkdirSync(binDir, { recursive: true });
  const fake = withFakePathBin(binDir, {
    git: { exitCode: 0, status: 0, stdout: 'fake git init\n', stderr: '' },
    npm: { exitCode: 0, status: 0, stdout: 'fake npm install\n', stderr: '' },
  });
  const env = fake.envWithPath(sb.env);

  runOk(['create', path.join(sb.tmpRoot, 'no-consent'), '-p', 'dedicated-backend'], { cwd: sb.tmpRoot, env });
  assert.equal(fake.readCalls().length, 0);

  runOk(
    ['create', path.join(sb.tmpRoot, 'dry-consent'), '-p', 'dedicated-backend', '--dry-run', '--git', '--install'],
    { cwd: sb.tmpRoot, env },
  );
  assert.equal(fake.readCalls().length, 0);

  runOk(
    ['create', path.join(sb.tmpRoot, 'git-install'), '-p', 'dedicated-backend', '--git', '--install'],
    { cwd: sb.tmpRoot, env },
  );
  const calls = fake.readCalls();
  const gitCalls = findBinCalls(calls, 'git');
  const npmCalls = findBinCalls(calls, 'npm');
  assert.equal(gitCalls.length, 1);
  assert.deepEqual(callArgs(gitCalls[0]), ['init']);
  assert.equal(npmCalls.length, 1);
  assert.deepEqual(callArgs(npmCalls[0]), ['install']);
});
