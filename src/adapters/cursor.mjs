import { CLIENT_META } from '../catalog/clients.mjs';
import { formatJson, formatYamlFrontmatter } from '../utils/json.mjs';
import {
  cleanLine,
  isFigmaMcpActive,
  isHooksOptIn,
  normalizeList,
  renderRoleBody,
  renderRuleBody,
  toStringArray,
} from './shared.mjs';

const META = CLIENT_META.cursor;

function renderCursorIgnore() {
  return [
    'node_modules/',
    '.env',
    '.env.*',
    '!.env.example',
    '.dev.vars',
    '.dev.vars.*',
    '!.dev.vars.example',
    '.agentic/tmp/',
    '.agentic/backups/',
    'coverage/',
    'dist/',
    'build/',
    '.next/',
    '.open-next/',
    '.expo/',
    '.wrangler/',
    'out/',
    '',
  ].join('\n');
}

function renderCursorRule(rule) {
  const description = cleanLine(rule.description || rule.title || rule.id);
  if (rule.kind === 'glob') {
    const globs = toStringArray(rule.globs);
    if (globs.length === 0) {
      throw new Error(`Cursor glob rule "${rule.id}" requires non-empty globs.`);
    }
    const fm = formatYamlFrontmatter({
      description,
      globs: globs.join(', '),
      alwaysApply: false,
    });
    return `${fm}\n${renderRuleBody(rule)}`;
  }
  if (rule.kind === 'model_decision') {
    const fm = formatYamlFrontmatter({
      description,
      alwaysApply: false,
    });
    return `${fm}\n${renderRuleBody(rule)}`;
  }
  return null;
}

function renderCursorAgent(role) {
  const fields = {
    name: role.id,
    description: cleanLine(role.description || role.id),
    model: 'inherit',
  };
  if (role.readOnly === true) {
    fields.readonly = true;
  }
  return `${formatYamlFrontmatter(fields)}\n${renderRoleBody(role)}`;
}

function renderCursorHooks() {
  return formatJson({
    version: 1,
    hooks: {
      stop: [
        {
          command: 'node --version',
        },
      ],
    },
  });
}

function renderCursorWorktrees() {
  return formatJson({
    'setup-worktree': ['node --version'],
  });
}

/** Generate Cursor .cursorignore, .mdc rules, agents, and opt-in MCP/hooks/worktrees files. */
export function renderCursorFiles(ir) {
  const files = {
    '.cursorignore': renderCursorIgnore(),
  };

  for (const rule of normalizeList(ir?.rules, 'id', 'rule')) {
    const content = renderCursorRule(rule);
    if (content !== null) {
      files[`${META.rulesDir}/${rule.id}${META.ruleExtension}`] = content;
    }
  }

  for (const role of normalizeList(ir?.roles, 'id', 'role')) {
    files[`${META.agentsDir}/${role.id}${META.agentExtension}`] = renderCursorAgent(role);
  }

  if (isFigmaMcpActive(ir)) {
    files[META.mcpPath] = formatJson({
      mcpServers: {
        figma: {
          url: 'https://mcp.figma.com/mcp',
        },
      },
    });
  }

  if (isHooksOptIn(ir)) {
    files[META.hooksPath] = renderCursorHooks();
    files['.cursor/worktrees.json'] = renderCursorWorktrees();
  }

  return files;
}
