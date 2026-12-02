# create-agentic-app v0.3.0 — বাংলা ব্যবহারবিধি

## ১. কী বানানো হয়েছে

`create-agentic-app` হলো একটি local-first, zero-runtime-dependency Node.js (`>=22`) CLI। এটি তোমার বেছে নেওয়া প্রযুক্তি স্ট্যাক অনুযায়ী প্রজেক্ট architecture (অথবা optional runnable starter app), পোর্টেবল `AGENTS.md`, Rules, Skills, Subagents, orchestration নির্দেশনা, এবং ডকুমেন্টেশন তৈরি করে। আগে থেকেই থাকা প্রজেক্টের জন্য non-destructive `ai-only` ও read-only `detect` মোড আছে। CLI নিজে কোনো AI চালায় না; Google Antigravity, Claude Code, OpenAI Codex বা Cursor-এর native runtime এজেন্ট চালায়।

## ২. Linux/Debian-এ Local ইনস্টল

Node.js `22+` এবং `npm` প্রয়োজন। Repository থেকে সরাসরি বা local tarball (`.tgz`) থেকে চালাও:

```bash
cd create-agentic-app
npm run check
npm link
create-agentic-app --help
```

অথবা packed tarball থেকে (কখনোই কেবল CLI-এর জন্য `sudo npm install -g` কোরো না):

```bash
npm install -g ./create-agentic-app-0.3.0.tgz
agentic --version
```

Package-টি এখনও `"private": true` অবস্থায় আছে এবং public npm registry-তে publish করা হয়নি, তাই `npx create-agentic-app@latest` চালাবে না।

## ৩. Generation মোড ও প্রজেক্ট টাইপ

- **তিনটি মোড (`--mode / -m`):**
  - `architecture` *(নতুন `create` প্রজেক্টের default)*: প্রফেশনাল ডিরেক্টরি স্ট্রাকচার, lint/typecheck/test/CI কনফিগ, env টেমপ্লেট, নূন্যতম compilable shell, ও সম্পূর্ণ AI সেটআপ তৈরি করে।
  - `starter` *(`--starter` বা `--mode starter`)*: UI, API route, health endpoint, schema ও test-সহ runnable starter স্লাইস তৈরি করে।
  - `ai-only` *(`init` ও `existing-project`-এর default)*: কোনো application code বা config না ছুঁয়ে শুধু AI rules, skills, subagents ও `docs/` যোগ করে।
- **৬টি প্রজেক্ট টাইপ (`--project-type / -p`, বা পুরনো `--template / -t`):**
  - `web-frontend` (`frontend-web`, `web`), `mobile-frontend` (`frontend-mobile`, `mobile`), `dedicated-backend` (`backend`, `api`), `fullstack-web` (`fullstack`), `existing-project` (`existing`), `custom-project` (`custom`)।

### উদাহরণ কমান্ড

```bash
# Personal profile সহ default architecture প্রজেক্ট
create-agentic-app my-web -p web-frontend --profile personal --figma
create-agentic-app my-api -p dedicated-backend --profile personal

# Full runnable starter app (consent-gated --install / --git)
create-agentic-app shop -p fullstack-web --hono --starter --figma --install --git
create-agentic-app mobile-app -p mobile-frontend --profile personal --starter --experimental

# নিজের কাস্টম প্রযুক্তি দিয়ে (অন্য স্ট্যাক চাপিয়ে না দিয়ে)
create-agentic-app fastapi-svc -p custom-project --language python --runtime custom --framework custom --pm none --testing pytest --custom-tech "FastAPI:framework,Polars:data"
```

TTY টার্মিনালে আর্গুমেন্ট ছাড়া `create` বা `init` চালালে conditional interactive wizard চালু হবে: backend প্রজেক্টে UI প্রশ্ন স্কিপ করবে, আর pure frontend প্রজেক্টে DB/Auth প্রশ্ন স্কিপ করবে। `--install` ও `--git` default-এ বন্ধ (`false`); explicit flag বা সম্মতি ছাড়া কখনো package install, `git init`, push, deploy বা migration চলে না।

## ৪. ১৫টি Dynamic ডাইমেনশন, Profiles ও Experimental গেট

