/**
 * Core pack definitions: project-type, language, package-manager, runtime, and architecture.
 * @module packs/core-packs
 */

import { PROJECT_TYPE_META } from '../catalog/project-types.mjs';
import { VERSIONS } from '../catalog/versions.mjs';

const freeze = Object.freeze;

/**
 * Freezes and normalizes a declarative pack definition object.
 *
 * @param {object} spec Raw pack specification.
 * @returns {object} Frozen pack definition.
 */
export function definePack(spec) {
  return freeze({
    id: spec.id,
    name: spec.name,
    category: spec.category,
    supportTier: spec.supportTier ?? 'verified',
    description: spec.description,
    provides: freeze([...(spec.provides ?? [])]),
    requires: freeze([...(spec.requires ?? [])]),
    conflictsWith: freeze([...(spec.conflictsWith ?? [])]),
    modeContributions: freeze(spec.modeContributions ?? {}),
  });
}

/**
 * Indexes an array of pack specs by pack ID into a frozen registry map.
 *
 * @param {object[]} list Pack specification entries.
 * @returns {Record<string, object>} Frozen `<category>:<slug>` lookup object.
 */
export function indexPacks(list) {
  const map = {};
  for (const spec of list) {
    map[spec.id] = definePack(spec);
  }
  return freeze(map);
}

const BASE_ROLES = ['qa-engineer', 'code-reviewer', 'security-auditor', 'performance-auditor', 'devops-engineer'];

function projectTypePack(id, roles, envVars = ['.env*', '!.env.example'], extraSkills = ['project-planning', 'testing', 'release']) {
  const meta = PROJECT_TYPE_META[id];
  return {
    id: `project-type:${id}`,
    name: meta.label,
    category: 'project-type',
    description: meta.description,
    provides: [`project-type:${id}`],
    modeContributions: {
      'ai-only': { rules: ['common'], skills: extraSkills, roles },
      architecture: {
        directories: meta.architectureDirs,
        gitignore: { env: envVars, agentic: ['.agentic/tmp/'] },
      },
    },
  };
}

function genericLanguagePack(slug, name, guidance, gitignoreTooling) {
  return {
    id: `language:${slug}`,
    name,
    category: 'language',
    supportTier: 'generic',
    description: `${name} language baseline with generic guidance and ignore rules.`,
    provides: [slug],
    modeContributions: {
      'ai-only': { tags: [slug], guidance: [guidance] },
      architecture: { gitignore: { tooling: gitignoreTooling } },
    },
  };
}

function pmPack(slug, name, guidance = [], extraIgnore = []) {
  return {
    id: `package-manager:${slug}`,
    name,
    category: 'package-manager',
    description: `${name} package manager command adapter and lockfile conventions.`,
    provides: [`pm:${slug}`],
    modeContributions: {
      'ai-only': { tags: [`pm:${slug}`], guidance },
      architecture: { gitignore: { dependencies: ['node_modules/', ...extraIgnore] } },
    },
  };
}

function archPack(slug, name, description, { tier = 'verified', rules = [], guidance = [] } = {}) {
  return {
    id: `architecture:${slug}`,
    name,
    category: 'architecture',
    supportTier: tier,
    description,
    provides: [`arch:${slug}`],
    modeContributions: {
      'ai-only': { rules, tags: [`arch:${slug}`], guidance },
    },
  };
}

