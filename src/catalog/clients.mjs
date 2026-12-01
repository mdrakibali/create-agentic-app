/**
 * Supported AI coding client catalog and capability metadata.
 * @module catalog/clients
 */

/**
 * Canonical list of supported AI client identifiers.
 */
export const SUPPORTED_CLIENTS = Object.freeze([
  'antigravity',
  'claude',
  'codex',
  'cursor',
]);

/**
 * Legacy v0.1/v0.2 default client set preserved for backwards-compatible updates.
 */
export const V01_DEFAULT_CLIENTS = Object.freeze([
  'antigravity',
  'claude',
  'codex',
]);

/**
 * Verified official workspace configuration paths and capabilities per client.
 */
export const CLIENT_META = Object.freeze({
  antigravity: Object.freeze({
    id: 'antigravity',
    label: 'Google Antigravity',
    rulesDir: '.agents/rules',
    skillsDir: '.agents/skills',
    agentsDir: '.agents/agents',
    mcpPath: '.agents/mcp_config.json',
    hooksPath: '.agents/hooks.json',
    settingsPath: null,
    ruleExtension: '.md',
    agentExtension: '.md',
    maxInstructionBytes: 24576,
    readsAgentsMd: true,
    importsAgentsMd: false,
  }),
  claude: Object.freeze({
    id: 'claude',
    label: 'Claude Code',
    rulesDir: '.claude/rules',
    skillsDir: '.claude/skills',
    agentsDir: '.claude/agents',
    mcpPath: '.mcp.json',
    hooksPath: null,
    settingsPath: '.claude/settings.json',
    ruleExtension: '.md',
    agentExtension: '.md',
    maxInstructionBytes: null,
    readsAgentsMd: false,
    importsAgentsMd: true,
  }),
  codex: Object.freeze({
    id: 'codex',
    label: 'OpenAI Codex',
    rulesDir: null,
    skillsDir: '.agents/skills',
    agentsDir: '.codex/agents',
    mcpPath: '.codex/config.toml',
    hooksPath: null,
    settingsPath: '.codex/config.toml',
    ruleExtension: null,
    agentExtension: '.toml',
    maxInstructionBytes: 32768,
    readsAgentsMd: true,
    importsAgentsMd: false,
  }),
  cursor: Object.freeze({
    id: 'cursor',
    label: 'Cursor',
    rulesDir: '.cursor/rules',
    skillsDir: '.agents/skills',
    agentsDir: '.cursor/agents',
    mcpPath: '.cursor/mcp.json',
    hooksPath: '.cursor/hooks.json',
    settingsPath: null,
    ruleExtension: '.mdc',
    agentExtension: '.md',
    maxInstructionBytes: null,
    readsAgentsMd: true,
    importsAgentsMd: false,
  }),
});

/**
 * Checks whether the given identifier matches a supported AI client.
 *
 * @param {unknown} id Candidate client identifier.
 * @returns {boolean} True when supported.
 */
export function isSupportedClient(id) {
  return typeof id === 'string' && SUPPORTED_CLIENTS.includes(id);
}
