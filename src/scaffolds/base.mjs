/**
 * Shared baseline scaffold helpers: package.json, gitignore, README, and .gitkeep placement.
 * @module scaffolds/base
 */

import { PROJECT_TYPE_META } from '../catalog/project-types.mjs';
import { VERSIONS } from '../catalog/versions.mjs';
import { formatJson } from '../utils/json.mjs';
import {
  buildCiWorkflow,
  buildEslintConfig,
  buildPrettierFiles,
  getPmAdapter,
  isNextFramework,
  isPlaywrightActive,
} from './toolchain.mjs';

export {
  buildCiWorkflow,
  buildEslintConfig,
  buildPrettierFiles,
  getPmAdapter,
  isNextFramework,
  isPlaywrightActive,
};

export function createBasePackageJson(config) {
  const d = config.dimensions || {};
  const isExpo = d.framework === 'expo' || config.projectType === 'mobile-frontend';
  const isTs = d.language === 'typescript';
  const isNext = isNextFramework(config);
  const devDependencies = {
    eslint: VERSIONS.eslint,
    prettier: VERSIONS.prettier,
  };
  if (isTs) {
    devDependencies.typescript = VERSIONS.typescript;
    devDependencies['@types/node'] = VERSIONS['@types/node'];
  }
  if (!isNext) {
    devDependencies['@eslint/js'] = VERSIONS['@eslint/js'];
    if (isTs) {
      devDependencies['typescript-eslint'] = VERSIONS['typescript-eslint'];
    }
  }
  return {
    name: config.projectName || 'agentic-app',
    version: '0.1.0',
    private: true,
    ...(!isExpo ? { type: 'module' } : { main: 'expo-router/entry' }),
    engines: { node: '>=22' },
    scripts: {
      lint: 'eslint .',
      ...(isTs ? { typecheck: 'tsc --noEmit' } : {}),
      format: 'prettier --write .',
      'format:check': 'prettier --check .',
    },
    dependencies: {
      zod: VERSIONS.zod,
    },
    devDependencies,
  };
}

export function finalizePackageJson(pkg, config) {
  const pm = getPmAdapter(config);
  const d = config.dimensions || {};
  const isTs = d.language === 'typescript';
  if (!pkg.scripts.build) {
    pkg.scripts.build = isTs ? 'tsc --noEmit' : 'node --check src/index.mjs';
  }
  if (!pkg.scripts.test && d.testing !== 'none') {
    pkg.scripts.test = d.testing === 'node-test' ? 'node --test' : 'vitest run';
  }
  const checkSteps = ['lint'];
  if (pkg.scripts.typecheck) checkSteps.push('typecheck');
  if (pkg.scripts.test) checkSteps.push('test');
  if (pkg.scripts.build) checkSteps.push('build');
  pkg.scripts.check = checkSteps.map((step) => pm.run(step)).join(' && ');
  return pkg;
}

export function buildGitignore() {
  const entries = [
    'node_modules/',
    '.next/',
    '.open-next/',
    '.expo/',
    '.wrangler/',
    'dist/',
    'build/',
    'out/',
    'coverage/',
    '.env*',
    '!.env.example',
    '.dev.vars*',
    '!.dev.vars.example',
    '*.tsbuildinfo',
    'next-env.d.ts',
    '.agentic/tmp/',
    '.agentic/backups/',
    'CLAUDE.local.md',
    '.claude/settings.local.json',
    'worker-configuration.d.ts',
    'android/',
    'ios/',
    'playwright-report/',
    'test-results/',
  ];
  return `${entries.join('\n')}\n`;
}

export function buildReadme(config) {
  const pm = getPmAdapter(config);
  const name = config.projectName || 'agentic-app';
  const d = config.dimensions || {};
  const lines = [
    `# ${name}`,
    '',
    `Project type: \`${config.projectType}\` | Mode: \`${config.generationMode}\``,
    '',
    '## Getting Started',
    '',
    `1. Install dependencies: \`${pm.install}\` (commit the generated lockfile before CI).`,
    '2. Copy `.env.example` to `.env` and populate required values locally.',
    `3. Run verification: \`${pm.run('check')}\`.`,
  ];
  if (d.styling === 'nativewind-v5') {
    lines.push(
      `4. NativeWind v5 is an RC; verify Expo deps with \`${pm.exec('expo', 'install --check')}\` and rebuild development clients.`,
    );
  }
  if (d.auth === 'better-auth') {
    lines.push(
      '4. Configure `BETTER_AUTH_SECRET` (>= 32 chars), `BETTER_AUTH_URL`, and run Drizzle migrations only against an authorized dev DB.',
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function resolveArchitectureDirs(config, packPlan) {
  const customDirs = packPlan?.architectureDirs ?? packPlan?.directories;
  const d = config.dimensions || {};
  const rawDirs = Array.isArray(customDirs)
    ? customDirs
    : (PROJECT_TYPE_META[config.projectType]?.architectureDirs ?? []);
  if (d.architecture === 'minimal' && config.projectType !== 'custom-project') {
    const minimal = ['src/config', 'src/utils', 'tests'];
    if (isNextFramework(config) || d.framework === 'expo') minimal.unshift('src/app');
    return minimal;
  }
  return rawDirs.filter((dir) => {
    if (dir === 'drizzle') return d.orm === 'drizzle' || d.orm === 'drizzle-rc';
    if (dir === 'prisma') return d.orm === 'prisma';
    if (dir === 'src/database') return d.database !== 'none';
    if (dir.startsWith('src/server/')) {
      return d.database !== 'none' || d.auth !== 'none' || d.framework === 'nextjs-hono' || Boolean(config.optionalModules?.honoAdapter);
    }
    return true;
  });
}

export function applyArchitectureGitkeeps(files, architectureDirs) {
  const paths = Object.keys(files);
  for (const rawDir of architectureDirs) {
    const dir = String(rawDir).replace(/\/+$/, '');
    if (!dir) continue;
    const prefix = `${dir}/`;
    const hasFile = paths.some((rel) => rel === dir || rel.startsWith(prefix));
    if (!hasFile && !Object.hasOwn(files, `${dir}/.gitkeep`)) {
      files[`${dir}/.gitkeep`] = '';
    }
  }
}

export function applyBaseFiles(files, pkg, config, envFiles) {
  files['.gitignore'] = buildGitignore();
  Object.assign(files, buildPrettierFiles());
  files['eslint.config.mjs'] = buildEslintConfig(config);
  files['README.md'] = buildReadme(config);
  Object.assign(files, envFiles);

  const ciYaml = buildCiWorkflow(config);
  if (ciYaml) {
    files['.github/workflows/ci.yml'] = ciYaml;
  }
  files['package.json'] = formatJson(finalizePackageJson(pkg, config));
}
