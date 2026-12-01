function buildSteps(caps) {
  const modeHint = caps?.aiOnly
    ? 'Inspect existing repository directories, package scripts, and git status before applying template conventions.'
    : 'Read AGENTS.md, requirements, relevant rules, and actual project scripts.';

  return [
    `${modeHint} Record assumptions, acceptance criteria, dependencies, and open questions in docs/implementation-plan.md.`,
    'For large tasks with 2+ independent slices, dispatch genuine concurrent subagent sessions via the client-native delegation tool (never simulate or claim parallelism unless real sessions ran). Fall back safely to sequential execution when unavailable.',
    'Agree shared API contracts, types, design tokens, and database migration ownership before dependent parallel work. Assign exclusive file ownership (or isolated Git worktrees for parallel writers) with one owner for shared files/lockfiles.',
    'Implement vertical slices or parallel UI/backend work against agreed contracts. Write focused tests early; mock data is valid only for development/tests, never as evidence of live API success.',
    'Integrate worker outputs, resolve conflicts, and launch independent read-only code review, security audit, and QA validation passes (max 3 automated fix/recheck rounds before reporting blockers).',
    'Deliver a verified handover in docs/handover.md with changed paths, exact validation commands/exit codes, staging/migration notes, and rollback steps. Request explicit approval before commit, push, deploy, or production migrations.',
  ];
}

/**
 * Builds the model-decision orchestration rule and compact AGENTS.md execution steps.
 *
 * @param {object} _config Resolved v2 config.
 * @param {object} caps Derived capability flags.
 * @returns {{ rule: object, orchestrationSteps: string[] }}
 */
export function buildOrchestrationRule(_config, caps) {
  const orchestrationSteps = buildSteps(caps);
  const bullets = [
    'Use genuine native parallel subagents when 2+ independent workstreams exist; fall back explicitly to sequential execution if delegation is unavailable.',
    'Lock shared contracts (docs/api-contract.md, shared types, schema/migration owner) before parallel implementation.',
    'Enforce exclusive file ownership per worker (and isolated worktrees for parallel feature writers); never let multiple workers mutate the same DB, port, or lockfile concurrently.',
    'Run independent read-only review, security audit, and QA validation gates after integration; cap automated fix loops at 3 rounds.',
    'Require explicit user approval before dependency installation, git push, package publish, production migrations, or deployment.',
  ];

  return {
    orchestrationSteps,
    rule: {
      id: 'parallel-orchestration',
      title: 'Multi-Agent Parallel Orchestration',
      kind: 'model_decision',
      description:
        'Apply when planning multi-file changes, dispatching concurrent subagents, coordinating contracts, or running review/security/QA gates.',
      bullets,
      content: bullets.map((b) => `- ${b}`).join('\n'),
    },
  };
}