const CORE_PACK_LIST = [
  projectTypePack('web-frontend', [...BASE_ROLES, 'web-engineer', 'integration-engineer']),
  projectTypePack('mobile-frontend', [...BASE_ROLES, 'mobile-engineer', 'integration-engineer']),
  projectTypePack('dedicated-backend', [...BASE_ROLES, 'backend-engineer', 'database-engineer'], ['.env*', '!.env.example', '.dev.vars*', '!.dev.vars.example']),
  projectTypePack('fullstack-web', [...BASE_ROLES, 'web-engineer', 'integration-engineer', 'backend-engineer', 'database-engineer'], ['.env*', '!.env.example', '.dev.vars*', '!.dev.vars.example']),
  projectTypePack('existing-project', ['qa-engineer', 'code-reviewer', 'security-auditor'], [], ['project-planning', 'code-review', 'security-audit', 'testing']),
  projectTypePack('custom-project', [...BASE_ROLES]),

  {
    id: 'language:typescript',
    name: 'TypeScript',
    category: 'language',
    description: 'Strict TypeScript 5.9, ESLint 9 flat config, Prettier, and Zod validation.',
    provides: ['js-ecosystem', 'typescript'],
    modeContributions: {
      'ai-only': { rules: ['typescript'], tags: ['typescript'] },
      architecture: {
        tsconfig: {
          compilerOptions: {
            target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', strict: true, noEmit: true,
            skipLibCheck: true, esModuleInterop: true, resolveJsonModule: true, isolatedModules: true, types: ['node'],
          },
          include: ['src', 'tests'],
          exclude: ['node_modules'],
        },
        eslintConfig: { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/*.d.ts'] },
        gitignore: { tooling: ['*.tsbuildinfo', 'dist/', 'coverage/'] },
        qualityGates: [
          { id: 'lint', label: 'Lint', script: 'lint', command: '{{pm.run:lint}}' },
          { id: 'typecheck', label: 'Typecheck', script: 'typecheck', command: '{{pm.run:typecheck}}' },
        ],
      },
      starter: {
        dependencies: { zod: VERSIONS.zod },
        devDependencies: {
          typescript: VERSIONS.typescript, eslint: VERSIONS.eslint, '@eslint/js': VERSIONS['@eslint/js'],
          'typescript-eslint': VERSIONS['typescript-eslint'], prettier: VERSIONS.prettier, '@types/node': VERSIONS['@types/node'],
        },
        scripts: { lint: 'eslint .', typecheck: 'tsc --noEmit', format: 'prettier --write .', 'format:check': 'prettier --check .' },
      },
    },
  },
  {
    id: 'language:javascript',
    name: 'JavaScript',
    category: 'language',
    description: 'Modern ESM JavaScript with ESLint 9 flat config, Prettier, and Zod.',
    provides: ['js-ecosystem', 'javascript'],
    modeContributions: {
      'ai-only': { tags: ['javascript'] },
      architecture: {
        eslintConfig: { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'] },
        gitignore: { tooling: ['dist/', 'coverage/'] },
        qualityGates: [{ id: 'lint', label: 'Lint', script: 'lint', command: '{{pm.run:lint}}' }],
      },
      starter: {
        dependencies: { zod: VERSIONS.zod },
        devDependencies: { eslint: VERSIONS.eslint, '@eslint/js': VERSIONS['@eslint/js'], prettier: VERSIONS.prettier },
        scripts: { lint: 'eslint .', format: 'prettier --write .', 'format:check': 'prettier --check .' },
      },
    },
  },
  genericLanguagePack('python', 'Python', 'Use Python 3.12+, type hints, virtual environments, and ruff/pytest.', ['.venv/', '__pycache__/', '*.pyc']),
  genericLanguagePack('go', 'Go', 'Use Go modules, explicit error handling, context propagation, and go test.', ['bin/', 'coverage.out']),
  genericLanguagePack('rust', 'Rust', 'Use Cargo workspaces, Result error propagation, clippy, and cargo test.', ['target/']),

  pmPack('npm', 'npm'),
  pmPack('pnpm', 'pnpm', ['For Expo with pnpm, add node-linker=hoisted in .npmrc for Metro compatibility.']),
  pmPack('yarn', 'Yarn', ['If Yarn PnP breaks Metro or Next.js resolution, set nodeLinker: node-modules.'], ['.pnp.*', '.yarn/*']),
  pmPack('bun', 'Bun'),

  { id: 'runtime:node', name: 'Node.js', category: 'runtime', description: 'Node.js >=22 LTS server and tooling runtime.', provides: ['runtime:node'], modeContributions: { 'ai-only': { tags: ['node'] }, architecture: { tsconfig: { compilerOptions: { types: ['node'] } } } } },
  {
    id: 'runtime:cloudflare-workers', name: 'Cloudflare Workers', category: 'runtime',
    description: 'Edge V8 isolates runtime with Wrangler and Workers types.',
    provides: ['runtime:cloudflare-workers', 'cloudflare'], conflictsWith: ['db-provider:local-sqlite', 'db-provider:local-postgres'],
    modeContributions: {
      'ai-only': { rules: ['cloudflare-workers'], skills: ['cloudflare-worker'], tags: ['cloudflare-workers'] },
      architecture: { tsconfig: { compilerOptions: { types: ['@cloudflare/workers-types', 'node'] }, include: ['worker-configuration.d.ts'] }, eslintConfig: { ignores: ['**/.wrangler/**'] }, gitignore: { build: ['.wrangler/'], env: ['.dev.vars*', '!.dev.vars.example'] } },
      starter: { devDependencies: { '@cloudflare/workers-types': VERSIONS['@cloudflare/workers-types'] } },
    },
  },
  { id: 'runtime:expo-react-native', name: 'Expo / React Native', category: 'runtime', description: 'Hermes/Metro native mobile and web runtime via Expo.', provides: ['runtime:expo'], modeContributions: { 'ai-only': { tags: ['expo-runtime'] }, architecture: { gitignore: { build: ['.expo/'] } } } },
  { id: 'runtime:browser', name: 'Browser', category: 'runtime', description: 'Standard browser DOM runtime.', provides: ['runtime:browser'], modeContributions: { 'ai-only': { tags: ['browser'] }, architecture: { tsconfig: { compilerOptions: { lib: ['DOM', 'DOM.Iterable', 'ESNext'] } } } } },
  { id: 'runtime:bun', name: 'Bun', category: 'runtime', supportTier: 'experimental', description: 'Experimental Bun JavaScript runtime.', provides: ['runtime:bun'], modeContributions: { 'ai-only': { tags: ['bun-runtime'], guidance: ['Bun runtime is experimental; verify native module compatibility before deployment.'] } } },
  { id: 'runtime:deno', name: 'Deno', category: 'runtime', supportTier: 'experimental', description: 'Experimental Deno runtime.', provides: ['runtime:deno'], modeContributions: { 'ai-only': { tags: ['deno-runtime'], guidance: ['Deno runtime is experimental; verify npm compatibility and runtime permissions.'] } } },

  archPack('app-router-layered', 'App Router Layered', 'Next.js App Router UI and server boundaries with separated domain layers.', { rules: ['layered-architecture'] }),
  archPack('clean-layered', 'Clean Layered', 'Routes -> validators -> services -> repositories -> database layering.', { rules: ['layered-architecture'] }),
  archPack('feature-sliced', 'Feature-Sliced', 'Feature modules paired with shared UI, hooks, stores, and storage layers.', { rules: ['layered-architecture'] }),
  archPack('modular-monolith', 'Modular Monolith', 'Independent domain modules with explicit contracts.', { tier: 'generic', guidance: ['Keep cross-module imports restricted to each module public index.'] }),
  archPack('hexagonal', 'Hexagonal', 'Ports-and-adapters isolation of domain logic from IO.', { tier: 'generic', guidance: ['Keep domain core free of framework and database driver imports.'] }),
  archPack('minimal', 'Minimal', 'Neutral low-ceremony folder layout without opinionated policy constraints.'),
];

export const CORE_PACKS = indexPacks(CORE_PACK_LIST);
export const PACKS = CORE_PACKS;
