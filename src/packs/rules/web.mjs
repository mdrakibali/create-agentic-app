const WEB_GLOBS = Object.freeze([
  'src/app/**/*.{ts,tsx,js,jsx}',
  'src/components/**/*.{ts,tsx,js,jsx}',
  'src/stores/**/*',
]);

function buildFrameworkLines(config, caps) {
  const fw = config?.dimensions?.framework;
  if (caps.nextjs) {
    const honoNote = caps.hono
      ? ' Mount Hono endpoints under src/app/api/hono/[[...route]]/route.ts and keep server logic out of client bundles.'
      : '';
    return [
      `Next.js App Router: prefer React Server Components and add 'use client' only at interactive leaves; keep server-only secrets and DB calls out of client bundles.${honoNote}`,
    ];
  }
  if (caps.reactVite) {
    return [
      'React + Vite SPA: keep client routing, Vite env prefixes (VITE_*), and asset imports clean; do not introduce Next.js App Router APIs or server-component directives.',
    ];
  }
  return [
    `Web frontend (${fw || 'custom'}): keep presentation components separated from data fetching and state management.`,
  ];
}

function buildStylingLines(config, caps) {
  const styling = config?.dimensions?.styling;
  if (caps.tailwind) {
    return [
      'Tailwind CSS v4: centralize colors, spacing, typography, radius, and semantic tokens in src/app/globals.css via @theme tokens; avoid repeated raw hex values and arbitrary style proliferation.',
    ];
  }
  if (styling === 'css-modules') {
    return [
      'CSS Modules: scope component styles locally and keep shared design tokens in CSS custom properties.',
    ];
  }
  if (styling === 'vanilla-css') {
    return [
      'Vanilla CSS: define shared custom properties in a root stylesheet and maintain consistent naming and responsive breakpoints.',
    ];
  }
  return [];
}

function buildUiLines(config, caps) {
  const ui = config?.dimensions?.uiLibrary;
  if (caps.shadcn) {
    return [
      'shadcn/ui & accessibility: compose accessible primitives with semantic HTML, keyboard navigation, focus-visible indicators, and explicit loading, empty, error, and success states.',
    ];
  }
  if (ui === 'radix') {
    return [
      'Radix Primitives: preserve built-in ARIA semantics, focus management, keyboard interactions, and loading/error/empty/success states.',
    ];
  }
  if (ui && ui !== 'none') {
    return [
      `UI components (${ui}): verify semantic markup, keyboard accessibility, focus states, and explicit loading/empty/error states.`,
    ];
  }
  return [];
}

function buildStateLines(config, caps) {
  const sm = config?.dimensions?.stateManagement;
  const ss = config?.dimensions?.serverState;
  const parts = [];

  if (caps.zustand) {
    parts.push('Use Zustand only for shared client UI state');
  } else if (sm && sm !== 'none') {
    parts.push(`Use ${sm} for shared client UI state only`);
  }

  if (caps.tanstackQuery) {
    parts.push('use TanStack Query for client-side remote data fetching and caching without duplicating server caches');
  } else if (ss && ss !== 'none') {
    parts.push(`use ${ss} consistently for client-side server state without duplicating caches`);
  }

  if (parts.length === 0) {
    return [];
  }

  const nextNote = caps.nextjs
    ? ' Avoid needless client fetches to your own API routes from Server Components.'
    : '';
  return [
    `${parts.join('; ')}. Keep component state local, effects minimal, and profile before memoizing.${nextNote}`,
  ];
}

/**
 * Builds glob-scoped web frontend rule node when web capability is active.
 *
 * @param {object} config Resolved v2 config.
 * @param {object} caps Derived capability flags.
 * @returns {object | null}
 */
export function buildWebRule(config, caps) {
  if (!caps?.web) {
    return null;
  }

  const bullets = [
    ...buildFrameworkLines(config, caps),
    ...buildStylingLines(config, caps),
    ...buildUiLines(config, caps),
    ...buildStateLines(config, caps),
  ];

  if (caps.playwright) {
    bullets.push(
      'Verify key user journeys with Playwright E2E and responsive layout/accessibility checks without relying on live external APIs in CI.',
    );
  }

  return {
    id: 'web-frontend',
    title: 'Web Frontend Architecture & UI Standards',
    kind: 'glob',
    description:
      'Web frontend routing, Tailwind v4/CSS tokens, accessible UI primitives, and client/server state boundaries.',
    globs: [...WEB_GLOBS],
    bullets,
    content: bullets.map((b) => `- ${b}`).join('\n'),
  };
}
