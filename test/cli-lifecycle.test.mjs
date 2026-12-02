import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  createSandbox,
  existsInTree,
  readTreeFile,
  runCliSubprocess,
  withFakePathBin,
  writeTree,
} from './helpers/sandbox.mjs';

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const run = (args, sb, env = sb.env) => runCliSubprocess(args, { cwd: sb.tmpRoot, env });
const readJson = (dir, rel) => JSON.parse(readTreeFile(dir, rel));

test('init handles clean repo (0), user conflict preservation (2), and re-init rejection (1)', (t) => {
  const sb = createSandbox(t);
  const cleanDir = path.join(sb.tmpRoot, 'clean-repo');
  fs.mkdirSync(cleanDir);
  const okRes = run(['init', cleanDir, '-p', 'dedicated-backend'], sb);
  assert.equal(okRes.status, 0, okRes.stderr);
  assert.equal(readJson(cleanDir, '.agentic/manifest.json').generationMode, 'ai-only');
  assert.equal(existsInTree(cleanDir, 'AGENTS.md'), true);
  assert.equal(existsInTree(cleanDir, 'src'), false);
  assert.equal(existsInTree(cleanDir, 'package.json'), false);
  assert.equal(run(['init', cleanDir, '-p', 'dedicated-backend'], sb).status, 1);

  const conflictDir = path.join(sb.tmpRoot, 'conflict-repo');
  writeTree(conflictDir, { 'AGENTS.md': 'team custom rules\n', 'package.json': '{"name":"app"}\n' });
  const confRes = run(['init', conflictDir, '-p', 'dedicated-backend'], sb);
  assert.equal(confRes.status, 2, confRes.stderr);
  assert.equal(readTreeFile(conflictDir, 'AGENTS.md'), 'team custom rules\n');
  assert.equal(readTreeFile(conflictDir, 'package.json'), '{"name":"app"}\n');
  assert.equal(existsInTree(conflictDir, 'src'), false);
  assert.equal(existsInTree(conflictDir, 'CLAUDE.md'), true);
});

test('detect --json and init --detect analyze stack read-only and initialize ai-only config', (t) => {
  const sb = createSandbox(t);
  const repo = path.join(sb.tmpRoot, 'detected-repo');
  writeTree(repo, {
    'package.json': JSON.stringify({
      name: 'next-drizzle-app',
      dependencies: {
        next: '^16.0.0',
        'drizzle-orm': '^0.45.1',
        '@neondatabase/serverless': '^1.0.0',
        'better-auth': '^1.5.0',
      },
      devDependencies: { typescript: '^5.9.0', vitest: '^3.2.0' },
    }),
    'pnpm-lock.yaml': 'lockfileVersion: 9.0\n',
    'tsconfig.json': '{}',
    'next.config.ts': 'export default {};\n',
    'drizzle.config.ts': 'export default {};\n',
  });
  const mtimeBefore = fs.statSync(path.join(repo, 'package.json')).mtimeMs;

  const detRes = run(['detect', repo, '--json'], sb);
  assert.equal(detRes.status, 0, detRes.stderr);
  const report = JSON.parse(detRes.stdout);
  assert.equal(report.projectType, 'fullstack-web');
  assert.equal(report.packageManager, 'pnpm');
  assert.equal(report.dimensions.framework, 'nextjs');
  assert.equal(report.dimensions.orm, 'drizzle');
  assert.equal(report.dimensions.databaseProvider, 'neon');
  assert.equal(report.dimensions.auth, 'better-auth');
  assert.equal(report.recommendation.action, 'init');
  assert.equal(fs.statSync(path.join(repo, 'package.json')).mtimeMs, mtimeBefore);

  const initRes = run(['init', repo, '--detect', '--json'], sb);
  assert.equal(initRes.status, 0, initRes.stderr);
  const manifest = readJson(repo, '.agentic/manifest.json');
  assert.equal(manifest.projectType, 'fullstack-web');
  assert.equal(manifest.profile, 'minimal');
  assert.equal(manifest.dimensions.orm, 'drizzle');
  assert.equal(manifest.dimensions.packageManager, 'pnpm');
});

