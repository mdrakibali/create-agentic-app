function makeStackSkill({ id, description, steps, verification }) {
  return {
    id,
    name: id,
    description,
    category: 'stack',
    readOnlyHint: false,
    allowedToolsHint: ['read', 'search', 'write', 'exec'],
    steps,
    verification,
  };
}

function buildWebSkills(config, caps, gates) {
  const skills = [];
  const fw = config?.dimensions?.framework;
  const styleLabel = caps.tailwind
    ? 'Tailwind CSS v4 semantic @theme tokens in src/app/globals.css'
    : config?.dimensions?.styling || 'configured styles';

  skills.push(
    makeStackSkill({
      id: 'react-development',
      description: caps.nextjs
        ? 'Build Next.js App Router components with clean server/client boundaries and accessible UI.'
        : 'Build React frontend components with clean state, accessibility, and rendering boundaries.',
      steps: [
        caps.nextjs
          ? "Inspect existing routes and components; keep Server Components by default and add 'use client' only at interactive leaves."
          : 'Inspect existing routes and components; keep data fetching and presentation components cleanly separated.',
        `Reuse shared components and ${styleLabel}; extract child components cleanly instead of crowding single files.`,
        'Handle loading, empty, error, and success states with keyboard/focus accessibility and verified state ownership.',
      ],
      verification: [
        `Run ${gates?.scripts?.typecheck || 'typecheck'} and ${gates?.scripts?.test || 'tests'}; verify responsive and accessible rendering.`,
      ],
    }),
  );

  if (caps.ui && caps.web) {
    skills.push(
      makeStackSkill({
        id: 'figma-to-web',
        description: 'Translate Figma frames or design exports into accessible, token-aligned web UI.',
        steps: [
          caps.figma
            ? 'Retrieve authorized frame metadata and screenshots via Figma MCP (or supplied exports if MCP is unavailable).'
            : 'Inspect supplied design exports, screenshots, and docs/design-map.md before implementing layout.',
          `Map typography, spacing, colors, and radii to ${styleLabel} and existing UI primitives.`,
          'Verify responsive breakpoints, interactive states, keyboard navigation, and compare rendered UI against design.',
        ],
        verification: [
          'Update docs/design-map.md with implemented route, component paths, and visual/accessibility check notes.',
        ],
      }),
    );
  }
  return skills;
}

function buildMobileSkills(config, caps, gates) {
  const skills = [];
  const expoCheck = gates?.scripts?.expoCheck || gates?.pm?.dlx?.('expo', 'install --check') || 'npx expo install --check';
  const styleStep = caps.nativewind
    ? 'Map tokens to [experimental] NativeWind v5 (src/styles/global.css, pinned lightningcss@1.30.1); never apply v4 Babel plugins.'
    : caps.unistyles
      ? 'Map design tokens to [experimental] Unistyles v3 themes and StyleSheet breakpoints cleanly.'
      : 'Apply repository mobile styling conventions consistently across iOS and Android.';

  skills.push(
    makeStackSkill({
      id: 'expo-development',
      description: 'Build Expo SDK 57 screens, typed navigation, and native storage features safely.',
      steps: [
        `Verify native package compatibility with ${expoCheck} before adding or upgrading Expo modules.`,
        'Use Expo Router typed navigation, safe areas, keyboard avoidance, list virtualization, and accessibility roles.',
        styleStep,
        'Use MMKV v4 via createMMKV() strictly for non-sensitive data and expo-secure-store for sensitive tokens; rebuild dev clients after native changes.',
      ],
      verification: [
        'Test on iOS/Android dev builds or report missing device/simulator evidence; never claim native validation from web export alone.',
      ],
    }),
  );

  if (caps.ui && caps.mobile) {
    skills.push(
      makeStackSkill({
        id: 'figma-to-mobile',
        description: 'Implement mobile screens from Figma frames or design exports with native ergonomics.',
        steps: [
          caps.figma
            ? 'Inspect authorized Figma frames via Figma MCP (or supplied assets) and map screen specs in docs/design-map.md.'
            : 'Inspect supplied design specs and docs/design-map.md for screen states, spacing, and typography.',
          styleStep,
          'Account for safe areas, notch/home-indicator insets, keyboard behavior, touch target sizing, and OS platform conventions.',
        ],
        verification: [
          'Record screen status in docs/design-map.md and note verified vs pending iOS/Android device validation.',
        ],
      }),
    );
  }
  return skills;
}

