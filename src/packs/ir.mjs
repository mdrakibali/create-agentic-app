import { SUPPORTED_CLIENTS } from '../catalog/clients.mjs';
import { DIMENSION_KEYS, getDimensionOption } from '../catalog/dimensions.mjs';
import { PM_ADAPTERS } from '../catalog/versions.mjs';
import { evaluateCompatibility } from '../core/compat.mjs';
import { buildCoreDocs } from './docs/core-docs.mjs';
import { buildStackDocs } from './docs/stack-docs.mjs';
import { collectGenericPacks } from './generic.mjs';
import { selectRoles } from './roles/composer.mjs';
import { buildBackendRules } from './rules/backend.mjs';
import { buildAlwaysOnDirectives } from './rules/common.mjs';
import { buildMobileRule } from './rules/mobile.mjs';
import { buildOrchestrationRule } from './rules/orchestration.mjs';
import { buildWebRule } from './rules/web.mjs';
import { selectSkills } from './skills/composer.mjs';

const MAX_INSTRUCTION_BYTES = 16000;
const SCRIPT_PAIRS = [
  ['lint', 'lint'], ['typecheck', 'typecheck'], ['test', 'test'], ['build', 'build'], ['check', 'check'],
  ['test:e2e', 'testE2e'], ['db:generate', 'dbGenerate'], ['db:migrate', 'dbMigrate'], ['expo:check', 'expoCheck'],
];
const WEB_FWS = new Set(['nextjs', 'nextjs-hono', 'react-vite']);
const WEB_STYLES = new Set(['tailwind-v4', 'css-modules', 'vanilla-css']);
const WEB_UIS = new Set(['shadcn-ui', 'radix']);
const BACKEND_FWS = new Set(['hono', 'nextjs-hono', 'express', 'fastify']);

/**
 * Derives normalized capability flags from a resolved v2 configuration without cross-stack bleed.
 */
export function deriveCapabilities(config) {
  const d = config?.dimensions || {};
  const om = config?.optionalModules || {};
  const pt = config?.projectType || 'custom-project';
  const mobile = d.framework === 'expo' || d.runtime === 'expo-react-native' || pt === 'mobile-frontend';
  const web = !mobile && (
    pt === 'web-frontend' || pt === 'fullstack-web' || WEB_FWS.has(d.framework) ||
    (pt !== 'dedicated-backend' && (d.runtime === 'browser' || WEB_STYLES.has(d.styling) || WEB_UIS.has(d.uiLibrary)))
  );
  const orm = d.orm && d.orm !== 'none' ? d.orm : 'none';
  const authProvider = d.auth && d.auth !== 'none' ? d.auth : 'none';
  const auth = authProvider !== 'none';
  const database = Boolean((d.database && d.database !== 'none') || (d.databaseProvider && d.databaseProvider !== 'none') || orm !== 'none');
  const hono = d.framework === 'hono' || d.framework === 'nextjs-hono' || Boolean(om.honoAdapter);
  const opennext = d.deployment === 'opennext-cloudflare';
  const cloudflare = d.runtime === 'cloudflare-workers' || d.deployment === 'cloudflare-workers' || opennext || d.databaseProvider === 'cloudflare-d1';
  const workersStandalone = cloudflare && !opennext;
  const backend = pt === 'dedicated-backend' || pt === 'fullstack-web' || BACKEND_FWS.has(d.framework) || Boolean(om.honoAdapter) || database || auth || workersStandalone;

  return Object.freeze({
    web,
    mobile,
    ui: web || mobile,
    figma: Boolean(om.figmaMcp && pt !== 'dedicated-backend'),
    backend,
    database,
    orm,
    hasOrm: orm !== 'none',
    auth,
    authProvider,
    hono,
    cloudflare,
    opennext,
    workersStandalone,
    nextjs: d.framework === 'nextjs' || d.framework === 'nextjs-hono',
    reactVite: d.framework === 'react-vite',
    tailwind: d.styling === 'tailwind-v4',
    nativewind: d.styling === 'nativewind-v5',
    shadcn: d.uiLibrary === 'shadcn-ui',
    unistyles: d.uiLibrary === 'unistyles-v3',
    zustand: d.stateManagement === 'zustand',
    tanstackQuery: d.serverState === 'tanstack-query',
    playwright: Boolean(om.playwright) || d.testing === 'vitest-playwright',
    mmkv: Boolean(mobile && om.mmkv),
    secureStore: Boolean(mobile && om.secureStore),
    ci: Boolean(om.ci), hooks: Boolean(om.hooks), pathScopedRules: Boolean(om.pathScopedRules),
    aiOnly: (config?.generationMode || 'architecture') === 'ai-only',
    language: d.language || 'typescript',
    packageManager: d.packageManager || 'npm',
    testing: d.testing || 'none',
    hasCustomTech: Array.isArray(config?.customTechnologies) && config.customTechnologies.length > 0,
  });
}

