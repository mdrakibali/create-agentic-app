import { SUPPORTED_CLIENTS } from '../catalog/clients.mjs';
import { DIMENSION_KEYS } from '../catalog/dimensions.mjs';
import { normalizeProjectType } from '../catalog/project-types.mjs';

/**
 * Supported boolean optional module flags across profiles and resolved configs.
 */
export const OPTIONAL_MODULE_KEYS = Object.freeze([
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

/**
 * Neutral 15-dimension baseline imposing zero opinionated framework, UI, or DB choices.
 */
export const NEUTRAL_DIMENSIONS = Object.freeze({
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

export const DEFAULT_OPTIONAL_MODULES = Object.freeze({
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
  return Object.freeze({ ...NEUTRAL_DIMENSIONS, ...overrides });
}

/**
 * Built-in profile presets ('personal' opinionated defaults and 'minimal' neutral baseline).
 */
export const BUILTIN_PROFILES = Object.freeze({
  personal: Object.freeze({
    name: 'personal',
    label: 'Personal',
    description:
      'Opinionated TypeScript, Next.js/Expo/Hono, Tailwind/NativeWind, Drizzle, Neon, Better Auth, and Cloudflare defaults.',
    builtin: true,
    generationMode: 'architecture',
    clients: Object.freeze([...SUPPORTED_CLIENTS]),
    packageManager: 'npm',
    conventions: Object.freeze({
      maxFileLines: 250,
      strictTypeScript: true,
      disallowAny: true,
    }),
    optionalModules: Object.freeze({
      ci: true,
      figmaMcp: false,
      hooks: false,
      pathScopedRules: true,
      experimental: false,
    }),
    defaults: NEUTRAL_DIMENSIONS,
    byProjectType: Object.freeze({
      'web-frontend': Object.freeze({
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
        optionalModules: Object.freeze({ playwright: true }),
      }),
      'mobile-frontend': Object.freeze({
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
        optionalModules: Object.freeze({
          mmkv: true,
          secureStore: true,
          experimental: true,
        }),
      }),
      'dedicated-backend': Object.freeze({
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
      'fullstack-web': Object.freeze({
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
        optionalModules: Object.freeze({
          honoAdapter: true,
          playwright: true,
        }),
      }),
    }),
  }),
  minimal: Object.freeze({
    name: 'minimal',
    label: 'Minimal',
    description:
      'Neutral defaults without opinionated frameworks, styling, databases, auth, or strict line-count conventions.',
    builtin: true,
    generationMode: 'architecture',
    clients: Object.freeze([...SUPPORTED_CLIENTS]),
    packageManager: 'npm',
    conventions: Object.freeze({
      maxFileLines: null,
      strictTypeScript: true,
      disallowAny: false,
    }),
    optionalModules: Object.freeze({
      ci: false,
      figmaMcp: false,
      hooks: false,
      pathScopedRules: false,
      experimental: false,
    }),
    defaults: NEUTRAL_DIMENSIONS,
    byProjectType: Object.freeze({}),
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

/**
 * Resolves baseline dimensions, clients, conventions, and optional modules for a project type.
 */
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

  const optionalModules = {
    ...DEFAULT_OPTIONAL_MODULES,
    ...(profile.optionalModules || {}),
    ...(ptConfig?.optionalModules || {}),
  };

  const conventions = {
    maxFileLines: null,
    strictTypeScript: true,
    disallowAny: false,
    ...(profile.conventions || {}),
    ...(ptConfig?.conventions || {}),
  };

  const clients = [...(ptConfig?.clients ?? profile.clients ?? SUPPORTED_CLIENTS)];
  const generationMode = ptConfig?.generationMode ?? profile.generationMode ?? 'architecture';
  const customTechnologies = [
    ...(Array.isArray(profile.customTechnologies) ? profile.customTechnologies : []),
    ...(Array.isArray(ptConfig?.customTechnologies) ? ptConfig.customTechnologies : []),
  ];

  return {
    name: profile.name ?? 'custom',
    generationMode,
    clients,
    dimensions,
    optionalModules,
    conventions,
    customTechnologies,
  };
}
