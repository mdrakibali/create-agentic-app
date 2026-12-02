import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI_ENTRY = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url));
const AI_VALIDATORS = ['claude', 'codex', 'agy'];

const STARTER_PRESETS = [
  ['web-frontend', ['-p', 'web-frontend', '--profile', 'personal', '--starter', '--no-ci']],
  [
    'mobile-frontend',
    ['-p', 'mobile-frontend', '--profile', 'personal', '--experimental', '--starter', '--no-ci'],
  ],
  ['dedicated-backend', ['-p', 'dedicated-backend', '--profile', 'personal', '--starter', '--no-ci']],
  ['fullstack-web', ['-p', 'fullstack-web', '--hono', '--starter', '--no-ci']],
];

function runStep(label, cmd, args, cwd, env) {
  process.stdout.write(`==> ${label}\n`);
  const useCmdShim =
    process.platform === 'win32' && ['npm', 'npx', 'claude', 'codex', 'agy'].includes(cmd);
  const resolvedCmd = useCmdShim ? process.env.ComSpec || 'cmd.exe' : cmd;
  const resolvedArgs = useCmdShim ? ['/d', '/s', '/c', `${cmd}.cmd`, ...args] : args;

  const res = spawnSync(resolvedCmd, resolvedArgs, {
    cwd,
    env,
    stdio: 'inherit',
    shell: false,
    encoding: 'utf8',
  });
  if (res.error) {
    throw new Error(`${label} failed to launch (${cmd}): ${res.error.message}`);
  }
  if (res.signal) {
    throw new Error(`${label} terminated by signal ${res.signal}`);
  }
  if (res.status !== 0) {
    throw new Error(`${label} exited with code ${res.status ?? 'unknown'}`);
  }
}

function findBinaryOnPath(binName, pathEnv = process.env.PATH || '') {
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts = process.platform === 'win32' ? ['.cmd', '.exe', '.bat', ''] : [''];
  for (const dir of dirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, `${binName}${ext}`);
      try {
        fs.accessSync(candidate, fs.constants.X_OK);
        if (fs.statSync(candidate).isFile()) return candidate;
      } catch {
        // Continue searching PATH entries.
      }
    }
  }
  return null;
}

function checkInstalledAiValidators(sampleDir, env) {
  for (const bin of AI_VALIDATORS) {
    const resolved = findBinaryOnPath(bin, env.PATH);
    if (!resolved) {
      process.stdout.write(`==> AI CLI "${bin}": not found on PATH (skipping live validator check)\n`);
      continue;
    }
    runStep(`AI CLI validator check (${bin} --version)`, bin, ['--version'], sampleDir, env);
  }
}

function runOnlineSmoke() {
  if (process.env.RUN_ONLINE_SMOKE !== '1') {
    process.stdout.write(
      'Online smoke tests skipped (set RUN_ONLINE_SMOKE=1 to run npm install, npm run check, Expo checks, and optional AI CLI validators).\n',
    );
    return 0;
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'agentic-online-smoke-'));
  const homeDir = path.join(tmpRoot, 'home');
  const xdgConfigHome = path.join(tmpRoot, 'xdg');
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(xdgConfigHome, { recursive: true });
  const env = { ...process.env, HOME: homeDir, XDG_CONFIG_HOME: xdgConfigHome };

  let sampleDir = null;
  try {
    for (const [slug, flags] of STARTER_PRESETS) {
      const dir = path.join(tmpRoot, slug);
      sampleDir ??= dir;

      runStep(`Scaffold ${slug}`, process.execPath, [CLI_ENTRY, 'create', dir, ...flags], tmpRoot, env);
      runStep(`Install ${slug} dependencies`, 'npm', ['install', '--no-audit', '--no-fund'], dir, env);
      runStep(`Verify ${slug} (npm run check)`, 'npm', ['run', 'check'], dir, env);

      const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
      if (pkg.dependencies?.expo) {
        runStep(`Verify ${slug} Expo dependencies`, 'npx', ['expo', 'install', '--check'], dir, env);
      }

      runStep(`Doctor ${slug}`, process.execPath, [CLI_ENTRY, 'doctor', dir], tmpRoot, env);
    }

    if (sampleDir) {
      checkInstalledAiValidators(sampleDir, env);
    }
    process.stdout.write('Online smoke suite PASSED.\n');
    return 0;
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

try {
  process.exitCode = runOnlineSmoke();
} catch (err) {
  const msg = err?.message || String(err);
  process.stderr.write(`Online smoke suite FAILED: ${msg}\n`);
  process.exitCode = 1;
}
