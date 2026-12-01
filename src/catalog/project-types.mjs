/**
 * Canonical project types, legacy template aliases, and generation modes.
 * @module catalog/project-types
 */

/**
 * Supported scaffolding output modes.
 */
export const GENERATION_MODES = Object.freeze([
  'ai-only',
  'architecture',
  'starter',
]);

/**
 * Canonical v0.3.0 project type identifiers.
 */
export const PROJECT_TYPES = Object.freeze([
  'web-frontend',
  'mobile-frontend',
  'dedicated-backend',
  'fullstack-web',
  'existing-project',
  'custom-project',
]);

/**
 * Legacy and shorthand aliases mapped to canonical project type identifiers.
 */
export const PROJECT_TYPE_ALIASES = Object.freeze({
  'frontend-web': 'web-frontend',
  web: 'web-frontend',
  'frontend-mobile': 'mobile-frontend',
  mobile: 'mobile-frontend',
  backend: 'dedicated-backend',
  api: 'dedicated-backend',
  fullstack: 'fullstack-web',
  existing: 'existing-project',
  custom: 'custom-project',
});

const BASE_DIRS = [
  'src/types',
  'src/data',
  'src/utils',
  'src/constants',
  'src/config',
  'tests',
];

const UI_DIRS = [
  'src/components',
  'src/features',
  'src/hooks',
  'src/services',
  'src/stores',
  'src/providers',
  'src/schemas',
];

const BACKEND_DIRS = [
  'src/modules',
  'src/middleware',
  'src/validators',
  'src/errors',
  'src/services',
  'src/repositories',
  'src/database',
  'drizzle',
];

const FULLSTACK_SERVER_DIRS = [
  'src/server/services',
  'src/server/repositories',
  'src/server/database',
  'drizzle',
];

/**
 * Metadata and feature flags for each canonical project type.
 */
export const PROJECT_TYPE_META = Object.freeze({
  'web-frontend': Object.freeze({
    id: 'web-frontend',
    label: 'Web Frontend',
    description: 'Layered web application frontend with UI, state, testing, and deployment defaults.',
    hasUiBranch: true,
    hasDataBranch: false,
    allowHonoFlag: false,
    allowFigmaFlag: true,
    defaultMode: 'architecture',
    architectureDirs: Object.freeze(['src/app', ...UI_DIRS, ...BASE_DIRS]),
  }),
  'mobile-frontend': Object.freeze({
    id: 'mobile-frontend',
    label: 'Mobile Frontend',
    description: 'Cross-platform Expo mobile frontend with router, storage, and native UI layers.',
    hasUiBranch: true,
    hasDataBranch: false,
    allowHonoFlag: false,
    allowFigmaFlag: true,
    defaultMode: 'architecture',
    architectureDirs: Object.freeze(['src/app', 'src/storage', 'src/styles', ...UI_DIRS, ...BASE_DIRS]),
  }),
  'dedicated-backend': Object.freeze({
    id: 'dedicated-backend',
    label: 'Dedicated Backend / API',
    description: 'Standalone HTTP API or worker backend with layered routes, services, repositories, and database schema.',
    hasUiBranch: false,
    hasDataBranch: true,
    allowHonoFlag: false,
    allowFigmaFlag: false,
    defaultMode: 'architecture',
    architectureDirs: Object.freeze([...BACKEND_DIRS, ...BASE_DIRS]),
  }),
  'fullstack-web': Object.freeze({
    id: 'fullstack-web',
    label: 'Fullstack Web',
    description: 'Full-stack web application combining SSR/client UI with server services, database, and auth.',
    hasUiBranch: true,
    hasDataBranch: true,
    allowHonoFlag: true,
    allowFigmaFlag: true,
    defaultMode: 'architecture',
    architectureDirs: Object.freeze(['src/app', ...UI_DIRS, ...FULLSTACK_SERVER_DIRS, ...BASE_DIRS]),
  }),
  'existing-project': Object.freeze({
    id: 'existing-project',
    label: 'Existing Project',
    description: 'Initialize AI workflows, rules, skills, and subagent roles inside an existing repository.',
    hasUiBranch: false,
    hasDataBranch: false,
    allowHonoFlag: false,
    allowFigmaFlag: true,
    defaultMode: 'ai-only',
    architectureDirs: Object.freeze([]),
  }),
  'custom-project': Object.freeze({
    id: 'custom-project',
    label: 'Custom Project',
    description: 'Custom composable stack configuration with tailored AI guidance and architecture scaffolding.',
    hasUiBranch: true,
    hasDataBranch: true,
    allowHonoFlag: false,
    allowFigmaFlag: true,
    defaultMode: 'architecture',
    architectureDirs: Object.freeze([...BASE_DIRS]),
  }),
});

const LEGACY_TEMPLATE_MAP = Object.freeze({
  'web-frontend': 'frontend-web',
  'mobile-frontend': 'frontend-mobile',
  'dedicated-backend': 'backend',
  'fullstack-web': 'fullstack-web',
  'existing-project': null,
  'custom-project': null,
});

/**
 * Normalizes a canonical or alias project type string into a canonical project type ID.
 *
 * @param {unknown} raw Raw project type or legacy alias.
 * @returns {string | null} Canonical project type ID or null when unrecognized.
 */
export function normalizeProjectType(raw) {
  if (typeof raw !== 'string') {
    return null;
  }
  const key = raw.trim().toLowerCase();
  if (PROJECT_TYPES.includes(key)) {
    return key;
  }
  if (Object.hasOwn(PROJECT_TYPE_ALIASES, key)) {
    return PROJECT_TYPE_ALIASES[key];
  }
  return null;
}

/**
 * Maps a canonical or alias project type back to its legacy v0.2.0 template name when applicable.
 *
 * @param {unknown} projectType Canonical project type or alias.
 * @returns {string | null} Legacy template name or null when unmapped.
 */
export function toLegacyTemplate(projectType) {
  const normalized = normalizeProjectType(projectType);
  if (!normalized) {
    return null;
  }
  return LEGACY_TEMPLATE_MAP[normalized] ?? null;
}
