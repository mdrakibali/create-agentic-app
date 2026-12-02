/**
 * Dedicated backend / API scaffold generator (Cloudflare Workers, Hono, Express, Node).
 * @module scaffolds/backend
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { formatJson } from '../utils/json.mjs';
import { addExpressOrNeutralLayers, addHonoLayers } from './backend-layers.mjs';
import { isCloudflareActive } from './env.mjs';

function applyBackendDeps(files, pkg, config, isCf) {
  const d = config.dimensions || {};
  const isTs = d.language === 'typescript';
  const usesDrizzle = d.orm === 'drizzle' || d.orm === 'drizzle-rc';

  if (d.framework === 'hono') {
    pkg.dependencies.hono = VERSIONS.hono;
  } else if (d.framework === 'express') {
    pkg.dependencies.express = VERSIONS.express;
    if (isTs) pkg.devDependencies['@types/express'] = VERSIONS['@types/express'];
  }

  if (isCf) {
    pkg.devDependencies.wrangler = VERSIONS.wrangler;
    pkg.devDependencies['@cloudflare/workers-types'] = VERSIONS['@cloudflare/workers-types'];
    Object.assign(pkg.scripts, {
      dev: 'wrangler dev',
      build: 'wrangler deploy --dry-run --outdir dist',
      deploy: 'wrangler deploy',
      'cf:types': 'wrangler types',
    });
  } else {
    const entry = isTs ? 'src/index.ts' : 'src/index.mjs';
    const nodeFlag = isTs ? '--experimental-strip-types ' : '';
    Object.assign(pkg.scripts, {
      dev: `node ${nodeFlag}--watch ${entry}`,
      start: `node ${nodeFlag}${entry}`,
      build: isTs ? 'tsc --noEmit' : `node --check ${entry}`,
    });
  }

  if (d.testing === 'vitest' || d.testing === 'vitest-playwright') {
    pkg.devDependencies.vitest = VERSIONS.vitest;
    if (isTs) pkg.devDependencies['vite-tsconfig-paths'] = VERSIONS['vite-tsconfig-paths'];
    pkg.scripts.test = 'vitest run';
    files[isTs ? 'vitest.config.ts' : 'vitest.config.mjs'] = [
      "import { defineConfig } from 'vitest/config';",
      ...(isTs ? ["import tsconfigPaths from 'vite-tsconfig-paths';"] : []),
      '',
      'export default defineConfig({',
      ...(isTs ? ['  plugins: [tsconfigPaths()],'] : []),
      `  test: {\n    include: ['tests/**/*.test.${isTs ? '{ts,tsx}' : '{js,mjs}'}'],\n  },\n});\n`,
    ].join('\n');
  } else if (d.testing === 'node-test') {
    pkg.scripts.test = 'node --test';
  }

  if (isTs) {
    const include = ['src', 'tests'];
    if (isCf) include.push('worker-configuration.d.ts');
    if (usesDrizzle) include.push('drizzle.config.ts');
    files['tsconfig.json'] = formatJson({
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'Bundler',
        strict: config.conventions?.strictTypeScript ?? true,
        noEmit: true,
        skipLibCheck: true,
        esModuleInterop: true,
        types: isCf ? ['@cloudflare/workers-types', 'node'] : ['node'],
        paths: { '@/*': ['./src/*'] },
      },
      include,
      exclude: ['node_modules'],
    });
  }
}

function addSharedBackendLayers(files, config, isCf) {
  const d = config.dimensions || {};
  const isTs = d.language === 'typescript';
  const ext = isTs ? 'ts' : 'mjs';
  const name = config.projectName || 'agentic-app';

  files[`src/config/env.${ext}`] = isTs
    ? [
        'export interface AppEnv {',
        '  PORT?: string;',
        '  CORS_ORIGIN?: string;',
        '  DATABASE_URL?: string;',
        '  BETTER_AUTH_SECRET?: string;',
        '  BETTER_AUTH_URL?: string;',
        ...(d.databaseProvider === 'cloudflare-d1' ? ['  DB?: D1Database;'] : []),
        '}',
        '',
        'export function getEnv(bindings?: Partial<AppEnv>): AppEnv {',
        '  return {',
        '    PORT: bindings?.PORT ?? process.env.PORT,',
        '    CORS_ORIGIN: bindings?.CORS_ORIGIN ?? process.env.CORS_ORIGIN,',
        '    DATABASE_URL: bindings?.DATABASE_URL ?? process.env.DATABASE_URL,',
        '    BETTER_AUTH_SECRET: bindings?.BETTER_AUTH_SECRET ?? process.env.BETTER_AUTH_SECRET,',
        '    BETTER_AUTH_URL: bindings?.BETTER_AUTH_URL ?? process.env.BETTER_AUTH_URL,',
        ...(d.databaseProvider === 'cloudflare-d1' ? ['    DB: bindings?.DB,'] : []),
        '  };',
        '}',
        '',
      ].join('\n')
    : "export function getEnv(bindings = {}) {\n  return {\n    PORT: bindings.PORT ?? process.env.PORT,\n    CORS_ORIGIN: bindings.CORS_ORIGIN ?? process.env.CORS_ORIGIN,\n    DATABASE_URL: bindings.DATABASE_URL ?? process.env.DATABASE_URL,\n    BETTER_AUTH_SECRET: bindings.BETTER_AUTH_SECRET ?? process.env.BETTER_AUTH_SECRET,\n    BETTER_AUTH_URL: bindings.BETTER_AUTH_URL ?? process.env.BETTER_AUTH_URL,\n    DB: bindings.DB,\n  };\n}\n";

  if (isTs) {
    files['src/types/health.ts'] =
      "export interface HealthStatus {\n  status: 'ok';\n  service: string;\n}\n";
  }
  files[`src/utils/is-non-empty.${ext}`] = isTs
    ? 'export function isNonEmpty(value: string): boolean {\n  return value.trim().length > 0;\n}\n'
    : 'export function isNonEmpty(value) {\n  return String(value).trim().length > 0;\n}\n';
  files[`src/errors/app-error.${ext}`] = isTs
    ? "export class AppError extends Error {\n  readonly statusCode: number;\n  readonly code: string;\n\n  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR') {\n    super(message);\n    this.statusCode = statusCode;\n    this.code = code;\n  }\n}\n"
    : "export class AppError extends Error {\n  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {\n    super(message);\n    this.statusCode = statusCode;\n    this.code = code;\n  }\n}\n";

  if (isCf) {
    files['wrangler.jsonc'] = formatJson({
      name,
      main: isTs ? 'src/index.ts' : 'src/index.mjs',
      compatibility_date: '2026-09-01',
      compatibility_flags: ['nodejs_compat'],
    });
  }
}

