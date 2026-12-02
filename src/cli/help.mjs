/**
 * CLI help text formatter synchronized with v0.3.0 commands, modes, types, and flags.
 * @module cli/help
 */

import { VERSION } from '../constants.mjs';
import { SUPPORTED_CLIENTS } from '../catalog/clients.mjs';
import { GENERATION_MODES, PROJECT_TYPES } from '../catalog/project-types.mjs';

/**
 * Formats full CLI usage and flag reference text.
 *
 * @param {string} [version] Package version string.
 * @returns {string} Multi-line help text.
 */
export function formatHelpText(version = VERSION) {
  return [
    `create-agentic-app ${version}`,
    '',
    'Usage:',
    '  create-agentic-app [create] <name> [options]',
    '  agentic init [directory] [options]',
    '  agentic update [directory] [--add-client cursor] [options]',
    '  agentic detect [directory] [--json] [--pretty]',
    '  agentic doctor [directory] [--json] [--pretty]',
    '  agentic check [directory] [--pm npm|pnpm|yarn|bun]',
    '  agentic info [directory] [--json] [--pretty]',
    '  agentic profile <list|show|save|delete|validate> [name|path] [options]',
    '',
    'Commands:',
    '  create    Scaffold a new project (or prompt interactively in TTY)',
    '  init      Add AI configs to an existing repository (ai-only; --agents-only alias)',
    '  update    Refresh unmodified managed AI files tracked in .agentic/manifest.json',
    '  detect    Inspect package.json and repo markers read-only and print recommendations',
    '  doctor    Verify .agentic/manifest.json integrity, tracked files, and compatibility',
    '  check     Run the project check script via the selected JS package manager',
    '  info      Display recorded manifest and workspace metadata',
    '  profile   Manage reusable built-in and saved user stack profiles',
    '',
    `Generation Modes (--mode / -m): ${GENERATION_MODES.join(', ')} (default: architecture; --starter sets starter)`,
    '',
    `Project Types (--project-type / -p, or --template / -t):`,
    `  Canonical: ${PROJECT_TYPES.join(', ')}`,
    '  v0.2 Aliases: frontend-web|web -> web-frontend, frontend-mobile|mobile -> mobile-frontend,',
    '    backend|api -> dedicated-backend, fullstack -> fullstack-web,',
    '    existing -> existing-project, custom -> custom-project',
    '',
    'Stack Dimension Flags (15 dimensions):',
    '  --language, --lang       --runtime              --framework',
    '  --architecture, --arch   --styling              --ui',
    '  --state                  --server-state         --database, --db',
    '  --db-provider            --orm                  --auth',
    '  --testing                --deployment, --deploy --pm',
    '',
    'Profiles, Detection & Custom Stack:',
    '  --profile <name>         Apply built-in (personal, minimal) or saved user profile',
    '  --config, -c <path>      Load project configuration from a JSON file',
    '  --detect                 Detect stack signals before init',
    '  --custom-tech, --custom  Comma-separated "Name[:category]" custom technologies',
    '',
    'AI Clients & Optional Modules:',
    `  --clients <list>         Comma-separated clients (${SUPPORTED_CLIENTS.join(',')})`,
    '  --add-client <list>      Add clients during update',
    '  --hono                   Enable Hono route adapter inside fullstack-web',
    '  --figma                  Enable optional Figma MCP server config (UI projects only)',
    '  --experimental           Acknowledge and enable experimental stack packages',
    '  --hooks                  Write optional workspace AI hook templates',
    '  --no-ci                  Skip generating CI workflow files',
    '',
    'Execution, Consent & Output Flags:',
    '  --install                Run <pm> install after create (never automatic)',
    '  --git                    Run git init after create (never automatic)',
    '  --yes, -y                Accept defaults and skip interactive wizard prompts',
    '  --interactive, -i        Force interactive TTY wizard prompts',
    '  --dry-run                Preview planned file operations without writing disk',
    '  --force                  Overwrite conflicting files (backs up by default)',
    '  --backup                 Keep timestamped backups under .agentic/backups/ on --force',
    '  --json                   Output machine-readable JSON',
    '  --pretty                 Pretty-print summary text or JSON output',
    '  --quiet, -q              Suppress non-error stdout messages',
    '  --help, -h               Show this help text',
    '  --version, -v            Show CLI version',
    '',
    'Local-First & Safety Defaults:',
    '  - No automatic dependency installs, git init, deploys, or migrations without consent.',
    '  - update preserves pre-existing and user-modified files (exit code 2 on conflicts).',
    '  - Interactive wizard runs only in TTY shells; non-TTY runs require flags or --yes.',
    '',
  ].join('\n');
}
