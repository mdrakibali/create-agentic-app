/**
 * Web entry shells (architecture mode) and runnable starter slices (starter mode).
 * @module scaffolds/web-starter
 */

import { isNextFramework, isPlaywrightActive } from './toolchain.mjs';
import { addFullstackApiStarterRoutes } from './web-routes.mjs';

function addNeutralWebShells(files, config) {
  const d = config.dimensions || {};
  const name = config.projectName || 'agentic-app';
  const isTs = d.language === 'typescript';
  const isNext = isNextFramework(config);
  const isVite = d.framework === 'react-vite';
  const ext = isTs ? 'ts' : 'mjs';
  const jsxExt = isTs ? 'tsx' : 'jsx';
  const envKey = isVite ? 'VITE_API_BASE_URL' : 'NEXT_PUBLIC_API_BASE_URL';

  files[`src/config/env.${ext}`] = isTs
    ? `export interface PublicEnv {\n  apiBaseUrl: string;\n}\n\nexport function getPublicEnv(): PublicEnv {\n  return {\n    apiBaseUrl: process.env.${envKey} ?? '',\n  };\n}\n`
    : `export function getPublicEnv() {\n  return {\n    apiBaseUrl: process.env.${envKey} ?? '',\n  };\n}\n`;

  if (isTs) {
    files['src/types/health.ts'] = "export interface HealthStatus {\n  status: 'ok';\n}\n";
  }
  files[`src/utils/is-non-empty.${ext}`] = isTs
    ? 'export function isNonEmpty(value: string): boolean {\n  return value.trim().length > 0;\n}\n'
    : 'export function isNonEmpty(value) {\n  return String(value).trim().length > 0;\n}\n';

  if ((isNext || isVite) && (d.uiLibrary === 'shadcn-ui' || d.uiLibrary === 'radix' || d.styling === 'tailwind-v4')) {
    files[`src/lib/utils.${ext}`] = isTs
      ? "import { clsx, type ClassValue } from 'clsx';\nimport { twMerge } from 'tailwind-merge';\n\nexport function cn(...inputs: ClassValue[]) {\n  return twMerge(clsx(inputs));\n}\n"
      : "import { clsx } from 'clsx';\nimport { twMerge } from 'tailwind-merge';\n\nexport function cn(...inputs) {\n  return twMerge(clsx(inputs));\n}\n";
  }

  if (isNext) {
    files[`src/app/layout.${jsxExt}`] =
      `${isTs ? "import type { ReactNode } from 'react';\n" : ''}import './globals.css';\n\nexport default function RootLayout({ children }${isTs ? ': { children: ReactNode }' : ''}) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`;
    files[`src/app/page.${jsxExt}`] =
      `export default function HomePage() {\n  return (\n    <main className="mx-auto max-w-2xl p-6">\n      <h1 className="text-2xl font-semibold">${name}</h1>\n    </main>\n  );\n}\n`;
  } else if (isVite) {
    const cssImport = d.styling === 'tailwind-v4' ? './styles/globals.css' : './styles/tokens.css';
    files[`src/app/App.${jsxExt}`] =
      `export function App() {\n  return (\n    <main className="mx-auto max-w-2xl p-6">\n      <h1 className="text-2xl font-semibold">${name}</h1>\n    </main>\n  );\n}\n`;
    files[`src/main.${jsxExt}`] =
      `import { StrictMode } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport '${cssImport}';\nimport { App } from './app/App';\n\ncreateRoot(document.getElementById('root')${isTs ? '!' : ''}).render(\n  <StrictMode>\n    <App />\n  </StrictMode>,\n);\n`;
  } else {
    files[`src/index.${ext}`] = isTs
      ? "import type { HealthStatus } from './types/health';\n\nexport function getHealthStatus(): HealthStatus {\n  return { status: 'ok' };\n}\n"
      : "export function getHealthStatus() {\n  return { status: 'ok' };\n}\n";
  }

  if (d.testing === 'node-test') {
    files['tests/smoke.test.mjs'] =
      "import { describe, it } from 'node:test';\nimport assert from 'node:assert/strict';\n\ndescribe('smoke', () => {\n  it('verifies baseline assertion', () => {\n    assert.equal('ok'.trim().length > 0, true);\n  });\n});\n";
  } else if (d.testing !== 'none') {
    const importPath = isTs ? '@/utils/is-non-empty' : '../src/utils/is-non-empty.mjs';
    files[`tests/smoke.test.${ext}`] =
      `import { describe, it, expect } from 'vitest';\nimport { isNonEmpty } from '${importPath}';\n\ndescribe('smoke utility', () => {\n  it('rejects whitespace', () => {\n    expect(isNonEmpty('   ')).toBe(false);\n  });\n  it('accepts non-empty strings', () => {\n    expect(isNonEmpty('ok')).toBe(true);\n  });\n});\n`;
  }
}

