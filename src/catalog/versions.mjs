/**
 * Pinned semver dependency versions and package manager command adapters.
 * @module catalog/versions
 */

/**
 * Deterministic semver dependency catalog (zero unpinned 'latest' tags).
 */
export const VERSIONS = Object.freeze({
  typescript: '^5.9.0',
  eslint: '^9.0.0',
  '@eslint/js': '^9.0.0',
  'typescript-eslint': '^8.0.0',
  prettier: '^3.0.0',
  zod: '^4.0.0',
  '@types/node': '^22.0.0',
  dotenv: '^17.0.0',

  next: '^16.0.0',
  react: '^19.2.0',
  'react-dom': '^19.2.0',
  '@types/react': '^19.0.0',
  '@types/react-dom': '^19.0.0',
  'eslint-config-next': '^16.0.0',
  '@opennextjs/cloudflare': '^1.0.0',

  vite: '^6.0.0',
  '@vitejs/plugin-react': '^4.3.4',
  'vite-tsconfig-paths': '^5.1.4',

  tailwindcss: '^4.0.0',
  '@tailwindcss/postcss': '^4.0.0',
  '@tailwindcss/vite': '^4.0.0',
  postcss: '^8.0.0',
  mobileTailwindcss: '4.1.12',
  mobileTailwindcssPostcss: '4.1.12',

  'lucide-react': '^0.468.0',
  'class-variance-authority': '^0.7.1',
  clsx: '^2.1.0',
  'tailwind-merge': '^3.0.0',

  zustand: '^5.0.0',
  '@tanstack/react-query': '^5.0.0',
  'react-hook-form': '^7.0.0',
  '@hookform/resolvers': '^5.0.0',

  expo: '~57.0.22',
  mobileReact: '19.2.3',
  reactNative: '0.86.3',
  'react-native': '0.86.3',
  'react-native-web': '^0.21.0',
  'expo-router': '~57.0.10',
  'expo-linking': '~57.0.13',
  'expo-constants': '~57.0.22',
  'expo-status-bar': '~57.0.1',
  'expo-secure-store': '~57.0.1',
  'expo-system-ui': '~57.0.2',
  'expo-dev-client': '~57.0.0',
  'react-native-screens': '~4.26.0',
  'react-native-safe-area-context': '~5.4.0',
  nativewind: '5.0.0-rc.0',
  'react-native-css': '3.1.0-rc.0',
  'react-native-reanimated': '4.5.1',
  'react-native-worklets': '0.10.1',
  lightningcss: '1.30.1',
  'react-native-mmkv': '^4.3.0',
  'react-native-nitro-modules': '^0.37.0',

  hono: '^4.0.0',
  express: '^5.1.0',
  '@types/express': '^5.0.0',
  wrangler: '^4.0.0',
  '@cloudflare/workers-types': '^4.0.0',

  'drizzle-orm': '^0.45.1',
  'drizzle-kit': '^0.31.1',
  'drizzle-orm-rc': '^1.0.0-rc.0',
  'drizzle-kit-rc': '^1.0.0-rc.0',
  '@prisma/client': '^6.4.0',
  prisma: '^6.4.0',
  kysely: '^0.27.5',
  '@neondatabase/serverless': '^1.0.0',
  pg: '^8.14.0',
  '@types/pg': '^8.11.0',
  postgres: '^3.4.5',
  'better-sqlite3': '^11.8.1',
  '@types/better-sqlite3': '^7.6.13',
  '@libsql/client': '^0.14.0',
  'better-auth': '^1.5.0',
  '@clerk/nextjs': '^6.11.0',
  '@supabase/supabase-js': '^2.48.0',
  'next-auth': '^5.0.0-beta.25',
  jose: '^6.0.0',

  vitest: '^3.2.0',
  jsdom: '^26.0.0',
  '@testing-library/react': '^16.0.0',
  '@testing-library/dom': '^10.4.0',
  '@playwright/test': '^1.50.0',
  jest: '^29.7.0',
  'jest-expo': '~57.0.0',
  '@types/jest': '^29.5.14',
});

function formatCommand(prefix, bin, args = '') {
  const extra = typeof args === 'string' ? args.trim() : '';
  return extra ? `${prefix} ${bin} ${extra}` : `${prefix} ${bin}`;
}

function createPmAdapter({ id, lockfile, install, ciInstall, runPrefix, execPrefix, dlxPrefix }) {
  return Object.freeze({
    id,
    lockfile,
    install,
    ciInstall,
    run(script) {
      return `${runPrefix} ${script}`;
    },
    exec(bin, args = '') {
      return formatCommand(execPrefix, bin, args);
    },
    dlx(bin, args = '') {
      return formatCommand(dlxPrefix, bin, args);
    },
  });
}

/**
 * Command adapters for supported JavaScript/TypeScript package managers.
 */
export const PM_ADAPTERS = Object.freeze({
  npm: createPmAdapter({
    id: 'npm',
    lockfile: 'package-lock.json',
    install: 'npm install',
    ciInstall: 'npm ci',
    runPrefix: 'npm run',
    execPrefix: 'npm exec --',
    dlxPrefix: 'npx',
  }),
  pnpm: createPmAdapter({
    id: 'pnpm',
    lockfile: 'pnpm-lock.yaml',
    install: 'pnpm install',
    ciInstall: 'pnpm install --frozen-lockfile',
    runPrefix: 'pnpm run',
    execPrefix: 'pnpm exec',
    dlxPrefix: 'pnpm dlx',
  }),
  yarn: createPmAdapter({
    id: 'yarn',
    lockfile: 'yarn.lock',
    install: 'yarn install',
    ciInstall: 'yarn install --immutable',
    runPrefix: 'yarn run',
    execPrefix: 'yarn exec',
    dlxPrefix: 'yarn dlx',
  }),
  bun: createPmAdapter({
    id: 'bun',
    lockfile: 'bun.lock',
    install: 'bun install',
    ciInstall: 'bun install --frozen-lockfile',
    runPrefix: 'bun run',
    execPrefix: 'bun run',
    dlxPrefix: 'bunx',
  }),
});
