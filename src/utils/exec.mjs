import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ALLOWLISTED_BINARIES } from '../constants.mjs';

/** Safe argument pattern blocking shell metacharacters, whitespace, and control bytes. */
export const SAFE_ARG_RE = /^[a-z0-9.:_@\/-]+$/i;

const WIN32_PM_SCRIPTS = Object.freeze({
  npm: 'npm-cli.js',
  pnpm: 'pnpm.cjs',
  yarn: 'yarn.js',
});

function isValidWinNpmExecPath(npmExecPath, cmd) {
  if (typeof npmExecPath !== 'string' || npmExecPath.includes('\0')) {
    return false;
  }
  if (!path.win32.isAbsolute(npmExecPath)) {
    return false;
  }
  return path.win32.basename(npmExecPath) === WIN32_PM_SCRIPTS[cmd];
}

/**
 * Resolve an allowlisted command and arguments without invoking a shell directly.
 */
export function resolveCommandInvocation(
  cmd,
  args = [],
  { platform = process.platform, env = process.env, execPath = process.execPath } = {},
) {
  if (!ALLOWLISTED_BINARIES.has(cmd)) {
    throw new Error(`Command not allowlisted: ${String(cmd)}`);
  }
  if (!Array.isArray(args)) {
    throw new TypeError('Command arguments must be an array.');
  }
  for (const arg of args) {
    if (typeof arg !== 'string' || !SAFE_ARG_RE.test(arg)) {
      throw new Error(`Unsafe command argument: ${String(arg)}`);
    }
  }

  if (platform === 'win32' && Object.hasOwn(WIN32_PM_SCRIPTS, cmd)) {
    const npmExecPath = env?.npm_execpath;
    if (isValidWinNpmExecPath(npmExecPath, cmd)) {
      return {
        command: execPath,
        args: [npmExecPath, ...args],
        shell: false,
      };
    }
    const comspec = env?.ComSpec || env?.COMSPEC || 'cmd.exe';
    return {
      command: comspec,
      args: ['/d', '/s', '/c', `${cmd}.cmd`, ...args],
      shell: false,
    };
  }

  return {
    command: cmd,
    args: [...args],
    shell: false,
  };
}

function assertRealDirectory(cwd) {
  if (typeof cwd !== 'string' || cwd.length === 0 || cwd.includes('\0')) {
    throw new Error('Invalid working directory.');
  }
  let st;
  try {
    st = fs.lstatSync(cwd);
  } catch (err) {
    throw new Error(`Working directory does not exist: ${cwd}`, { cause: err });
  }
  if (st.isSymbolicLink() || !st.isDirectory()) {
    throw new Error(`Working directory must be a real directory: ${cwd}`);
  }
}

/**
 * Execute an allowlisted command synchronously inside a verified real directory.
 */
export function execCommand(cmd, args, cwd, opts = {}) {
  const { command, args: spawnArgs, shell } = resolveCommandInvocation(
    cmd,
    args,
    opts,
  );
  assertRealDirectory(cwd);

  const result = spawnSync(command, spawnArgs, {
    cwd,
    stdio: opts.stdio ?? 'inherit',
    shell,
    encoding: opts.encoding ?? 'utf8',
    ...(opts.env ? { env: opts.env } : {}),
  });

  if (result.error) {
    const err = new Error(`Failed to execute ${cmd}: ${result.error.message}`, {
      cause: result.error,
    });
    err.exitCode = result.status ?? 1;
    throw err;
  }
  if (result.signal) {
    const err = new Error(`${cmd} terminated by signal ${result.signal}.`);
    err.exitCode = result.status ?? 1;
    throw err;
  }
  if (result.status !== 0) {
    const err = new Error(
      `${cmd} failed (exit ${result.status ?? 'unknown'}).`,
    );
    err.exitCode = result.status ?? 1;
    throw err;
  }

  return result;
}

