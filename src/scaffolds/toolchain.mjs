/**
 * Toolchain config generators: ESLint 9 flat config, Prettier, and GitHub Actions CI.
 * @module scaffolds/toolchain
 */

import { PM_ADAPTERS } from '../catalog/versions.mjs';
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
    '.prettierrc.json': formatJson({
      singleQuote: true,
      semi: true,
      trailingComma: 'all',
    }),
    '.prettierignore': `${ignore.join('\n')}\n`,
  };
}

function buildRuleEntries(config) {
  const isTs = config.dimensions?.language === 'typescript';
  const conv = config.conventions || {};
  const rules = [];
  if (conv.maxFileLines === 250 || (Number.isInteger(conv.maxFileLines) && conv.maxFileLines > 0)) {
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

function buildNextEslintConfig(config, rules) {
  const isTs = config.dimensions?.language === 'typescript';
  const ignores = [
    '.next/**',
    '.open-next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'coverage/**',
    'drizzle/**',
    '**/*.d.ts',
    ...(isPlaywrightActive(config) ? ['playwright-report/**', 'test-results/**'] : []),
  ];
  const imports = [
    "import { defineConfig, globalIgnores } from 'eslint/config';",
    "import nextVitals from 'eslint-config-next/core-web-vitals';",
    ...(isTs ? ["import nextTs from 'eslint-config-next/typescript';"] : []),
  ];
  const entries = ['  ...nextVitals,', ...(isTs ? ['  ...nextTs,'] : [])];
  if (rules.length > 0) {
    entries.push('  {', '    rules: {', ...rules, '    },', '  },');
  }
  entries.push(`  globalIgnores(${JSON.stringify(ignores)}),`);
  return `${imports.join('\n')}\n\nexport default defineConfig([\n${entries.join('\n')}\n]);\n`;
}

export function buildEslintConfig(config) {
  const d = config.dimensions || {};
  const isTs = d.language === 'typescript';
  const rules = buildRuleEntries(config);

  if (isNextFramework(config)) {
    return buildNextEslintConfig(config, rules);
  }

  const ignores = buildEslintIgnores(config);
  if (isTs) {
    const isMobile = d.framework === 'expo' || config.projectType === 'mobile-frontend';
    const ruleLines = ["      'no-undef': 'off',", ...rules];
    const extraBlocks = isMobile
      ? [
          '  {',
          "    files: ['**/metro.config.js', '**/*.cjs'],",
          "    rules: { '@typescript-eslint/no-require-imports': 'off' },",
          '  },',
        ]
      : [];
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
      '  },',
      ...extraBlocks,
      ');',
      '',
    ].join('\n');
  }

  const jsBlocks =
    rules.length > 0
      ? [
          '  {',
          "    files: ['**/*.{js,mjs,cjs,jsx}'],",
          `    rules: {\n${rules.join('\n')}\n    },`,
          '  },',
        ]
      : [];
  return [
    "import js from '@eslint/js';",
    '',
    'export default [',
    `  { ignores: ${JSON.stringify(ignores)} },`,
    '  js.configs.recommended,',
    ...jsBlocks,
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
  steps.push(
    "      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'",
  );
  if (pm.id === 'yarn') {
    steps.push('      - run: corepack enable');
  }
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
