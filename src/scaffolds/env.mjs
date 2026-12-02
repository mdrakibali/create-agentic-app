/**
 * Additive environment variable specification registry and .env.example / .dev.vars.example renderer.
 * @module scaffolds/env
 */

const SAFE_ENV_NAME_RE = /^[A-Z][A-Z0-9_]*$/;

/**
 * Returns true when Cloudflare Workers, OpenNext Cloudflare, or D1 is selected.
 */
export function isCloudflareActive(config) {
  const d = config?.dimensions || {};
  return (
    d.runtime === 'cloudflare-workers' ||
    d.deployment === 'cloudflare-workers' ||
    d.deployment === 'opennext-cloudflare' ||
    d.databaseProvider === 'cloudflare-d1'
  );
}

/**
 * Creates a deduplicated ordered registry of EnvVarSpec entries.
 */
export function createEnvRegistry() {
  const map = new Map();

  function add(raw) {
    const spec = typeof raw === 'string' ? { name: raw } : raw;
    const rawName = spec?.name ?? spec?.key;
    if (!spec || typeof rawName !== 'string' || !SAFE_ENV_NAME_RE.test(rawName)) {
      return;
    }
    const existing = map.get(rawName);
    const looksSecret = /SECRET|TOKEN|KEY|PASSWORD/i.test(rawName);
    const isSecret = Boolean(spec.secret || existing?.secret || looksSecret);
    const rawVal = spec.exampleValue ?? spec.defaultValue;
    const cleanVal =
      typeof rawVal === 'string' && rawVal.includes('{{') ? undefined : rawVal;
    const exampleValue = isSecret
      ? ''
      : (existing?.exampleValue || cleanVal || '');
    const inferredScope = /^(NEXT_PUBLIC_|EXPO_PUBLIC_|VITE_)/.test(rawName)
      ? 'client'
      : 'server';
    map.set(rawName, {
      name: rawName,
      exampleValue: String(exampleValue),
      scope: spec.scope ?? existing?.scope ?? inferredScope,
      secret: isSecret,
      comment: spec.comment ?? existing?.comment ?? '',
    });
  }

  function addMany(specs) {
    if (!Array.isArray(specs)) return;
    for (const spec of specs) add(spec);
  }

  function entries(filterScope = null) {
    const list = [...map.values()];
    if (!filterScope) return list;
    return list.filter((entry) => entry.scope === filterScope || entry.scope === 'all');
  }

  function render({ scope = null, fallbackHeader = '' } = {}) {
    const list = entries(scope);
    if (list.length === 0) return fallbackHeader;
    return `${list.map((e) => `${e.name}=${e.exampleValue}`).join('\n')}\n`;
  }

  return { add, addMany, entries, render };
}

function addClientApiEnv(registry, config) {
  const pt = config.projectType;
  const fw = config.dimensions?.framework;
  if (fw === 'expo' || pt === 'mobile-frontend') {
    registry.add({ name: 'EXPO_PUBLIC_API_BASE_URL', scope: 'client' });
    return;
  }
  if (fw === 'react-vite') {
    registry.add({ name: 'VITE_API_BASE_URL', scope: 'client' });
    return;
  }
  if (pt === 'web-frontend' || pt === 'fullstack-web' || fw === 'nextjs' || fw === 'nextjs-hono') {
    registry.add({ name: 'NEXT_PUBLIC_API_BASE_URL', scope: 'client' });
  }
}

function addDatabaseEnv(registry, config) {
  const d = config.dimensions || {};
  if (!d.database || d.database === 'none') return;

  if (d.databaseProvider === 'cloudflare-d1') {
    registry.addMany([
      { name: 'CLOUDFLARE_ACCOUNT_ID', scope: 'server' },
      { name: 'CLOUDFLARE_DATABASE_ID', scope: 'server' },
      { name: 'CLOUDFLARE_D1_TOKEN', scope: 'server', secret: true },
    ]);
    return;
  }
  if (d.databaseProvider === 'turso') {
    registry.addMany([
      { name: 'TURSO_DATABASE_URL', scope: 'server' },
      { name: 'TURSO_AUTH_TOKEN', scope: 'server', secret: true },
    ]);
    return;
  }
  if (d.databaseProvider === 'local-sqlite') {
    registry.add({ name: 'DATABASE_URL', exampleValue: 'file:./dev.db', scope: 'server' });
    return;
  }
  if (d.database === 'mongodb') {
    registry.add({ name: 'MONGODB_URI', scope: 'server' });
    return;
  }
  registry.add({ name: 'DATABASE_URL', scope: 'server' });
}

