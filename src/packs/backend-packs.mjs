/**
 * Backend framework, deployment, database, DB provider, ORM, and auth packs.
 * @module packs/backend-packs
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { indexPacks } from './core-packs.mjs';

const API_DIRS = ['src/modules', 'src/middleware', 'src/validators', 'src/errors'];

function apiFramework(slug, name, { tier = 'verified', provides = ['backend-api'], rules = ['backend'], skills = ['backend-development'], guidance = [], dependencies = {}, devDependencies = {} }) {
  return {
    id: `framework:${slug}`,
    name,
    category: 'framework',
    supportTier: tier,
    description: `${name} HTTP server framework with layered routes, validators, services, and repositories.`,
    provides,
    modeContributions: {
      'ai-only': { rules, skills, tags: [`framework:${slug}`], guidance },
      architecture: {
        directories: API_DIRS,
        vitestConfig: { jsx: false, environment: 'node', aliasAt: false, include: ['tests/**/*.test.ts'] },
        qualityGates: [{ id: 'build', label: 'Build', script: 'build', command: '{{pm.run:build}}' }],
      },
      starter: { dependencies, devDependencies },
    },
  };
}

function env(key, comment, targets = ['dotenv'], defaultValue = '', group = 'database') {
  return { key, defaultValue, comment, group, targets };
}

function dbPack(slug, name, { tier = 'verified', guidance = [], gitignore, envVars = [], fallbackEnvVars = [] } = {}) {
  return {
    id: `database:${slug}`,
    name,
    category: 'database',
    supportTier: tier,
    description: `${name} database engine integration.`,
    provides: ['has-database', `db:${slug}`],
    modeContributions: {
      'ai-only': { tags: [`db:${slug}`], guidance },
      architecture: { ...(gitignore ? { gitignore } : {}), envVars, fallbackEnvVars },
    },
  };
}

function providerPack(slug, name, { conflictsWith = [], guidance = [], gitignore, envVars = [], dependencies = {}, devDependencies = {} } = {}) {
  return {
    id: `db-provider:${slug}`,
    name,
    category: 'db-provider',
    description: `${name} database hosting/driver provider.`,
    provides: ['db-provider', slug],
    requires: ['has-database'],
    conflictsWith,
    modeContributions: {
      'ai-only': { tags: [`provider:${slug}`], guidance },
      architecture: { ...(gitignore ? { gitignore } : {}), envVars },
      starter: { dependencies, devDependencies },
    },
  };
}

function ormPack(slug, name, { tier = 'verified', rules = [], skills = [], guidance = [], directories = [], include = [], ignores = [], gitignore, dependencies = {}, devDependencies = {}, scripts = {} } = {}) {
  return {
    id: `orm:${slug}`,
    name,
    category: 'orm',
    supportTier: tier,
    description: `${name} data access and schema migration tooling.`,
    provides: ['orm', slug],
    requires: ['has-database'],
    modeContributions: {
      'ai-only': { rules, skills, tags: [`orm:${slug}`], guidance },
      architecture: {
        directories,
        ...(include.length ? { tsconfig: { include } } : {}),
        ...(ignores.length ? { eslintConfig: { ignores } } : {}),
        ...(gitignore ? { gitignore } : {}),
      },
      starter: { dependencies, devDependencies, scripts },
    },
  };
}

function authPack(slug, name, { tier = 'verified', rules = [], skills = [], guidance = [], envVars = [], dependencies = {} } = {}) {
  return {
    id: `auth:${slug}`,
    name,
    category: 'auth',
    supportTier: tier,
    description: `${name} authentication and session management.`,
    provides: ['auth', slug],
    modeContributions: {
      'ai-only': { rules, skills, docs: ['auth-setup'], tags: [`auth:${slug}`], guidance },
      architecture: { envVars },
      starter: { dependencies },
    },
  };
}

