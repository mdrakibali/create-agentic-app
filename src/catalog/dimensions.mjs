/**
 * Composable 15-dimension stack option catalog and capability tiers.
 * @module catalog/dimensions
 */

/**
 * Ordered list of all 15 configurable stack profile dimensions.
 */
export const DIMENSION_KEYS = Object.freeze([
  'language',
  'runtime',
  'framework',
  'architecture',
  'styling',
  'uiLibrary',
  'stateManagement',
  'serverState',
  'database',
  'databaseProvider',
  'orm',
  'auth',
  'testing',
  'deployment',
  'packageManager',
]);

function opt(id, label, tier = 'verified') {
  return Object.freeze({
    id,
    label,
    tier,
  });
}

/**
 * Allowed options and support tiers ('verified' | 'experimental' | 'generic') per dimension.
 */
export const DIMENSION_CATALOG = Object.freeze({
  language: Object.freeze([
    opt('typescript', 'TypeScript', 'verified'),
    opt('javascript', 'JavaScript', 'verified'),
    opt('python', 'Python', 'generic'),
    opt('go', 'Go', 'generic'),
    opt('rust', 'Rust', 'generic'),
    opt('custom', 'Custom', 'generic'),
  ]),
  runtime: Object.freeze([
    opt('node', 'Node.js', 'verified'),
    opt('cloudflare-workers', 'Cloudflare Workers', 'verified'),
    opt('expo-react-native', 'Expo / React Native', 'verified'),
    opt('browser', 'Browser', 'verified'),
    opt('bun', 'Bun', 'experimental'),
    opt('deno', 'Deno', 'experimental'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  framework: Object.freeze([
    opt('nextjs', 'Next.js', 'verified'),
    opt('nextjs-hono', 'Next.js + Hono', 'verified'),
    opt('react-vite', 'React + Vite', 'verified'),
    opt('expo', 'Expo', 'verified'),
    opt('hono', 'Hono', 'verified'),
    opt('express', 'Express', 'verified'),
    opt('fastify', 'Fastify', 'generic'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  architecture: Object.freeze([
    opt('app-router-layered', 'App Router Layered', 'verified'),
    opt('clean-layered', 'Clean Layered', 'verified'),
    opt('feature-sliced', 'Feature-Sliced', 'verified'),
    opt('modular-monolith', 'Modular Monolith', 'generic'),
    opt('hexagonal', 'Hexagonal', 'generic'),
    opt('minimal', 'Minimal', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  styling: Object.freeze([
    opt('tailwind-v4', 'Tailwind CSS v4', 'verified'),
    opt('nativewind-v5', 'NativeWind v5', 'experimental'),
    opt('css-modules', 'CSS Modules', 'verified'),
    opt('vanilla-css', 'Vanilla CSS', 'verified'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  uiLibrary: Object.freeze([
    opt('shadcn-ui', 'shadcn/ui', 'verified'),
    opt('radix', 'Radix Primitives', 'verified'),
    opt('react-native-primitives', 'React Native Primitives', 'verified'),
    opt('react-native-paper', 'React Native Paper', 'verified'),
    opt('unistyles-v3', 'Unistyles v3', 'experimental'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  stateManagement: Object.freeze([
    opt('zustand', 'Zustand', 'verified'),
    opt('redux-toolkit', 'Redux Toolkit', 'verified'),
    opt('jotai', 'Jotai', 'verified'),
    opt('context', 'React Context', 'verified'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  serverState: Object.freeze([
    opt('tanstack-query', 'TanStack Query', 'verified'),
    opt('swr', 'SWR', 'verified'),
    opt('rtk-query', 'RTK Query', 'verified'),
    opt('fetch-native', 'Native Fetch', 'verified'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  database: Object.freeze([
    opt('postgresql', 'PostgreSQL', 'verified'),
    opt('sqlite', 'SQLite', 'verified'),
    opt('mysql', 'MySQL', 'verified'),
    opt('mongodb', 'MongoDB', 'generic'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  databaseProvider: Object.freeze([
    opt('neon', 'Neon', 'verified'),
    opt('cloudflare-d1', 'Cloudflare D1', 'verified'),
    opt('supabase', 'Supabase', 'verified'),
    opt('local-postgres', 'Local PostgreSQL', 'verified'),
    opt('local-sqlite', 'Local SQLite', 'verified'),
    opt('turso', 'Turso (libSQL)', 'verified'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  orm: Object.freeze([
    opt('drizzle', 'Drizzle ORM', 'verified'),
    opt('drizzle-rc', 'Drizzle ORM (RC)', 'experimental'),
    opt('prisma', 'Prisma', 'verified'),
    opt('kysely', 'Kysely', 'verified'),
    opt('raw-sql', 'Raw SQL', 'verified'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  auth: Object.freeze([
    opt('better-auth', 'Better Auth', 'verified'),
    opt('clerk', 'Clerk', 'verified'),
    opt('supabase-auth', 'Supabase Auth', 'verified'),
    opt('authjs', 'Auth.js', 'experimental'),
    opt('jwt-custom', 'Custom JWT', 'generic'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  testing: Object.freeze([
    opt('vitest-playwright', 'Vitest + Playwright', 'verified'),
    opt('vitest', 'Vitest', 'verified'),
    opt('jest-expo', 'Jest + jest-expo', 'verified'),
    opt('vitest-expo', 'Vitest (Expo)', 'experimental'),
    opt('node-test', 'node:test', 'verified'),
    opt('pytest', 'pytest', 'generic'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  deployment: Object.freeze([
    opt('opennext-cloudflare', 'OpenNext Cloudflare', 'verified'),
    opt('cloudflare-workers', 'Cloudflare Workers', 'verified'),
    opt('vercel', 'Vercel', 'verified'),
    opt('eas', 'Expo Application Services (EAS)', 'verified'),
    opt('node-docker', 'Node.js + Docker', 'verified'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
  packageManager: Object.freeze([
    opt('npm', 'npm', 'verified'),
    opt('pnpm', 'pnpm', 'verified'),
    opt('yarn', 'Yarn', 'verified'),
    opt('bun', 'Bun', 'verified'),
    opt('none', 'None', 'verified'),
    opt('custom', 'Custom', 'generic'),
  ]),
});

const EMPTY_CHOICES = Object.freeze([]);

/**
 * Lists allowed option entries for a dimension.
 *
 * @param {string} dim Dimension key.
 * @returns {readonly { id: string, label: string, tier: string }[]} Frozen option list.
 */
export function listDimensionChoices(dim) {
  if (typeof dim !== 'string' || !Object.hasOwn(DIMENSION_CATALOG, dim)) {
    return EMPTY_CHOICES;
  }
  return DIMENSION_CATALOG[dim];
}

/**
 * Looks up a single dimension option by dimension key and option ID.
 *
 * @param {string} dim Dimension key.
 * @param {string} value Option identifier.
 * @returns {{ id: string, label: string, tier: string } | null} Matching option or null.
 */
export function getDimensionOption(dim, value) {
  if (typeof value !== 'string') {
    return null;
  }
  const choices = listDimensionChoices(dim);
  return choices.find((entry) => entry.id === value) ?? null;
}

/**
 * Checks whether a value is valid for the given dimension.
 *
 * @param {string} dim Dimension key.
 * @param {unknown} value Candidate option identifier.
 * @returns {boolean} True when valid.
 */
export function isValidDimensionValue(dim, value) {
  return getDimensionOption(dim, value) !== null;
}