function addAuthEnv(registry, config) {
  const d = config.dimensions || {};
  const pt = config.projectType;
  const isWeb = pt === 'web-frontend' || pt === 'fullstack-web';
  const defaultPort = isWeb || d.runtime === 'node' ? '3000' : '8787';

  if (d.auth === 'better-auth') {
    registry.addMany([
      { name: 'BETTER_AUTH_SECRET', scope: 'server', secret: true },
      {
        name: 'BETTER_AUTH_URL',
        exampleValue: `http://localhost:${defaultPort}`,
        scope: 'server',
      },
    ]);
    return;
  }
  if (d.auth === 'authjs') {
    registry.addMany([
      { name: 'AUTH_SECRET', scope: 'server', secret: true },
      {
        name: 'AUTH_URL',
        exampleValue: `http://localhost:${defaultPort}`,
        scope: 'server',
      },
    ]);
    return;
  }
  if (d.auth === 'clerk') {
    const pubPrefix =
      d.framework === 'expo'
        ? 'EXPO_PUBLIC_'
        : d.framework === 'react-vite'
          ? 'VITE_'
          : 'NEXT_PUBLIC_';
    registry.addMany([
      { name: `${pubPrefix}CLERK_PUBLISHABLE_KEY`, scope: 'client' },
      { name: 'CLERK_SECRET_KEY', scope: 'server', secret: true },
    ]);
    return;
  }
  if (d.auth === 'supabase-auth') {
    const pubPrefix =
      d.framework === 'expo'
        ? 'EXPO_PUBLIC_'
        : d.framework === 'react-vite'
          ? 'VITE_'
          : 'NEXT_PUBLIC_';
    registry.addMany([
      { name: `${pubPrefix}SUPABASE_URL`, scope: 'client' },
      { name: `${pubPrefix}SUPABASE_ANON_KEY`, scope: 'client' },
      { name: 'SUPABASE_SERVICE_ROLE_KEY', scope: 'server', secret: true },
    ]);
    return;
  }
  if (d.auth === 'jwt-custom') {
    registry.add({ name: 'JWT_SECRET', scope: 'server', secret: true });
  }
}

/**
 * Collects additive EnvVarSpec entries for the resolved configuration and optional extra specs.
 */
export function collectEnvSpecs(config, extraSpecs = []) {
  const registry = createEnvRegistry();
  const d = config.dimensions || {};

  addClientApiEnv(registry, config);
  addDatabaseEnv(registry, config);
  addAuthEnv(registry, config);

  if (config.projectType === 'dedicated-backend' && !isCloudflareActive(config)) {
    registry.add({ name: 'PORT', exampleValue: '3000', scope: 'server' });
  }
  if (Array.isArray(extraSpecs)) {
    const fw = d.framework;
    const prefix = fw === 'expo' ? 'EXPO_PUBLIC_' : fw === 'react-vite' ? 'VITE_' : 'NEXT_PUBLIC_';
    const mapped = extraSpecs.map((item) => {
      const k = item?.name ?? item?.key;
      if (typeof k === 'string' && k.startsWith('NEXT_PUBLIC_') && prefix !== 'NEXT_PUBLIC_') {
        return { ...item, name: k.replace(/^NEXT_PUBLIC_/, prefix), key: undefined };
      }
      return item;
    });
    registry.addMany(mapped);
  }
  return registry;
}

/**
 * Renders .env.example (and .dev.vars.example when Cloudflare is active).
 */
export function buildEnvFiles(config, extraSpecs = []) {
  const registry = collectEnvSpecs(config, extraSpecs);
  const files = {};
  const envBody = registry.render({
    fallbackHeader: '# Environment variables (copy to .env and populate locally)\n',
  });
  files['.env.example'] = envBody;

  if (isCloudflareActive(config)) {
    files['.dev.vars.example'] = registry.render({
      scope: 'server',
      fallbackHeader: '# Cloudflare Workers local runtime bindings (copy to .dev.vars)\n',
    });
  }
  return files;
}
