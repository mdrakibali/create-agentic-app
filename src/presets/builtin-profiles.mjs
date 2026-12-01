import { SUPPORTED_CLIENTS } from '../catalog/clients.mjs';
import { DIMENSION_KEYS } from '../catalog/dimensions.mjs';
import { normalizeProjectType } from '../catalog/project-types.mjs';

const freeze = Object.freeze;

/** Supported boolean optional module flags across profiles and resolved configs. */
export const OPTIONAL_MODULE_KEYS = freeze([
  'ci',
  'figmaMcp',
  'hooks',
  'pathScopedRules',
  'experimental',
  'honoAdapter',
  'playwright',
  'mmkv',
  'secureStore',
]);

/** Neutral 15-dimension baseline imposing zero opinionated stack choices. */
export const NEUTRAL_DIMENSIONS = freeze({
  language: 'typescript',
  runtime: 'node',
  framework: 'none',
  architecture: 'minimal',
  styling: 'none',
  uiLibrary: 'none',
  stateManagement: 'none',
  serverState: 'none',
  database: 'none',
  databaseProvider: 'none',
  orm: 'none',
  auth: 'none',
  testing: 'node-test',
  deployment: 'none',
  packageManager: 'npm',
});

export const DEFAULT_OPTIONAL_MODULES = freeze({
  ci: false,
  figmaMcp: false,
  hooks: false,
  pathScopedRules: false,
  experimental: false,
  honoAdapter: false,
  playwright: false,
  mmkv: false,
  secureStore: false,
});

function dims(overrides) {
  return freeze({ ...NEUTRAL_DIMENSIONS, ...overrides });
}

const PERSONAL_BY_TYPE = freeze({
  'web-frontend': freeze({
    dimensions: dims({
      framework: 'nextjs',
      architecture: 'app-router-layered',
      styling: 'tailwind-v4',
      uiLibrary: 'shadcn-ui',
      stateManagement: 'zustand',
      serverState: 'tanstack-query',
      testing: 'vitest-playwright',
      deployment: 'opennext-cloudflare',
    }),
    optionalModules: freeze({ playwright: true }),
  }),
  'mobile-frontend': freeze({
    dimensions: dims({
      runtime: 'expo-react-native',
      framework: 'expo',
      architecture: 'feature-sliced',
      styling: 'nativewind-v5',
      uiLibrary: 'react-native-primitives',
      stateManagement: 'zustand',
      serverState: 'tanstack-query',
      testing: 'vitest',
      deployment: 'eas',
    }),
    optionalModules: freeze({ mmkv: true, secureStore: true, experimental: true }),
  }),
  'dedicated-backend': freeze({
    dimensions: dims({
      runtime: 'cloudflare-workers',
      framework: 'hono',
      architecture: 'clean-layered',
      database: 'postgresql',
      databaseProvider: 'neon',
      orm: 'drizzle',
      auth: 'better-auth',
      testing: 'vitest',
      deployment: 'cloudflare-workers',
    }),
  }),
  'fullstack-web': freeze({
    dimensions: dims({
      runtime: 'cloudflare-workers',
      framework: 'nextjs-hono',
      architecture: 'app-router-layered',
      styling: 'tailwind-v4',
      uiLibrary: 'shadcn-ui',
      stateManagement: 'zustand',
      serverState: 'tanstack-query',
      database: 'postgresql',
      databaseProvider: 'neon',
      orm: 'drizzle',
      auth: 'better-auth',
      testing: 'vitest-playwright',
      deployment: 'opennext-cloudflare',
    }),
    optionalModules: freeze({ honoAdapter: true, playwright: true }),
  }),
});

/** Built-in profile presets ('personal' opinionated defaults and 'minimal' neutral baseline). */
export const BUILTIN_PROFILES = freeze({
  personal: freeze({
    name: 'personal',
    label: 'Personal',
    description:
      'Opinionated TypeScript, Next.js/Expo/Hono, Tailwind/NativeWind, Drizzle, Neon, Better Auth, and Cloudflare defaults.',
    builtin: true,
    generationMode: 'architecture',
    clients: freeze([...SUPPORTED_CLIENTS]),
    packageManager: 'npm',
    conventions: freeze({ maxFileLines: 250, strictTypeScript: true, disallowAny: true }),
    optionalModules: freeze({
      ci: true,
      figmaMcp: false,
      hooks: false,
      pathScopedRules: true,
      experimental: false,
    }),
    defaults: NEUTRAL_DIMENSIONS,
    byProjectType: PERSONAL_BY_TYPE,
  }),
  minimal: freeze({
    name: 'minimal',
    label: 'Minimal',
    description:
      'Neutral defaults without opinionated frameworks, styling, databases, auth, or strict line-count conventions.',
    builtin: true,
    generationMode: 'architecture',
    clients: freeze([...SUPPORTED_CLIENTS]),
    packageManager: 'npm',
    conventions: freeze({ maxFileLines: null, strictTypeScript: true, disallowAny: false }),
    optionalModules: freeze({
      ci: false,
      figmaMcp: false,
      hooks: false,
      pathScopedRules: false,
      experimental: false,
    }),
    defaults: NEUTRAL_DIMENSIONS,
    byProjectType: freeze({}),
  }),
});

/** Returns frozen metadata objects for all built-in profiles. */
export function listBuiltinProfiles() {
  return Object.values(BUILTIN_PROFILES);
}

/** Looks up a built-in profile by name, returning null when unknown. */
export function getBuiltinProfile(name) {
  if (typeof name !== 'string') return null;
  const key = name.trim().toLowerCase();
  return Object.hasOwn(BUILTIN_PROFILES, key) ? BUILTIN_PROFILES[key] : null;
}

function overlayDimensionFields(target, source) {
  if (!source || typeof source !== 'object') return;
  for (const key of DIMENSION_KEYS) {
    if (source[key] !== undefined) target[key] = source[key];
  }
}

/** Resolves baseline dimensions, clients, conventions, and optional modules for a project type. */
export function applyProfileDefaults(projectType, profileObj) {
  const normalizedType = normalizeProjectType(projectType);
  const profile = profileObj ?? BUILTIN_PROFILES.personal;
  const ptConfig = normalizedType ? profile.byProjectType?.[normalizedType] : undefined;

  const dimensions = { ...NEUTRAL_DIMENSIONS };
  if (profile.packageManager !== undefined) {
    dimensions.packageManager = profile.packageManager;
  }
  overlayDimensionFields(dimensions, profile.defaults);
  overlayDimensionFields(dimensions, profile.dimensions);
  if (ptConfig) {
    overlayDimensionFields(dimensions, ptConfig.dimensions);
    overlayDimensionFields(dimensions, ptConfig);
  }

  return {
    name: profile.name ?? 'custom',
    generationMode: ptConfig?.generationMode ?? profile.generationMode ?? 'architecture',
    clients: [...(ptConfig?.clients ?? profile.clients ?? SUPPORTED_CLIENTS)],
    dimensions,
    optionalModules: {
      ...DEFAULT_OPTIONAL_MODULES,
      ...(profile.optionalModules || {}),
      ...(ptConfig?.optionalModules || {}),
    },
    conventions: {
      maxFileLines: null,
      strictTypeScript: true,
      disallowAny: false,
      ...(profile.conventions || {}),
      ...(ptConfig?.conventions || {}),
    },
    customTechnologies: [
      ...(Array.isArray(profile.customTechnologies) ? profile.customTechnologies : []),
      ...(Array.isArray(ptConfig?.customTechnologies) ? ptConfig.customTechnologies : []),
    ],
  };
}
