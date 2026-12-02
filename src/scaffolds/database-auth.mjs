/**
 * Database (Drizzle ORM / Prisma / Kysely) and Authentication scaffold generator.
 * @module scaffolds/database-auth
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { PG_AUTH_SCHEMA, SQLITE_AUTH_SCHEMA } from './db-schemas.mjs';
import { isCloudflareActive } from './env.mjs';

function buildDrizzleClient(d, isTs) {
  if (d.databaseProvider === 'neon') {
    const arg = isTs ? 'url: string' : 'url';
    return `import { neon } from '@neondatabase/serverless';\nimport { drizzle } from 'drizzle-orm/neon-http';\nimport * as schema from './schema${isTs ? '' : '.mjs'}';\n\nexport function createDatabase(${arg}) {\n  return drizzle(neon(url), { schema });\n}\n`;
  }
  if (d.databaseProvider === 'supabase') {
    const arg = isTs ? 'url: string' : 'url';
    return `import postgres from 'postgres';\nimport { drizzle } from 'drizzle-orm/postgres-js';\nimport * as schema from './schema${isTs ? '' : '.mjs'}';\n\nexport function createDatabase(${arg}) {\n  const client = postgres(url, { prepare: false });\n  return drizzle(client, { schema });\n}\n`;
  }
  if (d.databaseProvider === 'cloudflare-d1') {
    const arg = isTs ? 'binding: D1Database' : 'binding';
    return `import { drizzle } from 'drizzle-orm/d1';\nimport * as schema from './schema${isTs ? '' : '.mjs'}';\n\nexport function createDatabase(${arg}) {\n  return drizzle(binding, { schema });\n}\n`;
  }
  if (d.databaseProvider === 'local-sqlite') {
    const arg = isTs ? 'url: string' : 'url';
    return `import Database from 'better-sqlite3';\nimport { drizzle } from 'drizzle-orm/better-sqlite3';\nimport * as schema from './schema${isTs ? '' : '.mjs'}';\n\nexport function createDatabase(${arg}) {\n  return drizzle(new Database(url), { schema });\n}\n`;
  }
  if (d.database === 'postgresql') {
    const arg = isTs ? 'url: string' : 'url';
    return `import { Pool } from 'pg';\nimport { drizzle } from 'drizzle-orm/node-postgres';\nimport * as schema from './schema${isTs ? '' : '.mjs'}';\n\nexport function createDatabase(${arg}) {\n  const pool = new Pool({ connectionString: url });\n  return drizzle(pool, { schema });\n}\n`;
  }
  const arg = isTs ? 'url: string' : 'url';
  return `export function createDatabase(${arg}) {\n  if (!url) throw new Error('Missing database connection URL.');\n  return { url };\n}\n`;
}

function buildDrizzleConfig(base, d, ext) {
  const schemaPath = `./${base}/database/schema.${ext}`;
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
  const dialect = d.database === 'sqlite' ? 'sqlite' : d.database === 'mysql' ? 'mysql' : 'postgresql';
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

function buildPrismaSchema(d) {
  const provider =
    d.database === 'mongodb' ? 'mongodb' : d.database === 'sqlite' ? 'sqlite' : d.database === 'mysql' ? 'mysql' : 'postgresql';
  const envName = d.database === 'mongodb' ? 'MONGODB_URI' : 'DATABASE_URL';
  return [
    'generator client {',
    '  provider = "prisma-client-js"',
    '}',
    '',
    'datasource db {',
    `  provider = "${provider}"`,
    `  url      = env("${envName}")`,
    '}',
    '',
  ].join('\n');
}

function buildBetterAuthFile(d, isCf, useDrizzleDb, isTs) {
  const provider = d.database === 'sqlite' ? 'sqlite' : d.database === 'mysql' ? 'mysql' : 'pg';
  const isD1 = d.databaseProvider === 'cloudflare-d1';
  const modSuffix = isTs ? '' : '.mjs';
  const envType = isD1
    ? '{ BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string; DB?: D1Database; DATABASE_URL?: string }'
    : useDrizzleDb
      ? '{ DATABASE_URL: string; BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string }'
      : '{ DATABASE_URL?: string; BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string }';
  const dbCheck =
    !useDrizzleDb
      ? ''
      : isD1
        ? "  if (!env.DB) {\n    throw new Error('Missing Cloudflare D1 binding DB');\n  }\n"
        : "  if (!env.DATABASE_URL) {\n    throw new Error('Missing DATABASE_URL');\n  }\n";
  const dbArg = isD1 ? 'env.DB' : 'env.DATABASE_URL';

  return [
    "import { betterAuth } from 'better-auth';",
    ...(useDrizzleDb
      ? [
          "import { drizzleAdapter } from 'better-auth/adapters/drizzle';",
          `import { createDatabase } from './database/client${modSuffix}';`,
          `import * as schema from './database/schema${modSuffix}';`,
        ]
      : []),
    ...(isTs ? ['', `export type AuthEnv = ${envType};`] : []),
    '',
    `export function createAuth(env${isTs ? ': AuthEnv' : ''}) {`,
    "  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.trim().length < 32) {",
    "    throw new Error('BETTER_AUTH_SECRET must be at least 32 non-whitespace characters');",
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

function applyProviderDeps(pkg, d, isTs) {
  if (d.databaseProvider === 'neon') pkg.dependencies['@neondatabase/serverless'] = VERSIONS['@neondatabase/serverless'];
  else if (d.databaseProvider === 'supabase') pkg.dependencies.postgres = VERSIONS.postgres;
  else if (d.databaseProvider === 'turso') pkg.dependencies['@libsql/client'] = VERSIONS['@libsql/client'];
  else if (d.databaseProvider === 'local-sqlite') {
    pkg.dependencies['better-sqlite3'] = VERSIONS['better-sqlite3'];
    if (isTs) pkg.devDependencies['@types/better-sqlite3'] = VERSIONS['@types/better-sqlite3'];
  } else if (d.database === 'postgresql') {
    pkg.dependencies.pg = VERSIONS.pg;
    if (isTs) pkg.devDependencies['@types/pg'] = VERSIONS['@types/pg'];
  }
}

export function applyDatabaseAuthScaffold(files, pkg, config, { isWeb = false } = {}) {
  const d = config.dimensions || {};
  const isTs = d.language !== 'javascript';
  const ext = isTs ? 'ts' : 'mjs';
  const hasDb = Boolean(d.database && d.database !== 'none');
  const isDrizzleRc = d.orm === 'drizzle-rc';
  const hasDrizzle = (d.orm === 'drizzle' || isDrizzleRc) && hasDb;
  const base = isWeb ? 'src/server' : 'src';
  const isStarter = config.generationMode === 'starter';
  const isCf = isCloudflareActive(config);

  if (hasDb && d.orm !== 'none') {
    pkg.dependencies.dotenv = VERSIONS.dotenv;
    applyProviderDeps(pkg, d, isTs);
  }
  if (hasDrizzle) {
    pkg.dependencies['drizzle-orm'] = isDrizzleRc ? VERSIONS['drizzle-orm-rc'] : VERSIONS['drizzle-orm'];
    pkg.devDependencies['drizzle-kit'] = isDrizzleRc ? VERSIONS['drizzle-kit-rc'] : VERSIONS['drizzle-kit'];
    pkg.scripts['db:generate'] = 'drizzle-kit generate';
    pkg.scripts['db:migrate'] = 'drizzle-kit migrate';
    files[`drizzle.config.${ext}`] = buildDrizzleConfig(base, d, ext);
    files[`${base}/database/client.${ext}`] = buildDrizzleClient(d, isTs);
    files[`${base}/database/schema.${ext}`] = isStarter
      ? (d.database === 'sqlite' ? SQLITE_AUTH_SCHEMA : PG_AUTH_SCHEMA)
      : '// Define Drizzle schema tables for approved domain entities.\nexport {};\n';
  } else if (hasDb && d.orm === 'prisma') {
    pkg.dependencies['@prisma/client'] = VERSIONS['@prisma/client'];
    pkg.devDependencies.prisma = VERSIONS.prisma;
    pkg.scripts['db:generate'] = 'prisma generate';
    pkg.scripts['db:migrate'] = 'prisma migrate dev';
    files['prisma/schema.prisma'] = buildPrismaSchema(d);
    files[`${base}/database/client.${ext}`] =
      "import { PrismaClient } from '@prisma/client';\n\nexport const prisma = new PrismaClient();\n";
  } else if (hasDb && d.orm === 'kysely') {
    pkg.dependencies.kysely = VERSIONS.kysely;
  }

  if (d.auth === 'better-auth') {
    pkg.dependencies['better-auth'] = VERSIONS['better-auth'];
    const supportedDriver =
      hasDrizzle &&
      (d.database === 'postgresql' ||
        d.databaseProvider === 'cloudflare-d1' ||
        d.databaseProvider === 'local-sqlite');
    files[`${base}/auth.${ext}`] = buildBetterAuthFile(d, isCf, supportedDriver, isTs);
  } else if (d.auth === 'clerk') {
    pkg.dependencies['@clerk/nextjs'] = VERSIONS['@clerk/nextjs'];
  } else if (d.auth === 'supabase-auth') {
    pkg.dependencies['@supabase/supabase-js'] = VERSIONS['@supabase/supabase-js'];
  } else if (d.auth === 'authjs') {
    pkg.dependencies['next-auth'] = VERSIONS['next-auth'];
  } else if (d.auth === 'jwt-custom') {
    pkg.dependencies.jose = VERSIONS.jose;
  }
}
