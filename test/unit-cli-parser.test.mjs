import test from 'node:test';
import assert from 'node:assert/strict';
import { COMMANDS, PROFILE_SUBCOMMANDS, parseCliArgs } from '../src/cli/parser.mjs';
import { ALLOWED_FLAGS_BY_COMMAND, validateParsedInvocation } from '../src/cli/validate.mjs';
import { assertCompatibleConfig } from '../src/core/compat.mjs';
import { resolveConfig } from '../src/core/schema.mjs';
import { validateProjectName } from '../src/utils/fs-safe.mjs';

test('command extraction, meta actions, and implicit defaults', () => {
  assert.equal(parseCliArgs(['--help']).action, 'help');
  assert.equal(parseCliArgs(['-v']).action, 'version');

  const implicitCreate = parseCliArgs(['my-app', '--template', 'web']);
  assert.equal(implicitCreate.command, 'create');
  assert.equal(implicitCreate.target, 'my-app');

  const implicitInit = parseCliArgs(['.', '--agents-only']);
  assert.equal(implicitInit.command, 'init');
  assert.equal(implicitInit.target, '.');

  for (const cmd of COMMANDS) {
    if (cmd === 'profile') {
      for (const sub of PROFILE_SUBCOMMANDS) {
        const argv = sub === 'list' ? ['profile', sub] : ['profile', sub, 'team-stack'];
        const parsed = validateParsedInvocation(parseCliArgs(argv));
        assert.equal(parsed.command, 'profile');
        assert.equal(parsed.profileSubcommand, sub);
      }
      continue;
    }
    const parsed = parseCliArgs([cmd, ...(cmd === 'create' ? ['app-one'] : [])]);
    assert.equal(parsed.command, cmd);
  }
});

test('15 dimension flags, aliases, and alias conflict errors', () => {
  const parsed = validateParsedInvocation(
    parseCliArgs([
      'create', 'my-app', '-p', 'fullstack',
      '--lang', 'typescript', '--runtime', 'node', '--framework', 'nextjs',
      '--arch', 'clean-layered', '--styling', 'tailwind-v4', '--ui', 'shadcn-ui',
      '--state', 'zustand', '--server-state', 'tanstack-query',
      '--db', 'postgresql', '--db-provider', 'neon', '--orm', 'drizzle',
      '--auth', 'better-auth', '--testing', 'vitest', '--deploy', 'vercel', '--pm', 'pnpm',
    ]),
  );
  assert.equal(parsed.flags.language, 'typescript');
  assert.equal(parsed.flags.architecture, 'clean-layered');
  assert.equal(parsed.flags.uiLibrary, 'shadcn-ui');
  assert.equal(parsed.flags.stateManagement, 'zustand');
  assert.equal(parsed.flags.serverState, 'tanstack-query');
  assert.equal(parsed.flags.database, 'postgresql');
  assert.equal(parsed.flags.databaseProvider, 'neon');
  assert.equal(parsed.flags.deployment, 'vercel');
  assert.equal(parsed.flags.packageManager, 'pnpm');

  assert.throws(() => parseCliArgs(['create', 'a', '--lang', 'typescript', '--language', 'javascript']), /Conflicting flags/);
  assert.throws(() => parseCliArgs(['create', 'a', '--arch', 'minimal', '--architecture', 'clean-layered']), /Conflicting flags/);
  assert.throws(() => parseCliArgs(['create', 'a', '--db', 'sqlite', '--database', 'postgresql']), /Conflicting flags/);
  assert.throws(() => parseCliArgs(['create', 'a', '--deploy', 'vercel', '--deployment', 'eas']), /Conflicting flags/);
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'a', '--project-type', 'web-frontend', '--template', 'backend'])),
    /Conflicting flags/,
  );
});

test('--agents-only, --mode, and --starter conflict validation', () => {
  assert.throws(() => parseCliArgs(['create', 'my-app', '--agents-only']), /cannot be used with command "create"/);
  assert.throws(() => parseCliArgs(['update', '.', '--agents-only']), /cannot be used with command "update"/);
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'my-app', '--starter', '--mode', 'architecture'])),
    /Conflicting flags: --starter/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['init', '.', '--mode', 'starter'])),
    /only supports generation mode "ai-only"/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['init', '.', '--mode', 'architecture'])),
    /only supports generation mode "ai-only"/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'my-app', '--mode', 'invalid'])),
    /Invalid --mode/,
  );
  assert.equal(validateParsedInvocation(parseCliArgs(['init', '.', '--mode', 'ai-only'])).flags.mode, 'ai-only');
});

