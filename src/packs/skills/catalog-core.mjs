function formatCommandHint(gates) {
  const cmds = [
    gates?.scripts?.lint,
    gates?.scripts?.typecheck,
    gates?.scripts?.test,
    gates?.scripts?.build,
    gates?.scripts?.testE2e,
  ].filter(Boolean);
  return cmds.length > 0
    ? cmds.join(', ')
    : 'the repository lint, typecheck, test, and build scripts';
}

function makeSkill({
  id,
  description,
  readOnlyHint = false,
  allowedToolsHint = ['read', 'search', 'write', 'exec'],
  steps,
  verification,
}) {
  return {
    id,
    name: id,
    description,
    category: 'core',
    readOnlyHint,
    allowedToolsHint,
    steps,
    verification,
  };
}

/**
 * Returns core workflow, review, audit, testing, and release skills adapted to qualityGates & conventions.
 *
 * @param {object} config Resolved v2 config.
 * @param {object} caps Derived capability flags.
 * @param {object} qualityGates Resolved package manager & script commands.
 * @returns {object[]}
 */
export function buildCoreSkills(config, caps, qualityGates) {
  const maxLines = config?.conventions?.maxFileLines;
  const lineCheck = Number.isInteger(maxLines) && maxLines > 0
    ? `Verify handwritten source files stay within the ${maxLines}-line ceiling and split oversized files by responsibility.`
    : 'Review module size, cohesion, and single responsibility without imposing unconfigured arbitrary line-count rules.';

  const strictCheck = caps?.language === 'typescript'
    ? 'Verify strict TypeScript types, absence of unsafe casts, and explicit boundary validation.'
    : 'Verify explicit module/boundary contracts and runtime input validation.';

  const checkSummary = formatCommandHint(qualityGates);
  const checkCmd = qualityGates?.scripts?.check || checkSummary;
  const testCmd = qualityGates?.scripts?.test || 'the repository test suite';

  return [
    makeSkill({
      id: 'project-planning',
      description: 'Plan a new feature or project, establish dependencies, contracts, and acceptance criteria.',
      allowedToolsHint: ['read', 'search', 'write'],
      steps: [
        'Inspect repository directories, actual scripts, and docs/requirements.md before proposing file changes.',
        'Collect confirmed requirements and authorized design/API sources; record assumptions and open questions.',
        'Document module boundaries, API/DB contracts, task dependency graph, file ownership, and acceptance tests in docs/implementation-plan.md.',
      ],
      verification: [
        'Confirm plan separates verified facts from assumptions and assigns exclusive owners for parallel tasks.',
      ],
    }),
    makeSkill({
      id: 'parallel-development',
      description: 'Coordinate multi-slice tasks using genuine concurrent subagents and exclusive ownership.',
      allowedToolsHint: ['read', 'search', 'task', 'message'],
      steps: [
        'Read docs/agentic-workflow.md and docs/implementation-plan.md; build a dependency DAG before spawning workers.',
        'Lock shared contracts (docs/api-contract.md, shared types, migration owner) and assign disjoint file paths or isolated worktrees.',
        'Launch ready independent slices concurrently via native client delegation; use explicit sequential fallback if unavailable (never fake parallelism).',
        'Collect diffs, integrate cleanly, and trigger independent read-only review, security audit, and QA passes.',
      ],
      verification: [
        'Report actual launched worker sessions, integrated paths, and any delegation limitations or blockers.',
      ],
    }),
    makeSkill({
      id: 'code-review',
      description: 'Independently audit code diffs for correctness, modularity, types, and architecture compliance.',
      readOnlyHint: true,
      allowedToolsHint: ['read', 'search'],
      steps: [
        'Read acceptance criteria, target rules, and changed files without editing repository code.',
        lineCheck,
        strictCheck,
        'Check for duplicated logic, unhandled error paths, missing boundary checks, and unintended cross-layer coupling.',
      ],
      verification: [
        'Return severity-ordered findings with exact file:line evidence, rationale, and concrete remediation steps.',
      ],
    }),
    makeSkill({
      id: 'security-audit',
      description: 'Read-only audit of authentication, authorization, input validation, secrets, and dependencies.',
      readOnlyHint: true,
      allowedToolsHint: ['read', 'search'],
      steps: [
        'Review trust boundaries, schema validation, authentication checks, and resource/tenant-level authorization.',
        'Inspect error responses, logs, and config files for secret leakage, injection vectors, CSRF/CORS flaws, and unsafe symlinks/paths.',
        'Verify webhook signatures, replay/idempotency protections, and dependency/runtime security flags without destructive actions.',
      ],
      verification: [
        'Report concrete threat, affected file:line, reproduction risk, and safe remediation without modifying files.',
      ],
    }),
    makeSkill({
      id: 'performance-audit',
      description: 'Investigate measured rendering, network, bundle, or database query bottlenecks.',
      readOnlyHint: true,
      allowedToolsHint: ['read', 'search'],
      steps: [
        'Establish baseline metrics or inspect real query/render/network paths before proposing optimizations.',
        'Identify N+1 queries, missing indexes, oversized client bundles, waterfall fetches, and avoidable re-renders.',
        'Propose targeted optimizations backed by measurable evidence; avoid speculative memoization or fabricated benchmarks.',
      ],
      verification: [
        'Report observed bottleneck evidence, exact file:line locations, and expected measurable impact.',
      ],
    }),
    makeSkill({
      id: 'testing',
      description: 'Author and execute unit, contract, integration, and E2E tests against acceptance criteria.',
      allowedToolsHint: ['read', 'search', 'write', 'exec'],
      steps: [
        'Derive test cases from acceptance criteria, covering happy paths, boundary validation failures, and permission denials.',
        'Use isolated test data and mocks only for external dependencies; never claim mock passes prove live integration.',
        `Execute project test and check scripts (${testCmd}; full gate: ${checkSummary}) without skipping or weakening assertions.`,
      ],
      verification: [
        'Report exact executed commands, exit codes, pass/fail counts, and any skipped or environment-blocked checks.',
      ],
    }),
    makeSkill({
      id: 'release',
      description: 'Prepare verified handover, environment checks, and approval-gated deployment readiness.',
      allowedToolsHint: ['read', 'search', 'exec'],
      steps: [
        `Run full local validation (${checkCmd}) on the integrated workspace and confirm zero unapproved diff residue.`,
        'Verify .env.example / runtime bindings, migration order, staging smoke test status, observability, and rollback steps in docs/handover.md.',
        'Pause and obtain explicit user approval before running git commit, git push, package publish, production migrations, or remote deploy.',
      ],
      verification: [
        'Deliver complete handover checklist with exact command results, open risks, and rollback instructions.',
      ],
    }),
  ];
}