function addReactStarterSlices(files, d, isTs, isNext, isVite) {
  const jsxExt = isTs ? 'tsx' : 'jsx';
  const usesCn = d.uiLibrary === 'shadcn-ui' || d.uiLibrary === 'radix' || d.styling === 'tailwind-v4';
  const clsExpr = usesCn
    ? "cn('rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50', className)"
    : 'className';
  const cnImport = isTs ? '@/lib/utils' : '../../lib/utils.mjs';
  files[`src/components/ui/button.${jsxExt}`] = [
    ...(isTs ? ["import type { ComponentProps } from 'react';"] : []),
    ...(usesCn ? [`import { cn } from '${cnImport}';`] : []),
    '',
    `export function Button({ className, ...props }${isTs ? ": ComponentProps<'button'>" : ''}) {`,
    `  return <button type="button" className={${clsExpr}} {...props} />;`,
    '}',
    '',
  ].join('\n');

  if (d.stateManagement === 'zustand') {
    if (isTs) {
      files['src/types/ui.ts'] =
        'export interface UiState {\n  menuOpen: boolean;\n  setMenuOpen: (open: boolean) => void;\n}\n';
    }
    files[`src/stores/ui-store.${isTs ? 'ts' : 'mjs'}`] =
      `import { create } from 'zustand';\n${isTs ? "import type { UiState } from '../types/ui';\n\n" : ''}export const useUiStore = create${isTs ? '<UiState>' : ''}((set) => ({\n  menuOpen: false,\n  setMenuOpen: (menuOpen) => set({ menuOpen }),\n}));\n`;
  }

  if (d.serverState === 'tanstack-query') {
    files[`src/providers/query-provider.${jsxExt}`] =
      `${isNext ? "'use client';\n\n" : ''}import { useState${isTs ? ', type ReactNode' : ''} } from 'react';\nimport { QueryClient, QueryClientProvider } from '@tanstack/react-query';\n\nexport function QueryProvider({ children }${isTs ? ': { children: ReactNode }' : ''}) {\n  const [client] = useState(() => new QueryClient());\n  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;\n}\n`;
  }

  const starterBody =
    '    <main className="mx-auto max-w-xl space-y-4 p-6">\n      <h1 className="text-3xl font-semibold">Agentic starter</h1>\n      <p>Replace this screen with approved requirements.</p>\n      <Button>Starter button</Button>\n    </main>';
  const btnImport = isTs ? '@/components/ui/button' : '../components/ui/button.jsx';
  const queryImport = isTs ? '@/providers/query-provider' : '../providers/query-provider.jsx';
  if (isNext) {
    if (d.serverState === 'tanstack-query') {
      files[`src/app/layout.${jsxExt}`] =
        `${isTs ? "import type { ReactNode } from 'react';\n" : ''}import './globals.css';\nimport { QueryProvider } from '${queryImport}';\n\nexport default function RootLayout({ children }${isTs ? ': { children: ReactNode }' : ''}) {\n  return (\n    <html lang="en">\n      <body>\n        <QueryProvider>{children}</QueryProvider>\n      </body>\n    </html>\n  );\n}\n`;
    }
    files[`src/app/page.${jsxExt}`] =
      `import { Button } from '${btnImport}';\n\nexport default function HomePage() {\n  return (\n${starterBody}\n  );\n}\n`;
  } else if (isVite) {
    files[`src/app/App.${jsxExt}`] =
      `import { Button } from '${btnImport}';\n\nexport function App() {\n  return (\n${starterBody}\n  );\n}\n`;
    if (d.serverState === 'tanstack-query') {
      const cssImport = d.styling === 'tailwind-v4' ? './styles/globals.css' : './styles/tokens.css';
      files[`src/main.${jsxExt}`] =
        `import { StrictMode } from 'react';\nimport { createRoot } from 'react-dom/client';\nimport '${cssImport}';\nimport { QueryProvider } from './providers/query-provider';\nimport { App } from './app/App';\n\ncreateRoot(document.getElementById('root')${isTs ? '!' : ''}).render(\n  <StrictMode>\n    <QueryProvider>\n      <App />\n    </QueryProvider>\n  </StrictMode>,\n);\n`;
    }
  }

  if (isTs && (d.testing === 'vitest' || d.testing === 'vitest-playwright')) {
    files['tests/ui.test.tsx'] =
      "import { describe, it, expect } from 'vitest';\nimport { render, screen } from '@testing-library/react';\nimport { Button } from '@/components/ui/button';\n\ndescribe('Button starter', () => {\n  it('renders button label', () => {\n    render(<Button>Action</Button>);\n    expect(screen.getByRole('button', { name: 'Action' })).toBeDefined();\n  });\n});\n";
  }
}

export function applyWebStarterScaffold(files, _pkg, config) {
  addNeutralWebShells(files, config);
  if (config.generationMode !== 'starter') return;

  const d = config.dimensions || {};
  const isTs = d.language === 'typescript';
  const isNext = isNextFramework(config);
  const isVite = d.framework === 'react-vite';

  if (isNext || isVite) {
    addReactStarterSlices(files, d, isTs, isNext, isVite);
    if (isPlaywrightActive(config)) {
      files[`e2e/home.spec.${isTs ? 'ts' : 'mjs'}`] =
        "import { test, expect } from '@playwright/test';\n\ntest('starter page renders', async ({ page }) => {\n  await page.goto('/');\n  await expect(page.getByRole('heading', { name: 'Agentic starter' })).toBeVisible();\n});\n";
    }
  }
  if (isNext && config.projectType === 'fullstack-web') {
    addFullstackApiStarterRoutes(files, config);
  }
}
