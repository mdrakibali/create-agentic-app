/**
 * Web frontend/fullstack stack configurations, dependencies, and test setup.
 * @module scaffolds/web-config
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { formatJson } from '../utils/json.mjs';
import { getPmAdapter, isNextFramework, isPlaywrightActive } from './toolchain.mjs';
import {
  buildComponentsJson,
  buildWebTsconfig,
  NEUTRAL_TOKENS_CSS,
  SHADCN_GLOBALS_CSS,
} from './web-tokens.mjs';

function applyUiAndStateDeps(pkg, d, pm, isTs) {
  Object.assign(pkg.dependencies, {
    react: VERSIONS.react,
    'react-dom': VERSIONS['react-dom'],
  });
  if (isTs) {
    pkg.devDependencies['@types/react'] = VERSIONS['@types/react'];
    pkg.devDependencies['@types/react-dom'] = VERSIONS['@types/react-dom'];
  }
  if (d.uiLibrary === 'shadcn-ui' || d.uiLibrary === 'radix' || d.styling === 'tailwind-v4') {
    Object.assign(pkg.dependencies, {
      clsx: VERSIONS.clsx,
      'tailwind-merge': VERSIONS['tailwind-merge'],
      'class-variance-authority': VERSIONS['class-variance-authority'],
      'lucide-react': VERSIONS['lucide-react'],
    });
  }
  if (d.uiLibrary === 'shadcn-ui') {
    pkg.dependencies['react-hook-form'] = VERSIONS['react-hook-form'];
    pkg.dependencies['@hookform/resolvers'] = VERSIONS['@hookform/resolvers'];
    pkg.scripts['ui:add'] = pm.dlx('shadcn', 'add');
  }
  if (d.stateManagement === 'zustand') pkg.dependencies.zustand = VERSIONS.zustand;
  if (d.serverState === 'tanstack-query') {
    pkg.dependencies['@tanstack/react-query'] = VERSIONS['@tanstack/react-query'];
  }
}

function applyWebDeps(pkg, config) {
  const d = config.dimensions || {};
  const pm = getPmAdapter(config);
  const isTs = d.language === 'typescript';
  const isNext = isNextFramework(config);
  const isVite = d.framework === 'react-vite';
  const hasReact = isNext || isVite;

  if (hasReact) applyUiAndStateDeps(pkg, d, pm, isTs);
  if (isNext) {
    pkg.dependencies.next = VERSIONS.next;
    if (d.framework === 'nextjs-hono' || config.optionalModules?.honoAdapter) {
      pkg.dependencies.hono = VERSIONS.hono;
    }
    pkg.devDependencies['eslint-config-next'] = VERSIONS['eslint-config-next'];
    Object.assign(pkg.scripts, { dev: 'next dev', build: 'next build', start: 'next start' });
    if (d.styling === 'tailwind-v4') {
      Object.assign(pkg.devDependencies, {
        tailwindcss: VERSIONS.tailwindcss,
        '@tailwindcss/postcss': VERSIONS['@tailwindcss/postcss'],
        postcss: VERSIONS.postcss,
      });
    }
    if (d.deployment === 'opennext-cloudflare') {
      Object.assign(pkg.devDependencies, {
        '@opennextjs/cloudflare': VERSIONS['@opennextjs/cloudflare'],
        wrangler: VERSIONS.wrangler,
        '@cloudflare/workers-types': VERSIONS['@cloudflare/workers-types'],
      });
      Object.assign(pkg.scripts, {
        preview: 'opennextjs-cloudflare build && opennextjs-cloudflare preview',
        deploy: 'opennextjs-cloudflare build && opennextjs-cloudflare deploy',
        'cf:types': 'wrangler types',
      });
    }
  } else if (isVite) {
    Object.assign(pkg.devDependencies, {
      vite: VERSIONS.vite,
      '@vitejs/plugin-react': VERSIONS['@vitejs/plugin-react'],
      'vite-tsconfig-paths': VERSIONS['vite-tsconfig-paths'],
    });
    if (d.styling === 'tailwind-v4') {
      pkg.devDependencies.tailwindcss = VERSIONS.tailwindcss;
      pkg.devDependencies['@tailwindcss/vite'] = VERSIONS['@tailwindcss/vite'];
    }
    Object.assign(pkg.scripts, { dev: 'vite', build: 'vite build', preview: 'vite preview' });
  }

  if (d.testing === 'vitest' || d.testing === 'vitest-playwright') {
    pkg.devDependencies.vitest = VERSIONS.vitest;
    if (isTs) pkg.devDependencies['vite-tsconfig-paths'] = VERSIONS['vite-tsconfig-paths'];
    if (hasReact) {
      Object.assign(pkg.devDependencies, {
        '@vitejs/plugin-react': VERSIONS['@vitejs/plugin-react'],
        jsdom: VERSIONS.jsdom,
        '@testing-library/react': VERSIONS['@testing-library/react'],
        '@testing-library/dom': VERSIONS['@testing-library/dom'],
      });
    }
    pkg.scripts.test = 'vitest run';
  }
  if (isPlaywrightActive(config)) {
    pkg.devDependencies['@playwright/test'] = VERSIONS['@playwright/test'];
    pkg.scripts['test:e2e'] = 'playwright test';
  }
}

function applyNextFiles(files, d, name, isTs) {
  if (isTs) {
    files['next-env.d.ts'] =
      '/// <reference types="next" />\n/// <reference types="next/image-types/global" />\n';
  }
  const isCf = d.deployment === 'opennext-cloudflare';
  const typeImport = isTs ? "import type { NextConfig } from 'next';\n" : '';
  const typeAnn = isTs ? ': NextConfig' : '';
  files[`next.config.${isTs ? 'ts' : 'mjs'}`] = isCf
    ? `${typeImport}import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';\n\ninitOpenNextCloudflareForDev();\n\nconst nextConfig${typeAnn} = {};\n\nexport default nextConfig;\n`
    : `${typeImport}const nextConfig${typeAnn} = {};\n\nexport default nextConfig;\n`;
  if (isCf) {
    files['open-next.config.ts'] =
      "import { defineCloudflareConfig } from '@opennextjs/cloudflare';\n\nexport default defineCloudflareConfig();\n";
    files['wrangler.jsonc'] = formatJson({
      name,
      main: '.open-next/worker.js',
      compatibility_date: '2026-09-01',
      compatibility_flags: ['nodejs_compat'],
      assets: { directory: '.open-next/assets', binding: 'ASSETS' },
    });
  }
  if (d.styling === 'tailwind-v4') {
    files['postcss.config.mjs'] =
      'export default {\n  plugins: {\n    "@tailwindcss/postcss": {},\n  },\n};\n';
  }
}

function applyViteFiles(files, d, name, isTs) {
  const useTw = d.styling === 'tailwind-v4';
  const plugins = ['react()', ...(useTw ? ['tailwindcss()'] : []), ...(isTs ? ['tsconfigPaths()'] : [])];
  files[isTs ? 'vite.config.ts' : 'vite.config.mjs'] = [
    "import { defineConfig } from 'vite';",
    "import react from '@vitejs/plugin-react';",
    ...(useTw ? ["import tailwindcss from '@tailwindcss/vite';"] : []),
    ...(isTs ? ["import tsconfigPaths from 'vite-tsconfig-paths';"] : []),
    '',
    `export default defineConfig({\n  plugins: [${plugins.join(', ')}],\n});`,
    '',
  ].join('\n');
  files['index.html'] = [
    '<!doctype html>',
    '<html lang="en">',
    '  <head>',
    '    <meta charset="UTF-8" />',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `    <title>${name}</title>`,
    '  </head>',
    '  <body>',
    '    <div id="root"></div>',
    `    <script type="module" src="/src/main.${isTs ? 'tsx' : 'jsx'}"></script>`,
    '  </body>',
    '</html>',
    '',
  ].join('\n');
}

export function applyWebConfigScaffold(files, pkg, config) {
  const d = config.dimensions || {};
  const pm = getPmAdapter(config);
  const name = config.projectName || 'agentic-app';
  const isTs = d.language === 'typescript';
  const isNext = isNextFramework(config);
  const isVite = d.framework === 'react-vite';

  applyWebDeps(pkg, config);
  if (isTs) files['tsconfig.json'] = buildWebTsconfig(config);
  if (isNext) applyNextFiles(files, d, name, isTs);
  else if (isVite) applyViteFiles(files, d, name, isTs);

  const cssPath = isNext ? 'src/app/globals.css' : 'src/styles/globals.css';
  if (d.styling === 'tailwind-v4') {
    files[cssPath] = SHADCN_GLOBALS_CSS;
  } else {
    files['src/styles/tokens.css'] = NEUTRAL_TOKENS_CSS;
    if (isNext) files['src/app/globals.css'] = "@import '../styles/tokens.css';\n";
  }

  if (d.uiLibrary === 'shadcn-ui' && (isNext || isVite)) {
    const cssRef = d.styling === 'tailwind-v4' ? cssPath : 'src/styles/tokens.css';
    files['components.json'] = buildComponentsJson(cssRef, isNext, isTs);
  }

  if (d.testing === 'vitest' || d.testing === 'vitest-playwright') {
    const reactUi = isNext || isVite;
    const plug = [...(reactUi ? ['react()'] : []), ...(isTs ? ['tsconfigPaths()'] : [])];
    const glob = isTs ? '{ts,tsx}' : '{js,jsx,mjs}';
    files[isTs ? 'vitest.config.ts' : 'vitest.config.mjs'] = [
      "import { defineConfig } from 'vitest/config';",
      ...(reactUi ? ["import react from '@vitejs/plugin-react';"] : []),
      ...(isTs ? ["import tsconfigPaths from 'vite-tsconfig-paths';"] : []),
      '',
      `export default defineConfig({\n  plugins: [${plug.join(', ')}],\n  test: {`,
      ...(reactUi ? ["    environment: 'jsdom',"] : []),
      `    include: ['tests/**/*.test.${glob}'],\n  },\n});\n`,
    ].join('\n');
  }

  if (isPlaywrightActive(config)) {
    const port = isVite ? 5173 : 3000;
    files[isTs ? 'playwright.config.ts' : 'playwright.config.mjs'] = [
      "import { defineConfig } from '@playwright/test';",
      '',
      `export default defineConfig({\n  testDir: './e2e',\n  use: { baseURL: 'http://localhost:${port}' },`,
      `  webServer: {\n    command: '${pm.run('dev')}',\n    url: 'http://localhost:${port}',\n    reuseExistingServer: !process.env.CI,\n  },\n});\n`,
    ].join('\n');
  }
}
