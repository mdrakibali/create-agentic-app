# Agentic Stack CLI — বাংলা ব্যবহারবিধি

## ১. কী বানানো হয়েছে

`create-agentic-app` হলো একটি local npm project generator। নতুন project-এর folder, package.json, starter source code, basic lint/typecheck/test/build scripts, AI Rules, Skills, Subagents, documentation ও CI তৈরি করে। Existing project-এর জন্য আলাদা AI-only mode আছে। CLI নিজে AI চালায় না; Antigravity, Claude Code, Codex বা Cursor-এর native agent runtime কাজ চালায়।

## ২. Debian Linux-এ install

Node.js 22+ ও npm লাগবে। ZIP extract করে:

```bash
cd create-agentic-app
npm test
npm link
create-agentic-app --help
```

অথবা `.tgz` download করে তার directory থেকে:

```bash
npm install -g ./create-agentic-app-0.2.0.tgz
agentic --help
```

Permission error হলে sudo ব্যবহার না করে user-owned npm prefix বা local execution ব্যবহার করো:

```bash
node /path/to/create-agentic-app/bin/cli.mjs --help
```

এখনও public npm registry-তে package publish করা হয়নি। তাই `npx create-agentic-app@latest` চালিও না: অন্য package resolve হতে পারে অথবা command fail করতে পারে। Local tarball দিয়ে চাইলে `npx --package ./create-agentic-app-0.2.0.tgz create-agentic-app --help` ব্যবহার করা যায়।

## ৩. নতুন project

```bash
create-agentic-app my-web --template frontend-web --figma --install --git
create-agentic-app my-mobile --template frontend-mobile --install --git
create-agentic-app my-api --template backend --install --git
create-agentic-app my-fullstack --template fullstack-web --install --git
create-agentic-app my-hono-fullstack --template fullstack-web --hono --install --git
```

`--install` বাদ দিলে offline scaffold তৈরি হবে। পরে `npm install` চালাও। `--git` শুধু local init করে, push করে না। `--figma` remote MCP config তৈরি করে; authorization তোমাকে করতে হবে। `--clients antigravity` দিয়ে শুধু Antigravity configuration নিতে পারো। Default চারটি client। `--dry-run` দিয়ে আগে কোন file তৈরি হবে দেখতে পারবে। Interactive terminal-এ argument বাদ দিলে নাম ও template জিজ্ঞেস করবে।

### Presets

- Web: Next.js App Router + Tailwind v4, shadcn registry config/local Button, Zustand, TanStack Query, Zod, forms, OpenNext/Wrangler। `src/app`, `components/ui`, `features`, `hooks`, `stores`, `services`, `types`, `data`, `utils`।
- Mobile: Expo Router, NativeWind v5 RC, Tailwind v4, Zustand, TanStack Query, MMKV এবং SecureStore। `src/app`, `styles/global.css`, `storage`, `components`, `features`। `npm run expo:check` চালিয়ে SDK-compatible versions নিশ্চিত করো। প্রয়োজনে `npm run expo:fix` এবং diff review; RC pair অক্ষত রাখো। MMKV-এর জন্য development build প্রয়োজন; Debian-এ Android SDK/Java setup করে `npm run android`, iOS local build-এর জন্য macOS। `npm run build` শুধু web export; device build আলাদা।
- Backend: Cloudflare Workers, Hono, Neon PostgreSQL, Drizzle, Better Auth, Zod, Vitest। `src/modules`, `database`, `middleware`, `services`, `repositories`, `types`, `utils`। `/health` sample endpoint।
- Full-stack: একই Next.js app-এর Route Handlers ও `src/server` layer; Neon, Drizzle, Better Auth। `--hono` দিলে `/api/hono/health` sample Hono route যোগ হবে। এটি আলাদা backend Worker নয়।

## ৪. Existing project

```bash
cd your-existing-project
agentic init . --template frontend-web --figma --dry-run
agentic init . --template frontend-web --figma
```

Existing source, package.json, lint, CI overwrite করে না। AGENTS.md থাকলে সেটি অক্ষত রাখে; conflict list দেখে হাতে merge করো। `.agentic/manifest.json` managed paths ও SHA-256 hash রাখে। এটি secrets রাখে না।

```bash
agentic doctor .
agentic info .
agentic update . --dry-run
agentic update .
```

Update শুধু unmodified generated AI files update করে; নিজের পরিবর্তিত files preserved থাকে। কোনো application source update করে না। আগে Git diff review করো। একই directory-তে concurrent generator চালিও না।

## ৫. Agent configuration কীভাবে ব্যবহার করবে

```text
AGENTS.md                      # common + selected stack rules + orchestration
CLAUDE.md                      # imports AGENTS.md
.agents/rules/engineering.md   # Antigravity always-on
.agents/skills/<name>/SKILL.md  # Antigravity + Codex + Cursor
.agents/agents/<role>.md       # Antigravity
.claude/skills/<name>/SKILL.md  # Claude Code
.claude/agents/<role>.md       # Claude Code
.codex/agents/<role>.toml      # Codex
.cursor/rules/engineering.mdc # Cursor always-on rules
.cursor/agents/<role>.md      # Cursor specialists
.cursor/mcp.json             # Optional Figma (UI preset)
.agentic/manifest.json         # safe updates
docs/requirements.md          # business requirements
docs/implementation-plan.md    # dependency / ownership / status / evidence
docs/agentic-workflow.md        # parallel execution protocol
docs/api-contract.md            # actual contracts
docs/design-map.md              # web/mobile only
```

