/**
 * Fullstack Next.js API route generators (/api/health, /api/auth, /api/hono).
 * @module scaffolds/web-routes
 */

function buildHonoRouteFile(isOpenNext, isTs) {
  const cfResolver = isOpenNext
    ? [
        `async function resolveBindings()${isTs ? ': Promise<WorkerBindings>' : ''} {`,
        '  try {',
        "    const { getCloudflareContext } = await import('@opennextjs/cloudflare');",
        '    const ctx = await getCloudflareContext({ async: true });',
        `    return (ctx?.env ?? {})${isTs ? ' as WorkerBindings' : ''};`,
        '  } catch {',
        '    return {};',
        '  }',
        '}',
        '',
        `async function handler(req${isTs ? ': Request' : ''})${isTs ? ': Promise<Response>' : ''} {`,
        '  const bindings = await resolveBindings();',
        '  return app.fetch(req, bindings);',
        '}',
      ]
    : [
        `function handler(req${isTs ? ': Request' : ''})${isTs ? ': Response | Promise<Response>' : ''} {`,
        '  return app.fetch(req);',
        '}',
      ];
  return [
    "import { Hono } from 'hono';",
    '',
    "export const dynamic = 'force-dynamic';",
    ...(isTs ? ['', 'type WorkerBindings = Record<string, unknown>;'] : []),
    '',
    `const app = new Hono${isTs ? '<{ Bindings: WorkerBindings }>' : ''}().basePath('/api/hono');`,
    '',
    "app.get('/health', (c) => c.json({ status: 'ok' }));",
    '',
    ...cfResolver,
    '',
    'export {',
    '  handler as GET,',
    '  handler as POST,',
    '  handler as PUT,',
    '  handler as PATCH,',
    '  handler as DELETE,',
    '  handler as OPTIONS,',
    '};',
    '',
  ].join('\n');
}

function buildAuthRouteFile(isOpenNext, isD1, isTs) {
  const d1Entry = isD1 ? ['      DB: bindings.DB,'] : [];
  const d1Fallback = isD1 ? ['      DB: undefined,'] : [];
  const cfBlock = isOpenNext
    ? [
        `async function resolveAuthEnv()${isTs ? ': Promise<AuthEnv>' : ''} {`,
        '  try {',
        "    const { getCloudflareContext } = await import('@opennextjs/cloudflare');",
        '    const ctx = await getCloudflareContext({ async: true });',
        `    const bindings = (ctx?.env ?? {})${isTs ? ' as Partial<AuthEnv>' : ''};`,
        '    return {',
        ...d1Entry,
        "      DATABASE_URL: bindings.DATABASE_URL ?? process.env.DATABASE_URL ?? '',",
        "      BETTER_AUTH_SECRET: bindings.BETTER_AUTH_SECRET ?? process.env.BETTER_AUTH_SECRET ?? '',",
        "      BETTER_AUTH_URL: bindings.BETTER_AUTH_URL ?? process.env.BETTER_AUTH_URL ?? '',",
        '    };',
        '  } catch {',
        '    return {',
        ...d1Fallback,
        "      DATABASE_URL: process.env.DATABASE_URL ?? '',",
        "      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? '',",
        "      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? '',",
        '    };',
        '  }',
        '}',
      ]
    : [
        `async function resolveAuthEnv()${isTs ? ': Promise<AuthEnv>' : ''} {`,
        '  return {',
        ...d1Fallback,
        "    DATABASE_URL: process.env.DATABASE_URL ?? '',",
        "    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? '',",
        "    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? '',",
        '  };',
        '}',
      ];
  const authImport = isTs
    ? "import { createAuth, type AuthEnv } from '@/server/auth';"
    : "import { createAuth } from '../../../../server/auth.mjs';";
  return [
    authImport,
    '',
    "export const dynamic = 'force-dynamic';",
    '',
    ...cfBlock,
    '',
    `async function handler(req${isTs ? ': Request' : ''})${isTs ? ': Promise<Response>' : ''} {`,
    '  const env = await resolveAuthEnv();',
    '  return createAuth(env).handler(req);',
    '}',
    '',
    'export { handler as GET, handler as POST };',
    '',
  ].join('\n');
}

export function addFullstackApiStarterRoutes(files, config) {
  const d = config.dimensions || {};
  const isTs = d.language !== 'javascript';
  const ext = isTs ? 'ts' : 'js';
  const isOpenNext = d.deployment === 'opennext-cloudflare';
  const isD1 = d.databaseProvider === 'cloudflare-d1';
  files[`src/app/api/health/route.${ext}`] = [
    "export const dynamic = 'force-dynamic';",
    '',
    'export function GET() {',
    "  return Response.json({ status: 'ok' });",
    '}',
    '',
  ].join('\n');

  if (d.auth === 'better-auth') {
    files[`src/app/api/auth/[...all]/route.${ext}`] = buildAuthRouteFile(isOpenNext, isD1, isTs);
  }
  if (d.framework === 'nextjs-hono' || config.optionalModules?.honoAdapter) {
    files[`src/app/api/hono/[[...route]]/route.${ext}`] = buildHonoRouteFile(isOpenNext, isTs);
  }
}
