import test from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { runCli } from '../src/cli/router.mjs';
import {
  formatApplySummary,
  formatDetectSummary,
  formatDoctorSummary,
  formatProfileSummary,
  writeStderr,
  writeStdout,
} from '../src/cli/output.mjs';
import { createSandbox, writeTree } from './helpers/sandbox.mjs';

function makeIo(sb, extra = {}) {
  let out = '';
  let err = '';
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  stdout.on('data', (c) => { out += c.toString('utf8'); });
  stderr.on('data', (c) => { err += c.toString('utf8'); });
  return {
    io: { stdout, stderr, env: sb.env, homedir: sb.homeDir, platform: 'linux', ...extra },
    getStdout: () => out,
    getStderr: () => err,
  };
}

test('output formatters cover quiet, compat warnings, detect, doctor, and profile variants', () => {
  const outBuf = [];
  const errBuf = [];
  const io = {
    stdout: { write: (s) => outBuf.push(s) },
    stderr: { write: (s) => errBuf.push(s) },
  };
  writeStdout({ ...io, quiet: true }, 'ignored');
  writeStdout(io, '');
  writeStdout(io, 'hello');
  writeStderr(io, 'oops');
  assert.deepEqual(outBuf, ['hello\n']);
  assert.deepEqual(errBuf, ['oops\n']);

  assert.equal(formatApplySummary({ quiet: true }), '');
  const dryText = formatApplySummary({
    command: 'create',
    root: '/tmp/demo',
    config: {
      projectType: 'web-frontend',
      generationMode: 'starter',
      profileName: 'personal',
      clients: ['claude'],
      dimensions: { packageManager: 'pnpm' },
    },
    compat: {
      experimentalItems: [{ dimension: 'styling', value: 'nativewind-v5', label: 'NativeWind v5' }],
      genericItems: [{ dimension: 'orm', value: 'custom', label: 'Custom ORM' }],
      warnings: ['Test warning'],
    },
    result: {
      dry: true,
      created: ['AGENTS.md'],
      updated: ['CLAUDE.md'],
      unchanged: [],
      backedUp: [{ rel: 'AGENTS.md', backupRel: '.agentic/backups/AGENTS.md' }],
      conflicts: ['README.md'],
    },
  });
  assert.match(dryText, /\[dry-run\] create/);
  assert.match(dryText, /Experimental: styling=nativewind-v5/);
  assert.match(dryText, /Custom\/generic guidance/);
  assert.match(dryText, /conflict: README\.md/);

  const detectText = formatDetectSummary({
    root: '/tmp/repo',
    projectType: 'custom-project',
    packageManager: 'none',
    git: { detected: true, isWorktree: true },
    monorepo: { detected: true },
    existingAgentic: false,
    existingAiClients: ['codex'],
    dimensions: { language: 'python' },
    customTechnologies: [{ name: 'FastAPI', category: 'framework' }],
    warnings: ['Multiple lockfiles'],
    recommendation: { previewCommand: 'agentic detect', applyCommand: 'agentic init' },
  });
  assert.match(detectText, /Git: worktree \| Monorepo: yes/);
  assert.match(detectText, /FastAPI \(framework\)/);

  const missingDoc = formatDoctorSummary({ root: '/tmp/x', initialized: false });
  assert.match(missingDoc, /not initialized/);

  assert.match(formatProfileSummary([]), /No profiles found/);
  assert.match(formatProfileSummary(null, { dryRun: true, deleted: false, name: 'x' }), /Would delete/);
  assert.match(formatProfileSummary(null, { valid: false, errors: ['bad'], source: 'file' }), /is invalid/);
});

