import { CLIENT_META } from '../../catalog/clients.mjs';

function buildWebSetupDoc({ config, caps, qualityGates }) {
  const d = config.dimensions;
  const pm = qualityGates.pm;
  const uiAddCmd = pm ? pm.dlx('shadcn@latest', 'add button') : 'shadcn add button';
  const e2eCmd = qualityGates.scripts.testE2e || (pm ? pm.run('test:e2e') : 'playwright test');
  const deployNote = caps.opennext
    ? 'OpenNext Cloudflare (`@opennextjs/cloudflare`) is configured for Workers SSR; verify `wrangler.jsonc` bindings and preview locally before remote deployment.'
    : d.deployment === 'vercel'
      ? 'Vercel deployment target selected; keep server secrets in platform environment variables.'
      : `Deployment target: \`${d.deployment}\`.`;

  return `# Web Setup

- **Framework:** \`${d.framework}\`
- **Styling / UI:** \`${d.styling}\` / \`${d.uiLibrary}\`
- **State / Server State:** \`${d.stateManagement}\` / \`${d.serverState}\`
- **Deployment:** ${deployNote}
${caps.shadcn ? `- **UI Components:** Install official shadcn registry primitives via \`${uiAddCmd}\` after reviewing component code.\n` : ''}${caps.playwright ? `- **E2E Verification:** Install browsers locally when ready and run \`${e2eCmd}\`.\n` : ''}- **Safety:** Keep server-only modules and credentials out of client bundles.
`;
}

function buildMobileSetupDoc({ config, caps, qualityGates }) {
  const d = config.dimensions;
  const pm = qualityGates.pm;
  const checkCmd = qualityGates.scripts.expoCheck || (pm ? pm.dlx('expo', 'install --check') : 'npx expo install --check');
  const androidCmd = pm ? pm.run('android') : 'expo run:android';
  const iosCmd = pm ? pm.run('ios') : 'expo run:ios';

  const styleNote = caps.nativewind
    ? 'NativeWind v5 (`[experimental]`) uses Tailwind CSS v4 with pinned `lightningcss@1.30.1`. Do not mix v4 Babel config with v5.'
    : caps.unistyles
      ? 'Unistyles v3 (`[experimental]`) selected for native StyleSheet theming.'
      : `Styling: \`${d.styling}\`.`;

  return `# Mobile Setup

- **Framework:** Expo SDK 57 (\`${d.framework}\`)
- **Styling:** ${styleNote}
- **Dependency Check:** Run \`${checkCmd}\` after modifying Expo or React Native packages.
- **Storage Boundaries:** Use \`expo-secure-store\` for sensitive tokens/secrets; use MMKV v4 (\`createMMKV()\`, never legacy \`new MMKV()\`) for non-sensitive persistence only.
- **Native Builds:** Use \`${androidCmd}\` or \`${iosCmd}\` (macOS required) to test native modules; Expo Go and web exports do not prove native device behavior.
`;
}

function buildDatabaseDoc({ config, qualityGates }) {
  const d = config.dimensions;
  const genCmd = qualityGates.scripts.dbGenerate || 'db:generate';
  const migCmd = qualityGates.scripts.dbMigrate || 'db:migrate';

  const caveats = [];
  if (d.databaseProvider === 'neon') {
    caveats.push(
      '- **Neon HTTP Limitation:** `@neondatabase/serverless` `neon()` HTTP driver does NOT support interactive multi-statement transactions. Switch to `Pool` / WebSocket driver when interactive transactions are needed.',
    );
  }
  if (d.databaseProvider === 'cloudflare-d1') {
    caveats.push(
      '- **Cloudflare D1 Limitation:** D1 does not support interactive SQL rollback transactions; use `db.batch()` and verify atomicity constraints explicitly.',
    );
  }
  if (d.databaseProvider === 'supabase') {
    caveats.push(
      '- **Supabase Pooler:** Supavisor transaction pooler requires `prepare: false` with `postgres.js`.',
    );
  }
  if (caveats.length === 0) {
    caveats.push('- Verify driver transaction guarantees, connection pooling, and Worker/Edge adapter requirements.');
  }

  return `# Database

- **Engine:** \`${d.database}\`
- **Provider:** \`${d.databaseProvider}\`
- **ORM:** \`${d.orm}\`
- **Schema & Migration Commands:** Generate via \`${genCmd}\`, review SQL diff, and apply via \`${migCmd}\` ONLY against an authorized isolated dev/test database.

## Driver & Transaction Guarantees
${caveats.join('\n')}

## Rollback & Integrity Checklist
- [ ] Single migration owner assigned before parallel schema work.
- [ ] Indexes and foreign keys reviewed for hot queries.
- [ ] Isolated test database verified before staging or production migration approval.
`;
}

