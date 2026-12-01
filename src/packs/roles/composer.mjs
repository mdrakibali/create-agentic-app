import { ROLE_DEFINITIONS } from './definitions.mjs';

/**
 * Selects capability-gated subagent role descriptors and binds active skills & context.
 *
 * @param {object} config Resolved v2 config.
 * @param {object} caps Derived capability flags.
 * @param {object} qualityGates Resolved package manager & script commands.
 * @param {object[]} skills Selected SkillDescriptor list.
 * @returns {object[]} Frozen RoleDescriptor list.
 */
export function selectRoles(config, caps, qualityGates, skills = []) {
  const activeSkillIds = new Set(skills.map((s) => s.id));
  const ctx = {
    projectType: config?.projectType,
    generationMode: config?.generationMode,
    dimensions: config?.dimensions || {},
    conventions: config?.conventions || {},
    caps,
    qualityGates,
  };

  const roles = [];
  for (const def of ROLE_DEFINITIONS) {
    if (!def.when(caps)) {
      continue;
    }
    const ownedPaths = Object.freeze(def.ownedPaths(caps));
    const recommendedSkills = Object.freeze(
      def.recommendedSkills.filter((skillId) => activeSkillIds.has(skillId)),
    );
    const body = def.body(ctx, {
      ownedPaths,
      skills: recommendedSkills,
      readOnly: def.readOnly,
    });

    roles.push(
      Object.freeze({
        id: def.id,
        description: def.description,
        readOnly: def.readOnly,
        capabilities: def.capabilities,
        ownedPaths,
        recommendedSkills,
        isolationHint: def.isolationHint,
        reasoningEffort: def.reasoningEffort,
        body,
      }),
    );
  }

  return Object.freeze(roles);
}