test('per-command flag matrix and compat gating for --hono and --figma', () => {
  assert.ok(ALLOWED_FLAGS_BY_COMMAND.update.includes('add-client'));
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'my-app', '--add-client', 'cursor'])),
    /not supported by command "create"/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['init', '.', '--install'])),
    /not supported by command "init"/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['init', '.', '--git'])),
    /not supported by command "init"/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'my-app', '--detect'])),
    /not supported by command "create"/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['check', '--pm', 'custom'])),
    /runnable package manager/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'my-app', '--yes', '--interactive'])),
    /Cannot combine --yes and --interactive/,
  );
  assert.throws(() => parseCliArgs(['create', 'my-app', '--unknown-flag']), /Unknown option/);

  const badHono = resolveConfig({
    command: 'create',
    projectName: 'web-only',
    projectTypeInput: 'web-frontend',
    flags: validateParsedInvocation(parseCliArgs(['create', 'web-only', '-p', 'web-frontend', '--hono'])).flags,
  });
  assert.throws(() => assertCompatibleConfig(badHono), /honoAdapter \(--hono\) only applies to fullstack-web/);

  const badFigma = resolveConfig({
    command: 'create',
    projectName: 'api-only',
    projectTypeInput: 'dedicated-backend',
    flags: validateParsedInvocation(parseCliArgs(['create', 'api-only', '-p', 'dedicated-backend', '--figma'])).flags,
  });
  assert.throws(() => assertCompatibleConfig(badFigma), /Figma MCP is not supported for dedicated-backend/);
});

test('comma-list trimming, --custom-tech normalization, and positional limits', () => {
  const spaced = validateParsedInvocation(parseCliArgs(['create', 'app', '--clients', ' claude , cursor ']));
  assert.equal(spaced.flags.clients, ' claude , cursor ');
  const resolved = resolveConfig({ command: 'create', projectName: 'app', projectTypeInput: 'web-frontend', flags: spaced.flags });
  assert.deepEqual(resolved.clients, ['claude', 'cursor']);

  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'app', '--clients', 'claude,'])),
    /empty entry/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'app', '--clients', ''])),
    /cannot be empty/,
  );
  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'app', '--clients', 'claude,badclient'])),
    /Unknown AI client/,
  );

  const customParsed = validateParsedInvocation(
    parseCliArgs(['create', 'app', '--custom-tech', 'Stripe:payments', '--custom', 'PostHog']),
  );
  assert.equal(customParsed.flags.custom, 'Stripe:payments,PostHog');
  const customCfg = resolveConfig({ command: 'create', projectName: 'app', projectTypeInput: 'custom-project', flags: customParsed.flags });
  assert.deepEqual(customCfg.customTechnologies.map((c) => c.slug), ['stripe', 'posthog']);

  assert.throws(
    () => validateParsedInvocation(parseCliArgs(['create', 'app', '--custom-tech', 'Stripe:'])),
    /cannot be empty after ":"/,
  );
  assert.throws(() => parseCliArgs(['create', 'one', 'two']), /Too many arguments/);
  assert.throws(() => parseCliArgs(['profile', 'show', 'a', 'b']), /Too many arguments for profile/);
});

test('invalid project, profile, and Windows reserved names', () => {
  for (const bad of ['MyApp', '123app', 'my_app', '', 'con', 'prn', 'aux', 'nul', 'com1', 'lpt9']) {
    assert.throws(() => validateProjectName(bad), Error, `expected rejection for ${bad}`);
  }
  assert.equal(validateProjectName('valid-app-1'), 'valid-app-1');

  for (const badProf of ['UPPER', '1start', 'con', 'lpt1', '../escape', 'bad_name']) {
    assert.throws(
      () => validateParsedInvocation(parseCliArgs(['create', 'app', '--profile', badProf])),
      /Invalid profile name/,
    );
  }
  assert.throws(() => validateParsedInvocation(parseCliArgs(['profile'])), /Invalid profile subcommand/);
  assert.throws(() => validateParsedInvocation(parseCliArgs(['profile', 'list', 'extra'])), /does not accept a positional/);
  assert.throws(() => validateParsedInvocation(parseCliArgs(['profile', 'show'])), /requires a profile name/);
  assert.throws(() => validateParsedInvocation(parseCliArgs(['profile', 'validate'])), /requires a profile name or --config/);
});
