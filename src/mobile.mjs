const j = (x) => JSON.stringify(x, null, 2) + "\n";
export function mobileApp(pkg, name) {
  const f = {};
  Object.assign(pkg.dependencies, {
    expo: "57.0.22",
    react: "19.2.3",
    "react-native": "0.86.3",
    "expo-router": "latest",
    "expo-linking": "latest",
    "expo-constants": "latest",
    "expo-status-bar": "latest",
    "react-native-screens": "latest",
    "react-native-safe-area-context": "latest",
    "react-native-web": "^0.21.0",
    "react-dom": "19.2.3",
    "expo-system-ui": "latest",
    "expo-dev-client": "latest",
    "expo-secure-store": "latest",
    "react-native-reanimated": "4.5.1",
    "react-native-worklets": "0.10.1",
    nativewind: "5.0.0-rc.0",
    "react-native-css": "3.1.0-rc.0",
    zustand: "^5.0.0",
    "@tanstack/react-query": "^5.0.0",
    "react-native-mmkv": "^4.0.0",
    "react-native-nitro-modules": "latest",
  });
  Object.assign(pkg.devDependencies, {
    "@types/react": "^19.0.0",
    tailwindcss: "4.1.12",
    "@tailwindcss/postcss": "4.1.12",
    postcss: "^8.0.0",
    lightningcss: "1.30.1",
  });
  pkg.overrides = { lightningcss: "1.30.1" };
  Object.assign(pkg.scripts, {
    dev: "expo start --dev-client",
    build: "expo export --platform web",
    android: "expo run:android",
    ios: "expo run:ios",
    "expo:check": "expo install --check",
    "expo:fix": "expo install --fix",
  });
  f["tsconfig.json"] = j({
    extends: "expo/tsconfig.base",
    compilerOptions: { strict: true, paths: { "@/*": ["./src/*"] } },
    include: [
      "**/*.ts",
      "**/*.tsx",
      ".expo/types/**/*.ts",
      "nativewind-env.d.ts",
    ],
  });
  f["app.json"] = j({
    expo: {
      name,
      slug: name,
      scheme: name,
      plugins: ["expo-router", "expo-secure-store"],
      userInterfaceStyle: "automatic",
      android: { package: "com.local." + name.replace(/[^a-z0-9]/g, "") },
      ios: { bundleIdentifier: "com.local." + name.replace(/[^a-z0-9]/g, "") },
    },
  });
  f["eas.json"] = j({
    build: {
      development: { developmentClient: true, distribution: "internal" },
      preview: { distribution: "internal" },
      production: {},
    },
  });
  f["metro.config.js"] =
    "const {getDefaultConfig}=require('expo/metro-config');\nconst {withNativewind}=require('nativewind/metro');\nmodule.exports=withNativewind(getDefaultConfig(__dirname));\n";
  f["postcss.config.mjs"] =
    'export default {plugins:{"@tailwindcss/postcss":{}}};\n';
  f["nativewind-env.d.ts"] =
    '/// <reference types="react-native-css/types" />\n';
  f["src/styles/global.css"] =
    '@import "tailwindcss/theme.css" layer(theme);\n@import "tailwindcss/preflight.css" layer(base);\n@import "tailwindcss/utilities.css";\n@import "nativewind/theme";\n@theme { --color-brand: #1d4ed8; }\n';
  f["src/app/_layout.tsx"] =
    "import '../styles/global.css';\nimport { Stack } from 'expo-router';\nimport { QueryClientProvider } from '@tanstack/react-query';\nimport { useState } from 'react';\nimport { QueryClient } from '@tanstack/react-query';\nexport default function Layout(){const [client]=useState(()=>new QueryClient());return <QueryClientProvider client={client}><Stack/></QueryClientProvider>;}\n";
  f["src/app/index.tsx"] =
    "import {Text,View} from 'react-native';\nexport default function Home(){return <View className='flex-1 items-center justify-center p-6'><Text className='text-2xl font-bold text-brand'>Agentic starter</Text></View>;}\n";
  f["src/storage/native.ts"] =
    "import {createMMKV} from 'react-native-mmkv';\nexport const storage=createMMKV();\n";
  f["src/storage/secure.ts"] =
    "import * as SecureStore from 'expo-secure-store';\nexport const saveSecret=(key:string,value:string)=>SecureStore.setItemAsync(key,value);\nexport const readSecret=(key:string)=>SecureStore.getItemAsync(key);\n";
  f["src/types/ui.ts"] =
    "export interface UiState { menuOpen: boolean; setMenuOpen: (open: boolean) => void; }\n";
  f["src/stores/ui-store.ts"] =
    "import {create} from 'zustand';\nimport type {UiState} from '../types/ui';\nexport const useUiStore=create<UiState>(set=>({menuOpen:false,setMenuOpen:menuOpen=>set({menuOpen})}));\n";
  f[".env.example"] = "EXPO_PUBLIC_API_BASE_URL=\n";
  f["docs/mobile-setup.md"] =
    "# Mobile setup\n\nNativeWind v5 RC exact engine pair is selected per official docs. Expo SDK and React Native target is documented; other native package tags must be resolved and checked locally with `npx expo install --check` and adjusted using `npx expo install --fix` as necessary. Review changes and preserve the RC engine pair. Use `npm run android` or `npm run ios` (macOS required) to create dev builds, not Expo Go for MMKV. Web export does not prove native build or device functionality. Configure EAS and device tests separately. MMKV only for non-sensitive storage, SecureStore for sensitive tokens.\n";
  return f;
}
