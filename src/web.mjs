const j = (x) => JSON.stringify(x, null, 2) + "\n";
export function webApp(pkg, full, hono, name) {
  const f = {};
  Object.assign(pkg.dependencies, {
    next: "^16.0.0",
    react: "^19.2.0",
    "react-dom": "^19.2.0",
    zustand: "^5.0.0",
    "@tanstack/react-query": "^5.0.0",
    clsx: "^2.1.0",
    "tailwind-merge": "^3.0.0",
    "class-variance-authority": "^0.7.1",
    "lucide-react": "^0.468.0",
    "react-hook-form": "^7.0.0",
    "@hookform/resolvers": "^5.0.0",
  });
  Object.assign(pkg.devDependencies, {
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "eslint-config-next": "^16.0.0",
    tailwindcss: "^4.0.0",
    "@tailwindcss/postcss": "^4.0.0",
    "@opennextjs/cloudflare": "^1.0.0",
    wrangler: "^4.0.0",
    "@playwright/test": "^1.50.0",
    "@testing-library/react": "^16.0.0",
  });
  Object.assign(pkg.scripts, {
    dev: "next dev",
    build: "next build",
    start: "next start",
    preview: "opennextjs-cloudflare build && opennextjs-cloudflare preview",
    deploy: "opennextjs-cloudflare build && opennextjs-cloudflare deploy",
    "test:e2e": "playwright test",
    "ui:add": "npx shadcn@latest add",
  });
  f["tsconfig.json"] = j({
    compilerOptions: {
      target: "ES2017",
      lib: ["dom", "dom.iterable", "esnext"],
      allowJs: true,
      skipLibCheck: true,
      strict: true,
      noEmit: true,
      esModuleInterop: true,
      module: "esnext",
      moduleResolution: "bundler",
      resolveJsonModule: true,
      isolatedModules: true,
      jsx: "react-jsx",
      incremental: true,
      plugins: [{ name: "next" }],
      paths: { "@/*": ["./src/*"] },
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
    exclude: ["node_modules"],
  });
  f["next-env.d.ts"] =
    '/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n';
  f["next.config.ts"] =
    "import type { NextConfig } from 'next';\nimport { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';\ninitOpenNextCloudflareForDev();\nconst config: NextConfig = {};\nexport default config;\n";
  f["open-next.config.ts"] =
    "import { defineCloudflareConfig } from '@opennextjs/cloudflare';\nexport default defineCloudflareConfig();\n";
  f["wrangler.jsonc"] = j({
    name,
    main: ".open-next/worker.js",
    compatibility_date: "2026-09-01",
    compatibility_flags: ["nodejs_compat"],
    assets: { directory: ".open-next/assets", binding: "ASSETS" },
  });
  f["postcss.config.mjs"] =
    'export default { plugins: { "@tailwindcss/postcss": {} } };\n';
  f["src/app/globals.css"] =
    '@import "tailwindcss";\n:root { --background: #ffffff; --foreground: #171717; --primary: #1d4ed8; --primary-foreground: #ffffff; --radius: 0.5rem; }\n@theme inline { --color-background: var(--background); --color-foreground: var(--foreground); --color-primary: var(--primary); --color-primary-foreground: var(--primary-foreground); --radius-md: var(--radius); }\nbody { background: var(--background); color: var(--foreground); }\n';
  f["src/app/layout.tsx"] =
    'import type { ReactNode } from "react";\nimport "./globals.css";\nexport default function RootLayout({children}:{children:ReactNode}) { return <html lang="en"><body>{children}</body></html>; }\n';
  f["src/app/page.tsx"] =
    'import { Button } from "@/components/ui/button";\nexport default function Page(){return <main className="mx-auto max-w-xl space-y-4 p-6"><h1 className="text-3xl font-semibold">Agentic starter</h1><p>Replace this screen with approved requirements.</p><Button>Starter button</Button></main>;}\n';
  f["src/lib/utils.ts"] =
    "import {clsx,type ClassValue} from 'clsx';\nimport {twMerge} from 'tailwind-merge';\nexport function cn(...inputs:ClassValue[]){return twMerge(clsx(inputs));}\n";
  f["src/components/ui/button.tsx"] =
    'import type {ComponentProps} from "react";\nimport {cn} from "@/lib/utils";\nexport function Button({className,...props}:ComponentProps<"button">){return <button type="button" className={cn("rounded-md bg-primary px-4 py-2 text-primary-foreground focus-visible:outline-2 disabled:opacity-50",className)} {...props}/>;}\n';
  f["components.json"] = j({
    $schema: "https://ui.shadcn.com/schema.json",
    style: "new-york",
    rsc: true,
    tsx: true,
    tailwind: {
      config: "",
      css: "src/app/globals.css",
      baseColor: "neutral",
      cssVariables: true,
      prefix: "",
    },
    iconLibrary: "lucide",
    aliases: {
      components: "@/components",
      utils: "@/lib/utils",
      ui: "@/components/ui",
      lib: "@/lib",
      hooks: "@/hooks",
    },
  });
  f["src/stores/ui-store.ts"] =
    "import { create } from 'zustand';\nimport type { UiState } from '../types/ui';\nexport const useUiStore = create<UiState>(set=>({menuOpen:false,setMenuOpen:menuOpen=>set({menuOpen})}));\n";
  f["src/types/ui.ts"] =
    "export interface UiState { menuOpen: boolean; setMenuOpen: (open: boolean) => void; }\n";
  f["playwright.config.ts"] =
    "import { defineConfig } from '@playwright/test';\nexport default defineConfig({testDir:'./e2e',use:{baseURL:'http://localhost:3000'},webServer:{command:'npm run dev',url:'http://localhost:3000',reuseExistingServer:!process.env.CI}});\n";
  f["e2e/home.spec.ts"] =
    "import {test,expect} from '@playwright/test';\ntest('starter page renders',async({page})=>{await page.goto('/');await expect(page.getByRole('heading',{name:'Agentic starter'})).toBeVisible();});\n";
  f["vitest.config.ts"] =
    "import {defineConfig} from 'vitest/config';\nexport default defineConfig({test:{include:['tests/**/*.test.ts']}});\n";
  f[".env.example"] = "NEXT_PUBLIC_API_BASE_URL=\n";
  f["docs/web-setup.md"] =
    "# Web setup\n\nOpenNext is selected to retain Next.js. Verify resolved adapter/Next versions and Workers preview before deployment. `npm run ui:add -- button` installs official shadcn registry components (starter Button is local and can be replaced after review). Add design tokens from Figma; run `npx playwright install chromium` then `npm run test:e2e`. CI checks the baseline, not live API or browser tests unless enabled. Configure cache bindings explicitly if required.\n";
  if (full) {
    f["src/app/api/health/route.ts"] =
      'export function GET(){return Response.json({status:"ok"});}\n';
    f["src/app/api/auth/[...all]/route.ts"] =
      `import { getCloudflareContext } from '@opennextjs/cloudflare';\nimport { createAuth, type AuthEnv } from '@/server/auth';\nasync function handler(req:Request){\n const { env } = await getCloudflareContext({async:true});\n const bindings = env as unknown as Partial<AuthEnv>;\n return createAuth({DATABASE_URL:bindings.DATABASE_URL ?? process.env.DATABASE_URL ?? '',BETTER_AUTH_SECRET:bindings.BETTER_AUTH_SECRET ?? process.env.BETTER_AUTH_SECRET ?? '',BETTER_AUTH_URL:bindings.BETTER_AUTH_URL ?? process.env.BETTER_AUTH_URL ?? ''}).handler(req);\n}\nexport {handler as GET,handler as POST};\n`;
    if (hono) {
      pkg.dependencies.hono = "^4.0.0";
      f["src/app/api/hono/[[...route]]/route.ts"] =
        "import {Hono} from 'hono';\nimport {handle} from 'hono/vercel';\nconst app = new Hono().basePath('/api/hono');\napp.get('/health',c=>c.json({status:'ok'}));\nexport const GET = handle(app);\nexport const POST = handle(app);\n";
    }
  }
  return f;
}