export function applyBackendScaffold(files, pkg, config) {
  const d = config.dimensions || {};
  const isCf = isCloudflareActive(config);
  const isStarter = config.generationMode === 'starter';
  const isTs = d.language === 'typescript';
  const ext = isTs ? 'ts' : 'mjs';

  applyBackendDeps(files, pkg, config, isCf);
  addSharedBackendLayers(files, config, isCf);

  if (d.framework === 'hono') {
    addHonoLayers(files, config, isCf, isStarter);
  } else {
    addExpressOrNeutralLayers(files, config, d.framework === 'express', isStarter);
  }

  const modSuffix = isTs ? '' : '.mjs';
  if (d.testing === 'node-test') {
    files['tests/smoke.test.mjs'] =
      "import { describe, it } from 'node:test';\nimport assert from 'node:assert/strict';\n\ndescribe('backend smoke', () => {\n  it('verifies baseline assertion', () => {\n    assert.equal('ok'.trim().length > 0, true);\n  });\n});\n";
  } else if (d.testing !== 'none') {
    files[`tests/smoke.test.${ext}`] =
      `import { describe, it, expect } from 'vitest';\nimport { isNonEmpty } from '../src/utils/is-non-empty${modSuffix}';\n\ndescribe('smoke utility', () => {\n  it('rejects whitespace', () => {\n    expect(isNonEmpty('   ')).toBe(false);\n  });\n  it('accepts non-empty strings', () => {\n    expect(isNonEmpty('ok')).toBe(true);\n  });\n});\n`;
  }

  if (isStarter && d.framework === 'hono' && d.testing !== 'none' && d.testing !== 'node-test') {
    files[`tests/health.test.${ext}`] = [
      "import { describe, it, expect } from 'vitest';",
      `import app from '../src/app${modSuffix}';`,
      '',
      "describe('health and CORS preflight', () => {",
      "  it('returns ok on GET /health', async () => {",
      "    const res = await app.request('/health');",
      '    expect(res.status).toBe(200);',
      "    expect(await res.json()).toMatchObject({ status: 'ok' });",
      '  });',
      "  it('handles OPTIONS CORS preflight', async () => {",
      "    const res = await app.request('/health', { method: 'OPTIONS' });",
      '    expect(res.status).toBe(204);',
      '  });',
      '});',
      '',
    ].join('\n');
  } else if (
    isStarter &&
    d.framework === 'express' &&
    d.testing !== 'none' &&
    d.testing !== 'node-test'
  ) {
    files[`tests/health.test.${ext}`] = [
      "import { createServer } from 'node:http';",
      "import { describe, it, expect } from 'vitest';",
      `import app from '../src/app${modSuffix}';`,
      '',
      "describe('express health and CORS preflight', () => {",
      "  it('returns ok on GET /health and 204 on OPTIONS', async () => {",
      '    const server = createServer(app);',
      `    await new Promise${isTs ? '<void>' : ''}((resolve) => server.listen(0, () => resolve()));`,
      '    try {',
      `      const addr = server.address()${isTs ? ' as { port: number }' : ''};`,
      '      const res = await fetch(`http://127.0.0.1:${addr.port}/health`);',
      '      expect(res.status).toBe(200);',
      "      expect(await res.json()).toMatchObject({ status: 'ok' });",
      "      const pre = await fetch(`http://127.0.0.1:${addr.port}/health`, { method: 'OPTIONS' });",
      '      expect(pre.status).toBe(204);',
      '    } finally {',
      `      await new Promise${isTs ? '<void>' : ''}((resolve) => server.close(() => resolve()));`,
      '    }',
      '  });',
      '});',
      '',
    ].join('\n');
  }
}
