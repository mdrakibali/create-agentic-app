import { DIMENSION_KEYS, getDimensionOption } from "../catalog/dimensions.mjs";

const WEB_ONLY_STYLING = new Set(["css-modules", "vanilla-css"]);
const WEB_ONLY_UI = new Set(["shadcn-ui", "radix"]);

function collectHardErrors(config, d, om, pt) {
  const errors = [];
  const isWorkers =
    d.runtime === "cloudflare-workers" || d.deployment === "cloudflare-workers";

  if (
    d.styling === "nativewind-v5" &&
    (d.framework !== "expo" ||
      pt === "web-frontend" ||
      pt === "dedicated-backend")
  ) {
    errors.push(
      "NativeWind v5 requires the Expo framework and mobile-compatible project type.",
    );
  }
  if (d.uiLibrary === "unistyles-v3" && d.styling === "nativewind-v5") {
    errors.push("Unistyles v3 cannot be combined with NativeWind v5.");
  }
  if (d.uiLibrary === "unistyles-v3" && d.framework !== "expo") {
    errors.push("Unistyles v3 requires the Expo framework.");
  }
  if (
    (WEB_ONLY_UI.has(d.uiLibrary) || WEB_ONLY_STYLING.has(d.styling)) &&
    (d.framework === "expo" || pt === "dedicated-backend")
  ) {
    errors.push(
      "Web UI libraries and CSS styling cannot be used with Expo or dedicated-backend.",
    );
  }
  if (
    d.deployment === "opennext-cloudflare" &&
    d.framework !== "nextjs" &&
    d.framework !== "nextjs-hono"
  ) {
    errors.push(
      "OpenNext Cloudflare deployment requires Next.js or Next.js + Hono.",
    );
  }
  if (d.deployment === "eas" && d.framework !== "expo") {
    errors.push("EAS deployment requires the Expo framework.");
  }
  if (
    isWorkers &&
    (d.databaseProvider === "local-sqlite" ||
      d.databaseProvider === "local-postgres")
  ) {
    errors.push(
      "Cloudflare Workers cannot connect to local-sqlite or local-postgres.",
    );
  }
  if (
    ((d.orm && d.orm !== "none") ||
      (d.databaseProvider && d.databaseProvider !== "none")) &&
    (!d.database || d.database === "none")
  ) {
    errors.push(
      'Cannot select an ORM or database provider when database is "none".',
    );
  }
  if (d.serverState === "rtk-query" && d.stateManagement !== "redux-toolkit") {
    errors.push("RTK Query requires Redux Toolkit for stateManagement.");
  }
  if (om.figmaMcp === true && pt === "dedicated-backend") {
    errors.push(
      "Figma MCP is not supported for dedicated-backend (no UI branch).",
    );
  }
  if (om.honoAdapter === true && pt !== "fullstack-web") {
    errors.push("honoAdapter (--hono) only applies to fullstack-web.");
  }
  if (d.testing === "vitest-playwright" && pt === "mobile-frontend") {
    errors.push("vitest-playwright is not supported on mobile-frontend.");
  }
  return errors;
}

function collectWarnings(d) {
  const warnings = [];
  const isWorkers =
    d.runtime === "cloudflare-workers" || d.deployment === "cloudflare-workers";

  if (d.framework === "expo" && d.packageManager === "pnpm") {
    warnings.push(
      "Expo with pnpm requires node-linker=hoisted in .npmrc for Metro compatibility.",
    );
  }
  if (d.databaseProvider === "neon") {
    warnings.push(
      "Neon HTTP driver does not support interactive transactions; use neon-serverless Pool when transactions are needed.",
    );
  }
  if (d.databaseProvider === "cloudflare-d1") {
    warnings.push(
      "Cloudflare D1 does not support interactive multi-statement SQL rollback transactions; use batch().",
    );
  }
  if (d.databaseProvider === "supabase") {
    warnings.push(
      "Supabase Supavisor transaction pooler requires prepare: false with postgres.js.",
    );
  }
  if (d.auth === "authjs") {
    warnings.push(
      "Auth.js is in maintenance-only mode; consider Better Auth for new projects.",
    );
  }
  if (d.auth === "better-auth" && d.database === "none") {
    warnings.push(
      'Better Auth with database "none" runs in stateless cookie-session mode without DB persistence.',
    );
  }
  if (d.styling === "nativewind-v5") {
    warnings.push(
      "NativeWind v5 is a release candidate (5.0.0-rc.0) and requires pinned lightningcss@1.30.1.",
    );
  }
  if (d.framework === "express" && isWorkers) {
    warnings.push(
      "Express on Cloudflare Workers requires the nodejs_compat compatibility flag.",
    );
  }
  if ((d.orm === "prisma" || d.orm === "kysely") && isWorkers) {
    warnings.push(
      "Prisma/Kysely on Cloudflare Workers requires a runtime-compatible Driver Adapter or dialect.",
    );
  }
  if (d.packageManager === "yarn") {
    warnings.push(
      "Yarn Berry PnP can break Metro, Next.js, or bundler resolution; configure nodeLinker: node-modules if needed.",
    );
  }
  return warnings;
}

/**
 * Evaluates stack compatibility, experimental gating, generic items, and runtime caveats.
 */
export function evaluateCompatibility(config) {
  const d = config?.dimensions || {};
  const om = config?.optionalModules || {};
  const pt = config?.projectType;

  const errors = collectHardErrors(config, d, om, pt);
  const warnings = collectWarnings(d);
  const experimentalItems = [];
  const genericItems = [];

  for (const dim of DIMENSION_KEYS) {
    const val = d[dim];
    const opt = getDimensionOption(dim, val);
    if (!opt) continue;
    if (opt.tier === "experimental") {
      experimentalItems.push({ dimension: dim, value: val, label: opt.label });
    } else if (opt.tier === "generic") {
      genericItems.push({ dimension: dim, value: val, label: opt.label });
    }
  }

  if (experimentalItems.length > 0 && !om.experimental) {
    const list = experimentalItems
      .map((i) => `${i.dimension}=${i.value}`)
      .join(", ");
    errors.push(
      `Experimental option(s) selected (${list}) require --experimental.`,
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    experimentalItems,
    genericItems,
  };
}

/**
 * Throws an Error with compatibility details when a resolved configuration is invalid.
 */
export function assertCompatibleConfig(config) {
  const result = evaluateCompatibility(config);
  if (!result.valid) {
    const err = new Error(
      `Incompatible configuration:\n- ${result.errors.join("\n- ")}`,
    );
    err.compatibility = result;
    throw err;
  }
  return result;
}
