import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { executeApply } from '../src/core/engine.mjs';
import {
  buildManifestV2,
  isManagedPath,
  normalizeLegacyManifest,
  readManifest,
  validateManifest,
} from '../src/core/manifest.mjs';
import {
  readFileNoFollow,
  safePath,
  statRegularFileNoFollow,
  validateTargetRoot,
  writeAtomicTempRename,
  writeFileNoFollow,
} from '../src/utils/fs-safe.mjs';
import { sha256 } from '../src/utils/text.mjs';
import { createSandbox, readTreeFile, writeTree } from './helpers/sandbox.mjs';

test('safePath blocks traversal, Windows traps, and real/dangling/intermediate symlinks', (t) => {
  const { root, tmpRoot } = createSandbox(t);
  const outside = path.join(tmpRoot, 'outside');
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'nope');
  writeTree(root, [['dir/file.txt', 'ok'], ['plain.txt', 'hello']]);

  assert.equal(safePath(root, 'dir/file.txt'), path.join(root, 'dir', 'file.txt'));
  assert.equal(safePath(root, 'new/sub.txt'), path.join(root, 'new', 'sub.txt'));

  for (const bad of [
    '../outside', 'a/../../b', 'a\\b', 'a\0b', 'C:foo', 'foo:bar',
    '.', '', '/', '/etc/passwd', 'file ', 'dir /sub', 'file.', 'con', 'prn.txt', 'aux', 'nul', 'com1', 'lpt9',
  ]) {
    assert.throws(() => safePath(root, bad), Error, `expected safePath rejection for "${bad}"`);
  }

  fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(root, 'link.txt'));
  fs.symlinkSync(path.join(outside, 'missing.txt'), path.join(root, 'dangling.txt'));
  fs.symlinkSync(outside, path.join(root, 'symdir'));

  assert.throws(() => safePath(root, 'link.txt'), (e) => e.code === 'ELOOP');
  assert.throws(() => safePath(root, 'dangling.txt'), (e) => e.code === 'ELOOP');
  assert.throws(() => safePath(root, 'symdir/secret.txt'), (e) => e.code === 'ELOOP');
  assert.throws(() => safePath(root, 'plain.txt/child'), (e) => e.code === 'ENOTDIR');
  assert.throws(() => safePath(root, 'dir'), (e) => e.code === 'EISDIR');
});

test('validateTargetRoot enforces empty dir, real parent chain, and existing root for init', (t) => {
  const { root, tmpRoot } = createSandbox(t);
  const outside = path.join(tmpRoot, 'outside');
  fs.mkdirSync(outside, { recursive: true });
  fs.symlinkSync(outside, path.join(root, 'sym-parent'));

  const emptySub = path.join(root, 'empty-app');
  fs.mkdirSync(emptySub);
  assert.equal(validateTargetRoot(emptySub, 'create').existed, true);

  const nonEmpty = path.join(root, 'non-empty');
  writeTree(nonEmpty, [['keep.txt', '1']]);
  assert.throws(() => validateTargetRoot(nonEmpty, 'create'), /not empty/);

  assert.throws(() => validateTargetRoot(path.join(root, 'sym-parent', 'my-app'), 'create'), /symbolic link/);
  assert.throws(() => validateTargetRoot(path.join(root, 'missing-app'), 'init'), /Existing directory required/);

  const regFile = path.join(root, 'not-a-dir');
  fs.writeFileSync(regFile, 'x');
  assert.throws(() => validateTargetRoot(regFile, 'init'), /real directory/);
});

test('readFileNoFollow, writeFileNoFollow, statRegularFileNoFollow, and writeAtomicTempRename', (t) => {
  const { root, tmpRoot } = createSandbox(t);
  const outside = path.join(tmpRoot, 'outside.txt');
  fs.writeFileSync(outside, 'secret');
  writeTree(root, [['reg.txt', 'abc'], ['sub/keep.txt', '1']]);
  fs.symlinkSync(outside, path.join(root, 'sym.txt'));

  assert.equal(statRegularFileNoFollow(path.join(root, 'missing.txt')), 'missing');
  assert.equal(statRegularFileNoFollow(path.join(root, 'reg.txt')), 'file');
  assert.equal(statRegularFileNoFollow(path.join(root, 'sub')), 'dir');
  assert.equal(statRegularFileNoFollow(path.join(root, 'sym.txt')), 'symlink');

  assert.deepEqual(readFileNoFollow(path.join(root, 'missing.txt')), { exists: false, content: null });
  assert.equal(readFileNoFollow(path.join(root, 'reg.txt')).content, 'abc');
  assert.throws(() => readFileNoFollow(path.join(root, 'reg.txt'), { maxBytes: 2 }), /byte limit/);
  assert.throws(() => readFileNoFollow(path.join(root, 'sym.txt')), (e) => e.code === 'ELOOP');
  assert.throws(() => readFileNoFollow(path.join(root, 'sub')), (e) => e.code === 'EISDIR');

  assert.throws(() => writeFileNoFollow(path.join(root, 'reg.txt'), 'new', { createOnly: true }), (e) => e.code === 'EEXIST');
  assert.throws(() => writeFileNoFollow(path.join(root, 'sym.txt'), 'new'), (e) => e.code === 'ELOOP');
  assert.throws(() => writeFileNoFollow(path.join(root, 'sub'), 'new'), (e) => e.code === 'EISDIR');

  writeAtomicTempRename(root, 'nested/out.json', '{"ok":true}\n');
  assert.equal(readTreeFile(root, 'nested/out.json'), '{"ok":true}\n');
  assert.deepEqual(fs.readdirSync(path.join(root, '.agentic/tmp')), []);
  assert.throws(() => writeAtomicTempRename(root, 'sym.txt', 'x'), (e) => e.code === 'ELOOP');
  assert.deepEqual(fs.readdirSync(path.join(root, '.agentic/tmp')), []);
});