/**
 * Resolves package manager commands, verification scripts, and command safety lists.
 */
export function resolveQualityGates(config, caps, detection = null) {
  const pmKey = caps?.packageManager || config?.dimensions?.packageManager || 'npm';
  const pm = Object.hasOwn(PM_ADAPTERS, pmKey) ? PM_ADAPTERS[pmKey] : null;
  const run = (name) => (pm ? pm.run(name) : name);
  const scripts = {};

  if (caps?.aiOnly && detection?.detectedScripts && Object.keys(detection.detectedScripts).length > 0) {
    for (const [rawKey, propKey] of SCRIPT_PAIRS) {
      if (Object.hasOwn(detection.detectedScripts, rawKey)) scripts[propKey] = run(rawKey);
    }
  } else if (pm) {
    if (caps.language === 'typescript' || caps.language === 'javascript') scripts.lint = run('lint');
    if (caps.language === 'typescript') scripts.typecheck = run('typecheck');
    if (caps.testing !== 'none') scripts.test = run('test');
    if (caps.web || caps.mobile || caps.backend) {
      scripts.build = run('build');
      scripts.check = run('check');
    }
    if (caps.playwright) scripts.testE2e = run('test:e2e');
    if (caps.orm === 'drizzle' || caps.orm === 'drizzle-rc' || caps.orm === 'prisma') {
      scripts.dbGenerate = run('db:generate');
      scripts.dbMigrate = run('db:migrate');
    }
    if (caps.mobile) scripts.expoCheck = run('expo:check');
  }

  const allowCommands = [...new Set([
    scripts.lint, scripts.typecheck, scripts.test, scripts.build, scripts.check,
    scripts.testE2e, scripts.expoCheck, 'git status', 'git diff',
  ].filter(Boolean))];
  const promptCommands = [];
  if (pm) promptCommands.push(pm.install, pm.ciInstall, pm.id === 'npm' ? 'npm install <pkg>' : `${pm.id} add <pkg>`);
  if (caps.database) promptCommands.push(scripts.dbMigrate || run('db:migrate'));
  if (config?.dimensions?.deployment && config.dimensions.deployment !== 'none') promptCommands.push(run('deploy'));

  return Object.freeze({
    packageManager: pmKey,
    pm,
    scripts: Object.freeze(scripts),
    allowCommands: Object.freeze(allowCommands),
    promptCommands: Object.freeze(promptCommands),
    forbidCommands: Object.freeze(['git push', 'npm publish', 'pnpm publish', 'yarn publish', 'git reset --hard', 'rm -rf']),
  });
}

function buildCommandSafetyRule(gates) {
  const bullets = [
    `Allowed read/verification commands: ${gates.allowCommands.join(', ')}.`,
    `Require explicit user approval before: ${gates.promptCommands.join(', ') || 'installing packages or running migrations'}.`,
    `Forbidden without explicit user authorization: ${gates.forbidCommands.join(', ')}.`,
  ];
  return Object.freeze({
    id: 'command-safety',
    title: 'Command Execution Safety Policy',
    kind: 'command_safety',
    description: 'Allowlisted verification checks, approval-gated mutations, and forbidden remote/destructive commands.',
    allowCommands: gates.allowCommands,
    promptCommands: gates.promptCommands,
    forbidCommands: gates.forbidCommands,
    bullets: Object.freeze(bullets),
    content: bullets.map((b) => `- ${b}`).join('\n'),
  });
}

function resolvePackRows(config, genericPacks, providedRows) {
  if (Array.isArray(providedRows) && providedRows.length > 0) return Object.freeze([...providedRows]);
  const d = config?.dimensions || {};
  const rows = DIMENSION_KEYS.flatMap((dim) => {
    const val = d[dim];
    if (!val || val === 'none') return [];
    const opt = getDimensionOption(dim, val);
    return [{ category: dim, value: val, label: opt?.label || val, supportTier: opt?.tier || 'generic', origin: 'dimension' }];
  });
  for (const pack of genericPacks) {
    rows.push({ category: pack.category, value: pack.slug, label: pack.name, supportTier: 'generic', origin: pack.origin, notes: pack.notes });
  }
  return Object.freeze(rows);
}

