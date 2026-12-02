/**
 * Expo / React Native mobile scaffold generator (architecture and starter modes).
 * @module scaffolds/mobile
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { formatJson } from '../utils/json.mjs';
import { getPmAdapter } from './toolchain.mjs';

function applyExpoDeps(pkg, config) {
  const d = config.dimensions || {};
  const om = config.optionalModules || {};
  const pm = getPmAdapter(config);
  const isTs = d.language === 'typescript';

  Object.assign(pkg.dependencies, {
    expo: VERSIONS.expo,
    react: VERSIONS.mobileReact,
    'react-native': VERSIONS['react-native'],
    'react-dom': VERSIONS.mobileReact,
    'react-native-web': VERSIONS['react-native-web'],
    'expo-router': VERSIONS['expo-router'],
    'expo-linking': VERSIONS['expo-linking'],
    'expo-constants': VERSIONS['expo-constants'],
    'expo-status-bar': VERSIONS['expo-status-bar'],
    'expo-system-ui': VERSIONS['expo-system-ui'],
    'expo-dev-client': VERSIONS['expo-dev-client'],
    'react-native-screens': VERSIONS['react-native-screens'],
    'react-native-safe-area-context': VERSIONS['react-native-safe-area-context'],
  });
  if (om.secureStore) pkg.dependencies['expo-secure-store'] = VERSIONS['expo-secure-store'];
  if (om.mmkv) {
    pkg.dependencies['react-native-mmkv'] = VERSIONS['react-native-mmkv'];
    pkg.dependencies['react-native-nitro-modules'] = VERSIONS['react-native-nitro-modules'];
  }
  if (d.stateManagement === 'zustand') pkg.dependencies.zustand = VERSIONS.zustand;
  if (d.serverState === 'tanstack-query') {
    pkg.dependencies['@tanstack/react-query'] = VERSIONS['@tanstack/react-query'];
  }
  if (isTs) pkg.devDependencies['@types/react'] = VERSIONS['@types/react'];

  if (d.styling === 'nativewind-v5') {
    Object.assign(pkg.dependencies, {
      nativewind: VERSIONS.nativewind,
      'react-native-css': VERSIONS['react-native-css'],
      'react-native-reanimated': VERSIONS['react-native-reanimated'],
      'react-native-worklets': VERSIONS['react-native-worklets'],
    });
    Object.assign(pkg.devDependencies, {
      tailwindcss: VERSIONS.mobileTailwindcss,
      '@tailwindcss/postcss': VERSIONS.mobileTailwindcssPostcss,
      postcss: VERSIONS.postcss,
      lightningcss: VERSIONS.lightningcss,
    });
    pkg.overrides = { lightningcss: VERSIONS.lightningcss };
  }

  Object.assign(pkg.scripts, {
    dev: 'expo start --dev-client',
    build: 'expo export --platform web',
    android: 'expo run:android',
    ios: 'expo run:ios',
    'expo:check': pm.exec('expo', 'install --check'),
    'expo:fix': pm.exec('expo', 'install --fix'),
  });
}

function applyMobileTesting(files, pkg, d, isTs) {
  if (d.testing === 'jest-expo') {
    pkg.devDependencies.jest = VERSIONS.jest;
    pkg.devDependencies['jest-expo'] = VERSIONS['jest-expo'];
    if (isTs) pkg.devDependencies['@types/jest'] = VERSIONS['@types/jest'];
    pkg.scripts.test = 'jest';
    files['jest.config.js'] =
      "module.exports = {\n  preset: 'jest-expo',\n  testMatch: ['**/tests/**/*.test.[jt]s?(x)'],\n};\n";
    files[`tests/smoke.test.${isTs ? 'ts' : 'js'}`] =
      "import { isNonEmpty } from '../src/utils/is-non-empty';\n\ndescribe('smoke utility', () => {\n  it('rejects whitespace', () => {\n    expect(isNonEmpty('   ')).toBe(false);\n  });\n  it('accepts non-empty strings', () => {\n    expect(isNonEmpty('ok')).toBe(true);\n  });\n});\n";
    return;
  }
  if (d.testing === 'vitest' || d.testing === 'vitest-expo') {
    pkg.devDependencies.vitest = VERSIONS.vitest;
    if (isTs) pkg.devDependencies['vite-tsconfig-paths'] = VERSIONS['vite-tsconfig-paths'];
    pkg.scripts.test = 'vitest run';
    files[isTs ? 'vitest.config.ts' : 'vitest.config.mjs'] = [
      "import { defineConfig } from 'vitest/config';",
      ...(isTs ? ["import tsconfigPaths from 'vite-tsconfig-paths';"] : []),
      '',
      'export default defineConfig({',
      ...(isTs ? ['  plugins: [tsconfigPaths()],'] : []),
      `  test: {\n    include: ['tests/**/*.test.${isTs ? '{ts,tsx}' : '{js,jsx,mjs}'}'],\n  },\n});\n`,
    ].join('\n');
    const imp = isTs ? '@/utils/is-non-empty' : '../src/utils/is-non-empty';
    files[`tests/smoke.test.${isTs ? 'ts' : 'mjs'}`] =
      `import { describe, it, expect } from 'vitest';\nimport { isNonEmpty } from '${imp}';\n\ndescribe('smoke utility', () => {\n  it('rejects whitespace', () => {\n    expect(isNonEmpty('   ')).toBe(false);\n  });\n  it('accepts non-empty strings', () => {\n    expect(isNonEmpty('ok')).toBe(true);\n  });\n});\n`;
    return;
  }
  if (d.testing === 'node-test') {
    pkg.scripts.test = 'node --test';
    files['tests/smoke.test.mjs'] =
      "import { describe, it } from 'node:test';\nimport assert from 'node:assert/strict';\n\ndescribe('smoke', () => {\n  it('verifies baseline assertion', () => {\n    assert.equal('ok'.trim().length > 0, true);\n  });\n});\n";
  }
}