Default main chat-ই Orchestrator। আলাদা custom main agent tool allowlist দিইনি, কারণ এতে built-in delegation tools হারানোর ঝুঁকি থাকে। Custom subagents প্রয়োজন অনুযায়ী চালু হবে, file তৈরি করলেই চলবে না। Rules কী মানতে হবে, Skills কীভাবে কাজ করবে, Subagents কে কাজ করবে। Parallel execution client-এর native capability ও quota-এর ওপর নির্ভর করে।

### প্রথম prompt (সব preset)

```text
Read AGENTS.md and docs/agentic-workflow.md. Inspect the actual repository.
Requirements: [paste team requirements]
Figma: [authorized frame links if applicable]
API spec: [URL/file if applicable]
Prepare architecture, API contracts, dependencies, file ownership and acceptance criteria.
Use actual concurrent subagents for independent analysis and large implementation tasks.
Start coding only after the plan is approved. Report any missing access or unsupported tools.
```

### Plan approve হওয়ার পর

```text
Execute the approved plan. Launch independent workers concurrently with isolated ownership.
Use applicable skills. Implement and test vertical feature slices; integrate each as soon as
its dependencies are ready. Review completed slices while others continue. Run actual checks,
fix confirmed issues, and provide handover evidence. Do not commit, push or deploy without approval.
```

Antigravity-তে `invoke_subagent`, client সমর্থন করলে `/swarm` বা `/teamwork`; Claude Code-এ native Agent tool; Codex-এ native subagent delegation; Cursor-এ Agent mode-এর native concurrent subagents। সব ক্ষেত্রে session activity দেখে সত্যিই multiple workers চলছে কি না যাচাই করো। একটি agent দিয়ে ছোট fix করাই যথেষ্ট।

## ৬. Project validation ও production release

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run build
# অথবা:
npm run check
```

এগুলো নতুন scaffold-এর scripts। Existing project-এর actual scripts inspect করো। CI npm ci ব্যবহার করে, তাই lockfile commit করা জরুরি। Web-এর browser test: `npx playwright install chromium` এবং `npm run test:e2e`। Backend ও fullstack-এর auth/DB setup-এর জন্য generated `docs/auth-setup.md` অনুসরণ করো। Strong auth secret, Neon test database, actual base URL এবং Worker secrets configure করো। `npm run db:generate` SQL generate করে; review ছাড়া migration নয়। `npm run db:migrate` কেবল authorized development DB-তে। Payment বা production DB কখনও automatic test নয়। Web Cloudflare preview: `npm run preview`। Backend local: `npm run dev`। অনুমোদন এবং staging verification ছাড়া `npm run deploy` চালিও না।

## ৭. বর্তমানে কী সীমাবদ্ধতা আছে

Generator-এর tests pass করেছে; npm registry DNS unavailable হওয়ায় generated apps install/build করা হয়নি। NativeWind v5 prerelease; Expo native compatibility স্থানীয়ভাবে পরীক্ষা আবশ্যক। shadcn registry config ও starter Button আছে; actual registry components `npm run ui:add -- button` দিয়ে যোগ করো। Better Auth basic email/password handler/schema আছে, সম্পূর্ণ login UI, email verification, reset, rate limit hardening এবং end-to-end auth test এখনও তোমার project-এর requirements অনুযায়ী করতে হবে। Neon default; Supabase switch, payment, Redis, queues, R2, native AI hooks ও plugin packaging এই release-এ নেই। MCP login automatic নয়। GitHub Actions-এ baseline validation আছে, remote deployment নেই। কোন scaffold-ই production-ready product বা verified complete integration নয়।

## ৮. Future public package

Source repo-তে commit করো; package name ownership পরীক্ষা করো; license নির্বাচন, compatibility matrix, registry-backed smoke tests, native build tests, security review এবং changelog যোগ করো। `private: true` সরানোর আগে সবগুলো complete করো। Public publish এখন প্রয়োজন নেই।

## ৯. Cursor যোগ করা (v0.2.0)

নতুন project-এ default চারটি client। শুধু Cursor চাইলে:

```bash
create-agentic-app my-web --template frontend-web --clients cursor --figma
```

আগের v0.1.0 দিয়ে তৈরি project-এ application code না বদলে Cursor যোগ করতে:

```bash
agentic update . --add-client cursor --dry-run
agentic update . --add-client cursor
agentic doctor .
```

আগের client-গুলো থাকবে। Existing modified files ও Cursor config overwrite হবে না; conflict হলে manually merge করো। Cursor skills সরাসরি shared `.agents/skills/` থেকে পড়ে, আলাদা copy প্রয়োজন নেই। Cursor Agent mode-এ `AGENTS.md` ও `docs/agentic-workflow.md` পড়ে independent কাজ concurrently delegate করতে বলো। Figma আগে enabled থাকলে `.cursor/mcp.json` আসবে; Settings > Tools & MCP থেকে authorize করো। চাইলে official Figma plugin ব্যবহার করো, একই server duplicate কোরো না। Live Cursor execution, cloud agents ও MCP login পরীক্ষা করা হয়নি। Native hooks/plugins এখনও automatic setup হয় না।
