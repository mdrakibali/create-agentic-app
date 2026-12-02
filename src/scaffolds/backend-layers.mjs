/**
 * Framework-specific backend layer generators (Hono, Express, and neutral Node HTTP).
 * @module scaffolds/backend-layers
 */

export function addHonoLayers(files, config, isCf, isStarter) {
  const name = config.projectName || 'agentic-app';
  const hasBetterAuth = config.dimensions?.auth === 'better-auth';
  files['src/middleware/cors.ts'] = [
    "import type { MiddlewareHandler } from 'hono';",
    '',
    'export const corsMiddleware: MiddlewareHandler = async (c, next) => {',
    "  c.header('Access-Control-Allow-Origin', '*');",
    "  c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');",
    "  c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');",
    "  if (c.req.method === 'OPTIONS') {",
    '    return c.body(null, 204);',
    '  }',
    '  await next();',
    '};',
    '',
  ].join('\n');

  files['src/middleware/error-handler.ts'] = [
    "import type { ErrorHandler } from 'hono';",
    "import { AppError } from '../errors/app-error';",
    '',
    'export const errorHandler: ErrorHandler = (err, c) => {',
    '  const status = err instanceof AppError ? err.statusCode : 500;',
    "  const code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';",
    "  const message = err instanceof AppError ? err.message : 'Unexpected server error';",
    '  return c.json({ error: { code, message } }, status as 500);',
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
              "    DATABASE_URL: env.DATABASE_URL ?? '',",
              "    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET ?? '',",
              "    BETTER_AUTH_URL: env.BETTER_AUTH_URL ?? '',",
              '  }).handler(c.req.raw);',
              '});',
            ]
          : []),
      ]
    : [`app.get('/', (c) => c.json({ service: '${name}' }));`];

  files['src/app.ts'] = [
    "import { Hono } from 'hono';",
    "import { getEnv, type AppEnv } from './config/env';",
    "import { corsMiddleware } from './middleware/cors';",
    "import { errorHandler } from './middleware/error-handler';",
    ...(isStarter && hasBetterAuth ? ["import { createAuth } from './auth';"] : []),
    '',
    'const app = new Hono<{ Bindings: AppEnv }>();',
    "app.use('*', corsMiddleware);",
    'app.onError(errorHandler);',
    ...routes,
    '',
    'export default app;',
    '',
  ].join('\n');

  files['src/index.ts'] = isCf
    ? "export { default } from './app';\n"
    : [
        "import { createServer } from 'node:http';",
        "import app from './app';",
        "import { getEnv } from './config/env';",
        '',
        'const env = getEnv();',
        'const port = Number(env.PORT ?? 3000);',
        '',
        'createServer(async (req, res) => {',
        "  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);",
        '  const headers = new Headers();',
        '  for (const [k, v] of Object.entries(req.headers)) {',
        "    if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);",
        '  }',
        "  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';",
        '  const body = hasBody ? await new Promise<Buffer>((resolve) => {',
        '    const chunks: Buffer[] = [];',
        "    req.on('data', (chunk: Buffer) => chunks.push(chunk));",
        "    req.on('end', () => resolve(Buffer.concat(chunks)));",
        '  }) : undefined;',
        '  const response = await app.fetch(new Request(url, { method: req.method, headers, body }), env);',
        '  res.statusCode = response.status;',
        '  response.headers.forEach((value, key) => res.setHeader(key, value));',
        '  res.end(Buffer.from(await response.arrayBuffer()));',
        '}).listen(port);',
        '',
      ].join('\n');
}

export function addExpressOrNeutralLayers(files, config, isExpress, isStarter) {
  const name = config.projectName || 'agentic-app';
  const isTs = config.dimensions?.language === 'typescript';
  const ext = isTs ? 'ts' : 'mjs';

  if (isExpress) {
    files['src/middleware/cors.ts'] =
      "import type { RequestHandler } from 'express';\n\nexport const corsMiddleware: RequestHandler = (req, res, next) => {\n  res.setHeader('Access-Control-Allow-Origin', '*');\n  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');\n  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');\n  if (req.method === 'OPTIONS') {\n    res.sendStatus(204);\n    return;\n  }\n  next();\n};\n";
    files['src/middleware/error-handler.ts'] =
      "import type { ErrorRequestHandler } from 'express';\nimport { AppError } from '../errors/app-error';\n\nexport const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {\n  const status = err instanceof AppError ? err.statusCode : 500;\n  const code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';\n  const message = err instanceof AppError ? err.message : 'Unexpected server error';\n  res.status(status).json({ error: { code, message } });\n};\n";
    files['src/app.ts'] = [
      "import express from 'express';",
      "import { corsMiddleware } from './middleware/cors';",
      "import { errorHandler } from './middleware/error-handler';",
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
    files['src/index.ts'] =
      "import app from './app';\nimport { getEnv } from './config/env';\n\nconst port = Number(getEnv().PORT ?? 3000);\napp.listen(port);\n";
    return;
  }

  files[`src/middleware/cors.${ext}`] = isTs
    ? "import type { IncomingMessage, ServerResponse } from 'node:http';\n\nexport function handleCors(req: IncomingMessage, res: ServerResponse): boolean {\n  res.setHeader('Access-Control-Allow-Origin', '*');\n  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');\n  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');\n  if (req.method === 'OPTIONS') {\n    res.writeHead(204).end();\n    return true;\n  }\n  return false;\n}\n"
    : "export function handleCors(req, res) {\n  res.setHeader('Access-Control-Allow-Origin', '*');\n  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');\n  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');\n  if (req.method === 'OPTIONS') {\n    res.writeHead(204).end();\n    return true;\n  }\n  return false;\n}\n";
  files[`src/app.${ext}`] = isTs
    ? `import type { IncomingMessage, ServerResponse } from 'node:http';\nimport { handleCors } from './middleware/cors';\n\nexport function handleRequest(req: IncomingMessage, res: ServerResponse): void {\n  if (handleCors(req, res)) return;\n  res.writeHead(200, { 'Content-Type': 'application/json' });\n  res.end(JSON.stringify({ status: 'ok', service: '${name}' }));\n}\n`
    : `import { handleCors } from './middleware/cors.mjs';\n\nexport function handleRequest(req, res) {\n  if (handleCors(req, res)) return;\n  res.writeHead(200, { 'Content-Type': 'application/json' });\n  res.end(JSON.stringify({ status: 'ok', service: '${name}' }));\n}\n`;
  files[`src/index.${ext}`] = isTs
    ? "import { createServer } from 'node:http';\nimport { handleRequest } from './app';\nimport { getEnv } from './config/env';\n\ncreateServer(handleRequest).listen(Number(getEnv().PORT ?? 3000));\n"
    : "import { createServer } from 'node:http';\nimport { handleRequest } from './app.mjs';\nimport { getEnv } from './config/env.mjs';\n\ncreateServer(handleRequest).listen(Number(getEnv().PORT ?? 3000));\n";
}
