import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseCliArgs } from '../src/cli/parser.mjs';
import { createPrompter, isInteractiveTty } from '../src/cli/prompt-primitives.mjs';
import { runCli } from '../src/cli/router.mjs';
import { runConditionalWizard } from '../src/cli/wizard.mjs';
import { listBuiltinProfiles, getBuiltinProfile } from '../src/presets/builtin-profiles.mjs';
import { createMockTty, createSandbox, writeTree } from './helpers/sandbox.mjs';

function makeWiz(argv, answers, opts = {}) {
  const tty = createMockTty(answers, opts);
  const parsed = parseCliArgs(argv);
  return {
    tty,
    run: (extra = {}) => runConditionalWizard({
      command: parsed.command,
      parsed,
      io: tty.io,
      listProfilesFn: listBuiltinProfiles,
      loadProfileFn: (name) => getBuiltinProfile(name),
      ...extra,
    }),
  };
}

test('prompt-primitives handles TTY detection, retries, numeric/alias picks, and multi-select', async () => {
  const tty = createMockTty(['bad name!', '', '99', 'backend', 'claude, 4', 'maybe', 'yes']);
  assert.equal(isInteractiveTty(tty.io), true);
  assert.equal(isInteractiveTty({ input: { isTTY: false }, output: { isTTY: true } }), false);
  assert.equal(isInteractiveTty({ isTTY: false }), false);

  const p = createPrompter(tty.io);
  try {
    const name = await p.askText('Project', {
      defaultValue: 'demo-app',
      validate: (v) => {
        if (!/^[a-z-]+$/.test(v)) throw new Error('Lowercase letters only.');
        return v;
      },
    });
    const pt = await p.selectOne('Type', [
      { id: 'web-frontend', label: 'Web', aliases: ['web'] },
      { id: 'dedicated-backend', label: 'Backend', aliases: ['backend'] },
    ]);
    const clients = await p.selectMulti('Clients', ['antigravity', 'claude', 'codex', 'cursor'], {
      defaults: ['antigravity'],
    });
    const ok = await p.confirmYesNo('Confirm?', { defaultYes: false });
    assert.equal(name, 'demo-app');
    assert.equal(pt, 'dedicated-backend');
    assert.deepEqual(clients, ['claude', 'cursor']);
    assert.equal(ok, true);
    assert.match(tty.getStdout(), /Lowercase letters only\./);
    assert.match(tty.getStdout(), /Invalid selection "99"/);
  } finally {
    p.close();
    tty.close();
  }
});

test('wizard skips UI on dedicated-backend and defaults install/git to false', async () => {
  const { tty, run } = makeWiz(
    ['create'],
    ['api-svc', 'dedicated-backend', 'minimal', 'starter', 'n', 'claude,codex', 'n', 'n', '', ''],
  );
  try {
    const res = await run();
    assert.equal(res.targetArg, 'api-svc');
    assert.equal(res.projectTypeInput, 'dedicated-backend');
    assert.equal(res.modeInput, 'starter');
    assert.deepEqual(res.wizardOverrides.clients, ['claude', 'codex']);
    assert.equal(res.consentGit, false);
    assert.equal(res.consentInstall, false);
    assert.doesNotMatch(tty.getStdout(), /Figma MCP|Styling|UI Library/);
  } finally {
    tty.close();
  }
});