function buildBackendAndDataSkills(config, caps, gates) {
  const skills = [];
  const d = config?.dimensions || {};

  skills.push(
    makeStackSkill({
      id: 'backend-development',
      description: 'Implement validated backend endpoints, service layers, authorization, and integration tests.',
      steps: [
        'Confirm endpoint schemas in docs/api-contract.md and validate params, headers, query, and body with Zod at boundaries.',
        'Separate HTTP handlers, business services, and repositories; enforce resource/tenant authorization and consistent error envelopes.',
        'Bound pagination limits, timeouts, idempotency keys, and write integration tests covering success and denied paths.',
      ],
      verification: [
        `Execute ${gates?.scripts?.test || 'integration tests'} and ${gates?.scripts?.typecheck || 'typecheck'} with isolated test data.`,
      ],
    }),
  );

  if (caps.orm !== 'none') {
    const isDrizzle = caps.orm === 'drizzle' || caps.orm === 'drizzle-rc';
    const genCmd = gates?.scripts?.dbGenerate || gates?.pm?.run?.('db:generate') || 'db:generate';
    const migCmd = gates?.scripts?.dbMigrate || gates?.pm?.run?.('db:migrate') || 'db:migrate';
    const providerNote = d.databaseProvider === 'neon'
      ? 'Neon HTTP driver lacks interactive transactions; use neon-serverless Pool when multi-step atomicity is required.'
      : d.databaseProvider === 'cloudflare-d1'
        ? 'Cloudflare D1 lacks interactive rollback transactions; use db.batch() carefully and verify constraint atomicity.'
        : d.databaseProvider === 'supabase'
          ? 'Configure prepare: false with postgres.js when connecting through Supabase Supavisor transaction pooling.'
          : `Inspect ${d.databaseProvider !== 'none' ? d.databaseProvider : 'database'} driver capabilities and pooling behavior.`;

    skills.push(
      isDrizzle
        ? makeStackSkill({
            id: 'drizzle-database',
            description: 'Design Drizzle schemas, typed queries, indexes, and isolated SQL migrations.',
            steps: [
              `Inspect existing schema and ${providerNote}`,
              `Define normalized tables, foreign keys, and indexes; generate SQL via ${genCmd} and inspect generated DDL carefully.`,
              `Apply ${migCmd} only against an authorized isolated dev/test database after explicit approval and verify rollback safety.`,
            ],
            verification: [
              'Report migration SQL files reviewed, database test results, and rollback strategy.',
            ],
          })
        : makeStackSkill({
            id: 'database-operations',
            description: `Manage ${caps.orm} schemas, queries, driver adapters, and isolated migrations.`,
            steps: [
              caps.orm === 'prisma'
                ? 'Keep prisma/schema.prisma synchronized, review migration SQL, and use a Driver Adapter when targeting Cloudflare Workers/Edge.'
                : `Inspect installed ${caps.orm} setup and verify parameterized queries and driver behavior.`,
              providerNote,
              'Run migrations only against an isolated development/test database with explicit user approval.',
            ],
            verification: [
              'Verify schema checks, query tests, and rollback notes in docs/database.md.',
            ],
          }),
    );
  }

  if (caps.auth !== 'none') {
    const authStep = caps.auth === 'better-auth'
      ? 'Configure Better Auth server-side only with BETTER_AUTH_SECRET (length >= 32), BETTER_AUTH_URL, trustedOrigins, and secure cookies.'
      : caps.auth === 'clerk'
        ? 'Verify Clerk session/JWT verification server-side on every protected endpoint and keep CLERK_SECRET_KEY server-only.'
        : caps.auth === 'supabase-auth'
          ? 'Verify Supabase user identity server-side (getUser()) and align API checks with PostgreSQL RLS policies.'
          : `Inspect ${caps.auth} configuration, session validation, CSRF/CORS, and secret entropy against official docs.`;

    skills.push(
      makeStackSkill({
        id: 'auth-security',
        description: `Implement and audit ${caps.auth} authentication, session handling, and access control.`,
        steps: [
          authStep,
          'Enforce authentication and resource/tenant authorization on every protected route and server action.',
          'Test sign-up, sign-in, session refresh/revocation, denied access (401/403), and abuse/rate-limit paths against test DB.',
        ],
        verification: [
          'Confirm zero secrets in repo files and document auth verification results in docs/auth-setup.md.',
        ],
      }),
    );
  }

  return skills;
}