test('manifest validation, symlink/proto rejection, and v0.1/v0.2 legacy migration', (t) => {
  const { root } = createSandbox(t);
  const hash = sha256('hello');

  assert.throws(() => validateManifest(JSON.parse('{"__proto__":{"x":1},"template":"backend","managed":{}}')), /Forbidden key/);
  assert.throws(() => validateManifest({ schemaVersion: 99, projectType: 'web-frontend', clients: ['codex'], managed: {} }), /Unsupported manifest/);
  assert.throws(() => validateManifest({ schemaVersion: 2, projectType: 'web-frontend', clients: ['codex'], managed: { '../x': hash } }, root), /Unsafe path/);
  assert.throws(() => validateManifest({ schemaVersion: 2, projectType: 'web-frontend', clients: ['codex'], managed: { 'AGENTS.md': 'not-sha' } }, root), /Invalid hash/);
  assert.throws(() => validateManifest({ schemaVersion: 2, projectType: 'web-frontend', clients: ['codex'], managed: { '.agentic/manifest.json': hash } }, root), /Invalid manifest path/);

  const v1 = validateManifest({
    schemaVersion: 1,
    template: 'backend',
    mode: 'create',
    options: { clients: ['antigravity', 'claude'] },
    managed: {
      'AGENTS.md': hash,
      'CLAUDE.md': hash,
      '.agents/rules/engineering.md': hash,
      'docs/implementation-plan.md': hash,
      'src/index.ts': hash,
      'package.json': hash,
    },
  }, root);
  assert.equal(isManagedPath('AGENTS.md'), true);
  assert.equal(isManagedPath('src/index.ts'), false);

  const migrated = normalizeLegacyManifest(v1);
  assert.equal(migrated.isLegacy, true);
  assert.equal(migrated.manifest.schemaVersion, 2);
  assert.deepEqual(Object.keys(migrated.manifest.managed).sort(), ['.agents/rules/engineering.md', 'AGENTS.md', 'CLAUDE.md', 'docs/implementation-plan.md']);
  assert.deepEqual(migrated.manifest.scaffolded.sort(), ['package.json', 'src/index.ts']);
  assert.deepEqual(migrated.migratedPaths.sort(), ['package.json', 'src/index.ts']);

  writeTree(root, [['.agentic/manifest.json', '{ corrupt']]);
  assert.throws(() => readManifest(root), /Invalid \.agentic\/manifest\.json/);
});

test('executeApply preserves user conflicts and stages --force --backup snapshots', (t) => {
  const { root } = createSandbox(t);
  writeTree(root, [['AGENTS.md', 'team custom'], ['src/app.ts', 'user app']]);

  const dryRes = executeApply(root, {
    appFiles: { 'src/app.ts': 'template app', 'src/new.ts': 'new' },
    aiFiles: { 'AGENTS.md': 'gen agents', 'CLAUDE.md': '@AGENTS.md\n' },
    dry: true,
    init: true,
  });
  assert.equal(dryRes.dry, true);
  assert.deepEqual(dryRes.conflicts.sort(), ['AGENTS.md', 'src/app.ts']);
  assert.equal(fs.existsSync(path.join(root, 'CLAUDE.md')), false);

  const initRes = executeApply(root, {
    appFiles: {},
    aiFiles: { 'AGENTS.md': 'gen agents v1', 'CLAUDE.md': '@AGENTS.md\n' },
    init: true,
    buildManifest: ({ managed, scaffolded }) =>
      buildManifestV2({
        command: 'init',
        config: { projectType: 'custom-project', generationMode: 'ai-only', clients: ['claude'], dimensions: {}, optionalModules: {}, conventions: {} },
        managed,
        scaffolded,
      }),
  });
  assert.deepEqual(initRes.conflicts, ['AGENTS.md']);
  assert.equal(readTreeFile(root, 'AGENTS.md'), 'team custom');
  assert.equal(readTreeFile(root, 'CLAUDE.md'), '@AGENTS.md\n');
  assert.equal(readManifest(root).exists, true);

  const updKeep = executeApply(root, {
    appFiles: {},
    aiFiles: { 'AGENTS.md': 'gen agents v2', 'CLAUDE.md': '@AGENTS.md\n# updated\n' },
    update: true,
    previous: readManifest(root).manifest,
  });
  assert.deepEqual(updKeep.conflicts, ['AGENTS.md']);
  assert.deepEqual(updKeep.updated, ['CLAUDE.md']);
  assert.equal(readTreeFile(root, 'AGENTS.md'), 'team custom');

  const forced = executeApply(root, {
    appFiles: {},
    aiFiles: { 'AGENTS.md': 'gen agents v2', 'CLAUDE.md': '@AGENTS.md\n# updated\n' },
    update: true,
    force: true,
    backup: true,
    previous: readManifest(root).manifest,
  });
  assert.equal(forced.conflicts.length, 0);
  assert.equal(forced.backedUp.length, 1);
  assert.equal(readTreeFile(root, forced.backedUp[0].backupRel), 'team custom');
  assert.equal(readTreeFile(root, 'AGENTS.md'), 'gen agents v2');
});
