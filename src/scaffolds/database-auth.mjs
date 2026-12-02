/**
 * Database (Drizzle ORM) and Authentication (Better Auth) scaffold generator.
 * @module scaffolds/database-auth
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { PG_AUTH_SCHEMA, SQLITE_AUTH_SCHEMA } from './db-schemas.mjs';
import { isCloudflareActive } from './env.mjs';

function buildDatabaseClient(d) {
  if (d.databaseProvider === 'neon') {
    return "import { neon } from '@neondatabase/serverless';\nimport { drizzle } from 'drizzle-orm/neon-http';\nimport * as schema from './schema';\n\nexport function createDatabase(url: string) {\n  return drizzle(neon(url), { schema });\n}\n";
  }
  if (d.databaseProvider === 'supabase') {
    return "import postgres from 'postgres';\nimport { drizzle } from 'drizzle-orm/postgres-js';\nimport * as schema from './schema';\n\nexport function createDatabase(url: string) {\n  const client = postgres(url, { prepare: false });\n  return drizzle(client, { schema });\n}\n";
  }
  if (d.databaseProvider === 'cloudflare-d1') {
    return "import { drizzle } from 'drizzle-orm/d1';\nimport * as schema from './schema';\n\nexport function createDatabase(binding: D1Database) {\n  return drizzle(binding, { schema });\n}\n";
  }
  if (d.database === 'postgresql') {
    return "import { Pool } from 'pg';\nimport { drizzle } from 'drizzle-orm/node-postgres';\nimport * as schema from './schema';\n\nexport function createDatabase(url: string) {\n  const pool = new Pool({ connectionString: url });\n  return drizzle(pool, { schema });\n}\n";
  }
  return "export function createDatabase(url: string) {\n  if (!url) throw new Error('Missing database connection URL.');\n  return { url };\n}\n";
}

function buildDrizzleConfig(base, d) {
  const schemaPath = `./${base}/database/schema.ts`;
  if (d.databaseProvider === 'cloudflare-d1') {
    return [
      "import 'dotenv/config';",
      "import { defineConfig } from 'drizzle-kit';",
      '',
      'export default defineConfig({',
      `  schema: '${schemaPath}',`,
      "  out: './drizzle',",
      "  dialect: 'sqlite',",
      "  driver: 'd1-http',",
      '  dbCredentials: {',
      "    accountId: process.env.CLOUDFLARE_ACCOUNT_ID ?? '',",
      "    databaseId: process.env.CLOUDFLARE_DATABASE_ID ?? '',",
      "    token: process.env.CLOUDFLARE_D1_TOKEN ?? '',",
      '  },',
      '});',
      '',
    ].join('\n');
  }
  const dialect =
    d.database === 'sqlite' ? 'sqlite' : d.database === 'mysql' ? 'mysql' : 'postgresql';
  return [
    "import 'dotenv/config';",
    "import { defineConfig } from 'drizzle-kit';",
    '',
    'export default defineConfig({',
    `  schema: '${schemaPath}',`,
    "  out: './drizzle',",
    `  dialect: '${dialect}',`,
    '  dbCredentials: {',
    "    url: process.env.DATABASE_URL ?? '',",
    '  },',
    '});',
    '',
  ].join('\n');
}

function buildBetterAuthFile(d, isCf, useDrizzleDb) {
  const provider = d.database === 'sqlite' ? 'sqlite' : d.database === 'mysql' ? 'mysql' : 'pg';
  const isD1 = d.databaseProvider === 'cloudflare-d1';
  const envType = isD1
    ? '{ BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string; DB: D1Database }'
    : useDrizzleDb
      ? '{ DATABASE_URL: string; BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string }'
      : '{ DATABASE_URL?: string; BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string }';
  const dbCheck =
    !useDrizzleDb || isD1
      ? ''
      : "  if (!env.DATABASE_URL) {\n    throw new Error('Missing DATABASE_URL');\n  }\n";
  const dbArg = isD1 ? 'env.DB' : 'env.DATABASE_URL';

  return [
    "import { betterAuth } from 'better-auth';",
    ...(useDrizzleDb
      ? [
          "import { drizzleAdapter } from 'better-auth/adapters/drizzle';",
          "import { createDatabase } from './database/client';",
          "import * as schema from './database/schema';",
        ]
      : []),
    '',
    `export type AuthEnv = ${envType};`,
    '',
    'export function createAuth(env: AuthEnv) {',
    '  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {',
    "    throw new Error('BETTER_AUTH_SECRET must be at least 32 characters');",
    '  }',
    '  if (!env.BETTER_AUTH_URL) {',
    "    throw new Error('Missing BETTER_AUTH_URL');",
    '  }',
    `${dbCheck}  return betterAuth({`,
    ...(useDrizzleDb
      ? [`    database: drizzleAdapter(createDatabase(${dbArg}), { provider: '${provider}', schema }),`]
      : []),
    '    secret: env.BETTER_AUTH_SECRET,',
    '    baseURL: env.BETTER_AUTH_URL,',
    '    trustedOrigins: [env.BETTER_AUTH_URL],',
    '    emailAndPassword: { enabled: true },',
    ...(isCf ? ["    advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },"] : []),
    '  });',
    '}',
    '',
  ].join('\n');
}

export function applyDatabaseAuthScaffold(files, pkg, config, { isWeb = false } = {}) {
  const d = config.dimensions || {};
  const hasDb = d.database && d.database !== 'none';
  const hasDrizzle = (d.orm === 'drizzle' || d.orm === 'drizzle-rc') && hasDb;
  const hasBetterAuth = d.auth === 'better-auth';
  if (!hasDb && !hasBetterAuth) return;

  const base = isWeb ? 'src/server' : 'src';
  const isStarter = config.generationMode === 'starter';
  const isCf = isCloudflareActive(config);

  if (hasDrizzle) {
    pkg.dependencies['drizzle-orm'] = VERSIONS['drizzle-orm'];
    pkg.dependencies.dotenv = VERSIONS.dotenv;
    pkg.devDependencies['drizzle-kit'] = VERSIONS['drizzle-kit'];
    pkg.scripts['db:generate'] = 'drizzle-kit generate';
    pkg.scripts['db:migrate'] = 'drizzle-kit migrate';
    if (d.databaseProvider === 'neon') {
      pkg.dependencies['@neondatabase/serverless'] = VERSIONS['@neondatabase/serverless'];
    } else if (d.databaseProvider === 'supabase') {
      pkg.dependencies.postgres = VERSIONS.postgres;
    } else if (d.database === 'postgresql') {
      pkg.dependencies.pg = VERSIONS.pg;
      pkg.devDependencies['@types/pg'] = VERSIONS['@types/pg'];
    }

    files['drizzle.config.ts'] = buildDrizzleConfig(base, d);
    files[`${base}/database/client.ts`] = buildDatabaseClient(d);
    files[`${base}/database/schema.ts`] = isStarter
      ? d.database === 'sqlite'
        ? SQLITE_AUTH_SCHEMA
        : PG_AUTH_SCHEMA
      : '// Define Drizzle schema tables for approved domain entities.\nexport {};\n';
  }

  if (hasBetterAuth) {
    pkg.dependencies['better-auth'] = VERSIONS['better-auth'];
    const supportedDriver =
      hasDrizzle && (d.database === 'postgresql' || d.databaseProvider === 'cloudflare-d1');
    files[`${base}/auth.ts`] = buildBetterAuthFile(d, isCf, supportedDriver);
  }
}
