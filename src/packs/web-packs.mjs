/**
 * Web frontend and fullstack-web pack definitions.
 * @module packs/web-packs
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { indexPacks } from './core-packs.mjs';

const WEB_VITEST_DEPS = Object.freeze({
  jsdom: VERSIONS.jsdom,
  '@testing-library/react': VERSIONS['@testing-library/react'],
  '@testing-library/dom': VERSIONS['@testing-library/dom'],
});

const WEB_CONFLICTS = ['framework:expo', 'project-type:dedicated-backend'];

function nextjsArchitecture() {
  return {
    directories: ['src/lib'],
    tsconfig: {
      compilerOptions: {
        target: 'ES2017', lib: ['dom', 'dom.iterable', 'esnext'], allowJs: true,
        jsx: 'react-jsx', incremental: true, plugins: [{ name: 'next' }], paths: { '@/*': ['./src/*'] },
      },
      include: ['next-env.d.ts', '**/*.ts', '**/*.tsx', '.next/types/**/*.ts'],
      exclude: ['node_modules'],
    },
    eslintConfig: { ignores: ['**/.next/**'], usesNextFlatPreset: true },
    vitestConfig: { jsx: true, environment: 'jsdom', aliasAt: true, include: ['tests/**/*.test.{ts,tsx}'] },
    gitignore: { build: ['.next/'] },
    envVars: [{ key: 'NEXT_PUBLIC_API_BASE_URL', defaultValue: '', comment: 'Public API base URL exposed to Next.js client bundles', group: 'app', targets: ['dotenv'] }],
    qualityGates: [{ id: 'build', label: 'Build', script: 'build', command: '{{pm.run:build}}' }],
  };
}

function nextjsStarter(extraDeps = {}) {
  return {
    dependencies: {
      next: VERSIONS.next, react: VERSIONS.react, 'react-dom': VERSIONS['react-dom'],
      'react-hook-form': VERSIONS['react-hook-form'], '@hookform/resolvers': VERSIONS['@hookform/resolvers'], ...extraDeps,
    },
    devDependencies: {
      '@types/react': VERSIONS['@types/react'], '@types/react-dom': VERSIONS['@types/react-dom'], 'eslint-config-next': VERSIONS['eslint-config-next'],
    },
    vitestDevDependencies: WEB_VITEST_DEPS,
    scripts: { dev: 'next dev', build: 'next build', start: 'next start' },
  };
}

function stylingPack(slug, name, description, { rules = [], directories = [], starter } = {}) {
  return {
    id: `styling:${slug}`, name, category: 'styling', description,
    provides: ['styling', slug], conflictsWith: WEB_CONFLICTS,
    modeContributions: {
      'ai-only': { rules, tags: [slug] },
      ...(directories.length ? { architecture: { directories } } : {}),
      ...(starter ? { starter } : {}),
    },
  };
}

function statePack(slug, name, dependencies = {}, { extraProvides = [], rules = [] } = {}) {
  return {
    id: `state-management:${slug}`, name, category: 'state-management', description: `${name} client state management.`,
    provides: ['state-management', ...extraProvides],
    modeContributions: { 'ai-only': { rules, tags: [`state:${slug}`] }, ...(Object.keys(dependencies).length ? { starter: { dependencies } } : {}) },
  };
}

function serverStatePack(slug, name, dependencies = {}, { requires = [], rules = [] } = {}) {
  return {
    id: `server-state:${slug}`, name, category: 'server-state', description: `${name} client-side server state and data fetching.`,
    provides: ['server-state'], requires,
    modeContributions: { 'ai-only': { rules, tags: [`server-state:${slug}`] }, ...(Object.keys(dependencies).length ? { starter: { dependencies } } : {}) },
  };
}