export function applyMobileScaffold(files, pkg, config) {
  const d = config.dimensions || {};
  const om = config.optionalModules || {};
  const name = config.projectName || 'agentic-app';
  const isTs = d.language === 'typescript';
  const isExpo = d.framework === 'expo';
  const ext = isTs ? 'ts' : 'mjs';
  const jsxExt = isTs ? 'tsx' : 'jsx';

  files[`src/config/env.${ext}`] = isTs
    ? "export interface MobileEnv {\n  apiBaseUrl: string;\n}\n\nexport function getMobileEnv(): MobileEnv {\n  return {\n    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',\n  };\n}\n"
    : "export function getMobileEnv() {\n  return {\n    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? '',\n  };\n}\n";
  if (isTs) files['src/types/app.ts'] = 'export interface AppStatus {\n  ready: boolean;\n}\n';
  files[`src/utils/is-non-empty.${ext}`] = isTs
    ? 'export function isNonEmpty(value: string): boolean {\n  return value.trim().length > 0;\n}\n'
    : 'export function isNonEmpty(value) {\n  return String(value).trim().length > 0;\n}\n';

  if (d.packageManager === 'pnpm') files['.npmrc'] = 'node-linker=hoisted\n';
  applyMobileTesting(files, pkg, d, isTs);

  if (!isExpo) {
    if (isTs) {
      files['tsconfig.json'] = formatJson({
        compilerOptions: {
          target: 'ES2022',
          module: 'ESNext',
          moduleResolution: 'Bundler',
          strict: config.conventions?.strictTypeScript ?? true,
          noEmit: true,
          skipLibCheck: true,
          types: ['node'],
          paths: { '@/*': ['./src/*'] },
        },
        include: ['src', 'tests'],
      });
    }
    files[`src/index.${ext}`] = 'export const appReady = true;\n';
    return;
  }

  applyExpoDeps(pkg, config);
  const useNw = d.styling === 'nativewind-v5';
  const bundleId = `com.local.${name.replace(/[^a-z0-9]/g, '')}`;
  if (isTs) {
    files['tsconfig.json'] = formatJson({
      extends: 'expo/tsconfig.base',
      compilerOptions: {
        strict: config.conventions?.strictTypeScript ?? true,
        paths: { '@/*': ['./src/*'] },
      },
      include: ['**/*.ts', '**/*.tsx', '.expo/types/**/*.ts', ...(useNw ? ['nativewind-env.d.ts'] : [])],
    });
  }
  files['app.json'] = formatJson({
    expo: {
      name,
      slug: name,
      scheme: name,
      plugins: ['expo-router', ...(om.secureStore ? ['expo-secure-store'] : [])],
      userInterfaceStyle: 'automatic',
      web: { bundler: 'metro', output: 'static' },
      android: { package: bundleId },
      ios: { bundleIdentifier: bundleId },
    },
  });
  files['eas.json'] = formatJson({
    build: {
      development: { developmentClient: true, distribution: 'internal' },
      preview: { distribution: 'internal' },
      production: {},
    },
  });
  files['metro.config.js'] = useNw
    ? "const { getDefaultConfig } = require('expo/metro-config');\nconst { withNativewind } = require('nativewind/metro');\n\nmodule.exports = withNativewind(getDefaultConfig(__dirname));\n"
    : "const { getDefaultConfig } = require('expo/metro-config');\n\nmodule.exports = getDefaultConfig(__dirname);\n";

  if (useNw) {
    files['postcss.config.mjs'] =
      'export default {\n  plugins: {\n    "@tailwindcss/postcss": {},\n  },\n};\n';
    files['nativewind-env.d.ts'] = '/// <reference types="react-native-css/types" />\n';
    files['src/styles/global.css'] =
      '@import "tailwindcss/theme.css" layer(theme);\n@import "tailwindcss/preflight.css" layer(base);\n@import "tailwindcss/utilities.css";\n@import "nativewind/theme";\n\n@theme {\n  --color-brand: #1d4ed8;\n}\n';
  } else {
    files[`src/styles/tokens.${ext}`] =
      "export const tokens = {\n  colors: { brand: '#1d4ed8', background: '#ffffff', foreground: '#111827' },\n  radius: { md: 8 },\n};\n";
  }

  const cssImport = useNw ? "import '../styles/global.css';\n" : '';
  files[`src/app/_layout.${jsxExt}`] =
    `${cssImport}import { Stack } from 'expo-router';\n\nexport default function RootLayout() {\n  return <Stack />;\n}\n`;
  files[`src/app/index.${jsxExt}`] =
    `import { Text, View } from 'react-native';\n\nexport default function HomeScreen() {\n  return (\n    <View>\n      <Text>${name}</Text>\n    </View>\n  );\n}\n`;

  if (config.generationMode !== 'starter') return;

  if (om.mmkv) {
    files[`src/storage/native.${ext}`] =
      "import { createMMKV } from 'react-native-mmkv';\n\nexport const storage = createMMKV();\n";
  }
  if (om.secureStore) {
    files[`src/storage/secure.${ext}`] = isTs
      ? "import * as SecureStore from 'expo-secure-store';\n\nexport const saveSecret = (key: string, value: string) => SecureStore.setItemAsync(key, value);\nexport const readSecret = (key: string) => SecureStore.getItemAsync(key);\n"
      : "import * as SecureStore from 'expo-secure-store';\n\nexport const saveSecret = (key, value) => SecureStore.setItemAsync(key, value);\nexport const readSecret = (key) => SecureStore.getItemAsync(key);\n";
  }
  if (d.stateManagement === 'zustand') {
    if (isTs) {
      files['src/types/ui.ts'] =
        'export interface UiState {\n  menuOpen: boolean;\n  setMenuOpen: (open: boolean) => void;\n}\n';
    }
    files[`src/stores/ui-store.${isTs ? 'ts' : 'js'}`] =
      `import { create } from 'zustand';\n${isTs ? "import type { UiState } from '../types/ui';\n\n" : ''}export const useUiStore = create${isTs ? '<UiState>' : ''}((set) => ({\n  menuOpen: false,\n  setMenuOpen: (menuOpen) => set({ menuOpen }),\n}));\n`;
  }
  if (d.serverState === 'tanstack-query') {
    files[`src/app/_layout.${jsxExt}`] =
      `${cssImport}import { useState } from 'react';\nimport { Stack } from 'expo-router';\nimport { QueryClient, QueryClientProvider } from '@tanstack/react-query';\n\nexport default function RootLayout() {\n  const [client] = useState(() => new QueryClient());\n  return (\n    <QueryClientProvider client={client}>\n      <Stack />\n    </QueryClientProvider>\n  );\n}\n`;
  }
  files[`src/app/index.${jsxExt}`] = useNw
    ? "import { Text, View } from 'react-native';\n\nexport default function HomeScreen() {\n  return (\n    <View className=\"flex-1 items-center justify-center p-6\">\n      <Text className=\"text-2xl font-bold text-brand\">Agentic starter</Text>\n    </View>\n  );\n}\n"
    : "import { Text, View } from 'react-native';\n\nexport default function HomeScreen() {\n  return (\n    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>\n      <Text>Agentic starter</Text>\n    </View>\n  );\n}\n";
}
