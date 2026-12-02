/**
 * Framework-specific backend layer generators (Hono, Express, and neutral Node HTTP).
 * @module scaffolds/backend-layers
 */

function corsOriginHelper(isTs) {
  const param = isTs ? '(rawOrigin: string | undefined, allowListRaw: string | undefined, path: string)' : '(rawOrigin, allowListRaw, path)';
  const ret = isTs ? ': string | null' : '';
  return [
    `function resolveAllowedOrigin${param}${ret} {`,
    "  const list = (allowListRaw ?? '').split(',').map((s) => s.trim()).filter(Boolean);",
    '  if (list.length > 0) {',
    "    if (rawOrigin && list.includes(rawOrigin)) return rawOrigin;",
    '    return null;',
    '  }',
    "  return path.startsWith('/api/auth') ? null : '*';",
    '}',
  ];
}

function buildHonoCors(isTs) {
  const modSuffix = isTs ? '' : '.mjs';
  return [
    ...(isTs ? ["import type { MiddlewareHandler } from 'hono';"] : []),
    `import { getEnv } from '../config/env${modSuffix}';`,
    '',
    ...corsOriginHelper(isTs),
    '',
    `export const corsMiddleware${isTs ? ': MiddlewareHandler' : ''} = async (c, next) => {`,
    '  const origin = resolveAllowedOrigin(c.req.header(\'Origin\'), getEnv(c.env).CORS_ORIGIN, c.req.path);',
    "  c.header('Vary', 'Origin');",
    "  if (origin) c.header('Access-Control-Allow-Origin', origin);",
    "  c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');",
    "  c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');",
    "  if (c.req.method === 'OPTIONS') {",
    '    return c.body(null, 204);',
    '  }',
    '  await next();',
    '};',
    '',
  ].join('\n');
}

function buildHonoNodeIndex(isTs) {
  const modSuffix = isTs ? '' : '.mjs';
  const bufAnnot = isTs ? ': Promise<Buffer | undefined>' : '';
  const errAnnot = isTs ? ': unknown' : '';
  return [
    "import { createServer } from 'node:http';",
    `import app from './app${modSuffix}';`,
    `import { getEnv } from './config/env${modSuffix}';`,
    '',
    'const MAX_BODY_BYTES = 1024 * 1024;',
    'const env = getEnv();',
    'const port = Number(env.PORT ?? 3000);',
    '',
    `function readBody(req${isTs ? ': import(\'node:http\').IncomingMessage' : ''})${bufAnnot} {`,
    "  if (req.method === 'GET' || req.method === 'HEAD') return Promise.resolve(undefined);",
    '  return new Promise((resolve, reject) => {',
    `    const chunks${isTs ? ': Buffer[]' : ''} = [];`,
    '    let size = 0;',
    `    req.on('data', (chunk${isTs ? ': Buffer' : ''}) => {`,
    '      size += chunk.length;',
    "      if (size > MAX_BODY_BYTES) { req.destroy(); reject(new Error('PAYLOAD_TOO_LARGE')); return; }",
    '      chunks.push(chunk);',
    '    });',
    "    req.on('end', () => resolve(Buffer.concat(chunks)));",
    "    req.on('error', reject);",
    '  });',
    '}',
    '',
    'createServer(async (req, res) => {',
    '  let url;',
    '  try {',
    "    url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);",
    '  } catch {',
    "    res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { code: 'BAD_REQUEST', message: 'Invalid URL or Host header' } }));",
    '    return;',
    '  }',
    '  try {',
    '    const headers = new Headers();',
    '    for (const [k, v] of Object.entries(req.headers)) {',
    "      if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);",
    '    }',
    '    const body = await readBody(req);',
    '    const response = await app.fetch(new Request(url, { method: req.method, headers, body }), env);',
    '    res.statusCode = response.status;',
    '    response.headers.forEach((value, key) => res.appendHeader(key, value));',
    '    res.end(Buffer.from(await response.arrayBuffer()));',
    `  } catch (err${errAnnot}) {`,
    "    if (!res.headersSent) {",
    "      const tooLarge = err instanceof Error && err.message === 'PAYLOAD_TOO_LARGE';",
    '      res.writeHead(tooLarge ? 413 : 500, { \'Content-Type\': \'application/json\' });',
    '      res.end(JSON.stringify({ error: { code: tooLarge ? \'PAYLOAD_TOO_LARGE\' : \'INTERNAL_ERROR\', message: tooLarge ? \'Request body exceeds limit\' : \'Unexpected server error\' } }));',
    '    } else { res.destroy(); }',
    '  }',
    '}).listen(port);',
    '',
  ].join('\n');
}