const WEB_PACK_LIST = [
  {
    id: 'framework:nextjs', name: 'Next.js', category: 'framework',
    description: 'Next.js 16 App Router with React 19 and Server Components.',
    provides: ['web-ui', 'nextjs-family', 'react'],
    modeContributions: {
      'ai-only': { rules: ['nextjs'], skills: ['react-development', 'api-integration'], docs: ['web-setup'] },
      architecture: nextjsArchitecture(), starter: nextjsStarter(),
    },
  },
  {
    id: 'framework:nextjs-hono', name: 'Next.js + Hono', category: 'framework',
    description: 'Next.js 16 App Router paired with Hono API routes.',
    provides: ['web-ui', 'nextjs-family', 'react', 'hono-backend'],
    modeContributions: {
      'ai-only': { rules: ['nextjs', 'hono'], skills: ['react-development', 'api-integration', 'hono-api'], docs: ['web-setup'] },
      architecture: nextjsArchitecture(), starter: nextjsStarter({ hono: VERSIONS.hono }),
    },
  },
  {
    id: 'framework:react-vite', name: 'React + Vite', category: 'framework',
    description: 'React 19 SPA powered by Vite 6 and TypeScript path aliases.',
    provides: ['web-ui', 'vite', 'react'],
    modeContributions: {
      'ai-only': { rules: ['react-vite'], skills: ['react-development', 'api-integration'], docs: ['web-setup'] },
      architecture: {
        directories: ['src/lib'],
        tsconfig: { compilerOptions: { target: 'ES2022', lib: ['ES2022', 'DOM', 'DOM.Iterable'], jsx: 'react-jsx', paths: { '@/*': ['./src/*'] } }, include: ['src', 'tests', 'vite.config.ts'] },
        vitestConfig: { jsx: true, environment: 'jsdom', aliasAt: true, include: ['tests/**/*.test.{ts,tsx}'] },
        gitignore: { build: ['dist/'] },
        envVars: [{ key: 'VITE_API_BASE_URL', defaultValue: '', comment: 'Public API base URL for Vite client', group: 'app', targets: ['dotenv'] }],
        qualityGates: [{ id: 'build', label: 'Build', script: 'build', command: '{{pm.run:build}}' }],
      },
      starter: {
        dependencies: { react: VERSIONS.react, 'react-dom': VERSIONS['react-dom'] },
        devDependencies: {
          vite: VERSIONS.vite, '@vitejs/plugin-react': VERSIONS['@vitejs/plugin-react'],
          'vite-tsconfig-paths': VERSIONS['vite-tsconfig-paths'], '@types/react': VERSIONS['@types/react'], '@types/react-dom': VERSIONS['@types/react-dom'],
        },
        vitestDevDependencies: WEB_VITEST_DEPS,
        scripts: { dev: 'vite', build: 'vite build', preview: 'vite preview' },
      },
    },
  },
  stylingPack('tailwind-v4', 'Tailwind CSS v4', 'CSS-first Tailwind v4 with @theme semantic design tokens.', {
    rules: ['tailwind-v4'],
    starter: {
      devDependencies: { tailwindcss: VERSIONS.tailwindcss, '@tailwindcss/postcss': VERSIONS['@tailwindcss/postcss'], postcss: VERSIONS.postcss },
      viteDevDependencies: { '@tailwindcss/vite': VERSIONS['@tailwindcss/vite'] },
    },
  }),
  stylingPack('css-modules', 'CSS Modules', 'Scoped component CSS Modules with centralized design variables.', { directories: ['src/styles'] }),
  stylingPack('vanilla-css', 'Vanilla CSS', 'Standard CSS stylesheets with custom properties.', { directories: ['src/styles'] }),
  {
    id: 'ui-library:shadcn-ui', name: 'shadcn/ui', category: 'ui-library',
    description: 'Accessible composable UI components with CVA, clsx, tailwind-merge, and Lucide.',
    provides: ['ui-library', 'shadcn-ui'], conflictsWith: WEB_CONFLICTS,
    modeContributions: {
      'ai-only': { rules: ['shadcn-ui'], tags: ['shadcn-ui'] },
      architecture: { directories: ['src/components/ui', 'src/lib'] },
      starter: {
        dependencies: { clsx: VERSIONS.clsx, 'tailwind-merge': VERSIONS['tailwind-merge'], 'class-variance-authority': VERSIONS['class-variance-authority'], 'lucide-react': VERSIONS['lucide-react'] },
        scripts: { 'ui:add': '{{pm.dlx:shadcn add}}' },
      },
    },
  },
  {
    id: 'ui-library:radix', name: 'Radix Primitives', category: 'ui-library',
    description: 'Unstyled accessible Radix UI primitives and Lucide icons.',
    provides: ['ui-library', 'radix'], conflictsWith: WEB_CONFLICTS,
    modeContributions: {
      'ai-only': { tags: ['radix'] },
      architecture: { directories: ['src/components/ui'] },
      starter: { dependencies: { '@radix-ui/react-slot': '^1.1.2', 'lucide-react': VERSIONS['lucide-react'] } },
    },
  },
  statePack('zustand', 'Zustand', { zustand: VERSIONS.zustand }, { rules: ['zustand'] }),
  statePack('redux-toolkit', 'Redux Toolkit', { '@reduxjs/toolkit': '^2.6.0', 'react-redux': '^9.2.0' }, { extraProvides: ['redux-toolkit'] }),
  statePack('jotai', 'Jotai', { jotai: '^2.12.0' }),
  statePack('context', 'React Context'),
  serverStatePack('tanstack-query', 'TanStack Query', { '@tanstack/react-query': VERSIONS['@tanstack/react-query'] }, { rules: ['tanstack-query'] }),
  serverStatePack('swr', 'SWR', { swr: '^2.3.2' }),
  serverStatePack('rtk-query', 'RTK Query', {}, { requires: ['state-management:redux-toolkit'] }),
  serverStatePack('fetch-native', 'Native Fetch'),
  {
    id: 'deployment:vercel', name: 'Vercel', category: 'deployment', description: 'Vercel web deployment target.',
    provides: ['deployment', 'vercel'],
    modeContributions: { 'ai-only': { tags: ['deploy:vercel'] }, architecture: { gitignore: { build: ['.vercel/'] } } },
  },
  {
    id: 'deployment:opennext-cloudflare', name: 'OpenNext Cloudflare', category: 'deployment',
    description: 'OpenNext adapter deploying Next.js apps to Cloudflare Workers.',
    provides: ['deployment', 'cloudflare'], requires: ['nextjs-family'],
    modeContributions: {
      'ai-only': { rules: ['cloudflare-workers'], skills: ['cloudflare-worker'], tags: ['deploy:opennext-cloudflare'] },
      architecture: {
        tsconfig: { include: ['worker-configuration.d.ts'] },
        eslintConfig: { ignores: ['**/.open-next/**', '**/.wrangler/**'] },
        gitignore: { build: ['.open-next/', '.wrangler/'], env: ['.dev.vars*', '!.dev.vars.example'] },
      },
      starter: {
        dependencies: { '@opennextjs/cloudflare': VERSIONS['@opennextjs/cloudflare'] },
        devDependencies: { wrangler: VERSIONS.wrangler },
        scripts: {
          preview: 'opennextjs-cloudflare build && opennextjs-cloudflare preview',
          deploy: 'opennextjs-cloudflare build && opennextjs-cloudflare deploy',
          'cf:types': 'wrangler types',
        },
      },
    },
  },
];

export const WEB_PACKS = indexPacks(WEB_PACK_LIST);
export const PACKS = WEB_PACKS;
