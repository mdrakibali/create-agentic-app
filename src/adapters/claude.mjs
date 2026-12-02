import { CLIENT_META } from '../catalog/clients.mjs';
import { formatJson, formatYamlFrontmatter } from '../utils/json.mjs';
import {
  cleanLine,
  getCommandSafetyRule,
  isFigmaMcpActive,
  isHooksOptIn,
  normalizeList,
  renderRoleBody,
  renderRuleBody,
  renderSkillBody,
  toStringArray,
} from './shared.mjs';

const META = CLIENT_META.claude;
const READ_ONLY_AUDIT_SKILLS = new Set([
  'code-review',
  'security-audit',
  'performance-audit',
]);

function renderClaudeMd() {
  return [
    '@AGENTS.md',
    '',
    '## Claude Code Orchestration',
    '',
    '- Use the native `Agent` tool to run independent subagents concurrently with explicit file ownership and acceptance criteria.',
    '- Use `isolation: "worktree"` for writable parallel subagents whenever edits could overlap on shared files.',
    '- Discover specialized workflows in `.claude/skills/`, path-scoped guidance in `.claude/rules/`, and specialist definitions in `.claude/agents/`.',
    '- Verify `.claude/settings.json` `permissions` (`allow`, `ask`, `deny`) and optional hooks before running automated checks; destructive commands require explicit approval.',
    '',
  ].join('\n');
}

function renderClaudeRule(rule) {
  if (rule.kind === 'glob') {
    const paths = toStringArray(rule.globs);
    if (paths.length === 0) {
      throw new Error(`Claude glob rule "${rule.id}" requires non-empty globs.`);
    }
    return `${formatYamlFrontmatter({ paths })}\n${renderRuleBody(rule)}`;
  }
  if (rule.kind === 'model_decision') {
    const title = cleanLine(rule.title || rule.id);
    const desc = cleanLine(rule.description);
    const body = renderRuleBody(rule);
    return desc && !body.includes(desc)
      ? `# ${title}\n\n${desc}\n\n${body}`
      : `# ${title}\n\n${body}`;
  }
  return null;
}

function formatToolsValue(raw) {
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  if (Array.isArray(raw) && raw.length > 0) return raw.map(cleanLine).filter(Boolean).join(', ');
  return null;
}

function renderClaudeSkill(skill) {
  const description = cleanLine(skill.description);
  if (!description) {
    throw new Error(`Claude skill "${skill.name}" is missing a description.`);
  }
  const fields = { name: skill.name, description };
  const paths = toStringArray(skill.paths);
  if (paths.length > 0) {
    fields.paths = paths;
  }
  const isReadOnlyAudit = skill.readOnly === true
    || skill.readOnlyHint === true
    || skill.audit === true
    || READ_ONLY_AUDIT_SKILLS.has(skill.name);
  const allowedTools = formatToolsValue(skill.allowedTools) ?? (isReadOnlyAudit ? 'Read, Grep, Glob' : null);
  if (allowedTools) {
    fields['allowed-tools'] = allowedTools;
  }
  const context = cleanLine(skill.context) || (isReadOnlyAudit ? 'fork' : '');
  if (context) {
    fields.context = context;
  }
  return `${formatYamlFrontmatter(fields)}\n${renderSkillBody(skill)}`;
}

function renderClaudeAgent(role) {
  const fields = {
    name: role.id,
    description: cleanLine(role.description || role.id),
    model: 'inherit',
  };
  const skills = toStringArray(role.skills ?? role.recommendedSkills);
  if (skills.length > 0) {
    fields.skills = skills;
  }
  if (role.readOnly === true) {
    fields.tools = 'Read, Grep, Glob';
    fields.disallowedTools = 'Edit, Write, Bash';
  } else if (role.isolationHint === 'worktree') {
    fields.isolation = 'worktree';
  }
  return `${formatYamlFrontmatter(fields)}\n${renderRoleBody(role)}`;
}

function toBashPermission(entry) {
  const text = cleanLine(entry);
  if (!text) return null;
  if (/^[A-Za-z]+\(.*\)$/.test(text)) return text;
  return `Bash(${text}:*)`;
}

function renderClaudeSettings(ir) {
  const safety = getCommandSafetyRule(ir);
  const allow = (safety.allow.length > 0 ? safety.allow : ['git status', 'git diff', 'node --version'])
    .map(toBashPermission)
    .filter(Boolean);
  const ask = (safety.ask.length > 0 ? safety.ask : ['git push', 'npm install'])
    .map(toBashPermission)
    .filter(Boolean);
  const deny = (safety.deny.length > 0 ? safety.deny : ['rm -rf', 'git push --force'])
    .map(toBashPermission)
    .filter(Boolean);

  return formatJson({
    permissions: { allow, ask, deny },
    hooks: {
      PostToolUse: [
        {
          matcher: 'Edit|Write',
          hooks: [
            {
              type: 'command',
              command: 'node --version',
            },
          ],
        },
      ],
    },
  });
}

/** Generate Claude Code CLAUDE.md, rules, skills, agents, and opt-in MCP/settings files. */
export function renderClaudeFiles(ir) {
  const files = { 'CLAUDE.md': renderClaudeMd() };

  for (const rule of normalizeList(ir?.rules, 'id', 'rule')) {
    const content = renderClaudeRule(rule);
    if (content !== null) {
      files[`${META.rulesDir}/${rule.id}${META.ruleExtension}`] = content;
    }
  }

  for (const skill of normalizeList(ir?.skills, 'name', 'skill')) {
    files[`${META.skillsDir}/${skill.name}/SKILL.md`] = renderClaudeSkill(skill);
  }

  for (const role of normalizeList(ir?.roles, 'id', 'role')) {
    files[`${META.agentsDir}/${role.id}${META.agentExtension}`] = renderClaudeAgent(role);
  }

  if (isFigmaMcpActive(ir)) {
    files[META.mcpPath] = formatJson({
      mcpServers: {
        figma: {
          type: 'http',
          url: 'https://mcp.figma.com/mcp',
        },
      },
    });
  }

  if (isHooksOptIn(ir)) {
    files[META.settingsPath] = renderClaudeSettings(ir);
  }

  return files;
}
