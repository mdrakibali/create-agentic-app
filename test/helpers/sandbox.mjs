import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';

export const CLI_ENTRY = fileURLToPath(new URL('../../bin/cli.mjs', import.meta.url));
const PROMPT_SUFFIX_RE = /(?:: |\? )$/;

export function createSandbox(t, prefix = 'agentic-test-') {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const home = path.join(tmpRoot, 'home');
  const xdg = path.join(tmpRoot, 'xdg');
  const work = path.join(tmpRoot, 'work');
  for (const dir of [home, xdg, work]) fs.mkdirSync(dir, { recursive: true });
  t?.after?.(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: xdg, APPDATA: xdg, USERPROFILE: home };
  return { tmpRoot, root: work, homeDir: home, xdgConfigHome: xdg, env };
}

export function runCliSubprocess(args, { cwd = process.cwd(), env = process.env, input = '', encoding = 'utf8' } = {}) {
  return spawnSync(process.execPath, [CLI_ENTRY, ...args], { cwd, env, input, encoding });
}

export function writeTree(rootDir, files) {
  const entries = Array.isArray(files) ? files : Object.entries(files);
  for (const [rel, content] of entries) {
    const target = path.join(rootDir, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
}

export function readTreeFile(rootDir, rel) {
  return fs.readFileSync(path.join(rootDir, rel), 'utf8');
}

export function existsInTree(rootDir, rel) {
  return fs.existsSync(path.join(rootDir, rel));
}

export function createMockTty(answers = [], { isTTY = true, ctrlCAt = -1, env = process.env } = {}) {
  const input = new PassThrough();
  const output = new PassThrough();
  const stderr = new PassThrough();
  const controller = new AbortController();
  input.isTTY = isTTY;
  output.isTTY = isTTY;
  let outStr = '';
  let errStr = '';
  let idx = 0;
  let lineBuf = '';
  let scheduled = false;

  const feedNext = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (ctrlCAt >= 0 && idx === ctrlCAt) {
        idx += 1;
        if (isTTY) input.write('\x03');
        else controller.abort(new DOMException('Prompt aborted.', 'AbortError'));
      } else if (idx < answers.length) {
        input.write(`${answers[idx++]}\n`);
      } else {
        input.end();
      }
    });
  };

  output.on('data', (chunk) => {
    const text = chunk.toString('utf8');
    outStr += text;
    for (const ch of text) lineBuf = ch === '\n' || ch === '\r' ? '' : lineBuf + ch;
    if (PROMPT_SUFFIX_RE.test(lineBuf)) {
      lineBuf = '';
      feedNext();
    }
  });
  stderr.on('data', (chunk) => { errStr += chunk.toString('utf8'); });

  const io = { input, output, stdin: input, stdout: output, stderr, env, isTTY, signal: controller.signal };
  const close = () => { input.end(); output.end(); stderr.end(); };
  return { io, getStdout: () => outStr, getStderr: () => errStr, close };
}

export function withFakePathBin(binDir, spec = { commands: { npm: 0, git: 0 } }) {
  fs.mkdirSync(binDir, { recursive: true });
  const commands = spec?.commands ?? spec ?? { npm: 0, git: 0 };
  const logFile = path.join(binDir, '.calls.jsonl');
  const specFile = path.join(binDir, '.spec.json');
  const runnerFile = path.join(binDir, '.shim.mjs');
  fs.writeFileSync(specFile, JSON.stringify(commands));
  fs.writeFileSync(
    runnerFile,
    `import fs from 'node:fs';\nconst [cmd, logFile, specFile, ...args] = process.argv.slice(2);\nconst r = JSON.parse(fs.readFileSync(specFile, 'utf8'))[cmd] ?? 0;\nfs.appendFileSync(logFile, JSON.stringify({ cmd, args, cwd: process.cwd() }) + '\\n');\nif (r?.stdout) process.stdout.write(String(r.stdout));\nif (r?.stderr) process.stderr.write(String(r.stderr));\nprocess.exit(typeof r === 'number' ? r : (r?.exitCode ?? 0));\n`,
  );
  for (const cmd of Object.keys(commands)) {
    const binPath = path.join(binDir, cmd);
    fs.writeFileSync(binPath, `#!/bin/sh\nexec "${process.execPath}" "${runnerFile}" "${cmd}" "${logFile}" "${specFile}" "$@"\n`);
    fs.chmodSync(binPath, 0o755);
  }
  const envWithPath = (baseEnv = process.env) => {
    const key = Object.keys(baseEnv).find((k) => k.toLowerCase() === 'path') ?? 'PATH';
    return { ...baseEnv, [key]: `${binDir}${path.delimiter}${baseEnv[key] ?? ''}` };
  };
  const readCalls = () => (fs.existsSync(logFile)
    ? fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
    : []);
  return { binDir, envWithPath, readCalls };
}