test('wizard handles nested create path basename and skips DB/Auth on web/mobile frontends', async (t) => {
  const { root } = createSandbox(t);
  const targetPath = path.join(root, 'nested', 'my-app');
  const { tty, run } = makeWiz(
    ['create', targetPath],
    [
      '1', '1', '1', 'y',
      '', '', '', '',
      '', '', '', '',
      '', '', '', '',
      '', 'y', 'n', '', '', '',
    ],
  );
  try {
    const res = await run();
    assert.equal(res.targetArg, targetPath);
    assert.equal(res.projectTypeInput, 'web-frontend');
    assert.equal(res.wizardOverrides.optionalModules.figmaMcp, true);
    assert.match(tty.getStdout(), /Styling/);
    assert.match(tty.getStdout(), /Figma MCP/);
    assert.doesNotMatch(tty.getStdout(), /ORM \/ Query Layer|Authentication/);
  } finally {
    tty.close();
  }

  const mobTarget = path.join(root, 'mob-app');
  const mob = makeWiz(['create', mobTarget, '-p', 'mobile-frontend', '--profile', 'minimal', '--mode', 'architecture'], [
    'y', '', '', '', '', '', '', '', '', '', '', '', '', '', 'n', 'n', 'n', '', '',
  ]);
  try {
    const mobRes = await mob.run();
    assert.equal(mobRes.projectTypeInput, 'mobile-frontend');
    assert.doesNotMatch(mob.tty.getStdout(), /ORM \/ Query Layer|Authentication/);
  } finally {
    mob.tty.close();
  }
});

test('wizard handles init --detect accept and reject branches', async (t) => {
  const { root } = createSandbox(t);
  writeTree(root, [['package.json', JSON.stringify({ dependencies: { hono: '^4.0.0' } })]]);

  const accept = makeWiz(['init', root, '--detect'], ['5', 'y', '', 'n', '', 'n']);
  try {
    const res = await accept.run();
    assert.equal(res.detectedReport.projectType, 'dedicated-backend');
    assert.equal(res.projectTypeInput, 'dedicated-backend');
    assert.equal(res.modeInput, 'ai-only');
  } finally {
    accept.tty.close();
  }

  const reject = makeWiz(['init', root, '--detect', '-p', 'existing-project'], [
    'n', 'minimal',
    '', '', '', '',
    '', '', '', '',
    'none', '',
    '', '', '', '',
    '', 'n', 'n',
  ]);
  try {
    const res = await reject.run();
    assert.equal(res.projectTypeInput, 'existing-project');
    assert.match(reject.tty.getStdout(), /Customize stack dimensions|Language/);
    assert.match(reject.tty.getStdout(), /Styling/);
    assert.match(reject.tty.getStdout(), /Database/);
  } finally {
    reject.tty.close();
  }
});

test('wizard enforces experimental confirmation, Ctrl+C cleanup, and non-TTY exit 1', async (t) => {
  const { root } = createSandbox(t);
  const expBase = ['create', 'exp-app', '-p', 'web-frontend', '--profile', 'minimal', '--mode', 'architecture', '--clients', 'codex', '--no-ci', '--hooks', '--figma', '-i'];
  const expAnswers = (confirm) => ['y', '', 'bun', '', '', '', '', '', '', '', '', '', '', confirm, '', ''];

  const denied = makeWiz(expBase, expAnswers('n'));
  try {
    await assert.rejects(() => denied.run(), /Experimental options require confirmation/);
  } finally {
    denied.tty.close();
  }

  const confirmed = makeWiz(expBase, expAnswers('y'));
  try {
    const res = await confirmed.run();
    assert.equal(res.wizardOverrides.dimensions.runtime, 'bun');
    assert.equal(res.wizardOverrides.optionalModules.experimental, true);
  } finally {
    confirmed.tty.close();
  }

  const aborted = makeWiz(['create'], ['ctrlc-app'], { ctrlCAt: 1 });
  try {
    await assert.rejects(() => aborted.run(), (err) => err?.name === 'AbortError');
    assert.equal(fs.existsSync(path.join(root, 'ctrlc-app')), false);
  } finally {
    aborted.tty.close();
  }

  const nonTty1 = createMockTty([], { isTTY: false });
  const code1 = await runCli(['create'], nonTty1.io);
  assert.equal(code1, 1);
  assert.match(nonTty1.getStderr(), /Supply a project name/);
  nonTty1.close();

  const nonTty2 = createMockTty([], { isTTY: false });
  const code2 = await runCli(['create', path.join(root, 'no-type-app')], nonTty2.io);
  assert.equal(code2, 1);
  assert.match(nonTty2.getStderr(), /Project type is required/);
  nonTty2.close();
});
