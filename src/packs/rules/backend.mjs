const BACKEND_GLOBS = Object.freeze([
  'src/server/**/*',
  'src/modules/**/*',
  'src/app/api/**/*',
]);

const DATABASE_GLOBS = Object.freeze([
  '**/database/**/*',
  'drizzle.config.*',
  'prisma/schema.prisma',
]);

const RUNTIME_GUIDANCE = Object.freeze({
  'cloudflare-workers':
    'Cloudflare Workers: read bindings from Worker env (or getCloudflareContext({ async: true }) in OpenNext); do not rely on long-lived Node memory or local filesystem writes.',
  node:
    'Node.js server: manage graceful shutdown, connection pools, request timeouts, and environment validation explicitly at startup.',
  bun:
    '[experimental] Bun runtime: verify package/adapter compatibility with Bun APIs and avoid unverified Node native addon assumptions.',
  deno:
    '[experimental] Deno runtime: verify npm:/node: compatibility permissions and edge/server import maps explicitly.',
});

const FRAMEWORK_GUIDANCE = Object.freeze({
  hono:
    'Hono API: keep typed Bindings/Variables, validate inputs with Zod, and verify handlers with app.request() integration tests.',
  'nextjs-hono':
    'Next.js + Hono: mount API routes cleanly under src/app/api/hono/[[...route]]/route.ts, validate inputs with Zod, and test via app.request() and Next route checks.',
  express:
    'Express API: validate inputs at route boundaries with Zod, centralize async error middleware, and configure nodejs_compat if targeting Workers.',
  fastify:
    '[generic] Fastify API: inspect installed Fastify plugins/schemas and verify lifecycle hooks and serialization schemas against official docs.',
});

const AUTH_GUIDANCE = Object.freeze({
  'better-auth':
    'Better Auth (server-side only): enforce BETTER_AUTH_SECRET.length >= 32, validate BETTER_AUTH_URL and trustedOrigins, configure secure cookies/CORS/rate limits, and note stateless mode when database is none.',
  clerk:
    'Clerk Auth: verify sessions/tokens server-side on every protected handler, enforce resource/tenant ownership, and keep CLERK_SECRET_KEY server-only.',
  'supabase-auth':
    'Supabase Auth: authenticate requests server-side via verified user lookup (never trust raw unverified claims) and align server checks with database RLS.',
  authjs:
    '[experimental] Auth.js (maintenance mode): verify adapter/version compatibility, CSRF protection, secret entropy, and session callbacks carefully.',
  'jwt-custom':
    '[generic] Custom JWT auth: inspect verified signing algorithm, key rotation, token expiry, revocation, and secret handling; never use alg=none.',
});

const PROVIDER_GUIDANCE = Object.freeze({
  neon:
    'Neon PostgreSQL: @neondatabase/serverless neon() HTTP driver does NOT support interactive transactions; use neon-serverless Pool/WebSocket when interactive transactions are required.',
  'cloudflare-d1':
    'Cloudflare D1: interactive multi-statement SQL rollback transactions are not supported; use db.batch() and verify constraint atomicity explicitly.',
  supabase:
    'Supabase PostgreSQL: Supavisor transaction pooler requires prepare: false when using postgres.js.',
  turso:
    'Turso (libSQL): validate embedded/remote replica consistency and test migrations against an isolated libSQL instance.',
  'local-postgres':
    'Local PostgreSQL: verify connection pooling limits, SSL settings, and isolated test databases.',
  'local-sqlite':
    'Local SQLite: configure WAL/busy timeouts appropriately and keep test DB files out of git commits.',
});

const ORM_GUIDANCE = Object.freeze({
  drizzle:
    'Drizzle ORM: parameterize all queries, define explicit indexes/foreign keys, review generated SQL migrations before apply, and test against isolated DBs.',
  'drizzle-rc':
    '[experimental] Drizzle ORM RC: check breaking schema/query/kit differences against installed RC version before generating migrations.',
  prisma:
    'Prisma ORM: run prisma generate cleanly, review migrations, and configure a runtime-compatible Driver Adapter when deploying to Cloudflare Workers/Edge.',
  kysely:
    'Kysely: enforce typed Database interfaces, parameterized queries, and runtime-compatible dialects (Driver Adapter on Workers).',
  'raw-sql':
    'Raw SQL: use strictly parameterized queries ($1 / ?), never string-interpolate user input, and version schema migrations explicitly.',
});

/**
 * Builds glob-scoped backend API and database/ORM rules when backend, database, or auth capabilities are active.
 *
 * @param {object} config Resolved v2 config.
 * @param {object} caps Derived capability flags.
 * @returns {object[]}
 */
export function buildBackendRules(config, caps) {
  if (!caps?.backend && !caps?.database && !caps?.auth) {
    return [];
  }

  const d = config?.dimensions || {};
  const rules = [];

  if (caps.backend || caps.auth) {
    const authProvider = caps.authProvider || d.auth;
    const apiBullets = [
      'Validate all request params, query, headers, and bodies at boundaries (Zod); authenticate and authorize every resource and tenant with consistent error envelopes (no stack traces or secrets).',
      'Separate routes/handlers, business services, and data repositories; bound pagination limits and external request timeouts.',
      RUNTIME_GUIDANCE[d.runtime],
      FRAMEWORK_GUIDANCE[d.framework],
      AUTH_GUIDANCE[authProvider],
      'Webhooks, queues, and caching: verify cryptographic signatures, enforce idempotency and replay protection, and document cache TTL/invalidation/tenant scope.',
    ].filter(Boolean);

    rules.push({
      id: 'backend-api',
      title: 'Backend API, Runtime & Auth Security',
      kind: 'glob',
      description:
        'Backend route validation, layered services, runtime constraints, and server-side authentication hardening.',
      globs: [...BACKEND_GLOBS],
      bullets: apiBullets,
      content: apiBullets.map((b) => `- ${b}`).join('\n'),
    });
  }

  if (caps.database) {
    const dbBullets = [
      ORM_GUIDANCE[caps.orm] || 'Keep database schema, migrations, and query boundaries strictly typed and parameterized.',
      PROVIDER_GUIDANCE[d.databaseProvider],
      'Review indexes, N+1 query patterns, and transaction atomicity; never run automatic production schema migrations.',
    ].filter(Boolean);

    rules.push({
      id: 'database-orm',
      title: 'Database, ORM & Migration Safety',
      kind: 'glob',
      description:
        'Schema design, driver transaction limits (Neon HTTP / D1 batch / Supabase pooler), and isolated migration checks.',
      globs: [...DATABASE_GLOBS],
      bullets: dbBullets,
      content: dbBullets.map((b) => `- ${b}`).join('\n'),
    });
  }

  return rules;
}
