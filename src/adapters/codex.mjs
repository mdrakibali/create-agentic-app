import { CLIENT_META } from '../catalog/clients.mjs';
import { formatJson, renderTomlDoc } from '../utils/json.mjs';
import {
  cleanLine,
  getCommandSafetyRule,
  isFigmaMcpActive,
  normalizeList,
  renderRoleBody,
} from './shared.mjs';

const META = CLIENT_META.codex;
const VALID_EFFORTS = new Set(['minimal', 'low', 'medium', 'high', 'xhigh']);

function renderCodexConfig(ir) {
  let toml = renderTomlDoc({
    rootEntries: {
      approval_policy: 'on-request',
      sandbox_mode: 'workspace-write',
      project_doc_max_bytes: META.maxInstructionBytes,
      project_root_markers: ['.git'],
    },
    tables: {
      agents: {
        max_concurrent_threads_per_session: 6,
      },
    },
  });

  if (isFigmaMcpActive(ir)) {
    const figmaToml = renderTomlDoc({
      tables: {
        'mcp_servers.figma': {
          url: 'https://mcp.figma.com/mcp',
          enabled: false,
        },
      },
    });
    toml += `\n# Optional Figma MCP (disabled by default until authorized in Codex)\n${figmaToml}`;
  }

  return toml;
}

function resolveReasoningEffort(role) {
  const raw = typeof role.reasoningEffort === 'string' ? role.reasoningEffort.trim() : '';
  if (VALID_EFFORTS.has(raw)) return raw;
  return role.readOnly === true ? 'high' : 'medium';
}

function renderCodexAgent(role) {
  const readOnly = role.readOnly === true;
  const rootEntries = {
    name: role.id,
    description: cleanLine(role.description || role.id),
    model_reasoning_effort: resolveReasoningEffort(role),
    developer_instructions: renderRoleBody(role).trim(),
  };
  const tables = readOnly ? { features: { shell_tool: false } } : {};
  return renderTomlDoc({ rootEntries, tables });
}

function formatStarlarkPrefixRule(command, decision, justification) {
  const tokens = cleanLine(command).split(' ').filter(Boolean);
  if (tokens.length === 0) return null;
  const pattern = `[${tokens.map((t) => JSON.stringify(t)).join(', ')}]`;
  return [
    'prefix_rule(',
    `    pattern = ${pattern},`,
    `    decision = ${JSON.stringify(decision)},`,
    `    justification = ${JSON.stringify(justification)},`,
    ')',
  ].join('\n');
}

function renderCodexSafetyRules(ir) {
  const safety = getCommandSafetyRule(ir);
  const allow = safety.allow.length > 0 ? safety.allow : ['git status', 'git diff'];
  const ask = safety.ask.length > 0 ? safety.ask : ['git push', 'npm install'];
  const deny = safety.deny.length > 0 ? safety.deny : ['rm -rf', 'git push --force'];

  const blocks = [
    '# Advisory Codex CLI safety rules (Starlark). Review before enforcing.',
  ];
  for (const cmd of allow) {
    const block = formatStarlarkPrefixRule(cmd, 'allow', 'Permitted read-only or verified check command.');
    if (block) blocks.push(block);
  }
  for (const cmd of ask) {
    const block = formatStarlarkPrefixRule(cmd, 'prompt', 'Requires explicit user confirmation before execution.');
    if (block) blocks.push(block);
  }
  for (const cmd of deny) {
    const block = formatStarlarkPrefixRule(cmd, 'forbidden', 'Destructive command blocked by default policy.');
    if (block) blocks.push(block);
  }
  return `${blocks.join('\n\n')}\n`;
}

function renderCodexHooks() {
  return formatJson({
    hooks: {
      SessionStart: [
        {
          matcher: '*',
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

/** Generate Codex config.toml, TOML agent roles, and opt-in safety rules/hooks. */
export function renderCodexFiles(ir) {
  const files = {
    [META.settingsPath]: renderCodexConfig(ir),
  };

  for (const role of normalizeList(ir?.roles, 'id', 'role')) {
    files[`${META.agentsDir}/${role.id}${META.agentExtension}`] = renderCodexAgent(role);
  }

  if (ir?.qualityGates?.hooksOptIn === true) {
    files['.codex/rules/cli-safety.rules'] = renderCodexSafetyRules(ir);
    files['.codex/hooks.json'] = renderCodexHooks();
  }

  return files;
}