function renderInstructions({ config, caps, compat, genericPacks, commonRule, safetyRule, orchestrationSteps, docKeys }) {
  const repoMode = caps.aiOnly
    ? 'Inspect existing repository directories, scripts, and dependencies first; template guidance never overrides verified repo code.'
    : 'Inspect generated files and actual project scripts; template defaults are starting points, not immutable requirements.';
  const notices = [
    ...compat.experimentalItems.map((e) => `- [experimental] ${e.dimension}: ${e.label} (${e.value}) — verify exact version constraints.`),
    ...genericPacks.map((g) => `- ${g.ruleFragment}`),
  ];
  const buildText = (noticeLines) => [
    `# Engineering Guide\n\n- **Project:** ${config.projectName || 'Workspace'} (\`${config.projectType}\`, mode: \`${config.generationMode}\`, profile: \`${config.profileName || 'personal'}\`)\n- **Guidance:** ${repoMode}`,
    `## Mandatory Standards\n${commonRule.content}`,
    ...(noticeLines.length > 0 ? [`## Stack Support Notices\n${noticeLines.join('\n')}`] : []),
    `## Command Safety\n${safetyRule.content}`,
    `## Execution & Orchestration\n${orchestrationSteps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`,
    `## Reference Documentation\n${docKeys.map((k) => `- \`${k}\``).join('\n')}`,
  ].join('\n\n') + '\n';

  let text = buildText(notices);
  if (Buffer.byteLength(text, 'utf8') > MAX_INSTRUCTION_BYTES && genericPacks.length > 0) {
    text = buildText([
      ...compat.experimentalItems.map((e) => `- [experimental] ${e.dimension}: ${e.label}`),
      `- [generic] ${genericPacks.length} custom/generic stack item(s) active; inspect docs/custom-stack.md and official vendor docs before implementation.`,
    ]);
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_INSTRUCTION_BYTES) {
    text = Buffer.from(text, 'utf8').subarray(0, MAX_INSTRUCTION_BYTES - 64).toString('utf8').replace(/\n[^\n]*$/, '')
      + '\n\n... (truncated to fit client instruction budget; see docs/)\n';
  }
  return text;
}

/**
 * Composes the complete client-agnostic AI Intermediate Representation (`AiIr`).
 */
export function buildAiIr(config, { compat, detection = null, packRows } = {}) {
  const resolvedCompat = compat ?? evaluateCompatibility(config);
  const caps = deriveCapabilities(config);
  const qualityGates = resolveQualityGates(config, caps, detection);
  const genericPacks = collectGenericPacks(config, resolvedCompat);
  const commonRule = buildAlwaysOnDirectives(config, caps);
  const { rule: orchestrationRule, orchestrationSteps } = buildOrchestrationRule(config, caps);
  const safetyRule = buildCommandSafetyRule(qualityGates);
  const rules = Object.freeze([
    commonRule, buildWebRule(config, caps), buildMobileRule(config, caps),
    ...buildBackendRules(config, caps), orchestrationRule, safetyRule,
  ].filter(Boolean));
  const skills = selectSkills(config, caps, qualityGates);
  const roles = selectRoles(config, caps, qualityGates, skills);
  const resolvedPackRows = resolvePackRows(config, genericPacks, packRows);
  const ctx = { config, caps, compat: resolvedCompat, detection, qualityGates, genericPacks, packRows: resolvedPackRows, orchestrationSteps };
  const docs = Object.freeze({ ...buildCoreDocs(ctx), ...buildStackDocs(ctx) });
  const projectInstructions = renderInstructions({ config, caps, compat: resolvedCompat, genericPacks, commonRule, safetyRule, orchestrationSteps, docKeys: Object.keys(docs) });

  return Object.freeze({
    schemaVersion: 2,
    projectName: config?.projectName ?? null,
    projectType: config?.projectType,
    generationMode: config?.generationMode,
    profileName: config?.profileName ?? 'personal',
    clients: Object.freeze([...(config?.clients?.length ? config.clients : SUPPORTED_CLIENTS)]),
    dimensions: Object.freeze({ ...(config?.dimensions || {}) }),
    capabilities: caps, qualityGates, compat: resolvedCompat, genericPacks, packRows: resolvedPackRows,
    projectInstructions,
    instructionBytes: Buffer.byteLength(projectInstructions, 'utf8'),
    orchestrationSteps: Object.freeze(orchestrationSteps),
    rules, skills, roles, docs,
    mcpServers: Object.freeze(caps.figma ? { figma: Object.freeze({ url: 'https://mcp.figma.com/mcp', enabled: true }) } : {}),
    hooksRecommended: caps.hooks,
  });
}
