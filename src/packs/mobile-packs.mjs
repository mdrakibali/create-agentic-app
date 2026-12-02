/**
 * Mobile frontend pack definitions (Expo, NativeWind v5, UI libraries, EAS).
 * @module packs/mobile-packs
 */

import { VERSIONS } from '../catalog/versions.mjs';
import { indexPacks } from './core-packs.mjs';

const MOBILE_PACK_LIST = [
  {
    id: 'framework:expo',
    name: 'Expo',
    category: 'framework',
    description: 'Expo SDK 57 with Expo Router, Hermes, and React Native 0.86.',
    provides: ['mobile-ui', 'expo-framework', 'react'],
    modeContributions: {
      'ai-only': {
        rules: ['expo'],
        skills: ['expo-development', 'api-integration'],
        docs: ['mobile-setup'],
      },
      architecture: {
        tsconfig: {
          extends: 'expo/tsconfig.base',
          compilerOptions: { strict: true, paths: { '@/*': ['./src/*'] } },
          include: ['**/*.ts', '**/*.tsx', '.expo/types/**/*.ts'],
        },
        eslintConfig: { ignores: ['**/.expo/**'] },
        vitestConfig: {
          jsx: true,
          environment: 'node',
          aliasAt: true,
          include: ['tests/**/*.test.{ts,tsx}'],
        },
        gitignore: { build: ['.expo/'] },
        envVars: [
          {
            key: 'EXPO_PUBLIC_API_BASE_URL',
            defaultValue: '',
            comment: 'Public API base URL exposed to Expo client bundles',
            group: 'app',
            targets: ['dotenv'],
          },
        ],
        qualityGates: [{ id: 'build', label: 'Build', script: 'build', command: '{{pm.run:build}}' }],
      },
      starter: {
        isMobile: true,
        dependencies: {
          expo: VERSIONS.expo,
          react: VERSIONS.mobileReact,
          'react-dom': VERSIONS.mobileReact,
          'react-native': VERSIONS.reactNative,
          'react-native-web': VERSIONS['react-native-web'],
          'expo-router': VERSIONS['expo-router'],
          'expo-linking': VERSIONS['expo-linking'],
          'expo-constants': VERSIONS['expo-constants'],
          'expo-status-bar': VERSIONS['expo-status-bar'],
          'expo-system-ui': VERSIONS['expo-system-ui'],
          'expo-dev-client': VERSIONS['expo-dev-client'],
          'react-native-screens': VERSIONS['react-native-screens'],
          'react-native-safe-area-context': VERSIONS['react-native-safe-area-context'],
        },
        devDependencies: {
          '@types/react': VERSIONS['@types/react'],
        },
        scripts: {
          dev: 'expo start --dev-client',
          build: 'expo export --platform web',
          android: 'expo run:android',
          ios: 'expo run:ios',
          'expo:check': 'expo install --check',
          'expo:fix': 'expo install --fix',
        },
      },
    },
  },
  {
    id: 'styling:nativewind-v5',
    name: 'NativeWind v5',
    category: 'styling',
    supportTier: 'experimental',
    description: 'Experimental NativeWind v5 RC paired with Tailwind CSS 4.1.12 and pinned lightningcss.',
    provides: ['styling', 'nativewind-v5'],
    requires: ['expo-framework'],
    modeContributions: {
      'ai-only': {
        rules: ['nativewind-v5'],
        tags: ['nativewind-v5'],
        guidance: ['NativeWind v5 is 5.0.0-rc.0; do not mix v4 Babel config with v5 PostCSS/Metro setup.'],
      },
      architecture: {
        directories: ['src/styles'],
        tsconfig: { include: ['nativewind-env.d.ts'] },
      },
      starter: {
        dependencies: {
          nativewind: VERSIONS.nativewind,
          'react-native-css': VERSIONS['react-native-css'],
          'react-native-reanimated': VERSIONS['react-native-reanimated'],
          'react-native-worklets': VERSIONS['react-native-worklets'],
        },
        devDependencies: {
          tailwindcss: VERSIONS.mobileTailwindcss,
          '@tailwindcss/postcss': VERSIONS.mobileTailwindcssPostcss,
          postcss: VERSIONS.postcss,
          lightningcss: VERSIONS.lightningcss,
        },
        overrides: {
          lightningcss: VERSIONS.lightningcss,
        },
      },
    },
  },
  {
    id: 'ui-library:react-native-primitives',
    name: 'React Native Primitives',
    category: 'ui-library',
    description: 'Accessible React Native core and primitive UI components.',
    provides: ['ui-library'],
    modeContributions: {
      'ai-only': { tags: ['rn-primitives'] },
      architecture: { directories: ['src/components/ui'] },
    },
  },
  {
    id: 'ui-library:react-native-paper',
    name: 'React Native Paper',
    category: 'ui-library',
    description: 'Material Design component library for React Native.',
    provides: ['ui-library'],
    requires: ['expo-framework'],
    modeContributions: {
      'ai-only': { tags: ['react-native-paper'] },
      starter: {
        dependencies: {
          'react-native-paper': VERSIONS['react-native-paper'] ?? '^5.13.1',
        },
      },
    },
  },
  {
    id: 'ui-library:unistyles-v3',
    name: 'Unistyles v3',
    category: 'ui-library',
    supportTier: 'experimental',
    description: 'Experimental C++ JSI/Nitro stylesheet library for React Native.',
    provides: ['ui-library', 'unistyles-v3'],
    requires: ['expo-framework'],
    conflictsWith: ['styling:nativewind-v5'],
    modeContributions: {
      'ai-only': {
        tags: ['unistyles-v3'],
        guidance: ['Unistyles v3 is experimental and cannot be combined with NativeWind v5.'],
      },
      architecture: { directories: ['src/styles'] },
      starter: {
        dependencies: {
          'react-native-unistyles': VERSIONS['react-native-unistyles'] ?? '^3.0.0',
          'react-native-nitro-modules': VERSIONS['react-native-nitro-modules'],
        },
      },
    },
  },
  {
    id: 'deployment:eas',
    name: 'Expo Application Services (EAS)',
    category: 'deployment',
    description: 'EAS Build and Submit pipeline configuration for Android and iOS.',
    provides: ['deployment'],
    requires: ['expo-framework'],
    modeContributions: {
      'ai-only': { tags: ['deploy:eas'] },
      starter: {
        scripts: { 'eas:build': '{{pm.dlx:eas-cli}} build' },
      },
    },
  },
];

export const MOBILE_PACKS = indexPacks(MOBILE_PACK_LIST);
export const PACKS = MOBILE_PACKS;