test('update handles no-op, conflict preservation, --force --backup, --add-client, and missing AI restore', (t) => {
  const sb = createSandbox(t);
  const dir = path.join(sb.tmpRoot, 'lifecycle-app');
  assert.equal(
    run(['create', dir, '-p', 'web-frontend', '--clients', 'antigravity,claude,codex', '--figma'], sb).status,
    0,
  );
  assert.equal(run(['update', dir, '--json'], sb).status, 0);

  const noop = run(['update', dir, '--json'], sb);
  assert.equal(noop.status, 0, noop.stderr);
  const noopData = JSON.parse(noop.stdout);
  assert.equal(noopData.created.length, 0);
  assert.equal(noopData.updated.length, 0);
  assert.ok(noopData.unchanged.length > 0);

  const agentsFile = path.join(dir, 'AGENTS.md');
  fs.appendFileSync(agentsFile, '\n# local team override\n');
  assert.equal(run(['update', dir], sb).status, 2);
  assert.match(readTreeFile(dir, 'AGENTS.md'), /local team override/);

  const backupRes = run(['update', dir, '--force', '--backup', '--json'], sb);
  assert.equal(backupRes.status, 0, backupRes.stderr);
  const backupEntry = JSON.parse(backupRes.stdout).backedUp.find((entry) => entry.rel === 'AGENTS.md');
  assert.ok(backupEntry);
  assert.match(readTreeFile(dir, backupEntry.backupRel), /local team override/);
  assert.doesNotMatch(readTreeFile(dir, 'AGENTS.md'), /local team override/);

  const pageBefore = readTreeFile(dir, 'src/app/page.tsx');
  assert.equal(run(['update', dir, '--add-client', 'cursor', '--dry-run'], sb).status, 0);
  assert.equal(existsInTree(dir, '.cursor'), false);
  assert.equal(run(['update', dir, '--add-client', 'cursor'], sb).status, 0);
  assert.ok(readJson(dir, '.agentic/manifest.json').clients.includes('cursor'));
  assert.equal(existsInTree(dir, '.cursor/rules/web-frontend.mdc'), true);
  assert.equal(existsInTree(dir, '.cursor/mcp.json'), true);
  assert.equal(readTreeFile(dir, 'src/app/page.tsx'), pageBefore);

  fs.unlinkSync(agentsFile);
  fs.unlinkSync(path.join(dir, 'src/app/page.tsx'));
  assert.equal(run(['update', dir], sb).status, 0);
  assert.equal(existsInTree(dir, 'AGENTS.md'), true);
  assert.equal(existsInTree(dir, 'src/app/page.tsx'), false);

  const curConflictDir = path.join(sb.tmpRoot, 'cursor-conflict');
  assert.equal(run(['create', curConflictDir, '-p', 'web-frontend', '--clients', 'codex', '--figma'], sb).status, 0);
  writeTree(curConflictDir, { '.cursor/mcp.json': '{"mcpServers":{"custom":{"url":"https://example.com"}}}' });
  assert.equal(run(['update', curConflictDir, '--add-client', 'cursor'], sb).status, 2);
  assert.match(readTreeFile(curConflictDir, '.cursor/mcp.json'), /custom/);
});

test('v0.1.0 and v0.2.0 legacy manifests pass doctor after app edits and migrate cleanly on update', (t) => {
  const sb = createSandbox(t);
  const v1Dir = path.join(sb.tmpRoot, 'legacy-v01');
  const oldAgents = '# Legacy v0.1 AGENTS\n';
  writeTree(v1Dir, {
    'AGENTS.md': oldAgents,
    'src/index.ts': '// user edited handler\n',
    '.agentic/manifest.json': JSON.stringify({
      version: '0.1.0',
      template: 'backend',
      managed: {
        'AGENTS.md': sha256(oldAgents),
        'src/index.ts': sha256('// original v0.1 index\n'),
        'package.json': sha256('{}'),
      },
    }),
  });
  const docV1 = run(['doctor', v1Dir, '--json'], sb);
  assert.equal(docV1.status, 0, docV1.stderr);
  assert.equal(JSON.parse(docV1.stdout).isLegacy, true);

  const upV1 = run(['update', v1Dir, '--json'], sb);
  assert.equal(upV1.status, 0, upV1.stderr);
  const upV1Data = JSON.parse(upV1.stdout);
  assert.equal(upV1Data.isLegacy, true);
  assert.ok(upV1Data.updated.includes('AGENTS.md'));
  assert.equal(readTreeFile(v1Dir, 'src/index.ts'), '// user edited handler\n');
  assert.equal(existsInTree(v1Dir, 'package.json'), false);
  const v1Migrated = readJson(v1Dir, '.agentic/manifest.json');
  assert.equal(v1Migrated.schemaVersion, 2);
  assert.equal(Object.hasOwn(v1Migrated.managed, 'src/index.ts'), false);
  assert.ok(v1Migrated.scaffolded.includes('src/index.ts'));
  assert.equal(JSON.parse(run(['doctor', v1Dir, '--json'], sb).stdout).isLegacy, false);

  const v2Dir = path.join(sb.tmpRoot, 'legacy-v02');
  const oldV2Agents = '# Legacy v0.2 AGENTS\n';
  writeTree(v2Dir, {
    'AGENTS.md': oldV2Agents,
    'src/app/page.tsx': 'export default function CustomPage() { return null; }\n',
    '.agentic/manifest.json': JSON.stringify({
      schemaVersion: 1,
      generatorVersion: '0.2.0',
      mode: 'create',
      template: 'frontend-web',
      options: { clients: ['antigravity', 'claude', 'codex', 'cursor'], figma: false, ci: true },
      managed: { 'AGENTS.md': sha256(oldV2Agents), 'src/app/page.tsx': sha256('original') },
      scaffoldedOnce: ['package.json'],
    }),
  });
  assert.equal(run(['doctor', v2Dir], sb).status, 0);
  const upV2 = run(['update', v2Dir, '--json'], sb);
  assert.equal(upV2.status, 0, upV2.stderr);
  const v2Manifest = readJson(v2Dir, '.agentic/manifest.json');
  assert.equal(v2Manifest.schemaVersion, 2);
  assert.deepEqual(v2Manifest.clients, ['antigravity', 'claude', 'codex', 'cursor']);
  assert.ok(v2Manifest.scaffolded.includes('src/app/page.tsx'));
  assert.equal(existsInTree(v2Dir, 'package.json'), false);
});

