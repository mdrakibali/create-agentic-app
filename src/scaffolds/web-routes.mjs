/**
 * Fullstack Next.js API route generators (/api/health, /api/auth, /api/hono).
 * @module scaffolds/web-routes
 */

function buildHonoRouteFile(isOpenNext) {
  const cfResolver = isOpenNext
    ? [
        'async function resolveBindings(): Promise<WorkerBindings> {',
        '  try {',
        "    const { getCloudflareContext } = await import('@opennextjs/cloudflare');",
        '    const ctx = await getCloudflareContext({ async: true });',
        '    return (ctx?.env ?? {}) as WorkerBindings;',
        '  } catch {',
        '    return {};',
        '  }',
        '}',
        '',
        'async function handler(req: Request): Promise<Response> {',
        '  const bindings = await resolveBindings();',
        '  return app.fetch(req, bindings);',
        '}',
      ]
    : [
        'function handler(req: Request): Response | Promise<Response> {',
        '  return app.fetch(req);',
        '}',
      ];
  return [
    "import { Hono } from 'hono';",
    '',
    "export const dynamic = 'force-dynamic';",
    '',
    'type WorkerBindings = Record<string, unknown>;',
    '',
    "const app = new Hono<{ Bindings: WorkerBindings }>().basePath('/api/hono');",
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

function buildAuthRouteFile(isOpenNext) {
  const cfBlock = isOpenNext
    ? [
        'async function resolveAuthEnv(): Promise<AuthEnv> {',
        '  try {',
        "    const { getCloudflareContext } = await import('@opennextjs/cloudflare');",
        '    const ctx = await getCloudflareContext({ async: true });',
        '    const bindings = (ctx?.env ?? {}) as Partial<AuthEnv>;',
        '    return {',
        "      DATABASE_URL: bindings.DATABASE_URL ?? process.env.DATABASE_URL ?? '',",
        "      BETTER_AUTH_SECRET: bindings.BETTER_AUTH_SECRET ?? process.env.BETTER_AUTH_SECRET ?? '',",
        "      BETTER_AUTH_URL: bindings.BETTER_AUTH_URL ?? process.env.BETTER_AUTH_URL ?? '',",
        '    };',
        '  } catch {',
        '    return {',
        "      DATABASE_URL: process.env.DATABASE_URL ?? '',",
        "      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? '',",
        "      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? '',",
        '    };',
        '  }',
        '}',
      ]
    : [
        'async function resolveAuthEnv(): Promise<AuthEnv> {',
        '  return {',
        "    DATABASE_URL: process.env.DATABASE_URL ?? '',",
        "    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? '',",
        "    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? '',",
        '  };',
        '}',
      ];
  return [
    "import { createAuth, type AuthEnv } from '@/server/auth';",
    '',
    "export const dynamic = 'force-dynamic';",
    '',
    ...cfBlock,
    '',
    'async function handler(req: Request): Promise<Response> {',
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
  const isOpenNext = d.deployment === 'opennext-cloudflare';
  files['src/app/api/health/route.ts'] = [
    "export const dynamic = 'force-dynamic';",
    '',
    'export function GET() {',
    "  return Response.json({ status: 'ok' });",
    '}',
    '',
  ].join('\n');

  if (d.auth === 'better-auth') {
    files['src/app/api/auth/[...all]/route.ts'] = buildAuthRouteFile(isOpenNext);
  }
  if (d.framework === 'nextjs-hono' || config.optionalModules?.honoAdapter) {
    files['src/app/api/hono/[[...route]]/route.ts'] = buildHonoRouteFile(isOpenNext);
  }
}
