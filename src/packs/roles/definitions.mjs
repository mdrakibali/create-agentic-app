const READ_ONLY_CAPS = Object.freeze(['read', 'search', 'message']);
const WRITER_CAPS = Object.freeze(['read', 'search', 'write', 'exec', 'message']);

function formatRoleBody(ctx, { roleSummary, focusLines, ownedPaths, skills, readOnly }) {
  const pathText = ownedPaths.length > 0 ? ownedPaths.join(', ') : 'Assigned scope only';
  const skillText = skills.length > 0 ? skills.join(', ') : 'AGENTS.md standards';
  const constraint = readOnly
    ? 'Strictly read-only: do NOT edit, create, or delete files, or run mutating commands.'
    : 'Stay strictly within your assigned file ownership. Never install dependencies, commit, run git push, run npm publish, or deploy without explicit approval.';

  const lines = [
    roleSummary,
    '',
    'Read `AGENTS.md` and applicable project rules before starting.',
    `- **Owned Paths:** ${pathText}`,
    `- **Recommended Skills:** ${skillText}`,
    ...focusLines.map((line) => `- ${line}`),
    `- **Safety Constraint:** ${constraint}`,
    '- **Reporting:** Return concrete evidence, exact file:line references or changed paths, executed commands/exit codes, and unresolved blockers.',
  ];
  return `${lines.join('\n')}\n`;
}

function backendBasePaths(caps) {
  return caps.web
    ? ['src/server/**/*', 'src/app/api/**/*', 'tests/**/*']
    : ['src/modules/**/*', 'src/services/**/*', 'src/repositories/**/*', 'src/middleware/**/*', 'tests/**/*'];
}

function databasePaths(caps) {
  return caps.web
    ? ['src/server/database/**/*', 'drizzle/**/*', 'drizzle.config.*', 'prisma/**/*']
    : ['src/database/**/*', 'drizzle/**/*', 'drizzle.config.*', 'prisma/**/*'];
}

/**
 * Structured client-agnostic subagent role definitions with capability & isolation metadata.
 */