test('doctor, check, info, and profile CRUD enforce status codes and built-in guards', (t) => {
  const sb = createSandbox(t);
  const dir = path.join(sb.tmpRoot, 'ops-app');
  assert.equal(JSON.parse(run(['info', sb.tmpRoot], sb).stdout).status, 'not initialized');
  assert.equal(run(['create', dir, '-p', 'dedicated-backend'], sb).status, 0);
  assert.equal(run(['doctor', dir], sb).status, 0);
  assert.equal(readJson(dir, '.agentic/manifest.json').schemaVersion, 2);
  assert.equal(JSON.parse(run(['info', dir, '--json'], sb).stdout).projectType, 'dedicated-backend');

  fs.unlinkSync(path.join(dir, 'CLAUDE.md'));
  assert.equal(run(['doctor', dir], sb).status, 1);

  const okBin = path.join(sb.tmpRoot, 'bin-ok');
  fs.mkdirSync(okBin, { recursive: true });
  const fakeOk = withFakePathBin(okBin, { npm: { exitCode: 0, status: 0, stdout: 'checks ok\n', stderr: '' } });
  const chkOk = run(['check', dir], sb, fakeOk.envWithPath(sb.env));
  assert.equal(chkOk.status, 0, chkOk.stderr);
  assert.match(chkOk.stdout, /Running target script "check":/);

  const failBin = path.join(sb.tmpRoot, 'bin-fail');
  fs.mkdirSync(failBin, { recursive: true });
  const fakeFail = withFakePathBin(failBin, { npm: { exitCode: 1, status: 1, stdout: '', stderr: 'lint error\n' } });
  assert.equal(run(['check', dir], sb, fakeFail.envWithPath(sb.env)).status, 1);

  const list = JSON.parse(run(['profile', 'list', '--json'], sb).stdout);
  assert.ok(list.some((p) => p.name === 'personal' && p.builtin));
  assert.equal(JSON.parse(run(['profile', 'show', 'personal', '--json'], sb).stdout).builtin, true);
  assert.equal(run(['profile', 'save', 'custom-api', '--clients', 'codex', '--pm', 'pnpm', '--json'], sb).status, 0);
  assert.equal(JSON.parse(run(['profile', 'validate', 'custom-api', '--json'], sb).stdout).valid, true);
  const profPath = path.join(sb.xdgConfigHome, 'create-agentic-app', 'profiles', 'custom-api.json');
  assert.equal(JSON.parse(run(['profile', 'validate', profPath, '--json'], sb).stdout).source, 'file');
  assert.equal(JSON.parse(run(['profile', 'show', 'custom-api', '--json'], sb).stdout).name, 'custom-api');
  assert.equal(JSON.parse(run(['profile', 'delete', 'custom-api', '--json'], sb).stdout).deleted, true);
  assert.equal(run(['profile', 'save', 'personal', '--pm', 'npm'], sb).status, 1);
  assert.equal(run(['profile', 'delete', 'minimal'], sb).status, 1);
});