- `--language`, `--runtime`, `--framework`, `--architecture`, `--styling`, `--ui`, `--state`, `--server-state`, `--database`, `--db-provider`, `--orm`, `--auth`, `--testing`, `--deployment`, `--pm` দিয়ে স্বাধীনভাবে স্ট্যাক বেছে নাও।
- Built-in profiles: `personal` (Next.js + Tailwind v4 + shadcn/ui + Zustand, Expo SDK 57 + NativeWind v5 RC, Workers + Hono + Neon + Drizzle + Better Auth) এবং `minimal` (নিরপেক্ষ baseline)। কাস্টম প্রোফাইল সেভ/ব্যবহার করতে `agentic profile <list|show|save|delete|validate>` ব্যবহার করো (`$XDG_CONFIG_HOME/create-agentic-app/profiles/`)।
- Experimental প্যাকেজ (`nativewind-v5`, `unistyles-v3`, `drizzle-rc`, `authjs`, `bun`, `deno`, `vitest-expo`) নিতে `--experimental` প্রয়োজন। অসঙ্গত সমন্বয় (যেমন `dedicated-backend`-এ `--figma`, বা `expo`-তে web CSS) আগেভাগেই reject হয়।

## ৫. Existing প্রজেক্ট Detect, Init, Update ও Migration

```bash
cd your-existing-project
agentic detect . --pretty           # read-only বিশ্লেষণ
agentic init . --detect --dry-run   # preview
agentic init . --detect             # non-destructive ai-only সেটআপ
agentic doctor .                    # manifest, AI files ও size budget পরীক্ষা
agentic info . --pretty             # সংরক্ষিত মেটাডাটা দেখাও
```

- আগে থেকেই `AGENTS.md` বা কাস্টম ফাইল থাকলে overwrite না করে Preserve করে এবং exit code `2` দেয় — conflict লিস্ট দেখে হাতে merge করো।
- `agentic update . [--add-client cursor] [--force --backup]`: `.agentic/manifest.json` (`schemaVersion: 2`) থেকে শুধু unmodified AI/doc ফাইল আপডেট করে। `v0.1.0` বা `v0.2.0` প্রজেক্টে `update` চালালে পুরনো application ফাইলগুলো আপনাআপনি `scaffolded` হিসেবে আলাদা হয়ে যাবে, ফলে `doctor` আর user-edited কোডের জন্য fail করবে না।
- `agentic check . [--pm npm|pnpm|yarn|bun]`: লক্ষ্য প্রজেক্টের `package.json` `scripts.check` চালানোর আগে trust notice দেখায় — অচেনা রিপোজিটরিতে আগে স্ক্রিপ্ট পড়ে নাও।

## ৬. চারটি AI Client Configuration Layout

Default চারটি client (`--clients antigravity,claude,codex,cursor`):

- **Antigravity:** `AGENTS.md`, `.agents/rules/*.md`, `.agents/skills/*/SKILL.md`, `.agents/agents/*.md` (read-only role-এ `run_command` বাদ + `commandExecutionPolicy: off`), optional `.agents/mcp_config.json` (`url`), opt-in `.agents/hooks.json` (`--hooks`)।
- **Claude Code:** `CLAUDE.md` (`@AGENTS.md` import), `.claude/rules/*.md` (`paths:`), `.claude/skills/*/SKILL.md` (audit skill-এ `allowed-tools` + `context: fork`), `.claude/agents/*.md`, optional `.mcp.json`, opt-in `.claude/settings.json`।
- **Codex:** `AGENTS.md`, shared `.agents/skills/`, `.codex/config.toml`, `.codex/agents/*.toml` (read-only role-এ `[features] shell_tool = false`), opt-in `.codex/hooks.json`।
- **Cursor:** `AGENTS.md`, `.cursorignore`, `.cursor/rules/*.mdc` (`alwaysApply: false` + `globs:`), shared `.agents/skills/`, `.cursor/agents/*.md` (`readonly: true`), optional `.cursor/mcp.json`, opt-in `.cursor/hooks.json` ও `.cursor/worktrees.json`।

## ৭. বর্তমান Validation সীমা ও Public Release ধাপ

- Offline পরীক্ষায় `npm run check` (`67/67` tests, `0` failed, `0` skipped) সব সিনট্যাক্স, `<= 250` লাইন লিমিট, JSON/JSONC/TOML/YAML পার্সিং, symlink/traversal সুরক্ষা ও manifest migration যাচাই করেছে।
- Live registry install (`npm install`), `next build`, `npx expo install --check`, Wrangler deploy, database migration ও AI IDE discovery পরীক্ষা করতে অনলাইন পরিবেশে `RUN_ONLINE_SMOKE=1 npm run test:smoke` চালাতে হবে।
- Public npm release (`v1.0.0`)-এর আগে `docs/RELEASE-PLAN.md`-এর ১১টি blocker (OSS `LICENSE`, public metadata, `"files"` থেকে `test/` বাদ দেওয়া, `npm view` নাম যাচাই, online smoke log, এবং human sign-off) সম্পন্ন করতে হবে।
