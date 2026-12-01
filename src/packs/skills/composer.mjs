import { buildCoreSkills } from './catalog-core.mjs';
import { buildStackSkills } from './catalog-stack.mjs';

const AI_ONLY_INSPECTION_STEP =
  'Existing repository mode (ai-only): inspect actual package.json scripts, folder structure, and established conventions before applying template assumptions.';

function renderSkillBody(skill, steps) {
  const lines = [
    `# ${skill.id}`,
    '',
    'Read `AGENTS.md` and applicable project rules first.',
    '',
    '## Steps',
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    '',
    '## Verification & Reporting',
    ...skill.verification.map((item) => `- ${item}`),
    '- Return concrete evidence, changed paths, executed commands/exit codes, and unresolved blockers. Never invent successful results.',
  ];
  return `${lines.join('\n')}\n`;
}

/**
 * Selects, deduplicates, and renders core + capability-gated stack skills.
 *
 * @param {object} config Resolved v2 config.
 * @param {object} caps Derived capability flags.
 * @param {object} qualityGates Resolved package manager & script commands.
 * @returns {object[]} Frozen SkillDescriptor list.
 */
export function selectSkills(config, caps, qualityGates) {
  const rawSkills = [
    ...buildCoreSkills(config, caps, qualityGates),
    ...buildStackSkills(config, caps, qualityGates),
  ];

  const byId = new Map();
  for (const skill of rawSkills) {
    if (byId.has(skill.id)) {
      continue;
    }
    const steps = caps?.aiOnly
      ? [AI_ONLY_INSPECTION_STEP, ...skill.steps]
      : [...skill.steps];
    const content = renderSkillBody(skill, steps);

    byId.set(
      skill.id,
      Object.freeze({
        ...skill,
        allowedToolsHint: Object.freeze([...skill.allowedToolsHint]),
        steps: Object.freeze(steps),
        verification: Object.freeze([...skill.verification]),
        content,
      }),
    );
  }

  return Object.freeze([...byId.values()]);
}
