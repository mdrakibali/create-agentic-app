/**
 * Custom and generic-tier project scaffold generator without fabricated SDK code or versions.
 * @module scaffolds/custom
 */

import { formatJson } from '../utils/json.mjs';
import {
  applyArchitectureGitkeeps,
  buildGitignore,
  getPmAdapter,
  resolveArchitectureDirs,
} from './base.mjs';

const GENERIC_LANGUAGES = new Set(['python', 'go', 'rust', 'custom']);
const GENERIC_FRAMEWORKS = new Set(['custom', 'fastify']);

export function isCustomOrGeneric(config) {
  const d = config.dimensions || {};
  return (
    config.projectType === 'custom-project' ||
    GENERIC_LANGUAGES.has(d.language) ||
    GENERIC_FRAMEWORKS.has(d.framework) ||
    d.runtime === 'custom'
  );
}

function buildCustomGitignore(language) {
  const base = buildGitignore().trimEnd().split('\n');
  const extras = [];
  if (language === 'python') {
    extras.push('.venv/', 'venv/', '__pycache__/', '*.pyc', '.pytest_cache/', '.ruff_cache/');
  } else if (language === 'rust') {
    extras.push('target/');
  } else if (language === 'go') {
    extras.push('bin/', 'coverage.out');
  }
  return `${[...new Set([...base, ...extras])].join('\n')}\n`;
}

function buildCustomReadme(config) {
  const name = config.projectName || 'agentic-app';
  const d = config.dimensions || {};
  const customItems = Array.isArray(config.customTechnologies) ? config.customTechnologies : [];
  const lines = [
    `# ${name}`,
    '',
    `Project type: \`${config.projectType}\` | Language: \`${d.language || 'custom'}\` | Runtime: \`${d.runtime || 'custom'}\` | Framework: \`${d.framework || 'custom'}\``,
    '',
  ];

  if (customItems.length > 0) {
    lines.push('## Declared Custom Technologies', '');
    for (const item of customItems) {
      lines.push(`- ${item.name} (\`${item.category}\`)${item.notes ? `: ${item.notes}` : ''}`);
    }
    lines.push('');
  }

  lines.push(
    '## Setup Checklist',
    '',
    '- [ ] Verify local runtime, compiler, and package manager versions.',
    '- [ ] Configure environment variables safely (copy `.env.example` to `.env` if created; never commit secrets).',
    '- [ ] Confirm repository lint, typecheck, test, and build commands before implementation.',
    '- [ ] Record approved requirements, contracts, and architecture boundaries in `docs/`.',
    '',
  );
  return lines.join('\n');
}

function shouldEmitCustomPackageJson(config) {
  const d = config.dimensions || {};
  const isJsTs = d.language === 'typescript' || d.language === 'javascript';
  return (
    isJsTs &&
    d.packageManager &&
    d.packageManager !== 'none' &&
    d.packageManager !== 'custom' &&
    d.runtime &&
    d.runtime !== 'none'
  );
}

export function generateCustomScaffold(config, { packPlan } = {}) {
  const d = config.dimensions || {};
  const name = config.projectName || 'agentic-app';
  const files = {};

  files['.gitignore'] = buildCustomGitignore(d.language);
  files['README.md'] = buildCustomReadme(config);

  if (shouldEmitCustomPackageJson(config)) {
    const pm = getPmAdapter(config);
    const scripts =
      d.testing === 'node-test'
        ? { test: 'node --test', check: pm.run('test') }
        : { check: 'echo "Configure project verification scripts"' };
    files['package.json'] = formatJson({
      name,
      version: '0.1.0',
      private: true,
      type: 'module',
      engines: { node: '>=22' },
      scripts,
    });
  }

  const dirs = resolveArchitectureDirs(config, packPlan);
  applyArchitectureGitkeeps(files, dirs.length > 0 ? dirs : ['src/config', 'src/utils', 'tests']);
  return files;
}
