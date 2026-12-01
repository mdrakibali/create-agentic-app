export function authFiles(web) {
  const f = {};
  const base = web ? "src/server" : "src";
  f[`${base}/database/schema.ts`] =
    `import { pgTable, text, timestamp, boolean } from 'drizzle-orm/pg-core';
export const user = pgTable('user', {
 id: text('id').primaryKey(), name: text('name').notNull(), email: text('email').notNull().unique(),
 emailVerified: boolean('email_verified').notNull().default(false), image: text('image'),
 createdAt: timestamp('created_at').notNull().defaultNow(), updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
export const session = pgTable('session', {
 id: text('id').primaryKey(), token: text('token').notNull().unique(), expiresAt: timestamp('expires_at').notNull(),
 createdAt: timestamp('created_at').notNull().defaultNow(), updatedAt: timestamp('updated_at').notNull().defaultNow(),
 ipAddress: text('ip_address'), userAgent: text('user_agent'), userId: text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'}),
});
export const account = pgTable('account', {
 id: text('id').primaryKey(), accountId: text('account_id').notNull(), providerId: text('provider_id').notNull(),
 userId: text('user_id').notNull().references(()=>user.id,{onDelete:'cascade'}), accessToken: text('access_token'),
 refreshToken: text('refresh_token'), idToken: text('id_token'), accessTokenExpiresAt: timestamp('access_token_expires_at'),
 refreshTokenExpiresAt: timestamp('refresh_token_expires_at'), scope: text('scope'), password: text('password'),
 createdAt: timestamp('created_at').notNull().defaultNow(), updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
export const verification = pgTable('verification', {
 id: text('id').primaryKey(), identifier: text('identifier').notNull(), value: text('value').notNull(),
 expiresAt: timestamp('expires_at').notNull(), createdAt: timestamp('created_at').notNull().defaultNow(), updatedAt: timestamp('updated_at').notNull().defaultNow(),
});\n`;
  f[`${base}/database/client.ts`] =
    `import { neon } from '@neondatabase/serverless';\nimport { drizzle } from 'drizzle-orm/neon-http';\nimport * as schema from './schema';\nexport function createDatabase(url: string) { return drizzle(neon(url), { schema }); }\n`;
  f[`${base}/auth.ts`] =
    `import { betterAuth } from 'better-auth';\nimport { drizzleAdapter } from 'better-auth/adapters/drizzle';\nimport { createDatabase } from './database/client';\nimport * as schema from './database/schema';\nexport type AuthEnv = { DATABASE_URL: string; BETTER_AUTH_SECRET: string; BETTER_AUTH_URL: string };\nexport function createAuth(env: AuthEnv) {\n if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL) throw new Error('Missing auth environment');\n return betterAuth({ database: drizzleAdapter(createDatabase(env.DATABASE_URL), { provider: 'pg', schema }), secret: env.BETTER_AUTH_SECRET, baseURL: env.BETTER_AUTH_URL, emailAndPassword: { enabled: true } });\n}\n`;
  f["drizzle.config.ts"] =
    `import 'dotenv/config';\nimport { defineConfig } from 'drizzle-kit';\nexport default defineConfig({schema:'./${base}/database/schema.ts',out:'./drizzle',dialect:'postgresql',dbCredentials:{url:process.env.DATABASE_URL ?? ''}});\n`;
  f[".env.example"] =
    "DATABASE_URL=\nBETTER_AUTH_SECRET=\nBETTER_AUTH_URL=http://localhost:" +
    (web ? "3000" : "8787") +
    "\n";
  f[".dev.vars.example"] = f[".env.example"];
  f["docs/auth-setup.md"] =
    "# Better Auth / Neon\n\nStarter auth handler and basic schema are provided, not a complete production auth system. Compare schema with the installed Better Auth version, generate/review SQL (`npm run db:generate`), then run `npm run db:migrate` only against an authorized development database. Set DATABASE_URL, BETTER_AUTH_SECRET (strong random value), BETTER_AUTH_URL in local .env and Worker .dev.vars; configure remote secrets separately. Test sessions, sign-up/sign-in/out, trusted origins, rate limiting and email verification/reset before production. No credentials or migrations are provisioned automatically. Neon HTTP does not support interactive transactions; review adapter behavior and choose a compatible driver for atomic workflows.\n";
  return f;
}
export function authDeps() {
  return {
    "better-auth": "^1.4.0",
    "drizzle-orm": "^0.44.0",
    "@neondatabase/serverless": "^1.0.0",
    dotenv: "^17.0.0",
  };
}