test('in-process runCli exercises create --config, --install/--git exec stubs, detect, and info text', async (t) => {
  const sb = createSandbox(t);
  const cfgPath = path.join(sb.tmpRoot, 'stack.json');
  writeTree(sb.tmpRoot, {
    'stack.json': JSON.stringify({
      projectType: 'web-frontend',
      clients: ['claude', 'codex'],
      dimensions: { framework: 'react-vite', packageManager: 'pnpm' },
    }),
  });

  const calls = [];
  const ctx = makeIo(sb, {
    execCommand: (cmd, args, cwd) => {
      calls.push({ cmd, args, cwd });
      return { status: 0, stdout: 'ok', stderr: '' };
    },
  });
  const target = path.join(sb.tmpRoot, 'cfg-app');
  const code = await runCli(
    ['create', target, '--config', cfgPath, '--install', '--git', '--pretty'],
    ctx.io,
  );
  assert.equal(code, 0);
  assert.deepEqual(calls.map((c) => `${c.cmd} ${c.args.join(' ')}`), ['git init', 'pnpm install']);

  const infoCtx = makeIo(sb);
  assert.equal(await runCli(['info', target, '--pretty'], infoCtx.io), 0);
  assert.match(infoCtx.getStdout(), /Workspace:/);

  const infoJsonCtx = makeIo(sb);
  assert.equal(await runCli(['info', target], infoJsonCtx.io), 0);
  assert.equal(JSON.parse(infoJsonCtx.getStdout()).command, 'create');

  const infoMissingCtx = makeIo(sb);
  assert.equal(await runCli(['info', sb.root], infoMissingCtx.io), 0);
  assert.match(infoMissingCtx.getStdout(), /not initialized/);

  writeTree(sb.root, { 'pyproject.toml': '[project]\nname="py"\n', 'go.mod': 'module x\n' });
  const detectCtx = makeIo(sb);
  assert.equal(await runCli(['detect', sb.root], detectCtx.io), 0);
  assert.match(detectCtx.getStdout(), /Detection report for/);
});

test('in-process runCli exercises doctor checks, check command PM resolution, and profile CLI flows', async (t) => {
  const sb = createSandbox(t);
  const app = path.join(sb.tmpRoot, 'doc-app');
  const createCtx = makeIo(sb);
  assert.equal(await runCli(['create', app, '-p', 'dedicated-backend', '--quiet'], createCtx.io), 0);
  assert.equal(createCtx.getStdout(), '');

  writeTree(app, {
    'CLAUDE.md': '# CLAUDE\nNo import here.\n',
    'AGENTS.md': `${'x'.repeat(25000)}\n`,
  });
  const docWarnCtx = makeIo(sb);
  assert.equal(await runCli(['doctor', app], docWarnCtx.io), 0);
  assert.match(docWarnCtx.getStdout(), /CLAUDE\.md is missing @AGENTS\.md/);
  assert.match(docWarnCtx.getStdout(), /exceeds client cap/);

  const lockApp = path.join(sb.tmpRoot, 'lock-app');
  writeTree(lockApp, {
    'package.json': JSON.stringify({ name: 'lock-app', scripts: { check: 'echo ok' } }),
    'pnpm-lock.yaml': 'lockfileVersion: 9.0\n',
  });
  const seenCheck = [];
  const checkCtx = makeIo(sb, {
    execCommand: (cmd, args) => {
      seenCheck.push(`${cmd} ${args.join(' ')}`);
      return { status: 0 };
    },
  });
  assert.equal(await runCli(['check', lockApp], checkCtx.io), 0);
  assert.deepEqual(seenCheck, ['pnpm run check']);

  const dryCheckCtx = makeIo(sb);
  assert.equal(await runCli(['check', lockApp, '--dry-run', '--json'], dryCheckCtx.io), 0);
  assert.equal(JSON.parse(dryCheckCtx.getStdout()).dryRun, true);

  const badPmCtx = makeIo(sb);
  assert.equal(await runCli(['check', lockApp, '--pm', 'cargo'], badPmCtx.io), 1);

  const failExecCtx = makeIo(sb, {
    execCommand: () => {
      throw new Error('check failed');
    },
  });
  assert.equal(await runCli(['check', lockApp, '--pm', 'bun'], failExecCtx.io), 1);

  const profileJson = path.join(sb.tmpRoot, 'prof.json');
  writeTree(sb.tmpRoot, { 'prof.json': JSON.stringify({ schemaVersion: 2, generationMode: 'starter' }) });
  const profCtx = makeIo(sb);
  assert.equal(await runCli(['profile', 'save', 'custom-p', '--config', profileJson], profCtx.io), 0);
  assert.equal(await runCli(['profile', 'validate', profileJson], profCtx.io), 0);
  assert.equal(await runCli(['profile', 'show', 'custom-p'], profCtx.io), 0);
  assert.equal(await runCli(['profile', 'delete', 'custom-p', '--dry-run'], profCtx.io), 0);
  assert.equal(await runCli(['profile', 'list'], profCtx.io), 0);
  assert.match(profCtx.getStdout(), /Available profiles:/);
});
