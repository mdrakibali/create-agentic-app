import { CLIENT_META } from '../../catalog/clients.mjs';
import { PROJECT_TYPE_META } from '../../catalog/project-types.mjs';

const CLIENT_WORKFLOW_NOTES = Object.freeze({
  antigravity:
    'Google Antigravity: default coordinator agent; uses `AGENTS.md`, `.agents/rules/`, `.agents/skills/`, and `.agents/agents/`. Dispatch concurrent work with `invoke_subagent` when supported.',
  claude:
    'Claude Code: reads `CLAUDE.md` (importing `@AGENTS.md`), `.claude/rules/`, `.claude/skills/`, `.claude/agents/`, and `.claude/settings.json`. Use the native `Agent` tool for parallel tasks.',
  codex:
    'OpenAI Codex: reads `AGENTS.md`, shared `.agents/skills/`, `.codex/config.toml`, and `.codex/agents/*.toml`. Spawn independent TOML subagents for isolated slices.',
  cursor:
    'Cursor: reads `AGENTS.md`, `.cursor/rules/*.mdc`, `.cursor/agents/*.md`, and shared `.agents/skills/`. Prefer project `.cursor/agents` roles and separate worktrees for parallel edits.',
});

function buildDirectorySection(config, caps, detection) {
  if (caps.aiOnly) {
    const dirs = detection?.detectedDirectories ?? [];
    if (dirs.length > 0) {
      return dirs.map((d) => `- \`${d}\` (detected)`).join('\n');
    }
    return '- Inspect existing repository root and source folders directly (no directories auto-detected).';
  }
  const metaDirs = PROJECT_TYPE_META[config.projectType]?.architectureDirs ?? [];
  if (metaDirs.length === 0) {
    return '- Minimal custom layout; document chosen source directories before implementation.';
  }
  return metaDirs.map((d) => `- \`${d}\``).join('\n');
}

function buildPackTable(packRows) {
  if (!Array.isArray(packRows) || packRows.length === 0) {
    return '| Category | Option | Support Tier | Notes |\n|---|---|---|---|\n| baseline | neutral | verified | No opinionated stack packs selected |';
  }
  const header = '| Category | Option | Support Tier | Notes |\n|---|---|---|---|';
  const rows = packRows.map(
    (r) => `| ${r.category} | ${r.label} (\`${r.value}\`) | ${r.supportTier} | ${r.notes || r.origin || '-'} |`,
  );
  return [header, ...rows].join('\n');
}

function buildArchitectureDoc({ config, caps, compat, detection, packRows }) {
  const warnings = compat?.warnings ?? [];
  const warningSection = warnings.length > 0
    ? ['## Compatibility & Runtime Caveats', ...warnings.map((w) => `- ${w}`)].join('\n')
    : '## Compatibility & Runtime Caveats\n- No active stack compatibility caveats reported.';

  const monoNote = detection?.monorepo?.detected
    ? `\n- **Monorepo Markers:** ${detection.monorepo.markers.join(', ')}`
    : '';

  return `# Architecture

- **Project Type:** \`${config.projectType}\`
- **Generation Mode:** \`${config.generationMode}\`
- **Profile:** \`${config.profileName}\`${monoNote}

## Active Stack & Pack Table

${buildPackTable(packRows)}

## ${caps.aiOnly ? 'Detected Repository Directories' : 'Target Layer Directories'}

${buildDirectorySection(config, caps, detection)}

${warningSection}

## Decisions & Risks
- Record module boundaries, external dependencies, deployment targets, and architectural decisions before implementation.
`;
}

function buildAgenticWorkflowDoc({ config, caps, orchestrationSteps }) {
  const clientLines = (config.clients || []).map((clientId) => {
    const label = CLIENT_META[clientId]?.label || clientId;
    const note = CLIENT_WORKFLOW_NOTES[clientId] || `${label}: verify workspace config discovery.`;
    return `- **${label}:** ${note}`;
  });

  const hooksLine = caps.hooks
    ? 'Optional advisory hooks are enabled; keep all scripts and CI checks as the authoritative quality gate.'
    : 'Use repository scripts and CI as the authoritative quality enforcement layer; native client hooks are not auto-enabled.';

  return `# Agentic Workflow

## Execution Protocol
${orchestrationSteps.map((step, i) => `${i + 1}. ${step}`).join('\n')}

## Enabled AI Clients
${clientLines.join('\n')}
- The CLI generates configuration files only; verify client discovery and permissions locally.

## Quality Automation
- ${hooksLine}
`;
}

function buildHandoverDoc({ qualityGates }) {
  const cmds = Object.values(qualityGates?.scripts || {}).filter(Boolean);
  const cmdBlock = cmds.length > 0
    ? cmds.map((c) => `- \`${c}\``).join('\n')
    : '- Run repository lint, typecheck, test, and build scripts.';

  return `# Handover

## Completed Acceptance Criteria
- TODO: List completed acceptance criteria and changed file paths.

## Validation Commands & Results
${cmdBlock}
- Record exact commands executed, exit codes, pass/fail counts, and any environment-blocked checks.

## Staging, Migrations & Rollback
- Staging smoke checks: TODO
- Migration notes & rollback plan: TODO
- Known risks / follow-ups: TODO
`;
}

/**
 * Generates always-emitted core documentation files inside `ir.docs`.
 *
 * @param {object} ctx Shared IR document context.
 * @returns {Record<string, string>}
 */
export function buildCoreDocs(ctx) {
  const { config, caps, qualityGates } = ctx;
  const testScript = qualityGates?.scripts?.test || 'repository test suite';

  return {
    'docs/requirements.md': `# Requirements

- **Project:** ${config.projectName || 'Existing / Custom Workspace'} (\`${config.projectType}\`)
- **Business Goal:** TODO
- **Acceptance Criteria:** TODO
- **Authorized Test Environment:** TODO (isolated test database / staging URL; default test gate: \`${testScript}\`)
- **Non-Goals & Constraints:** TODO
`,
    'docs/implementation-plan.md': `# Implementation Plan

| Task | Dependency | Owner / Paths | Acceptance Criteria | Status | Evidence |
|---|---|---|---|---|---|
| Analyze requirements & contracts | None | Coordinator | Approved plan & contracts | Pending | |
`,
    'docs/architecture.md': buildArchitectureDoc(ctx),
    'docs/api-contract.md': `# API Contracts

Record verified endpoints, HTTP methods, paths, request/response/error schemas, authentication requirements, and staging base URL before starting parallel UI and backend work.

| Method | Path | Auth | Request Schema | Response / Error Schema | Status |
|---|---|---|---|---|---|
| GET | /health | Public | None | \`{ status: "ok" }\` | Pending |
`,
    'docs/handover.md': buildHandoverDoc(ctx),
    'docs/agentic-workflow.md': buildAgenticWorkflowDoc(ctx),
  };
}
