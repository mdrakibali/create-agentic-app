import { authFiles, authDeps } from "./auth.mjs";
import { profiles } from "./presets.mjs";
import { webApp } from "./web.mjs";
import { mobileApp } from "./mobile.mjs";
const j = (x) => JSON.stringify(x, null, 2) + "\n";
export function appFiles(name, template, { hono = false, ci = true } = {}) {
  const p = profiles[template],
    f = {};
  const pkg = {
    name,
    version: "0.1.0",
    private: true,
    ...(!p.mobile ? { type: "module" } : { main: "expo-router/entry" }),
    engines: { node: ">=22" },
    scripts: {
      lint: "eslint .",
      typecheck: "tsc --noEmit",
      test: "vitest run",
      format: "prettier --write .",
      "format:check": "prettier --check .",
      check: "npm run lint && npm run typecheck && npm test && npm run build",
    },
    dependencies: { zod: "^4.0.0" },
    devDependencies: {
      typescript: "^5.9.0",
      eslint: "^9.0.0",
      "@eslint/js": "^9.0.0",
      "typescript-eslint": "^8.0.0",
      prettier: "^3.0.0",
      vitest: "^3.2.0",
      "@types/node": "^22.0.0",
    },
  };
  const baseFolders = [
    "src/types",
    "src/data",
    "src/utils",
    "src/constants",
    "src/config",
    "tests",
  ];
  for (const d of [
    ...baseFolders,
    ...(p.web || p.mobile
      ? [
          "src/components",
          "src/features",
          "src/hooks",
          "src/services",
          "src/stores",
          "src/providers",
          "src/schemas",
        ]
      : []),
    ...(p.backend
      ? [
          "src/" + (p.web ? "server/" : "") + "services",
          "src/" + (p.web ? "server/" : "") + "repositories",
          "drizzle",
        ]
      : []),
  ])
    f[d + "/.gitkeep"] = "";
  f[".gitignore"] =
    "node_modules/\n.next/\n.open-next/\n.expo/\n.wrangler/\ndist/\ncoverage/\n.env*\n!.env.example\n.dev.vars*\n!.dev.vars.example\n*.tsbuildinfo\n.agentic/tmp/\n";
  f[".prettierrc.json"] = j({
    singleQuote: true,
    semi: true,
    trailingComma: "all",
  });
  f[".prettierignore"] =
    "node_modules\n.next\n.open-next\n.expo\n.wrangler\ndist\ncoverage\npackage-lock.json\n.agentic\n";
  f["eslint.config.mjs"] =
    `import js from '@eslint/js';\nimport tseslint from 'typescript-eslint';\n${p.web ? "import nextVitals from 'eslint-config-next/core-web-vitals';\n" : ""}export default tseslint.config({ignores:['**/node_modules/**','**/.next/**','**/.open-next/**','**/.expo/**','**/.wrangler/**','**/dist/**','**/coverage/**','**/drizzle/**','**/*.d.ts']},js.configs.recommended,...tseslint.configs.recommended,${p.web ? "...nextVitals," : ""}{files:['**/*.{js,mjs,cjs,jsx,ts,tsx}'],rules:{'max-lines':['error',{max:250,skipBlankLines:false,skipComments:false}],'no-undef':'off', 'no-unused-vars':'off','@typescript-eslint/no-explicit-any':'error' }}, {files:['**/metro.config.js','**/*.cjs'],rules:{'@typescript-eslint/no-require-imports':'off'}});\n`;
  f["tests/smoke.test.ts"] =
    `import {describe,it,expect} from 'vitest';\nimport {isNonEmpty} from '../src/utils/is-non-empty';\ndescribe('starter utility',()=>{it('rejects whitespace',()=>expect(isNonEmpty(' ')).toBe(false));it('accepts text',()=>expect(isNonEmpty('ok')).toBe(true));});\n`;
  f["src/utils/is-non-empty.ts"] =
    "export function isNonEmpty(value: string): boolean { return value.trim().length > 0; }\n";
  if (p.web) Object.assign(f, webApp(pkg, p.backend, hono, name));
  if (p.mobile) Object.assign(f, mobileApp(pkg, name));
  if (p.backend) {
    Object.assign(pkg.dependencies, authDeps());
    Object.assign(pkg.devDependencies, { "drizzle-kit": "^0.31.0" });
    Object.assign(pkg.scripts, {
      "db:generate": "drizzle-kit generate",
      "db:migrate": "drizzle-kit migrate",
    });
    Object.assign(f, authFiles(p.web));
  }
  if (template === "backend") {
    Object.assign(pkg.dependencies, { hono: "^4.0.0" });
    Object.assign(pkg.devDependencies, {
      wrangler: "^4.0.0",
      "@cloudflare/workers-types": "^4.0.0",
    });
    Object.assign(pkg.scripts, {
      dev: "wrangler dev",
      build: "wrangler deploy --dry-run --outdir dist",
      deploy: "wrangler deploy",
      "cf:types": "wrangler types",
    });
    f["tsconfig.json"] = j({
      compilerOptions: {
        target: "ES2022",
        module: "ESNext",
        moduleResolution: "Bundler",
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: ["@cloudflare/workers-types", "node"],
      },
      include: ["src", "tests", "drizzle.config.ts"],
    });
    f["wrangler.jsonc"] = j({
      name,
      main: "src/index.ts",
      compatibility_date: "2026-09-01",
      compatibility_flags: ["nodejs_compat"],
    });
    f["src/app.ts"] =
      `import { Hono } from 'hono';\nimport { createAuth, type AuthEnv } from './auth';\nconst app = new Hono<{ Bindings: AuthEnv }>();\napp.get('/health', c => c.json({status:'ok'}));\napp.on(['GET','POST'],'/api/auth/*',c=>createAuth(c.env).handler(c.req.raw));\nexport default app;\n`;
    f["src/index.ts"] = "export { default } from './app';\n";
    f["tests/health.test.ts"] =
      "import {it,expect} from 'vitest';\nimport app from '../src/app';\nit('health endpoint',async()=>{const res=await app.request('/health');expect(res.status).toBe(200);expect(await res.json()).toEqual({status:'ok'});});\n";
    for (const d of [
      "src/modules",
      "src/middleware",
      "src/validators",
      "src/errors",
    ])
      f[d + "/.gitkeep"] = "";
  }
  if (ci)
    f[".github/workflows/ci.yml"] =
      `name: Validate\non: [push, pull_request]\npermissions:\n  contents: read\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: '22'\n      - run: npm ci\n      - run: npm run check\n`;
  f["package.json"] = j(pkg);
  f["README.md"] =
    `# ${name}\n\nPreset: ${template}. Generated by create-agentic-app.\n\n1. Run npm install and commit the lockfile (CI uses npm ci).\n2. Run npm run dev; npm run check runs lint/typecheck/tests/build.\n${p.mobile ? "3. NativeWind v5 is an RC; verify Expo native dependency versions with npx expo install --check, then rebuild development clients. Android/iOS device validation is required.\n" : ""}${p.backend ? "3. Follow docs/auth-setup.md before using real auth.\n" : ""}\nRead AGENTS.md and docs/agentic-workflow.md; enter actual requirements before implementation. Starter tests are smoke checks, not evidence of production readiness. No remote deployment or database changes are automatic.\n`;
  return f;
}
