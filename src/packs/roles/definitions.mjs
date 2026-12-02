const READ_ONLY_CAPS = Object.freeze(['read', 'search', 'message']);
const WRITER_CAPS = Object.freeze(['read', 'search', 'write', 'exec', 'message']);

function formatRoleBody({ roleSummary, focusLines, ownedPaths, skills, readOnly }) {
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

function defineRole(spec) {
  const readOnly = Boolean(spec.readOnly);
  const ownedFn = typeof spec.ownedPaths === 'function' ? spec.ownedPaths : () => spec.ownedPaths || [];
  return {
    id: spec.id,
    description: spec.description,
    readOnly,
    capabilities: readOnly ? READ_ONLY_CAPS : WRITER_CAPS,
    isolationHint: spec.isolationHint || (readOnly ? 'inherit' : 'worktree'),
    reasoningEffort: spec.reasoningEffort || 'medium',
    recommendedSkills: spec.recommendedSkills || [],
    when: spec.when || (() => true),
    ownedPaths: ownedFn,
    body: (ctx, meta) =>
      formatRoleBody({
        ...meta,
        roleSummary: typeof spec.summary === 'function' ? spec.summary(ctx) : spec.summary,
        focusLines: typeof spec.focus === 'function' ? spec.focus(ctx) : spec.focus,
      }),
  };
}

/**
 * Structured client-agnostic subagent role definitions with capability & isolation metadata.
 */
export const ROLE_DEFINITIONS = Object.freeze([
  defineRole({
    id: 'code-reviewer',
    description:
      'Read-only independent code reviewer: audits correctness, architecture boundaries, duplication, and maintainability.',
    readOnly: true,
    reasoningEffort: 'high',
    recommendedSkills: ['code-review'],
    summary: 'Perform an independent, read-only review against project requirements, rules, and architecture boundaries.',
    focus: (ctx) => [
      Number.isInteger(ctx.conventions?.maxFileLines)
        ? `Enforce the ${ctx.conventions.maxFileLines}-line handwritten source file limit and clean modular splitting.`
        : 'Audit module cohesion, duplication, and single responsibility without inventing arbitrary line limits.',
      'Report severity-ranked findings with exact file:line citations and concrete fixes.',
    ],
  }),
  defineRole({
    id: 'security-auditor',
    description:
      'Read-only security reviewer: audits auth, authorization, boundary validation, secrets, and runtime safety.',
    readOnly: true,
    reasoningEffort: 'high',
    recommendedSkills: ['security-audit', 'auth-security'],
    summary:
      'Perform a read-only security audit of authentication, authorization, input schemas, secrets hygiene, and deployment config.',
    focus: [
      'Check resource/tenant ownership, CSRF/CORS, error leakage, secret handling, and webhook/replay protections.',
      'Never execute live exploits or destructive commands against external environments.',
    ],
  }),
  defineRole({
    id: 'performance-auditor',
    description:
      'Read-only performance analyst: identifies measurable rendering, bundle, network, and database bottlenecks.',
    readOnly: true,
    reasoningEffort: 'high',
    recommendedSkills: ['performance-audit'],
    summary:
      'Conduct read-only analysis of measured rendering, network waterfall, bundle size, and database query bottlenecks.',
    focus: ['Ground every recommendation in observed code paths or measurements; never invent benchmarks.'],
  }),
  defineRole({
    id: 'web-engineer',
    description: 'Implements assigned web frontend routes, components, styling tokens, state, and focused UI tests.',
    recommendedSkills: ['react-development', 'figma-to-web', 'testing'],
    when: (caps) => Boolean(caps?.web),
    ownedPaths: ['src/app/**/*', 'src/components/**/*', 'src/features/**/*', 'src/stores/**/*', 'src/hooks/**/*'],
    summary: (ctx) =>
      `Implement assigned ${ctx.dimensions?.framework || 'web'} UI slices with accessible components and verified state handling.`,
    focus: ['Reuse shared design tokens and UI primitives; keep server-only secrets out of client bundles.'],
  }),
  defineRole({
    id: 'mobile-engineer',
    description: 'Implements assigned Expo mobile screens, navigation, native storage, accessibility, and tests.',
    recommendedSkills: ['expo-development', 'figma-to-mobile', 'testing'],
    when: (caps) => Boolean(caps?.mobile),
    ownedPaths: ['src/app/**/*', 'src/components/**/*', 'src/storage/**/*', 'src/styles/**/*', 'src/stores/**/*'],
    summary: 'Implement assigned Expo SDK 57 screens, typed navigation, and safe local/secure storage.',
    focus: ['Verify safe areas, keyboard handling, accessibility, and report actual device/dev-build vs web-export coverage.'],
  }),
  defineRole({
    id: 'integration-engineer',
    description: 'Integrates web/mobile UI clients with verified backend API contracts, error handling, and staging checks.',
    recommendedSkills: ['api-integration', 'testing'],
    when: (caps) => Boolean(caps?.web || caps?.mobile),
    ownedPaths: ['src/services/**/*', 'src/schemas/**/*', 'src/hooks/**/*'],
    summary: 'Wire UI modules to API contracts defined in docs/api-contract.md with strict loading/empty/error handling.',
    focus: ['Validate payloads at client boundaries; never present mocked API responses as live endpoint verification.'],
  }),
  defineRole({
    id: 'backend-engineer',
    description: 'Implements validated backend modules, auth enforcement, services, repositories, and integration tests.',
    reasoningEffort: 'high',
    recommendedSkills: ['backend-development', 'hono-api', 'auth-security', 'cloudflare-worker', 'testing'],
    when: (caps) => Boolean(caps?.backend),
    ownedPaths: (caps) =>
      caps.web
        ? ['src/server/**/*', 'src/app/api/**/*', 'tests/**/*']
        : ['src/modules/**/*', 'src/services/**/*', 'src/repositories/**/*', 'src/middleware/**/*', 'tests/**/*'],
    summary: (ctx) =>
      `Implement assigned ${ctx.dimensions?.framework || 'backend'} endpoints, Zod validators, services, and auth checks.`,
    focus: ['Enforce resource/tenant authorization, bounded pagination, and runtime-safe error envelopes.'],
  }),
  defineRole({
    id: 'database-engineer',
    description: 'Owns database schemas, indexes, ORM adapters, and isolated migration validation with rollback plans.',
    isolationHint: 'inherit',
    reasoningEffort: 'high',
    recommendedSkills: ['drizzle-database', 'database-operations'],
    when: (caps) => Boolean(caps?.database),
    ownedPaths: (caps) =>
      caps.web
        ? ['src/server/database/**/*', 'drizzle/**/*', 'drizzle.config.*', 'prisma/**/*']
        : ['src/database/**/*', 'drizzle/**/*', 'drizzle.config.*', 'prisma/**/*'],
    summary: (ctx) =>
      `Own ${ctx.dimensions?.orm || 'database'} schema changes, indexes, driver transaction limits, and migration review.`,
    focus: ['Run migrations only against authorized isolated DBs with explicit approval; document rollback in docs/database.md.'],
  }),
  defineRole({
    id: 'qa-engineer',
    description: 'Authors unit/integration/E2E tests and runs verification scripts, reporting exact exit codes and gaps.',
    recommendedSkills: ['testing'],
    ownedPaths: ['tests/**/*', 'e2e/**/*'],
    summary: 'Author and execute automated tests derived from acceptance criteria without weakening assertions.',
    focus: (ctx) => {
      const checkCmd = ctx.qualityGates?.scripts?.check || ctx.qualityGates?.scripts?.test || 'configured test suite';
      return [`Primary local verification target: ${checkCmd}. Report exact commands, exit codes, and untested gaps.`];
    },
  }),
  defineRole({
    id: 'devops-engineer',
    description: 'Prepares CI workflows, runtime environment templates, staging checks, and rollback runbooks safely.',
    recommendedSkills: ['cloudflare-worker', 'release'],
    ownedPaths: ['.github/workflows/**/*', 'wrangler.*', 'open-next.config.*', 'eas.json', '.env.example'],
    summary: (ctx) =>
      `Prepare CI, ${ctx.dimensions?.deployment || 'deployment'} configuration, env templates, and rollback instructions.`,
    focus: ['Keep secrets out of configs and workflows; never run remote deployments or git push without explicit approval.'],
  }),
]);