export function addHonoLayers(files, config, isCf, isStarter) {
  const name = config.projectName || 'agentic-app';
  const d = config.dimensions || {};
  const isTs = d.language !== 'javascript';
  const ext = isTs ? 'ts' : 'mjs';
  const modSuffix = isTs ? '' : '.mjs';
  const hasBetterAuth = d.auth === 'better-auth';
  const isD1 = d.databaseProvider === 'cloudflare-d1';

  files[`src/middleware/cors.${ext}`] = buildHonoCors(isTs);
  files[`src/middleware/error-handler.${ext}`] = [
    ...(isTs ? ["import type { ErrorHandler } from 'hono';"] : []),
    `import { AppError } from '../errors/app-error${modSuffix}';`,
    '',
    `export const errorHandler${isTs ? ': ErrorHandler' : ''} = (err, c) => {`,
    '  const status = err instanceof AppError ? err.statusCode : 500;',
    "  const code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';",
    "  const message = err instanceof AppError ? err.message : 'Unexpected server error';",
    `  return c.json({ error: { code, message } }, status${isTs ? ' as 500' : ''});`,
    '};',
    '',
  ].join('\n');

  const routes = isStarter
    ? [
        `app.get('/health', (c) => c.json({ status: 'ok', service: '${name}' }));`,
        ...(hasBetterAuth
          ? [
              "app.on(['GET', 'POST'], '/api/auth/*', (c) => {",
              '  const env = getEnv(c.env);',
              '  return createAuth({',
              ...(isD1 ? ['    DB: env.DB,'] : []),
              "    DATABASE_URL: env.DATABASE_URL ?? '',",
              "    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET ?? '',",
              "    BETTER_AUTH_URL: env.BETTER_AUTH_URL ?? '',",
              '  }).handler(c.req.raw);',
              '});',
            ]
          : []),
      ]
    : [`app.get('/', (c) => c.json({ service: '${name}' }));`];

  files[`src/app.${ext}`] = [
    "import { Hono } from 'hono';",
    `import { getEnv${isTs ? ', type AppEnv' : ''} } from './config/env${modSuffix}';`,
    `import { corsMiddleware } from './middleware/cors${modSuffix}';`,
    `import { errorHandler } from './middleware/error-handler${modSuffix}';`,
    ...(isStarter && hasBetterAuth ? [`import { createAuth } from './auth${modSuffix}';`] : []),
    '',
    `const app = new Hono${isTs ? '<{ Bindings: AppEnv }>' : ''}();`,
    "app.use('*', corsMiddleware);",
    'app.onError(errorHandler);',
    ...routes,
    '',
    'export default app;',
    '',
  ].join('\n');

  files[`src/index.${ext}`] = isCf
    ? `export { default } from './app${modSuffix}';\n`
    : buildHonoNodeIndex(isTs);
}

