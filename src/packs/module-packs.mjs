/**
 * Testing and optional-module pack definitions.
 * @module packs/module-packs
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { indexPacks } from './core-packs.mjs';

const MODULE_PACK_LIST = [
  {
    id: 'testing:vitest',
    name: 'Vitest',
    category: 'testing',
    description: 'Fast ESM unit and integration testing with Vitest.',
    provides: ['testing', 'vitest'],
    modeContributions: {
      'ai-only': { rules: ['testing'], skills: ['testing'], tags: ['test:vitest'] },
      architecture: {
        vitestConfig: { enabled: true },
        qualityGates: [{ id: 'test', label: 'Test', script: 'test', command: '{{pm.run:test}}' }],
      },
      starter: {
        devDependencies: { vitest: VERSIONS.vitest },
        scripts: { test: 'vitest run' },
      },
    },
  },
  {
    id: 'testing:vitest-playwright',
    name: 'Vitest + Playwright',
    category: 'testing',
    description: 'Vitest unit/integration tests paired with Playwright browser E2E testing.',
    provides: ['testing', 'vitest', 'playwright'],
    conflictsWith: ['project-type:mobile-frontend'],
    modeContributions: {
      'ai-only': { rules: ['testing'], skills: ['testing'], tags: ['test:vitest-playwright'] },
      architecture: {
        directories: ['e2e'],
        vitestConfig: { enabled: true },
        gitignore: { testing: ['playwright-report/', 'test-results/'] },
        qualityGates: [
          { id: 'test', label: 'Test', script: 'test', command: '{{pm.run:test}}' },
          { id: 'e2e', label: 'E2E', script: 'test:e2e', command: '{{pm.run:test:e2e}}' },
        ],
      },
      starter: {
        devDependencies: { vitest: VERSIONS.vitest, '@playwright/test': VERSIONS['@playwright/test'] },
        scripts: { test: 'vitest run', 'test:e2e': 'playwright test' },
      },
    },
  },
  {
    id: 'testing:jest-expo',
    name: 'Jest + jest-expo',
    category: 'testing',
    description: 'Expo-configured Jest runner for React Native unit and component tests.',
    provides: ['testing', 'jest-expo'],
    modeContributions: {
      'ai-only': { rules: ['testing'], skills: ['testing'], tags: ['test:jest-expo'] },
      architecture: { qualityGates: [{ id: 'test', label: 'Test', script: 'test', command: '{{pm.run:test}}' }] },
      starter: {
        devDependencies: { jest: VERSIONS.jest, 'jest-expo': VERSIONS['jest-expo'], '@types/jest': VERSIONS['@types/jest'] },
        scripts: { test: 'jest' },
      },
    },
  },
  {
    id: 'testing:vitest-expo',
    name: 'Vitest (Expo)',
    category: 'testing',
    supportTier: 'experimental',
    description: 'Experimental Vitest configuration for Expo TypeScript modules.',
    provides: ['testing', 'vitest', 'vitest-expo'],
    modeContributions: {
      'ai-only': {
        rules: ['testing'],
        skills: ['testing'],
        tags: ['test:vitest-expo'],
        guidance: ['Vitest (Expo) is experimental; validate native modules via device/EAS tests.'],
      },
      architecture: {
        vitestConfig: { enabled: true, jsx: true, environment: 'node', aliasAt: true, include: ['tests/**/*.test.{ts,tsx}'] },
        qualityGates: [{ id: 'test', label: 'Test', script: 'test', command: '{{pm.run:test}}' }],
      },
      starter: {
        devDependencies: { vitest: VERSIONS.vitest },
        scripts: { test: 'vitest run' },
      },
    },
  },
  {
    id: 'testing:node-test',
    name: 'node:test',
    category: 'testing',
    description: 'Zero-dependency Node.js >=22 built-in test runner.',
    provides: ['testing', 'node-test'],
    modeContributions: {
      'ai-only': { rules: ['testing'], skills: ['testing'], tags: ['test:node-test'] },
      architecture: { qualityGates: [{ id: 'test', label: 'Test', script: 'test', command: '{{pm.run:test}}' }] },
      starter: { scripts: { test: 'node --test' } },
    },
  },
  {
    id: 'testing:pytest',
    name: 'pytest',
    category: 'testing',
    supportTier: 'generic',
    description: 'Generic pytest testing guidance and cache ignore configuration.',
    provides: ['testing', 'pytest'],
    modeContributions: {
      'ai-only': { rules: ['testing'], skills: ['testing'], tags: ['test:pytest'] },
      architecture: {
        gitignore: { testing: ['.pytest_cache/'] },
        qualityGates: [{ id: 'test', label: 'Test', script: null, command: 'pytest' }],
      },
    },
  },
  {
    id: 'module:ci',
    name: 'GitHub Actions CI',
    category: 'optional-modules',
    description: 'Continuous integration workflow running package-manager quality checks.',
    provides: ['module:ci'],
    modeContributions: {
      'ai-only': { tags: ['module:ci'] },
      architecture: { flags: { ci: true } },
    },
  },
  {
    id: 'module:figma',
    name: 'Figma MCP Design-to-Code',
    category: 'optional-modules',
    description: 'Figma MCP configuration and design-to-UI rules and skills.',
    provides: ['module:figma'],
    conflictsWith: ['project-type:dedicated-backend'],
    modeContributions: {
      'ai-only': { rules: ['figma'], skills: ['figma-design'], tags: ['module:figma'] },
      architecture: { flags: { figmaMcp: true } },
    },
  },
  {
    id: 'module:hono-routes',
    name: 'Hono API Route Adapter',
    category: 'optional-modules',
    description: 'Optional Hono route catch-all adapter inside fullstack Next.js apps.',
    provides: ['module:hono-routes', 'hono-backend'],
    requires: ['project-type:fullstack-web'],
    modeContributions: {
      'ai-only': { rules: ['hono'], skills: ['hono-api'], tags: ['module:hono-routes'] },
      architecture: { directories: ['src/app/api/hono'] },
      starter: { dependencies: { hono: VERSIONS.hono } },
    },
  },
  {
    id: 'module:hooks',
    name: 'Client Lifecycle Hooks',
    category: 'optional-modules',
    description: 'Safe non-blocking workspace lifecycle hook templates for supported clients.',
    provides: ['module:hooks'],
    modeContributions: {
      'ai-only': { tags: ['module:hooks'] },
      architecture: { flags: { hooks: true } },
    },
  },
  {
    id: 'module:mmkv',
    name: 'React Native MMKV Storage',
    category: 'optional-modules',
    description: 'Fast synchronous key-value mobile persistence via MMKV and Nitro Modules.',
    provides: ['module:mmkv'],
    modeContributions: {
      'ai-only': {
        tags: ['module:mmkv'],
        guidance: ['Use MMKV only for non-sensitive fast persistence; never store secrets or tokens in MMKV.'],
      },
      architecture: { directories: ['src/storage'] },
      starter: {
        dependencies: {
          'react-native-mmkv': VERSIONS['react-native-mmkv'],
          'react-native-nitro-modules': VERSIONS['react-native-nitro-modules'],
        },
      },
    },
  },
  {
    id: 'module:secure-store',
    name: 'Expo SecureStore',
    category: 'optional-modules',
    description: 'Encrypted OS keychain/keystore secret storage for Expo mobile apps.',
    provides: ['module:secure-store'],
    modeContributions: {
      'ai-only': {
        tags: ['module:secure-store'],
        guidance: ['Use Expo SecureStore for sensitive tokens, keys, and session credentials.'],
      },
      architecture: { directories: ['src/storage'] },
      starter: {
        dependencies: { 'expo-secure-store': VERSIONS['expo-secure-store'] },
      },
    },
  },
  {
    id: 'module:layered-250',
    name: '250-Line Modularity Policy',
    category: 'optional-modules',
    description: 'Enforces the 250-physical-line ceiling across handwritten source files.',
    provides: ['module:layered-250'],
    modeContributions: {
      'ai-only': { rules: ['max-250-lines'], tags: ['module:layered-250'] },
      architecture: { eslintConfig: { enforce250Lines: true } },
    },
  },
];

export const MODULE_PACKS = indexPacks(MODULE_PACK_LIST);
export const PACKS = MODULE_PACKS;