const BACKEND_PACK_LIST = [
  apiFramework('hono', 'Hono', { provides: ['backend-api', 'hono-backend'], rules: ['backend', 'hono'], skills: ['backend-development', 'hono-api'], dependencies: { hono: VERSIONS.hono } }),
  apiFramework('express', 'Express', { guidance: ['Express on Cloudflare Workers requires the nodejs_compat compatibility flag.'], dependencies: { express: VERSIONS.express }, devDependencies: { '@types/express': VERSIONS['@types/express'] } }),
  apiFramework('fastify', 'Fastify', { tier: 'generic', guidance: ['Fastify uses schema-based validation and encapsulated plugins.'], dependencies: { fastify: '^5.2.0' } }),

  {
    id: 'deployment:cloudflare-workers',
    name: 'Cloudflare Workers',
    category: 'deployment',
    description: 'Serverless edge deployment via Wrangler and Cloudflare Workers.',
    provides: ['deployment', 'cloudflare'],
    conflictsWith: ['db-provider:local-sqlite', 'db-provider:local-postgres'],
    modeContributions: {
      'ai-only': { rules: ['cloudflare-workers'], skills: ['cloudflare-worker'], tags: ['deploy:cloudflare-workers'] },
      architecture: {
        tsconfig: { compilerOptions: { types: ['@cloudflare/workers-types', 'node'] }, include: ['worker-configuration.d.ts'] },
        eslintConfig: { ignores: ['**/.wrangler/**'] },
        gitignore: { build: ['.wrangler/', 'dist/'], env: ['.dev.vars*', '!.dev.vars.example'] },
      },
      starter: {
        devDependencies: { wrangler: VERSIONS.wrangler, '@cloudflare/workers-types': VERSIONS['@cloudflare/workers-types'] },
        scripts: { dev: 'wrangler dev', build: 'wrangler deploy --dry-run --outdir dist', deploy: 'wrangler deploy', 'cf:types': 'wrangler types' },
      },
    },
  },
  {
    id: 'deployment:node-docker',
    name: 'Node.js + Docker',
    category: 'deployment',
    description: 'Containerized Node.js >=22 runtime deployment target.',
    provides: ['deployment', 'node-docker'],
    modeContributions: {
      'ai-only': { tags: ['deploy:node-docker'] },
      architecture: { gitignore: { build: ['dist/'] } },
      starter: { scripts: { dev: 'node --watch src/index.ts', build: 'tsc --noEmit -p tsconfig.json', start: 'node dist/index.js' } },
    },
  },

  dbPack('postgresql', 'PostgreSQL', { fallbackEnvVars: [env('DATABASE_URL', 'PostgreSQL connection string', ['dotenv', 'dev-vars'])] }),
  dbPack('sqlite', 'SQLite', { gitignore: { database: ['*.sqlite', '*.sqlite3', '*.db'] }, fallbackEnvVars: [env('DATABASE_URL', 'SQLite database path', ['dotenv'], 'file:./local.db')] }),
  dbPack('mysql', 'MySQL', { fallbackEnvVars: [env('DATABASE_URL', 'MySQL connection string', ['dotenv'])] }),
  dbPack('mongodb', 'MongoDB', { tier: 'generic', guidance: ['MongoDB stores documents; validate boundaries with Zod schemas.'], envVars: [env('MONGODB_URI', 'MongoDB connection URI', ['dotenv'])] }),

  providerPack('neon', 'Neon', { guidance: ['Neon HTTP does not support interactive transactions; use neon-serverless Pool when transactions are needed.'], envVars: [env('DATABASE_URL', 'Neon PostgreSQL connection string', ['dotenv', 'dev-vars'])], dependencies: { '@neondatabase/serverless': VERSIONS['@neondatabase/serverless'], dotenv: VERSIONS.dotenv } }),
  providerPack('cloudflare-d1', 'Cloudflare D1', { guidance: ['Cloudflare D1 does not support multi-statement interactive SQL rollback; use db.batch().'], gitignore: { database: ['.wrangler/state/'] }, envVars: [env('CLOUDFLARE_ACCOUNT_ID', 'Cloudflare account ID for D1', ['dotenv']), env('CLOUDFLARE_DATABASE_ID', 'Cloudflare D1 database ID', ['dotenv']), env('CLOUDFLARE_D1_TOKEN', 'Cloudflare D1 migration API token', ['dotenv'])] }),
  providerPack('supabase', 'Supabase', { guidance: ['Supabase Supavisor transaction pooler requires prepare: false with postgres.js.'], envVars: [env('DATABASE_URL', 'Supabase Postgres pooler URL', ['dotenv', 'dev-vars']), env('SUPABASE_URL', 'Supabase project URL', ['dotenv', 'dev-vars'])], dependencies: { postgres: VERSIONS.postgres, dotenv: VERSIONS.dotenv } }),
  providerPack('local-postgres', 'Local PostgreSQL', { conflictsWith: ['runtime:cloudflare-workers', 'deployment:cloudflare-workers'], envVars: [env('DATABASE_URL', 'Local PostgreSQL URL', ['dotenv'], '')], dependencies: { pg: VERSIONS.pg, dotenv: VERSIONS.dotenv }, devDependencies: { '@types/pg': VERSIONS['@types/pg'] } }),
  providerPack('local-sqlite', 'Local SQLite', { conflictsWith: ['runtime:cloudflare-workers', 'deployment:cloudflare-workers'], envVars: [env('DATABASE_URL', 'Local SQLite file URL', ['dotenv'], 'file:./local.db')], dependencies: { 'better-sqlite3': VERSIONS['better-sqlite3'], dotenv: VERSIONS.dotenv }, devDependencies: { '@types/better-sqlite3': VERSIONS['@types/better-sqlite3'] } }),
  providerPack('turso', 'Turso (libSQL)', { envVars: [env('TURSO_DATABASE_URL', 'Turso libSQL URL', ['dotenv', 'dev-vars']), env('TURSO_AUTH_TOKEN', 'Turso auth token', ['dotenv', 'dev-vars'])], dependencies: { '@libsql/client': VERSIONS['@libsql/client'], dotenv: VERSIONS.dotenv } }),

  ormPack('drizzle', 'Drizzle ORM', { rules: ['drizzle'], skills: ['drizzle-database'], directories: ['drizzle'], include: ['drizzle.config.ts'], ignores: ['**/drizzle/**'], dependencies: { 'drizzle-orm': VERSIONS['drizzle-orm'] }, devDependencies: { 'drizzle-kit': VERSIONS['drizzle-kit'] }, scripts: { 'db:generate': 'drizzle-kit generate', 'db:migrate': 'drizzle-kit migrate' } }),
  ormPack('drizzle-rc', 'Drizzle ORM (RC)', { tier: 'experimental', rules: ['drizzle'], skills: ['drizzle-database'], guidance: ['Drizzle ORM v1 RC is experimental; review relations v2 and migration changes.'], directories: ['drizzle'], include: ['drizzle.config.ts'], ignores: ['**/drizzle/**'], dependencies: { 'drizzle-orm': VERSIONS['drizzle-orm-rc'] }, devDependencies: { 'drizzle-kit': VERSIONS['drizzle-kit-rc'] }, scripts: { 'db:generate': 'drizzle-kit generate', 'db:migrate': 'drizzle-kit migrate' } }),
  ormPack('prisma', 'Prisma', { guidance: ['On Cloudflare Workers, Prisma requires a compatible driver adapter.'], directories: ['prisma'], gitignore: { database: ['prisma/generated/'] }, dependencies: { '@prisma/client': VERSIONS['@prisma/client'] }, devDependencies: { prisma: VERSIONS.prisma }, scripts: { 'db:generate': 'prisma generate', 'db:migrate': 'prisma migrate dev' } }),
  ormPack('kysely', 'Kysely', { guidance: ['On Cloudflare Workers, pair Kysely with a runtime-compatible dialect.'], dependencies: { kysely: VERSIONS.kysely } }),
  ormPack('raw-sql', 'Raw SQL'),

  authPack('better-auth', 'Better Auth', { rules: ['better-auth'], skills: ['better-auth'], envVars: [env('BETTER_AUTH_SECRET', 'Cryptographically random Better Auth secret', ['dotenv', 'dev-vars'], '', 'auth'), env('BETTER_AUTH_URL', 'Base URL for Better Auth callbacks', ['dotenv', 'dev-vars'], '{{authBaseUrl}}', 'auth')], dependencies: { 'better-auth': VERSIONS['better-auth'] } }),
  authPack('clerk', 'Clerk', { envVars: [env('CLERK_SECRET_KEY', 'Clerk server secret key', ['dotenv', 'dev-vars'], '', 'auth'), env('NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY', 'Clerk public publishable key', ['dotenv'], '', 'auth')], dependencies: { '@clerk/nextjs': VERSIONS['@clerk/nextjs'] } }),
  authPack('supabase-auth', 'Supabase Auth', { envVars: [env('NEXT_PUBLIC_SUPABASE_URL', 'Supabase project URL', ['dotenv'], '', 'auth'), env('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'Supabase anonymous public key', ['dotenv'], '', 'auth'), env('SUPABASE_SERVICE_ROLE_KEY', 'Supabase server-side service role key', ['dotenv', 'dev-vars'], '', 'auth')], dependencies: { '@supabase/supabase-js': VERSIONS['@supabase/supabase-js'] } }),
  authPack('authjs', 'Auth.js', { tier: 'experimental', guidance: ['Auth.js is maintenance-only; prefer Better Auth for new projects.'], envVars: [env('AUTH_SECRET', 'Auth.js session encryption secret', ['dotenv', 'dev-vars'], '', 'auth'), env('AUTH_URL', 'Base URL for Auth.js callbacks', ['dotenv', 'dev-vars'], '{{authBaseUrl}}', 'auth')], dependencies: { 'next-auth': VERSIONS['next-auth'] } }),
  authPack('jwt-custom', 'Custom JWT', { tier: 'generic', guidance: ['Use short-lived access tokens, refresh token rotation, and strict JWT verification.'], envVars: [env('JWT_SECRET', 'JWT signing secret', ['dotenv', 'dev-vars'], '', 'auth')], dependencies: { jose: VERSIONS.jose } }),
];

export const BACKEND_PACKS = indexPacks(BACKEND_PACK_LIST);
export const PACKS = BACKEND_PACKS;
