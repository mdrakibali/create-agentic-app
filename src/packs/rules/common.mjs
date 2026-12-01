import { getDimensionOption } from '../../catalog/dimensions.mjs';

function buildLanguageDirective(config, caps) {
  const lang = caps?.language || config?.dimensions?.language || 'typescript';
  const conv = config?.conventions || {};

  if (lang === 'typescript') {
    if (conv.strictTypeScript !== false && conv.disallowAny) {
      return "Use strict TypeScript; disallow 'any', unsafe type casts, ignored errors, and unjustified dependencies.";
    }
    if (conv.strictTypeScript !== false) {
      return 'Use strict TypeScript compiler settings; avoid unsafe casts, ignored errors, and unjustified dependencies.';
    }
    return 'Keep TypeScript interfaces explicit at module and API boundaries; avoid unsafe casts and ignored errors.';
  }

  if (lang === 'javascript') {
    return 'Use modern ESM JavaScript with explicit JSDoc contracts at module boundaries and runtime boundary validation.';
  }

  const label = getDimensionOption('language', lang)?.label || lang;
  return `Follow idiomatic ${label} typing, boundary validation, and dependency hygiene conventions used in this repository.`;
}

function formatPmConsentTarget(caps) {
  const pm = caps?.packageManager;
  if (!pm || pm === 'none' || pm === 'custom') {
    return 'install dependencies';
  }
  const addCmd = pm === 'npm' ? 'npm install <pkg>' : `${pm} add <pkg>`;
  return `install dependencies (${pm} install / ${addCmd})`;
}

/**
 * Builds universal, non-stack-biased engineering directives parameterized by conventions and language.
 *
 * @param {object} config Resolved v2 config.
 * @param {object} caps Derived capability flags.
 * @returns {{ id: string, title: string, kind: 'always_on', description: string, directives: string[], content: string }}
 */
export function buildAlwaysOnDirectives(config, caps) {
  const conv = config?.conventions || {};
  const maxLines = conv.maxFileLines;
  const directives = [];

  if (Number.isInteger(maxLines) && maxLines > 0) {
    directives.push(
      `Maximum ${maxLines} physical lines per handwritten source file (including blank lines and comments); split large files by responsibility.`,
    );
  }

  const arch = config?.dimensions?.architecture;
  if (arch && arch !== 'minimal') {
    directives.push(
      'Separate shared types, static/mock data, utilities, and feature modules cleanly; avoid duplicating canonical schemas or packing multiple substantial components into one file.',
    );
  } else {
    directives.push(
      'Keep modules cohesive and readable; avoid duplicating canonical schemas or mixing unrelated responsibilities.',
    );
  }

  directives.push(
    buildLanguageDirective(config, caps),
    'Secret hygiene: never hardcode, log, prompt, or commit secrets, tokens, or PII; keep .env.example and .dev.vars.example free of real values and use test-only credentials.',
    'Verification honesty: inspect existing repository files, scripts, and dependencies first; never fabricate APIs, test outputs, pass counts, or performance evidence. Report exact commands, exit codes, and blockers.',
    'Testing & check integrity: write focused tests alongside implementation; never disable lint, typecheck, or tests or weaken assertions to force a pass.',
    'Non-destructive edits: preserve pre-existing and user-modified files; never run destructive resets or discard unrelated changes.',
    `Consent gates: never ${formatPmConsentTarget(caps)}, run production migrations, run git push, run npm publish, or deploy without explicit user approval.`,
  );

  const content = directives.map((line) => `- ${line}`).join('\n');

  return {
    id: 'engineering-standards',
    title: 'Core Engineering Standards',
    kind: 'always_on',
    description:
      'Universal engineering standards, secret hygiene, verification honesty, and explicit approval gates.',
    directives,
    content,
  };
}
