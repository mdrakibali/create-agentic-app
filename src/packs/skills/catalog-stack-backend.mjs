const WRITER_TOOLS = Object.freeze(['read', 'search', 'write', 'exec']);

const PROVIDER_NOTES = Object.freeze({
  neon: 'Neon HTTP driver lacks interactive transactions; use neon-serverless Pool when multi-step atomicity is required.',
  'cloudflare-d1': 'Cloudflare D1 lacks interactive rollback transactions; use db.batch() carefully and verify constraint atomicity.',
  supabase: 'Configure prepare: false with postgres.js when connecting through Supabase Supavisor transaction pooling.',
});

const AUTH_STEPS = Object.freeze({
  'better-auth':
    'Configure Better Auth server-side only with BETTER_AUTH_SECRET (length >= 32), BETTER_AUTH_URL, trustedOrigins, and secure cookies.',
  clerk:
    'Verify Clerk session/JWT verification server-side on every protected endpoint and keep CLERK_SECRET_KEY server-only.',
  'supabase-auth':
    'Verify Supabase user identity server-side (getUser()) and align API checks with PostgreSQL RLS policies.',
});

/**
 * Shared builder for stack-specific SkillDescriptor records.
 */
export function makeStackSkill(id, description, steps, verification) {
  return {
    id,
    name: id,
    description,
    category: 'stack',
    readOnlyHint: false,
    allowedToolsHint: WRITER_TOOLS,
    steps,
    verification: Array.isArray(verification) ? verification : [verification],
  };
}

/**
 * Selects backend API, ORM/database, and authentication security skills.
 */
export function buildBackendAndDataSkills(config, caps, gates) {
  const d = config?.dimensions || {};
  const list = [
    makeStackSkill(
      'backend-development',
      'Implement validated backend endpoints, service layers, authorization, and integration tests.',
      [
        'Confirm endpoint schemas in docs/api-contract.md and validate params, headers, query, and body with Zod at boundaries.',
        'Separate HTTP handlers, business services, and repositories; enforce resource/tenant authorization and consistent error envelopes.',
        'Bound pagination limits, timeouts, idempotency keys, and write integration tests covering success and denied paths.',
      ],
      `Execute ${gates?.scripts?.test || 'integration tests'} and ${gates?.scripts?.typecheck || 'typecheck'} with isolated test data.`,
    ),
  ];

  if (caps.orm !== 'none') {
    const isDrizzle = caps.orm === 'drizzle' || caps.orm === 'drizzle-rc';
    const genCmd = gates?.scripts?.dbGenerate || gates?.pm?.run?.('db:generate') || 'db:generate';
    const migCmd = gates?.scripts?.dbMigrate || gates?.pm?.run?.('db:migrate') || 'db:migrate';
    const providerNote = PROVIDER_NOTES[d.databaseProvider]
      || `Inspect ${d.databaseProvider && d.databaseProvider !== 'none' ? d.databaseProvider : 'database'} driver capabilities and pooling behavior.`;
    const ormStep = caps.orm === 'prisma'
      ? 'Keep prisma/schema.prisma synchronized, review migration SQL, and use a Driver Adapter when targeting Cloudflare Workers/Edge.'
      : `Inspect installed ${caps.orm} setup and verify parameterized queries and driver behavior.`;

    list.push(
      makeStackSkill(
        isDrizzle ? 'drizzle-database' : 'database-operations',
        isDrizzle
          ? 'Design Drizzle schemas, typed queries, indexes, and isolated SQL migrations.'
          : `Manage ${caps.orm} schemas, queries, driver adapters, and isolated migrations.`,
        isDrizzle
          ? [
              `Inspect existing schema and ${providerNote}`,
              `Define normalized tables, foreign keys, and indexes; generate SQL via ${genCmd} and inspect generated DDL carefully.`,
              `Apply ${migCmd} only against an authorized isolated dev/test database after explicit approval and verify rollback safety.`,
            ]
          : [ormStep, providerNote, 'Run migrations only against an isolated development/test database with explicit user approval.'],
        'Verify schema checks, migration SQL review, query tests, and rollback notes in docs/database.md.',
      ),
    );
  }

  if (caps.auth) {
    const authProvider = caps.authProvider || d.auth;
    const authStep = AUTH_STEPS[authProvider]
      || `Inspect ${authProvider} configuration, session validation, CSRF/CORS, and secret entropy against official docs.`;
    list.push(
      makeStackSkill(
        'auth-security',
        `Implement and audit ${authProvider} authentication, session handling, and access control.`,
        [
          authStep,
          'Enforce authentication and resource/tenant authorization on every protected route and server action.',
          'Test sign-up, sign-in, session refresh/revocation, denied access (401/403), and abuse/rate-limit paths against test DB.',
        ],
        'Confirm zero secrets in repo files and document auth verification results in docs/auth-setup.md.',
      ),
    );
  }

  return list;
}

/**
 * Selects Cloudflare Workers / OpenNext and Hono API skills when enabled.
 */
export function buildEdgeAndHonoSkills(config, caps, gates) {
  const list = [];
  if (caps.cloudflare === true) {
    list.push(
      makeStackSkill(
        'cloudflare-worker',
        caps.opennext
          ? 'Develop and preview Next.js apps on Cloudflare Workers via OpenNext.'
          : 'Develop and validate standalone Cloudflare Workers with wrangler bindings and runtime checks.',
        [
          caps.opennext
            ? 'OpenNext Next.js Worker: inspect open-next.config.ts, wrangler.jsonc (ASSETS binding, nodejs_compat), and read bindings via getCloudflareContext({ async: true }).'
            : 'Standalone Cloudflare Worker: inspect wrangler.jsonc bindings (c.env), compatibility_date/flags, and Worker CPU/memory limits.',
          `Validate locally using ${gates?.scripts?.build || 'wrangler dry-run / preview'} and verify .dev.vars.example stays free of real secrets.`,
          'Require explicit user approval before deploying to remote Cloudflare environments or mutating remote D1/KV/R2 bindings.',
        ],
        'Report Worker preview/build dry-run commands, binding checks, and any compatibility warnings.',
      ),
    );
  }

  if (caps.hono === true) {
    const isNextHono = config?.dimensions?.framework === 'nextjs-hono' || Boolean(config?.optionalModules?.honoAdapter);
    list.push(
      makeStackSkill(
        'hono-api',
        isNextHono
          ? 'Implement Hono API routes mounted inside Next.js App Router (/api/hono).'
          : 'Implement standalone Hono routes, middleware, and typed Worker bindings.',
        [
          isNextHono
            ? 'Next.js App Router mount: define Hono app with basePath("/api/hono") in src/app/api/hono/[[...route]]/route.ts via hono/vercel handle(app).'
            : 'Standalone Hono app: type Bindings/Variables on new Hono<{ Bindings: ... }>() and attach request validation/error middleware.',
          'Validate payloads with Zod, enforce route-level auth, and return consistent structured JSON errors.',
          'Write fast in-process integration tests using app.request() alongside deployed/preview runtime verification.',
        ],
        'Report app.request() test coverage and endpoint contract parity with docs/api-contract.md.',
      ),
    );
  }
  return list;
}
