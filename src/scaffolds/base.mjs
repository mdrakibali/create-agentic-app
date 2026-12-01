/**
 * Shared baseline scaffold generators: package.json, ESLint, Prettier, gitignore, CI, README, and .gitkeep.
 * @module scaffolds/base
 */

import { PROJECT_TYPE_META } from '../catalog/project-types.mjs';
import { PM_ADAPTERS, VERSIONS } from '../catalog/versions.mjs';
import { formatJson } from '../utils/json.mjs';

export function isNextFramework(config) {
  const fw = config.dimensions?.framework;
  return fw === 'nextjs' || fw === 'nextjs-hono';
}

export function isPlaywrightActive(config) {
  return (
    config.dimensions?.testing === 'vitest-playwright' ||
    Boolean(config.optionalModules?.playwright)
  );
}

export function getPmAdapter(config) {
  const pm = config.dimensions?.packageManager;
  return PM_ADAPTERS[pm] ?? PM_ADAPTERS.npm;
}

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

export function buildPrettierFiles() {
  const ignore = [
    'node_modules',
    '.next',
    '.open-next',
    '.expo',
    '.wrangler',
    'dist',
    'coverage',
    'drizzle',
    'android',
    'ios',
    'playwright-report',
    'test-results',
    'package-lock.json',
    'pnpm-lock.yaml',
    'yarn.lock',
    'bun.lock',
    '.agentic',
  ];
  return {
    '.prettierrc.json': formatJson({ singleQuote: true, semi: true, trailingComma: 'all' }),
    '.prettierignore': `${ignore.join('\n')}\n`,
  };
}

function buildRuleEntries(config) {
  const isTs = config.dimensions?.language === 'typescript';
  const conv = config.conventions || {};
  const rules = [];
  if (Number.isInteger(conv.maxFileLines) && conv.maxFileLines > 0) {
    rules.push(
      `      'max-lines': ['error', { max: ${conv.maxFileLines}, skipBlankLines: false, skipComments: false }],`,
    );
  }
  if (isTs) {
    const anyRule = conv.disallowAny ? "'error'" : "'off'";
    rules.push(`      '@typescript-eslint/no-explicit-any': ${anyRule},`);
  }
  return rules;
}

function buildEslintIgnores(config) {
  const d = config.dimensions || {};
  const ignores = [
    '**/node_modules/**',
    '**/dist/**',
    '**/coverage/**',
    '**/drizzle/**',
    '**/*.d.ts',
  ];
  if (isNextFramework(config)) ignores.push('**/.next/**', '**/.open-next/**', '**/out/**');
  if (d.framework === 'expo' || config.projectType === 'mobile-frontend') {
    ignores.push('**/.expo/**', '**/android/**', '**/ios/**');
  }
  if (d.runtime === 'cloudflare-workers' || d.deployment?.includes('cloudflare')) {
    ignores.push('**/.wrangler/**');
  }
  if (isPlaywrightActive(config)) {
    ignores.push('**/playwright-report/**', '**/test-results/**');
  }
  return ignores;
}

export function buildEslintConfig(config) {
  const d = config.dimensions || {};
  const isTs = d.language === 'typescript';
  const rules = buildRuleEntries(config);
  const ignores = buildEslintIgnores(config);

  if (isNextFramework(config)) {
    const nextIgnores = [
      '.next/**',
      '.open-next/**',
      'out/**',
      'build/**',
      'next-env.d.ts',
      'coverage/**',
      'drizzle/**',
      ...(isPlaywrightActive(config) ? ['playwright-report/**', 'test-results/**'] : []),
    ];
    const imports = [
      "import { defineConfig, globalIgnores } from 'eslint/config';",
      "import nextVitals from 'eslint-config-next/core-web-vitals';",
      ...(isTs ? ["import nextTs from 'eslint-config-next/typescript';"] : []),
    ];
    const items = ['  ...nextVitals,', ...(isTs ? ['  ...nextTs,'] : [])];
    if (rules.length > 0) {
      items.push('  {', '    rules: {', ...rules, '    },', '  },');
    }
    items.push(`  globalIgnores(${JSON.stringify(nextIgnores)}),`);
    return `${imports.join('\n')}\n\nexport default defineConfig([\n${items.join('\n')}\n]);\n`;
  }

  const ruleLines = isTs ? ["      'no-undef': 'off',", ...rules] : rules;
  if (isTs) {
    const isMobile = d.framework === 'expo' || config.projectType === 'mobile-frontend';
    const cjsOverride = isMobile
      ? ",\n  {\n    files: ['**/metro.config.js', '**/*.cjs'],\n    rules: { '@typescript-eslint/no-require-imports': 'off' },\n  }"
      : '';
    return [
      "import js from '@eslint/js';",
      "import tseslint from 'typescript-eslint';",
      '',
      'export default tseslint.config(',
      `  { ignores: ${JSON.stringify(ignores)} },`,
      '  js.configs.recommended,',
      '  ...tseslint.configs.recommended,',
      '  {',
      "    files: ['**/*.{js,mjs,cjs,jsx,ts,tsx}'],",
      `    rules: {\n${ruleLines.join('\n')}\n    },`,
      `  }${cjsOverride}`,
      ');',
      '',
    ].join('\n');
  }

  return [
    "import js from '@eslint/js';",
    '',
    'export default [',
    `  { ignores: ${JSON.stringify(ignores)} },`,
    '  js.configs.recommended,',
    ...(ruleLines.length > 0
      ? ['  {', "    files: ['**/*.{js,mjs,cjs,jsx}'],", `    rules: {\n${ruleLines.join('\n')}\n    },`, '  },']
      : []),
    '];',
    '',
  ].join('\n');
}

export function buildCiWorkflow(config) {
  if (!config.optionalModules?.ci) return null;
  const pm = getPmAdapter(config);
  const steps = ['      - uses: actions/checkout@v4'];
  if (pm.id === 'pnpm') {
    steps.push('      - uses: pnpm/action-setup@v4\n        with:\n          version: 10');
  } else if (pm.id === 'bun') {
    steps.push('      - uses: oven-sh/setup-bun@v2');
  }
  steps.push("      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'");
  if (pm.id === 'yarn') steps.push('      - run: corepack enable');
  steps.push(`      - run: ${pm.ciInstall}`, `      - run: ${pm.run('check')}`);
  return [
    'name: Validate',
    'on: [push, pull_request]',
    'permissions:',
    '  contents: read',
    'jobs:',
    '  check:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    ...steps,
    '',
  ].join('\n');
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
    `2. Copy \`.env.example\` to \`.env\` and populate required values locally.`,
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
  if (Array.isArray(packPlan?.architectureDirs)) {
    return packPlan.architectureDirs;
  }
  const d = config.dimensions || {};
  const base = PROJECT_TYPE_META[config.projectType]?.architectureDirs ?? [];
  if (d.architecture === 'minimal') {
    const minimal = ['src/config', 'src/utils', 'tests'];
    if (isNextFramework(config) || d.framework === 'expo') minimal.unshift('src/app');
    return minimal;
  }
  return base.filter((dir) => {
    if (dir === 'drizzle') return d.orm === 'drizzle' || d.orm === 'drizzle-rc';
    if (dir.startsWith('src/server/')) {
      return d.database !== 'none' || d.auth !== 'none' || d.framework === 'nextjs-hono';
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