export function addExpressOrNeutralLayers(files, config, isExpress, isStarter) {
  const name = config.projectName || 'agentic-app';
  const isTs = config.dimensions?.language !== 'javascript';
  const ext = isTs ? 'ts' : 'mjs';
  const modSuffix = isTs ? '' : '.mjs';

  if (isExpress) {
    files[`src/middleware/cors.${ext}`] = [
      ...(isTs ? ["import type { RequestHandler } from 'express';"] : []),
      `import { getEnv } from '../config/env${modSuffix}';`,
      '',
      ...corsOriginHelper(isTs),
      '',
      `export const corsMiddleware${isTs ? ': RequestHandler' : ''} = (req, res, next) => {`,
      '  const origin = resolveAllowedOrigin(req.headers.origin, getEnv().CORS_ORIGIN, req.path);',
      "  res.setHeader('Vary', 'Origin');",
      "  if (origin) res.setHeader('Access-Control-Allow-Origin', origin);",
      "  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');",
      "  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');",
      "  if (req.method === 'OPTIONS') { res.sendStatus(204); return; }",
      '  next();',
      '};',
      '',
    ].join('\n');
    files[`src/middleware/error-handler.${ext}`] = [
      ...(isTs ? ["import type { ErrorRequestHandler } from 'express';"] : []),
      `import { AppError } from '../errors/app-error${modSuffix}';`,
      '',
      `export const errorHandler${isTs ? ': ErrorRequestHandler' : ''} = (err, _req, res, _next) => {`,
      '  const status = err instanceof AppError ? err.statusCode : 500;',
      "  const code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';",
      "  const message = err instanceof AppError ? err.message : 'Unexpected server error';",
      '  res.status(status).json({ error: { code, message } });',
      '};',
      '',
    ].join('\n');
    files[`src/app.${ext}`] = [
      "import express from 'express';",
      `import { corsMiddleware } from './middleware/cors${modSuffix}';`,
      `import { errorHandler } from './middleware/error-handler${modSuffix}';`,
      '',
      'const app = express();',
      'app.use(express.json());',
      'app.use(corsMiddleware);',
      ...(isStarter ? [`app.get('/health', (_req, res) => res.json({ status: 'ok', service: '${name}' }));`] : []),
      'app.use(errorHandler);',
      '',
      'export default app;',
      '',
    ].join('\n');
    files[`src/index.${ext}`] = `import app from './app${modSuffix}';\nimport { getEnv } from './config/env${modSuffix}';\n\nconst port = Number(getEnv().PORT ?? 3000);\napp.listen(port);\n`;
    return;
  }

  files[`src/middleware/cors.${ext}`] = [
    ...(isTs ? ["import type { IncomingMessage, ServerResponse } from 'node:http';"] : []),
    `import { getEnv } from '../config/env${modSuffix}';`,
    '',
    ...corsOriginHelper(isTs),
    '',
    `export function handleCors(req${isTs ? ': IncomingMessage' : ''}, res${isTs ? ': ServerResponse' : ''})${isTs ? ': boolean' : ''} {`,
    "  const origin = resolveAllowedOrigin(req.headers.origin, getEnv().CORS_ORIGIN, req.url ?? '/');",
    "  res.setHeader('Vary', 'Origin');",
    "  if (origin) res.setHeader('Access-Control-Allow-Origin', origin);",
    "  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');",
    "  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');",
    "  if (req.method === 'OPTIONS') { res.writeHead(204).end(); return true; }",
    '  return false;',
    '}',
    '',
  ].join('\n');
  files[`src/app.${ext}`] = `import ${isTs ? "type { IncomingMessage, ServerResponse } from 'node:http';\nimport " : ''}{ handleCors } from './middleware/cors${modSuffix}';\n\nexport function handleRequest(req${isTs ? ': IncomingMessage' : ''}, res${isTs ? ': ServerResponse' : ''})${isTs ? ': void' : ''} {\n  if (handleCors(req, res)) return;\n  res.writeHead(200, { 'Content-Type': 'application/json' });\n  res.end(JSON.stringify({ status: 'ok', service: '${name}' }));\n}\n`;
  files[`src/index.${ext}`] = `import { createServer } from 'node:http';\nimport { handleRequest } from './app${modSuffix}';\nimport { getEnv } from './config/env${modSuffix}';\n\ncreateServer(handleRequest).listen(Number(getEnv().PORT ?? 3000));\n`;
}
