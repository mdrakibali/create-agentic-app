import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveConfig } from '../src/core/schema.mjs';
import { detectRepository, detectionToPartialConfig } from '../src/detect/index.mjs';
import { createSandbox, writeTree } from './helpers/sandbox.mjs';
import { listFilesRecursive } from './helpers/validators.mjs';

function snapshotDir(rootDir) {
  const entries = listFilesRecursive(rootDir);
  return entries.map((rel) => {
    const full = path.join(rootDir, rel);
    const st = fs.lstatSync(full);
    return {
      rel,
      isSymlink: st.isSymbolicLink(),
      mtimeMs: st.mtimeMs,
      body: st.isSymbolicLink() ? fs.readlinkSync(full) : fs.readFileSync(full, 'utf8'),
    };
  });
}

test('detects Next.js + OpenNext + Drizzle + Neon + Better Auth and preserves mtimes', (t) => {
  const { root } = createSandbox(t);
  writeTree(root, [
    ['package.json', JSON.stringify({
      name: 'web-full',
      scripts: { lint: 'eslint .', test: 'vitest run' },
      dependencies: {
        next: '^16.0.0', react: '^19.2.0', 'drizzle-orm': '^0.45.1',
        '@neondatabase/serverless': '^1.0.0', 'better-auth': '^1.5.0',
        'class-variance-authority': '^0.7.1', '@radix-ui/react-slot': '^1.1.2',
      },
      devDependencies: { typescript: '^5.9.0', tailwindcss: '^4.0.0', '@opennextjs/cloudflare': '^1.0.0', vitest: '^3.2.0' },
    })],
    ['pnpm-lock.yaml', 'lockfileVersion: 9.0\n'],
    ['tsconfig.json', '{}'],
    ['open-next.config.ts', 'export default {};\n'],
    ['drizzle.config.ts', 'export default {};\n'],
    ['components.json', '{}'],
    ['.github/workflows/ci.yml', 'name: ci\n'],
    ['src/server/db.ts', 'export const db = null;\n'],
  ]);

  const before = snapshotDir(root);
  const report = detectRepository(root);
  const after = snapshotDir(root);

  assert.deepEqual(after, before);
  assert.equal(report.projectType, 'fullstack-web');
  assert.equal(report.packageManager, 'pnpm');
  assert.equal(report.dimensions.framework, 'nextjs');
  assert.equal(report.dimensions.deployment, 'opennext-cloudflare');
  assert.equal(report.dimensions.runtime, 'cloudflare-workers');
  assert.equal(report.dimensions.orm, 'drizzle');
  assert.equal(report.dimensions.databaseProvider, 'neon');
  assert.equal(report.dimensions.auth, 'better-auth');
  assert.equal(report.dimensions.styling, 'tailwind-v4');
  assert.equal(report.dimensions.uiLibrary, 'shadcn-ui');
  assert.ok(report.optionalModules.includes('ci'));

  const partial = detectionToPartialConfig(report);
  const resolved = resolveConfig({ command: 'init', detectedPartial: partial });
  assert.equal(resolved.projectType, 'fullstack-web');
  assert.equal(resolved.dimensions.orm, 'drizzle');
  assert.equal(resolved.optionalModules.ci, true);
});

test('detects Expo + NativeWind v5 and Next.js + Hono combined stacks', (t) => {
  const { root: mobRoot } = createSandbox(t);
  writeTree(mobRoot, [
    ['package.json', JSON.stringify({
      dependencies: { expo: '~57.0.22', 'expo-router': '~57.0.10', nativewind: '5.0.0-rc.0', zustand: '^5.0.0' },
      devDependencies: { 'jest-expo': '~57.0.0', tailwindcss: '4.1.12' },
    })],
    ['app.json', JSON.stringify({ expo: { name: 'mob' } })],
    ['eas.json', '{}'],
  ]);
  const mobReport = detectRepository(mobRoot);
  assert.equal(mobReport.projectType, 'mobile-frontend');
  assert.equal(mobReport.dimensions.framework, 'expo');
  assert.equal(mobReport.dimensions.runtime, 'expo-react-native');
  assert.equal(mobReport.dimensions.styling, 'nativewind-v5');
  assert.equal(mobReport.dimensions.testing, 'jest-expo');
  assert.equal(mobReport.dimensions.deployment, 'eas');

  const { root: nextHonoRoot } = createSandbox(t);
  writeTree(nextHonoRoot, [
    ['package.json', JSON.stringify({ dependencies: { next: '^16.0.0', hono: '^4.0.0' } })],
  ]);
  const nhReport = detectRepository(nextHonoRoot);
  assert.equal(nhReport.projectType, 'fullstack-web');
  assert.equal(nhReport.dimensions.framework, 'nextjs-hono');
  assert.ok(nhReport.optionalModules.includes('hono'));
});