function buildAuthSetupDoc({ config }) {
  const d = config.dimensions;
  const auth = d.auth;

  const details = auth === 'better-auth'
    ? [
        '- **Provider:** Better Auth (server-side only).',
        '- **Required Env:** `BETTER_AUTH_SECRET` (`length >= 32`, high-entropy random string), `BETTER_AUTH_URL`, and `DATABASE_URL` when persisted.',
        ...(d.database === 'none'
          ? ['- **Stateless Mode:** `database` is `none`; Better Auth runs in stateless cookie-session mode without DB persistence.']
          : []),
        '- **Hardening:** Configure explicit `trustedOrigins`, secure cookie flags, CSRF/CORS, and rate limiting before production.',
      ]
    : auth === 'clerk'
      ? [
          '- **Provider:** Clerk.',
          '- **Security:** Verify Clerk sessions/JWTs server-side on every protected endpoint; keep `CLERK_SECRET_KEY` server-only.',
        ]
      : auth === 'supabase-auth'
        ? [
            '- **Provider:** Supabase Auth.',
            '- **Security:** Validate authenticated users server-side via `getUser()` (never trust raw unverified tokens) and enforce PostgreSQL RLS.',
          ]
        : [
            `- **Provider:** \`${auth}\` (${auth === 'authjs' ? '[experimental] maintenance mode' : '[generic]'}).`,
            '- **Security:** Inspect official provider documentation, validate secret entropy, CSRF/CORS, session revocation, and protected route tests.',
          ];

  return `# Auth Setup

${details.join('\n')}

- Keep \`.env.example\` and \`.dev.vars.example\` free of real secrets.
- Verify sign-up, sign-in, sign-out, unauthorized \`401/403\` rejections, and session expiry against an isolated test environment.
`;
}

function buildMcpSetupDoc({ config }) {
  const clientLines = (config.clients || []).map((id) => {
    const meta = CLIENT_META[id];
    const mcpPath = meta?.mcpPath || '(client MCP config)';
    return `- **${meta?.label || id}:** configured in \`${mcpPath}\``;
  });

  return `# Optional Figma MCP

- **Remote Endpoint:** \`https://mcp.figma.com/mcp\`
- **Enabled Clients:**
${clientLines.join('\n')}

Authorize Figma OAuth directly inside each enabled AI client; never paste Figma personal access tokens into repository files. If remote MCP access is unavailable, export assets/screenshots locally and record them in \`docs/design-map.md\`.
`;
}

function buildCustomStackDoc({ genericPacks, compat }) {
  const sections = genericPacks.map((p) => p.customChecklistSection);
  const customOnlyDims = (compat?.genericItems ?? []).filter((g) => g.value === 'custom');

  for (const item of customOnlyDims) {
    sections.push(
      `### Custom ${item.dimension} [generic]\n\n- **Dimension:** \`${item.dimension}\`\n- **Guidance:** Inspect repository packages, configs, and official vendor documentation before choosing or modifying libraries.`,
    );
  }

  return `# Custom & Generic Stack Guidance

All \`[generic]\` items below carry **zero built-in package installations, scripts, or executable boilerplate**. Inspect official vendor docs and existing repository files before implementing against them.

${sections.join('\n\n')}
`;
}

/**
 * Generates strictly capability-gated stack documentation files inside `ir.docs`.
 *
 * @param {object} ctx Shared IR document context.
 * @returns {Record<string, string>}
 */
export function buildStackDocs(ctx) {
  const { caps, genericPacks, compat } = ctx;
  const docs = {};

  if (caps.web) docs['docs/web-setup.md'] = buildWebSetupDoc(ctx);
  if (caps.mobile) docs['docs/mobile-setup.md'] = buildMobileSetupDoc(ctx);
  if (caps.ui) {
    docs['docs/design-map.md'] = `# Design & Screen Map\n\n| Screen | Route | Frame / Export Source | Tokens / Components | Status | Evidence |\n|---|---|---|---|---|---|\n| TODO | TODO | TODO | TODO | Pending | |\n`;
  }
  if (caps.database) docs['docs/database.md'] = buildDatabaseDoc(ctx);
  if (caps.auth !== 'none') docs['docs/auth-setup.md'] = buildAuthSetupDoc(ctx);
  if (caps.figma) docs['docs/mcp-setup.md'] = buildMcpSetupDoc(ctx);
  if (genericPacks.length > 0 || (compat?.genericItems?.length ?? 0) > 0) {
    docs['docs/custom-stack.md'] = buildCustomStackDoc(ctx);
  }

  return docs;
}
