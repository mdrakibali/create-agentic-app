const MOBILE_GLOBS = Object.freeze([
  'src/app/**/*.{ts,tsx}',
  'src/components/**/*.{ts,tsx}',
  'src/storage/**/*',
  'app.json',
]);

function buildStylingAndUiLines(config, caps) {
  const lines = [];
  const ui = config?.dimensions?.uiLibrary;

  if (caps.nativewind) {
    lines.push(
      '[experimental] NativeWind v5 + Tailwind v4: define global design tokens in src/styles/global.css and preserve pinned lightningcss@1.30.1; never mix legacy NativeWind v4 Babel instructions (nativewind/babel) with v5.',
    );
  } else if (caps.unistyles) {
    lines.push(
      '[experimental] Unistyles v3: centralize StyleSheet themes and breakpoints cleanly; do not mix Unistyles with NativeWind.',
    );
  }

  if (ui && ui !== 'none' && ui !== 'unistyles-v3') {
    lines.push(
      `Mobile UI (${ui}): enforce accessible labels/roles, minimum touch targets, safe-area insets, keyboard avoidance, and list virtualization.`,
    );
  }

  return lines;
}

function buildStorageAndStateLines(config, caps) {
  const lines = [];
  const sm = config?.dimensions?.stateManagement;
  const ss = config?.dimensions?.serverState;

  if (caps.mmkv || caps.secureStore) {
    const mmkvPart = caps.mmkv
      ? 'Use MMKV v4 via createMMKV() (not legacy v2/v3 new MMKV()) strictly for non-sensitive local persistence.'
      : '';
    const securePart = caps.secureStore
      ? 'Use expo-secure-store (SecureStore) for tokens, session credentials, and sensitive keys.'
      : '';
    lines.push([securePart, mmkvPart].filter(Boolean).join(' '));
  } else {
    lines.push(
      'Keep sensitive tokens in secure OS storage (expo-secure-store) and never store secrets in AsyncStorage or public EXPO_PUBLIC_* variables.',
    );
  }

  if (sm !== 'none' || ss !== 'none') {
    const smText = caps.zustand ? 'Zustand' : sm !== 'none' ? sm : null;
    const ssText = caps.tanstackQuery ? 'TanStack Query' : ss !== 'none' ? ss : null;
    const parts = [
      smText ? `shared client state in ${smText}` : null,
      ssText ? `remote API state via ${ssText}` : null,
    ].filter(Boolean);
    if (parts.length > 0) {
      lines.push(
        `Manage ${parts.join(' and ')}; avoid duplicate caches and unnecessary re-renders.`,
      );
    }
  }

  return lines;
}

/**
 * Builds glob-scoped Expo mobile rule node when mobile capability is active.
 *
 * @param {object} config Resolved v2 config.
 * @param {object} caps Derived capability flags.
 * @returns {object | null}
 */
export function buildMobileRule(config, caps) {
  if (!caps?.mobile) {
    return null;
  }

  const bullets = [
    'Expo SDK 57 & Expo Router: use typed file-based routes, verify dependency compatibility with expo install --check, and rebuild native dev clients (expo run:android / expo run:ios) after native changes instead of relying on Expo Go.',
    ...buildStylingAndUiLines(config, caps),
    ...buildStorageAndStateLines(config, caps),
    'Platform verification: test safe areas, keyboard behavior, Android/iOS differences, and accessibility; never claim native device validation from expo export --platform web alone.',
  ];

  return {
    id: 'mobile-expo',
    title: 'Expo Mobile Architecture & Native Standards',
    kind: 'glob',
    description:
      'Expo SDK 57 routing, NativeWind v5/Unistyles styling, MMKV v4 vs SecureStore boundaries, and native device verification.',
    globs: [...MOBILE_GLOBS],
    bullets,
    content: bullets.map((b) => `- ${b}`).join('\n'),
  };
}