test('detects Hono/Workers, Express/Prisma, Python/Go, and monorepo markers', (t) => {
  const { root: honoRoot } = createSandbox(t);
  writeTree(honoRoot, [
    ['package.json', JSON.stringify({ dependencies: { hono: '^4.0.0', '@libsql/client': '^0.14.0' }, devDependencies: { wrangler: '^4.0.0' } })],
    ['wrangler.toml', 'name = "api"\n'],
  ]);
  const honoRep = detectRepository(honoRoot);
  assert.equal(honoRep.projectType, 'dedicated-backend');
  assert.equal(honoRep.dimensions.framework, 'hono');
  assert.equal(honoRep.dimensions.deployment, 'cloudflare-workers');
  assert.equal(honoRep.dimensions.databaseProvider, 'turso');

  const { root: expRoot } = createSandbox(t);
  writeTree(expRoot, [
    ['package.json', JSON.stringify({ dependencies: { express: '^5.1.0', '@prisma/client': '^6.4.0' } })],
    ['prisma/schema.prisma', 'datasource db {\n  provider = "postgresql"\n}\n'],
  ]);
  const expRep = detectRepository(expRoot);
  assert.equal(expRep.projectType, 'dedicated-backend');
  assert.equal(expRep.dimensions.framework, 'express');
  assert.equal(expRep.dimensions.orm, 'prisma');
  assert.equal(expRep.dimensions.database, 'postgresql');

  const { root: pyRoot } = createSandbox(t);
  writeTree(pyRoot, [['pyproject.toml', '[project]\nname = "svc"\n'], ['pnpm-workspace.yaml', 'packages:\n  - apps/*\n']]);
  const pyRep = detectRepository(pyRoot);
  assert.equal(pyRep.projectType, 'custom-project');
  assert.equal(pyRep.dimensions.language, 'python');
  assert.equal(pyRep.monorepo.detected, true);
  assert.ok(pyRep.customTechnologies.some((c) => c.slug === 'python'));

  const { root: goRoot } = createSandbox(t);
  writeTree(goRoot, [['go.mod', 'module example.com/svc\n'], ['turbo.json', '{}']]);
  const goRep = detectRepository(goRoot);
  assert.equal(goRep.dimensions.language, 'go');
  assert.equal(goRep.monorepo.detected, true);
  assert.ok(goRep.monorepo.markers.includes('turbo.json'));
});

test('handles ambiguous lockfiles, malformed JSON, and symlink rejections safely', (t) => {
  const { root, tmpRoot } = createSandbox(t);
  const outside = path.join(tmpRoot, 'outside');
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, 'secret.json'), '{"dependencies":{"express":"^5.0.0"}}');
  fs.writeFileSync(path.join(outside, 'yarn.lock'), '');

  writeTree(root, [
    ['package.json', '{ invalid json'],
    ['package-lock.json', '{}'],
    ['bun.lock', ''],
    ['tsconfig.json', '{}'],
  ]);
  fs.symlinkSync(path.join(outside, 'yarn.lock'), path.join(root, 'yarn.lock'));
  fs.symlinkSync(outside, path.join(root, '.agents'));

  const before = snapshotDir(root);
  const report = detectRepository(root);
  const after = snapshotDir(root);

  assert.deepEqual(after, before);
  assert.equal(report.dimensions.language, 'typescript');
  assert.ok(report.warnings.some((w) => /Skipped package\.json/.test(w)));
  assert.ok(report.warnings.some((w) => /Multiple lockfiles/.test(w)));
  assert.ok(report.warnings.some((w) => /Ignored symlink lockfile: yarn\.lock/.test(w)));
  assert.ok(report.warnings.some((w) => /Ignored symlink directory: \.agents/.test(w)));
});
