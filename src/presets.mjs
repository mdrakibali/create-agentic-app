export const templates = [
  "frontend-web",
  "frontend-mobile",
  "backend",
  "fullstack-web",
];
export const profiles = {
  "frontend-web": { web: true },
  "frontend-mobile": { mobile: true },
  backend: { backend: true },
  "fullstack-web": { web: true, backend: true },
};
export const commonRules = `- Maximum 250 physical lines per handwritten JS/TS/TSX/JSX source file (including blanks/comments). Split large files by responsibility. Generated code, lockfiles and generated migrations are exempt; document other exceptions with team approval.
- Extract meaningful child components into individual files; avoid defining multiple substantial components in one file. Reuse existing components first.
- Put shared types/interfaces in src/types, mock/static data in src/data, utilities in src/utils; feature-local logic can live in its feature folder. Do not duplicate canonical schemas or shared types.
- TypeScript strict; avoid any, unsafe casts, ignored errors and unjustified dependencies. Prefer simple, readable modules over speculative abstraction.
- No secrets, personal data or tokens in source, logs, prompts or commits. Use environment examples without values; use test credentials only.
- Inspect existing code, requirements and actual scripts first. Never fabricate APIs, test results or performance evidence. Preserve user changes and do not reset unrelated work.
- Write tests with implementation; do not disable checks or weaken assertions to pass. Run lint, typecheck, tests and build (plus integration/E2E where applicable); report exact commands, exit codes and blockers.
- No push, deployment, live payments, destructive commands or production migrations without explicit approval. Use least privilege, isolated test data and a rollback plan.`;
export const webRules = `- Next.js App Router; prefer Server Components and add use client only when needed. Keep server-only code out of client bundles.
- Centralize shared colors, spacing, typography, radius and semantic tokens in src/app/globals.css; use semantic Tailwind v4 classes / CSS variables, avoid repeated raw hex and arbitrary values. Component-specific layout utilities are fine.
- Use shadcn/ui primitives and accessible semantics; verify focus, keyboard, responsive and loading/error/empty/success states.
- Use Zustand only for shared client state; TanStack Query for client-side server state when needed; avoid duplicate caches. Keep state local, effects minimal, stable keys; profile before memoizing. Avoid needless client fetches to your own Next API from server components.`;
export const mobileRules = `- Use Expo Router and NativeWind v5 + Tailwind v4; global design tokens in src/styles/global.css. Do not mix v4 NativeWind Babel instructions with v5.
- Shared client state in Zustand; remote state via TanStack Query. SecureStore for sensitive tokens; MMKV for non-sensitive persistence only. Rebuild native development client after native changes.
- Verify safe areas, keyboard, touch targets, accessibility, platform differences, list virtualization and Android/iOS behavior. Avoid unnecessary renders; measure before optimizing. Never claim device testing from web export alone.`;
export const backendRules = `- Validate input at boundaries (Zod); authenticate and authorize each resource and tenant. Consistent error shape; no stack traces or secrets returned.
- Separate routes, services, repositories and database schemas. Parameterize queries; bound pagination and timeouts; review indexes, N+1 and transactions.
- Use runtime-compatible database drivers; Neon HTTP is suitable for simple queries but not interactive transactions. Choose another supported driver if needed. Never silently weaken atomicity.
- Better Auth server-side only; verify trusted origins, secure cookies, session revocation, rate limits and CSRF/CORS for the actual deployment.
- Payments/webhooks/queues: verify signatures, idempotency, bounded retries, replay protection and recovery. Cache only appropriate data; document TTL, invalidation and tenant scope.
- Cloudflare Workers: inspect bindings and limits; do not assume long-running Node servers or local disk. Validate migrations in isolated DB; no automatic production schema changes.`;
export const orchestration = `# Execution protocol
1. Read AGENTS.md, requirements, relevant rules and actual repository scripts. Inspect Figma/API sources only with authorized access. Record assumptions, acceptance criteria, unresolved questions and dependencies in docs/implementation-plan.md.
2. For large work, dispatch actual independent subagent sessions concurrently (not merely describe a plan). Use the client-native delegation tool. If unavailable or quota limited, report that and use a safe sequential fallback. Do not claim parallel execution unless sessions were launched.
3. Agree shared design tokens, API schemas, database migration ownership and integration contracts before dependent implementation. Assign exclusive file ownership or isolated Git worktrees; one owner for shared files/lockfiles. Pass relevant rules and skills explicitly to each worker; no hidden-context assumptions.
4. Implement vertical feature slices, or frontend/backend concurrently against agreed contracts. Start test writing and independent research early. Integrate and review each feature as soon as dependencies are ready; continue other workers concurrently. Mock data is permitted only for development/tests, never evidence of actual API success.
5. Collect worker diffs and test results, integrate changes, resolve conflicts and launch independent review, security and QA passes. Fix confirmed findings; max three automated fix/recheck rounds before reporting blockers. Run full integrated validation once all edits finish. Do not let multiple workers mutate the same DB, port or workspace simultaneously.
6. Deliver a handover report with completed requirements, changed files, actual commands/results, unresolved risks, staging evidence, migration and rollback notes. Request approval before commit/push/deploy or production changes.
`;
const skills = {
  "project-planning": [
    "Plan a new feature or project, establish dependencies and acceptance criteria.",
    "Inspect repo and scripts; collect real requirements and sources; document architecture, contracts, dependency graph, risks and acceptance tests. Separate assumptions from confirmed facts.",
  ],
  "parallel-development": [
    "Coordinate large tasks using actual concurrent subagents.",
    "Read docs/agentic-workflow.md; create a dependency graph, assign exclusive paths, launch ready work concurrently using native tools, collect and integrate results, unlock dependent tasks, report actual sessions and blockers.",
  ],
  "figma-to-web": [
    "Implement or update web UI from Figma design.",
    "Retrieve authorized frame metadata and screenshot via Figma MCP or supplied exports; identify tokens and reusable components; implement responsive accessible UI; compare rendered browser screenshot against design; record discrepancies.",
  ],
  "figma-to-mobile": [
    "Implement mobile screens from Figma.",
    "Inspect frames, states and assets; map design tokens to NativeWind; account for safe areas, keyboard, navigation and platform behavior; test actual devices or report missing device evidence.",
  ],
  "react-development": [
    "Build Next.js components and improve rendering.",
    "Inspect existing components; plan server/client boundaries; extract meaningful child components, types and data; choose state ownership; run tests and profile before adding memoization.",
  ],
  "expo-development": [
    "Build Expo Router screens or native features.",
    "Check Expo SDK compatibility via expo install; use typed navigation and platform-safe APIs; test dev build on devices, verify accessibility and safe areas; never expose tokens in public env.",
  ],
  "api-integration": [
    "Connect real HTTP APIs to UI and validate integration.",
    "Read actual API contract, auth and error schema; build typed client; handle loading, empty, error, retries and auth; test authorized staging API and inspect network response; do not invent endpoints or report mocks as real.",
  ],
  "backend-development": [
    "Implement server endpoints, services and business logic.",
    "Establish schema and authorization; validate inputs, implement service and repository, consistent errors, pagination and timeouts; write success/failure integration tests.",
  ],
  "hono-api": [
    "Implement Hono routes and middleware.",
    "Check Worker bindings and route contracts; validate, authorize, implement typed Hono handlers; test using app.request or Worker integration tests; verify deployed runtime separately.",
  ],
  "drizzle-database": [
    "Design PostgreSQL schemas, queries and migrations.",
    "Inspect existing schema and driver capabilities; plan indexes and transaction guarantees; generate and review migration SQL; apply only to authorized isolated database; test data integrity and rollback strategy.",
  ],
  "better-auth": [
    "Implement or audit authentication with Better Auth.",
    "Read provider/runtime integration docs; generate schema, review migration; configure trusted origins and secure secrets; test sign-up, sign-in, session, sign-out, denied access and abuse protection against test DB.",
  ],
  "cloudflare-worker": [
    "Develop or deploy to Cloudflare Workers.",
    "Inspect adapter, compatibility flags, bindings and runtime limits; use preview/staging, validate secrets and logs; check cache/queue behavior if used; require approval before remote deploy.",
  ],
  "code-review": [
    "Independently review a diff against team rules.",
    "Read acceptance criteria, diff and affected code; find correctness, maintainability, 250-line, type and architecture issues; report severity, file:line, evidence and suggested fix. Reviewers do not modify code unless explicitly assigned.",
  ],
  "security-audit": [
    "Audit auth, inputs, secrets and dependencies.",
    "Review threat boundaries, resource-level authorization, injection, CSRF/CORS, secret exposure and sensitive logs. Use safe local/staging tests; report risk and reproducible evidence; no live exploit or destructive action.",
  ],
  "performance-audit": [
    "Investigate measured performance issues.",
    "Establish baseline, inspect render/network/query behavior, profile real bottlenecks and compare after changes; no fabricated metrics or unnecessary memoization.",
  ],
  testing: [
    "Write and execute tests for features and integration.",
    "Derive cases from acceptance criteria; write unit/contract/integration and appropriate E2E tests; cover failures and permissions; use isolated data; run actual scripts and report exit codes and skipped checks.",
  ],
  release: [
    "Prepare a verified handover and approved deployment.",
    "Run final checks on integrated code; verify env, migrations, staging smoke tests, observability and rollback; report evidence and blockers; require explicit approval before commit/push/deploy.",
  ],
};
const roles = {
  "web-engineer":
    "Implement assigned Next.js UI slices, reuse tokens and components, integrate APIs and write focused tests.",
  "mobile-engineer":
    "Implement assigned Expo screens, navigation, API and storage with device-specific checks.",
  "backend-engineer":
    "Implement assigned backend modules, validated contracts, authorization, services and integration tests.",
  "integration-engineer":
    "Integrate ready UI and backend against verified contracts; confirm real staging calls and error handling.",
  "database-engineer":
    "Own schema changes and migrations; validate SQL, indexes and integrity in isolated database.",
  "qa-engineer":
    "Write tests and execute authorized local/staging checks. Report actual commands, results and coverage gaps.",
  "code-reviewer":
    "Read-only independent review: correctness, 250-line policy, architecture, duplication and maintainability. Return file:line findings.",
  "security-auditor":
    "Read-only independent security review; report evidence, severity and safe remediation.",
  "performance-auditor":
    "Read-only analysis of measurable rendering, network and database bottlenecks; report evidence and proposals.",
  "devops-engineer":
    "Prepare CI, staging, deployment and rollback configuration; do not deploy or push without approval.",
};
export function selectPreset(template, hono = false) {
  const p = profiles[template];
  if (!p) throw Error("Unknown template");
  const rules = [
    commonRules,
    ...(p.web ? [webRules] : []),
    ...(p.mobile ? [mobileRules] : []),
    ...(p.backend ? [backendRules] : []),
  ];
  const names = [
    "project-planning",
    "parallel-development",
    "code-review",
    "security-audit",
    "performance-audit",
    "testing",
    "release",
    ...(p.web
      ? ["figma-to-web", "react-development", "cloudflare-worker"]
      : []),
    ...(p.mobile ? ["figma-to-mobile", "expo-development"] : []),
    ...(p.web || p.mobile ? ["api-integration"] : []),
    ...(p.backend
      ? [
          "backend-development",
          "drizzle-database",
          "better-auth",
          "cloudflare-worker",
        ]
      : []),
    ...(template === "backend" || hono ? ["hono-api"] : []),
  ];
  const agents = [
    "qa-engineer",
    "code-reviewer",
    "security-auditor",
    "performance-auditor",
    "devops-engineer",
    ...(p.web ? ["web-engineer"] : []),
    ...(p.mobile ? ["mobile-engineer"] : []),
    ...(p.web || p.mobile ? ["integration-engineer"] : []),
    ...(p.backend ? ["backend-engineer", "database-engineer"] : []),
  ];
  return {
    rules,
    skills: Object.fromEntries([...new Set(names)].map((n) => [n, skills[n]])),
    roles: Object.fromEntries(agents.map((n) => [n, roles[n]])),
  };
}