export const ROLE_DEFINITIONS = Object.freeze([
  {
    id: 'code-reviewer',
    description:
      'Read-only independent code reviewer: audits correctness, architecture boundaries, duplication, and maintainability.',
    readOnly: true,
    capabilities: READ_ONLY_CAPS,
    isolationHint: 'inherit',
    reasoningEffort: 'high',
    recommendedSkills: ['code-review'],
    when: () => true,
    ownedPaths: () => [],
    body: (ctx, meta) => {
      const lineRule = Number.isInteger(ctx.conventions?.maxFileLines)
        ? `Enforce the ${ctx.conventions.maxFileLines}-line handwritten source file limit and clean modular splitting.`
        : 'Audit module cohesion, duplication, and single responsibility without inventing arbitrary line limits.';
      return formatRoleBody(ctx, {
        ...meta,
        roleSummary:
          'Perform an independent, read-only review against project requirements, rules, and architecture boundaries.',
        focusLines: [lineRule, 'Report severity-ranked findings with exact file:line citations and concrete fixes.'],
      });
    },
  },
  {
    id: 'security-auditor',
    description:
      'Read-only security reviewer: audits auth, authorization, boundary validation, secrets, and runtime safety.',
    readOnly: true,
    capabilities: READ_ONLY_CAPS,
    isolationHint: 'inherit',
    reasoningEffort: 'high',
    recommendedSkills: ['security-audit', 'auth-security'],
    when: () => true,
    ownedPaths: () => [],
    body: (ctx, meta) =>
      formatRoleBody(ctx, {
        ...meta,
        roleSummary:
          'Perform a read-only security audit of authentication, authorization, input schemas, secrets hygiene, and deployment config.',
        focusLines: [
          'Check resource/tenant ownership, CSRF/CORS, error leakage, secret handling, and webhook/replay protections.',
          'Never execute live exploits or destructive commands against external environments.',
        ],
      }),
  },
  {
    id: 'performance-auditor',
    description:
      'Read-only performance analyst: identifies measurable rendering, bundle, network, and database bottlenecks.',
    readOnly: true,
    capabilities: READ_ONLY_CAPS,
    isolationHint: 'inherit',
    reasoningEffort: 'high',
    recommendedSkills: ['performance-audit'],
    when: () => true,
    ownedPaths: () => [],
    body: (ctx, meta) =>
      formatRoleBody(ctx, {
        ...meta,
        roleSummary:
          'Conduct read-only analysis of measured rendering, network waterfall, bundle size, and database query bottlenecks.',
        focusLines: ['Ground every recommendation in observed code paths or measurements; never invent benchmarks.'],
      }),
  },
  {
    id: 'web-engineer',
    description:
      'Implements assigned web frontend routes, components, styling tokens, state, and focused UI tests.',
    readOnly: false,
    capabilities: WRITER_CAPS,
    isolationHint: 'worktree',
    reasoningEffort: 'medium',
    recommendedSkills: ['react-development', 'figma-to-web', 'testing'],
    when: (caps) => Boolean(caps?.web),
    ownedPaths: () => ['src/app/**/*', 'src/components/**/*', 'src/features/**/*', 'src/stores/**/*', 'src/hooks/**/*'],
    body: (ctx, meta) =>
      formatRoleBody(ctx, {
        ...meta,
        roleSummary: `Implement assigned ${ctx.dimensions?.framework || 'web'} UI slices with accessible components and verified state handling.`,
        focusLines: ['Reuse shared design tokens and UI primitives; keep server-only secrets out of client bundles.'],
      }),
  },
  {
    id: 'mobile-engineer',
    description:
      'Implements assigned Expo mobile screens, navigation, native storage, accessibility, and tests.',
    readOnly: false,
    capabilities: WRITER_CAPS,
    isolationHint: 'worktree',
    reasoningEffort: 'medium',
    recommendedSkills: ['expo-development', 'figma-to-mobile', 'testing'],
    when: (caps) => Boolean(caps?.mobile),
    ownedPaths: () => ['src/app/**/*', 'src/components/**/*', 'src/storage/**/*', 'src/styles/**/*', 'src/stores/**/*'],
    body: (ctx, meta) =>
      formatRoleBody(ctx, {
        ...meta,
        roleSummary: 'Implement assigned Expo SDK 57 screens, typed navigation, and safe local/secure storage.',
        focusLines: ['Verify safe areas, keyboard handling, accessibility, and report actual device/dev-build vs web-export coverage.'],
      }),
  },
  {
    id: 'integration-engineer',
    description:
      'Integrates web/mobile UI clients with verified backend API contracts, error handling, and staging checks.',
    readOnly: false,
    capabilities: WRITER_CAPS,
    isolationHint: 'worktree',
    reasoningEffort: 'medium',
    recommendedSkills: ['api-integration', 'testing'],
    when: (caps) => Boolean(caps?.web || caps?.mobile),
    ownedPaths: () => ['src/services/**/*', 'src/schemas/**/*', 'src/hooks/**/*'],
    body: (ctx, meta) =>
      formatRoleBody(ctx, {
        ...meta,
        roleSummary: 'Wire UI modules to API contracts defined in docs/api-contract.md with strict loading/empty/error handling.',
        focusLines: ['Validate payloads at client boundaries; never present mocked API responses as live endpoint verification.'],
      }),
  },
  {
    id: 'backend-engineer',
    description:
      'Implements validated backend modules, auth enforcement, services, repositories, and integration tests.',
    readOnly: false,
    capabilities: WRITER_CAPS,
    isolationHint: 'worktree',
    reasoningEffort: 'high',
    recommendedSkills: ['backend-development', 'hono-api', 'auth-security', 'cloudflare-worker', 'testing'],
    when: (caps) => Boolean(caps?.backend),
    ownedPaths: (caps) => backendBasePaths(caps),
    body: (ctx, meta) =>
      formatRoleBody(ctx, {
        ...meta,
        roleSummary: `Implement assigned ${ctx.dimensions?.framework || 'backend'} endpoints, Zod validators, services, and auth checks.`,
        focusLines: ['Enforce resource/tenant authorization, bounded pagination, and runtime-safe error envelopes.'],
      }),
  },
  {
    id: 'database-engineer',
    description:
      'Owns database schemas, indexes, ORM adapters, and isolated migration validation with rollback plans.',
    readOnly: false,
    capabilities: WRITER_CAPS,
    isolationHint: 'inherit',
    reasoningEffort: 'high',
    recommendedSkills: ['drizzle-database', 'database-operations'],
    when: (caps) => Boolean(caps?.database),
    ownedPaths: (caps) => databasePaths(caps),
    body: (ctx, meta) =>
      formatRoleBody(ctx, {
        ...meta,
        roleSummary: `Own ${ctx.dimensions?.orm || 'database'} schema changes, indexes, driver transaction limits, and migration review.`,
        focusLines: ['Run migrations only against authorized isolated DBs with explicit approval; document rollback in docs/database.md.'],
      }),
  },
  {
    id: 'qa-engineer',
    description:
      'Authors unit/integration/E2E tests and runs verification scripts, reporting exact exit codes and gaps.',
    readOnly: false,
    capabilities: WRITER_CAPS,
    isolationHint: 'worktree',
    reasoningEffort: 'medium',
    recommendedSkills: ['testing'],
    when: () => true,
    ownedPaths: () => ['tests/**/*', 'e2e/**/*'],
    body: (ctx, meta) => {
      const checkCmd = ctx.qualityGates?.scripts?.check || ctx.qualityGates?.scripts?.test || 'configured test suite';
      return formatRoleBody(ctx, {
        ...meta,
        roleSummary: 'Author and execute automated tests derived from acceptance criteria without weakening assertions.',
        focusLines: [`Primary local verification target: ${checkCmd}. Report exact commands, exit codes, and untested gaps.`],
      });
    },
  },
  {
    id: 'devops-engineer',
    description:
      'Prepares CI workflows, runtime environment templates, staging checks, and rollback runbooks safely.',
    readOnly: false,
    capabilities: WRITER_CAPS,
    isolationHint: 'worktree',
    reasoningEffort: 'medium',
    recommendedSkills: ['cloudflare-worker', 'release'],
    when: () => true,
    ownedPaths: () => ['.github/workflows/**/*', 'wrangler.*', 'open-next.config.*', 'eas.json', '.env.example'],
    body: (ctx, meta) =>
      formatRoleBody(ctx, {
        ...meta,
        roleSummary: `Prepare CI, ${ctx.dimensions?.deployment || 'deployment'} configuration, env templates, and rollback instructions.`,
        focusLines: ['Keep secrets out of configs and workflows; never run remote deployments or git push without explicit approval.'],
      }),
  },
]);
