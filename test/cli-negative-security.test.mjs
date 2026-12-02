import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  createSandbox,
  existsInTree,
  readTreeFile,
  runCliSubprocess,
  writeTree,
} from './helpers/sandbox.mjs';

const VALID_SHA = 'a'.repeat(64);

function run(args, opts) {
  return runCliSubprocess(args, opts);
}

test('rejects non-empty create, file-as-target, symlink targets, and dangling symlinks', (t) => {
  const sb = createSandbox(t);
  const nonEmpty = path.join(sb.tmpRoot, 'nonempty-app');
  writeTree(nonEmpty, { 'keep.txt': 'do not touch' });
  assert.equal(run(['create', nonEmpty, '-p', 'dedicated-backend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(readTreeFile(nonEmpty, 'keep.txt'), 'do not touch');
  assert.equal(existsInTree(nonEmpty, '.agentic/manifest.json'), false);

  const fileTarget = path.join(sb.tmpRoot, 'file-target');
  fs.writeFileSync(fileTarget, 'plain-file');
  assert.equal(run(['create', fileTarget, '-p', 'web-frontend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(run(['init', fileTarget, '-p', 'web-frontend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(fs.readFileSync(fileTarget, 'utf8'), 'plain-file');

  const outsideReal = path.join(sb.tmpRoot, 'outside-real');
  fs.mkdirSync(outsideReal);
  const symTarget = path.join(sb.tmpRoot, 'sym-app');
  fs.symlinkSync(outsideReal, symTarget);
  assert.equal(run(['create', symTarget, '-p', 'web-frontend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(run(['init', symTarget, '-p', 'web-frontend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.deepEqual(fs.readdirSync(outsideReal), []);

  const dangling = path.join(sb.tmpRoot, 'dangling-app');
  const missingOutside = path.join(sb.tmpRoot, 'never-created-dir');
  fs.symlinkSync(missingOutside, dangling);
  assert.equal(run(['create', dangling, '-p', 'web-frontend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(run(['init', dangling, '-p', 'web-frontend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(fs.existsSync(missingOutside), false);
});

test('rejects intermediate symlink .agents, parent symlink chain, and colliding file dirs with zero partial writes', (t) => {
  const sb = createSandbox(t);
  const outside = path.join(sb.tmpRoot, 'outside-sink');
  fs.mkdirSync(outside);

  const repo = path.join(sb.tmpRoot, 'sym-agents-repo');
  fs.mkdirSync(repo);
  fs.symlinkSync(outside, path.join(repo, '.agents'));
  assert.equal(run(['init', repo, '-p', 'dedicated-backend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.deepEqual(fs.readdirSync(outside), []);
  assert.equal(existsInTree(repo, 'CLAUDE.md'), false);
  assert.equal(existsInTree(repo, '.agentic/manifest.json'), false);

  const parentSym = path.join(sb.tmpRoot, 'parent-sym');
  fs.symlinkSync(outside, parentSym);
  assert.equal(
    run(['create', path.join(parentSym, 'child-app'), '-p', 'web-frontend'], { cwd: sb.tmpRoot, env: sb.env }).status,
    1,
  );
  assert.deepEqual(fs.readdirSync(outside), []);

  const collisionRepo = path.join(sb.tmpRoot, 'collision-repo');
  writeTree(collisionRepo, { '.agents/rules': 'blocking regular file' });
  assert.equal(run(['init', collisionRepo, '-p', 'dedicated-backend'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(readTreeFile(collisionRepo, '.agents/rules'), 'blocking regular file');
  assert.equal(existsInTree(collisionRepo, 'CLAUDE.md'), false);
  assert.equal(existsInTree(collisionRepo, '.agentic/manifest.json'), false);
});

test('rejects invalid project names, reserved Windows names, trailing chars, invalid clients, and --agents-only on create', (t) => {
  const sb = createSandbox(t);
  const badNames = ['con', 'nul', 'com1', 'demo.', 'demo ', 'bad\\app', 'UpperCase', '..'];
  for (const name of badNames) {
    const res = run(['create', name, '-p', 'web-frontend'], { cwd: sb.tmpRoot, env: sb.env });
    assert.equal(res.status, 1, `Expected exit 1 for create "${name}"`);
  }

  const badClients = ['claude,', '', 'claude,unknown'];
  for (const clients of badClients) {
    const target = path.join(sb.tmpRoot, 'bad-client-app');
    const res = run(['create', target, '-p', 'web-frontend', '--clients', clients], {
      cwd: sb.tmpRoot,
      env: sb.env,
    });
    assert.equal(res.status, 1, `Expected exit 1 for --clients "${clients}"`);
    assert.equal(fs.existsSync(target), false);
  }

  const agentsOnlyCreate = run(['create', path.join(sb.tmpRoot, 'bad-ao'), '--agents-only'], {
    cwd: sb.tmpRoot,
    env: sb.env,
  });
  assert.equal(agentsOnlyCreate.status, 1);
  assert.equal(run(['profile', 'save', '../escape', '--pm', 'npm'], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(
    run(['create', path.join(sb.tmpRoot, 'bad-cfg'), '-p', 'web-frontend', '--config', '../missing.json'], {
      cwd: sb.tmpRoot,
      env: sb.env,
    }).status,
    1,
  );
});

test('rejects incompatible flags and ungated experimental stacks', (t) => {
  const sb = createSandbox(t);
  const cases = [
    ['create', path.join(sb.tmpRoot, 'bad-figma'), '-p', 'dedicated-backend', '--figma'],
    ['create', path.join(sb.tmpRoot, 'bad-hono'), '-p', 'web-frontend', '--hono'],
    ['create', path.join(sb.tmpRoot, 'bad-nw'), '-p', 'mobile-frontend', '--profile', 'minimal', '--styling', 'nativewind-v5'],
    ['create', path.join(sb.tmpRoot, 'bad-bun'), '-p', 'dedicated-backend', '--runtime', 'bun'],
    ['create', path.join(sb.tmpRoot, 'bad-mode'), '-p', 'web-frontend', '--starter', '--mode', 'architecture'],
    ['init', sb.tmpRoot, '--mode', 'starter'],
  ];
  for (const args of cases) {
    const res = run(args, { cwd: sb.tmpRoot, env: sb.env });
    assert.equal(res.status, 1, `Expected exit 1 for [${args.join(' ')}]`);
  }
});

test('rejects corrupt, traversal, and prototype-polluted manifests with zero mutations', (t) => {
  const sb = createSandbox(t);
  const outsideTarget = path.join(sb.tmpRoot, 'escape.md');
  fs.writeFileSync(outsideTarget, 'untouched-outside');

  const cases = [
    ['broken-json', '{not valid json'],
    ['missing-type', JSON.stringify({ schemaVersion: 2, clients: ['codex'], managed: {}, scaffolded: [] })],
    ['bad-schema', JSON.stringify({ schemaVersion: 99, projectType: 'web-frontend', clients: ['codex'], managed: {}, scaffolded: [] })],
    [
      'traversal-posix',
      JSON.stringify({
        schemaVersion: 2,
        projectType: 'web-frontend',
        clients: ['codex'],
        managed: { '../escape.md': VALID_SHA },
        scaffolded: [],
      }),
    ],
    [
      'traversal-win',
      JSON.stringify({
        schemaVersion: 2,
        projectType: 'web-frontend',
        clients: ['codex'],
        managed: { 'sub\\escape.md': VALID_SHA },
        scaffolded: [],
      }),
    ],
    [
      'proto-pollution',
      '{"__proto__":{"polluted":true},"schemaVersion":2,"projectType":"web-frontend","clients":["codex"],"managed":{},"scaffolded":[]}',
    ],
  ];

  for (const [slug, rawManifest] of cases) {
    const dir = path.join(sb.tmpRoot, `corrupt-${slug}`);
    writeTree(dir, {
      'AGENTS.md': 'keep-agents',
      '.agentic/manifest.json': rawManifest,
    });
    assert.equal(run(['update', dir], { cwd: sb.tmpRoot, env: sb.env }).status, 1, `update should fail for ${slug}`);
    assert.equal(run(['doctor', dir], { cwd: sb.tmpRoot, env: sb.env }).status, 1, `doctor should fail for ${slug}`);
    assert.equal(readTreeFile(dir, 'AGENTS.md'), 'keep-agents');
    assert.equal(readTreeFile(dir, '.agentic/manifest.json'), rawManifest);
  }
  assert.equal(fs.readFileSync(outsideTarget, 'utf8'), 'untouched-outside');

  const symManDir = path.join(sb.tmpRoot, 'sym-manifest');
  fs.mkdirSync(path.join(symManDir, '.agentic'), { recursive: true });
  fs.symlinkSync(outsideTarget, path.join(symManDir, '.agentic/manifest.json'));
  assert.equal(run(['doctor', symManDir], { cwd: sb.tmpRoot, env: sb.env }).status, 1);
  assert.equal(fs.readFileSync(outsideTarget, 'utf8'), 'untouched-outside');
});
