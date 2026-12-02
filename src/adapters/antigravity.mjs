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

const META = CLIENT_META.antigravity;
const DEFAULT_WRITABLE_CAPABILITIES = ['read', 'write', 'exec', 'message'];

/** Official Antigravity native tool mapping from client-agnostic capability tokens. */
export const ANTIGRAVITY_TOOL_MAP = Object.freeze({
  read: Object.freeze(['read_file']),
  search: Object.freeze(['read_file']),
  write: Object.freeze(['edit_file', 'write_file']),
  exec: Object.freeze(['run_command']),
  task: Object.freeze(['manage_task']),
  message: Object.freeze(['send_message']),
  web: Object.freeze(['search_web']),
});

function resolveAntigravityTools(role) {
  if (role.readOnly === true) {
    return ['read_file', 'send_message'];
  }
  const caps = Array.isArray(role.capabilities) && role.capabilities.length > 0
    ? role.capabilities
    : DEFAULT_WRITABLE_CAPABILITIES;
  const tools = [];
  const seen = new Set();
  for (const cap of caps) {
    if (typeof cap !== 'string' || !Object.hasOwn(ANTIGRAVITY_TOOL_MAP, cap)) {
      throw new Error(`Unsupported capability "${String(cap)}" for Antigravity role "${role.id}".`);
    }
    for (const tool of ANTIGRAVITY_TOOL_MAP[cap]) {
      if (!seen.has(tool)) {
        seen.add(tool);
        tools.push(tool);
      }
    }
  }
  return tools;
}

function renderAntigravityRule(rule) {
  const description = cleanLine(rule.description || rule.title || rule.id);
  if (rule.kind === 'glob') {
    const globs = Array.isArray(rule.globs)
      ? rule.globs.map((g) => String(g ?? '').trim()).filter(Boolean)
      : [];
    if (globs.length === 0) {
      throw new Error(`Antigravity glob rule "${rule.id}" requires non-empty globs.`);
    }
    const fm = formatYamlFrontmatter({
      trigger: 'glob',
      globs: globs.join(', '),
      description,
    });
    return `${fm}\n${renderRuleBody(rule)}`;
  }
  if (rule.kind === 'model_decision') {
    const fm = formatYamlFrontmatter({
      trigger: 'model_decision',
      description,
    });
    return `${fm}\n${renderRuleBody(rule)}`;
  }
  return null;
}

function renderAntigravityAgent(role) {
  const readOnly = role.readOnly === true;
  const description = cleanLine(role.description || role.id);
  const skills = toStringArray(role.skills ?? role.recommendedSkills);
  const fields = {
    name: role.id,
    description,
    mainAgent: false,
    subagent: true,
    model: 'inherit',
    commandExecutionPolicy: readOnly ? 'off' : 'sandbox',
    tools: resolveAntigravityTools(role),
  };
  if (skills.length > 0) {
    fields.skills = skills;
  }
  return `${formatYamlFrontmatter(fields)}\n${renderRoleBody(role)}`;
}

function renderAntigravityHooks() {
  return formatJson({
    post_write_code: {
      enabled: false,
      command: 'node --version',
      advisory: 'Advisory opt-in hook template (disabled by default). Replace command with your verified check script and enable only after workspace review.',
    },
  });
}

/** Generate Antigravity-native rules, agents, and opt-in MCP/hooks files from AiIr. */
export function renderAntigravityFiles(ir) {
  const files = {};

  for (const rule of normalizeList(ir?.rules, 'id', 'rule')) {
    const content = renderAntigravityRule(rule);
    if (content !== null) {
      files[`${META.rulesDir}/${rule.id}${META.ruleExtension}`] = content;
    }
  }

  for (const role of normalizeList(ir?.roles, 'id', 'role')) {
    files[`${META.agentsDir}/${role.id}${META.agentExtension}`] = renderAntigravityAgent(role);
  }

  if (isFigmaMcpActive(ir)) {
    files[META.mcpPath] = formatJson({
      mcpServers: {
        figma: {
          url: 'https://mcp.figma.com/mcp',
          disabled: true,
        },
      },
    });
  }

  if (isHooksOptIn(ir)) {
    files[META.hooksPath] = renderAntigravityHooks();
  }

  return files;
}