/**
 * Selects strictly capability-gated stack skills (zero cross-stack bleed).
 */
export function buildStackSkills(config, caps, qualityGates) {
  const skills = [];

  if (caps?.web) {
    skills.push(...buildWebSkills(config, caps, qualityGates));
  }
  if (caps?.mobile) {
    skills.push(...buildMobileSkills(config, caps, qualityGates));
  }
  if (caps?.web || caps?.mobile) {
    skills.push(
      makeStackSkill({
        id: 'api-integration',
        description: 'Connect HTTP APIs to frontend/mobile UI with Zod contracts and explicit state handling.',
        steps: [
          'Read docs/api-contract.md for exact routes, auth headers, and error schemas before wiring UI.',
          'Build a typed API client with boundary schema validation, loading/empty/error/retry states, and safe cancellation.',
          'Test against an authorized local/staging API and inspect network payloads; never report mock responses as real API verification.',
        ],
        verification: [
          'Record verified endpoint integrations, contract mismatches, and remaining mock-only boundaries.',
        ],
      }),
    );
  }
  if (caps?.backend || caps?.database || caps?.auth) {
    skills.push(...buildBackendAndDataSkills(config, caps, qualityGates));
  }
  if (caps?.cloudflare === true) {
    skills.push(
      makeStackSkill({
        id: 'cloudflare-worker',
        description: caps.opennext
          ? 'Develop and preview Next.js apps on Cloudflare Workers via OpenNext.'
          : 'Develop and validate standalone Cloudflare Workers with wrangler bindings and runtime checks.',
        steps: [
          caps.opennext
            ? 'OpenNext Next.js Worker: inspect open-next.config.ts, wrangler.jsonc (ASSETS binding, nodejs_compat), and read bindings via getCloudflareContext({ async: true }).'
            : 'Standalone Cloudflare Worker: inspect wrangler.jsonc bindings (c.env), compatibility_date/flags, and Worker CPU/memory limits.',
          `Validate locally using ${qualityGates?.scripts?.build || 'wrangler dry-run / preview'} and verify .dev.vars.example stays free of real secrets.`,
          'Require explicit user approval before deploying to remote Cloudflare environments or mutating remote D1/KV/R2 bindings.',
        ],
        verification: [
          'Report Worker preview/build dry-run commands, binding checks, and any compatibility warnings.',
        ],
      }),
    );
  }
  if (caps?.hono === true) {
    const isNextHono = config?.dimensions?.framework === 'nextjs-hono' || Boolean(config?.optionalModules?.honoAdapter);
    skills.push(
      makeStackSkill({
        id: 'hono-api',
        description: isNextHono
          ? 'Implement Hono API routes mounted inside Next.js App Router (/api/hono).'
          : 'Implement standalone Hono routes, middleware, and typed Worker bindings.',
        steps: [
          isNextHono
            ? 'Next.js App Router mount: define Hono app with basePath("/api/hono") in src/app/api/hono/[[...route]]/route.ts via hono/vercel handle(app).'
            : 'Standalone Hono app: type Bindings/Variables on new Hono<{ Bindings: ... }>() and attach request validation/error middleware.',
          'Validate payloads with Zod, enforce route-level auth, and return consistent structured JSON errors.',
          'Write fast in-process integration tests using app.request() alongside deployed/preview runtime verification.',
        ],
        verification: [
          'Report app.request() test coverage and endpoint contract parity with docs/api-contract.md.',
        ],
      }),
    );
  }

  return skills;
}
