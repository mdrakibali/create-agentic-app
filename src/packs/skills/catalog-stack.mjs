import { buildBackendAndDataSkills, buildEdgeAndHonoSkills, makeStackSkill } from './catalog-stack-backend.mjs';

function buildWebSkills(config, caps, gates) {
  const styleLabel = caps.tailwind
    ? 'Tailwind CSS v4 semantic @theme tokens in src/app/globals.css'
    : config?.dimensions?.styling || 'configured styles';
  const reactBoundary = caps.nextjs
    ? "Inspect existing routes and components; keep Server Components by default and add 'use client' only at interactive leaves."
    : 'Inspect existing routes and components; keep data fetching and presentation components cleanly separated.';

  const list = [
    makeStackSkill(
      'react-development',
      caps.nextjs
        ? 'Build Next.js App Router components with clean server/client boundaries and accessible UI.'
        : 'Build React frontend components with clean state, accessibility, and rendering boundaries.',
      [
        reactBoundary,
        `Reuse shared components and ${styleLabel}; extract child components cleanly instead of crowding single files.`,
        'Handle loading, empty, error, and success states with keyboard/focus accessibility and verified state ownership.',
      ],
      `Run ${gates?.scripts?.typecheck || 'typecheck'} and ${gates?.scripts?.test || 'tests'}; verify responsive and accessible rendering.`,
    ),
  ];

  if (caps.ui && caps.web) {
    const figmaSource = caps.figma
      ? 'Retrieve authorized frame metadata and screenshots via Figma MCP (or supplied exports if MCP is unavailable).'
      : 'Inspect supplied design exports, screenshots, and docs/design-map.md before implementing layout.';
    list.push(
      makeStackSkill(
        'figma-to-web',
        'Translate Figma frames or design exports into accessible, token-aligned web UI.',
        [
          figmaSource,
          `Map typography, spacing, colors, and radii to ${styleLabel} and existing UI primitives.`,
          'Verify responsive breakpoints, interactive states, keyboard navigation, and compare rendered UI against design.',
        ],
        'Update docs/design-map.md with implemented route, component paths, and visual/accessibility check notes.',
      ),
    );
  }
  return list;
}

function buildMobileSkills(caps, gates) {
  const expoCheck = gates?.scripts?.expoCheck || gates?.pm?.dlx?.('expo', 'install --check') || 'npx expo install --check';
  const styleStep = caps.nativewind
    ? 'Map tokens to [experimental] NativeWind v5 (src/styles/global.css, pinned lightningcss@1.30.1); never apply v4 Babel plugins.'
    : caps.unistyles
      ? 'Map design tokens to [experimental] Unistyles v3 themes and StyleSheet breakpoints cleanly.'
      : 'Apply repository mobile styling conventions consistently across iOS and Android.';

  const list = [
    makeStackSkill(
      'expo-development',
      'Build Expo SDK 57 screens, typed navigation, and native storage features safely.',
      [
        `Verify native package compatibility with ${expoCheck} before adding or upgrading Expo modules.`,
        'Use Expo Router typed navigation, safe areas, keyboard avoidance, list virtualization, and accessibility roles.',
        styleStep,
        'Use MMKV v4 via createMMKV() strictly for non-sensitive data and expo-secure-store for sensitive tokens; rebuild dev clients after native changes.',
      ],
      'Test on iOS/Android dev builds or report missing device/simulator evidence; never claim native validation from web export alone.',
    ),
  ];

  if (caps.ui && caps.mobile) {
    const figmaSource = caps.figma
      ? 'Inspect authorized Figma frames via Figma MCP (or supplied assets) and map screen specs in docs/design-map.md.'
      : 'Inspect supplied design specs and docs/design-map.md for screen states, spacing, and typography.';
    list.push(
      makeStackSkill(
        'figma-to-mobile',
        'Implement mobile screens from Figma frames or design exports with native ergonomics.',
        [
          figmaSource,
          styleStep,
          'Account for safe areas, notch/home-indicator insets, keyboard behavior, touch target sizing, and OS platform conventions.',
        ],
        'Record screen status in docs/design-map.md and note verified vs pending iOS/Android device validation.',
      ),
    );
  }
  return list;
}

/**
 * Selects strictly capability-gated stack skills (zero cross-stack bleed).
 */
export function buildStackSkills(config, caps, qualityGates) {
  const list = [];
  if (caps?.web) {
    list.push(...buildWebSkills(config, caps, qualityGates));
  }
  if (caps?.mobile) {
    list.push(...buildMobileSkills(caps, qualityGates));
  }
  if (caps?.web || caps?.mobile) {
    list.push(
      makeStackSkill(
        'api-integration',
        'Connect HTTP APIs to frontend/mobile UI with Zod contracts and explicit state handling.',
        [
          'Read docs/api-contract.md for exact routes, auth headers, and error schemas before wiring UI.',
          'Build a typed API client with boundary schema validation, loading/empty/error/retry states, and safe cancellation.',
          'Test against an authorized local/staging API and inspect network payloads; never report mock responses as real API verification.',
        ],
        'Record verified endpoint integrations, contract mismatches, and remaining mock-only boundaries.',
      ),
    );
  }
  if (caps?.backend || caps?.database || caps?.auth) {
    list.push(...buildBackendAndDataSkills(config, caps, qualityGates));
  }
  list.push(...buildEdgeAndHonoSkills(config, caps, qualityGates));
  return list;
}
