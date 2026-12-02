import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execCommand, resolveCommandInvocation } from '../src/utils/exec.mjs';
import {
  formatJson,
  formatTomlValue,
  formatYamlFrontmatter,
  formatYamlScalar,
  parseJsonSafe,
  renderTomlDoc,
  stripJsonComments,
} from '../src/utils/json.mjs';
import {
  countLines,
  normalizeCustomTechItem,
  normalizeNewlines,
  parseCommaList,
  sanitizeCustomLabel,
  sha256,
  slugify,
} from '../src/utils/text.mjs';
import {
  deleteProfile,
  listProfiles,
  loadProfile,
  resolveProfilesDir,
  saveProfile,
  validateProfileData,
} from '../src/presets/profile-store.mjs';
import { createSandbox, writeTree } from './helpers/sandbox.mjs';

test('resolveCommandInvocation handles win32 npm_execpath, ComSpec fallback, and safety guards', (t) => {
  const sb = createSandbox(t);

  const viaNpmExec = resolveCommandInvocation('npm', ['run', 'check'], {
    platform: 'win32',
    execPath: 'C:\\Program Files\\nodejs\\node.exe',
    env: { npm_execpath: 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js' },
  });
  assert.equal(viaNpmExec.command, 'C:\\Program Files\\nodejs\\node.exe');
  assert.deepEqual(viaNpmExec.args, [
    'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js',
    'run',
    'check',
  ]);
  assert.equal(viaNpmExec.shell, false);

  const viaComspec = resolveCommandInvocation('pnpm', ['install'], {
    platform: 'win32',
    env: { ComSpec: 'C:\\Windows\\System32\\cmd.exe', npm_execpath: 'relative\\bad.js' },
  });
  assert.equal(viaComspec.command, 'C:\\Windows\\System32\\cmd.exe');
  assert.deepEqual(viaComspec.args, ['/d', '/s', '/c', 'pnpm.cmd', 'install']);

  const posix = resolveCommandInvocation('git', ['init'], { platform: 'linux' });
  assert.deepEqual(posix, { command: 'git', args: ['init'], shell: false });

  assert.throws(() => resolveCommandInvocation('bash', ['-c', 'id']), /not allowlisted/);
  assert.throws(() => resolveCommandInvocation('git', 'init'), TypeError);
  assert.throws(() => resolveCommandInvocation('git', ['status;rm']), /Unsafe command argument/);
  assert.throws(() => execCommand('git', ['status'], ''), /Invalid working directory/);
  assert.throws(() => execCommand('git', ['status'], path.join(sb.tmpRoot, 'missing')), /does not exist/);

  const realTarget = path.join(sb.tmpRoot, 'real-dir');
  const linkDir = path.join(sb.tmpRoot, 'sym-dir');
  fs.mkdirSync(realTarget);
  fs.symlinkSync(realTarget, linkDir);
  assert.throws(() => execCommand('git', ['status'], linkDir), /real directory/);
});

test('json, JSONC, YAML, and TOML formatters handle comments, escapes, and errors', () => {
  assert.equal(formatJson({ a: 1 }), '{\n  "a": 1\n}\n');
  assert.deepEqual(parseJsonSafe('{"ok":true}'), { ok: true });
  assert.throws(() => parseJsonSafe('{bad}', 'cfg'), /Invalid cfg:/);
  assert.throws(() => parseJsonSafe(123, 'cfg'), /expected JSON string/);

  const jsonc = '{\n  // line comment\n  "url": "https://example.com//v1",\n  /* block */\n  "q": "a\\"b"\n}';
  const parsed = JSON.parse(stripJsonComments(jsonc));
  assert.equal(parsed.url, 'https://example.com//v1');
  assert.equal(parsed.q, 'a"b');

  assert.equal(formatYamlScalar(true), 'true');
  assert.equal(formatYamlScalar(42), '42');
  assert.equal(formatYamlScalar('a: b # c'), '"a: b # c"');
  const fm = formatYamlFrontmatter({
    name: 'qa-engineer',
    readonly: true,
    tools: ['read_file', 'run_command'],
    empty: undefined,
  });
  assert.match(fm, /^---\n/);
  assert.match(fm, /tools:\n {2}- read_file\n {2}- run_command/);

  assert.match(formatTomlValue({ mode: 'fast', tags: ['a', 'b'] }), /^\{ mode = "fast"/);
  const toml = renderTomlDoc({
    rootEntries: { name: 'app\\"x', count: 2, ok: false },
    tables: { features: { shell_tool: false }, 'mcp.figma': { enabled: true } },
  });
  assert.match(toml, /\[features\]\nshell_tool = false/);
  assert.match(toml, /\[mcp\.figma\]\nenabled = true/);
});

test('text utilities handle comma lists, slugs, custom tech, line counts, and hashes', () => {
  assert.throws(() => parseCommaList(['codex']), /non-empty comma-separated string/);
  assert.deepEqual(parseCommaList('codex, cursor , codex'), ['codex', 'cursor']);
  assert.deepEqual(parseCommaList('a, b, a'), ['a', 'b']);
  assert.throws(() => parseCommaList(''), /value cannot be empty/);
  assert.throws(() => parseCommaList('a,,b', 'clients'), /empty entry/);

  assert.equal(slugify('TanStack Query v5!'), 'tanstack-query-v5');
  assert.equal(sanitizeCustomLabel('Fast\nAPI #1'), 'FastAPI #1');
  assert.deepEqual(normalizeCustomTechItem('FastAPI:backend'), {
    name: 'FastAPI',
    slug: 'fastapi',
    category: 'backend',
    origin: 'user-specified',
    notes: '',
  });
  assert.deepEqual(normalizeCustomTechItem({ name: 'Redis', category: 'cache' }), {
    name: 'Redis',
    slug: 'redis',
    category: 'cache',
    origin: 'user-specified',
    notes: '',
  });
  assert.throws(() => normalizeCustomTechItem(''), /cannot be empty/);

  assert.equal(sha256('abc').length, 64);
  assert.equal(countLines('a\nb\n'), 2);
  assert.equal(normalizeNewlines('a\r\nb\r\nc'), 'a\nb\nc');
});

test('profile-store resolves XDG/APPDATA paths, validates schemas, and enforces symlink/builtin guards', (t) => {
  const sb = createSandbox(t);
  const xdgDir = resolveProfilesDir({
    platform: 'linux',
    env: { XDG_CONFIG_HOME: sb.xdgConfigHome },
    homedir: sb.homeDir,
  });
  assert.equal(xdgDir, path.join(sb.xdgConfigHome, 'create-agentic-app', 'profiles'));

  const winDir = resolveProfilesDir({
    platform: 'win32',
    env: { APPDATA: 'C:\\Users\\dev\\AppData\\Roaming' },
    homedir: 'C:\\Users\\dev',
  });
  assert.equal(winDir, 'C:\\Users\\dev\\AppData\\Roaming\\create-agentic-app\\profiles');
  assert.throws(
    () => resolveProfilesDir({ platform: 'linux', env: { XDG_CONFIG_HOME: '\0' }, homedir: '\0' }),
    /Invalid profiles base/,
  );

  assert.throws(() => validateProfileData({ nope: true }), /Unknown profile property/);
  assert.throws(() => validateProfileData({ schemaVersion: 9 }), /Unsupported profile/);
  assert.throws(() => validateProfileData({ builtin: 'yes' }), /expected boolean/);
  assert.throws(() => validateProfileData({ generationMode: 'invalid' }), /generationMode/);
  assert.throws(() => validateProfileData({ packageManager: 'bad-pm' }), /packageManager/);
  assert.throws(() => validateProfileData({ byProjectType: { bogus: {} } }), /Unknown project type/);

  const valid = validateProfileData({
    schemaVersion: 1,
    name: 'team-backend',
    label: 'Team Backend',
    generationMode: 'starter',
    packageManager: 'pnpm',
    byProjectType: {
      'dedicated-backend': {
        dimensions: { framework: 'express' },
        customTechnologies: ['Redis:cache'],
      },
    },
  });
  assert.equal(valid.schemaVersion, 2);

  const storeOpts = { env: sb.env, homedir: sb.homeDir, platform: 'linux' };
  const saved = saveProfile('team-backend', valid, storeOpts);
  assert.equal(saved.saved, true);
  assert.equal(loadProfile('team-backend', storeOpts).name, 'team-backend');
  assert.ok(listProfiles(storeOpts).some((p) => p.name === 'team-backend'));
  assert.throws(() => saveProfile('personal', {}, storeOpts), /cannot be modified/);
  assert.throws(() => deleteProfile('minimal', storeOpts), /cannot be modified/);
  assert.equal(deleteProfile('team-backend', storeOpts).deleted, true);
  assert.throws(() => loadProfile('team-backend', storeOpts), /not found/);

  const brokenStoreDir = path.join(sb.tmpRoot, 'bad-xdg', 'create-agentic-app');
  writeTree(brokenStoreDir, { 'outside/secret.json': '{}' });
  fs.symlinkSync(path.join(brokenStoreDir, 'outside'), path.join(brokenStoreDir, 'profiles'));
  assert.throws(
    () => listProfiles({ env: { XDG_CONFIG_HOME: path.join(sb.tmpRoot, 'bad-xdg') }, platform: 'linux' }),
    /must be real/,
  );
});
