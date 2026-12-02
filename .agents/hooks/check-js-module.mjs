import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function extractFilePath(payload) {
  const candidates = [
    payload?.tool_input?.file_path,
    payload?.file_path,
    payload?.toolCall?.args?.TargetFile,
    payload?.toolCall?.args?.Path,
  ];
  for (const item of candidates) {
    if (typeof item === 'string' && item.trim()) return item.trim();
  }
  return '';
}

function isAntigravity(payload) {
  return Boolean(payload?.toolCall || payload?.hookEventName === 'PostToolUse');
}

function isRepoSourceMjs(root, absPath) {
  const rel = path.relative(root, absPath).split(path.sep).join('/');
  if (rel.startsWith('..') || path.isAbsolute(rel)) return false;
  return /^(bin|src|test|smoke)\/.*\.mjs$/.test(rel);
}

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch {
  raw = '';
}

let payload = {};
try {
  payload = raw.trim() ? JSON.parse(raw) : {};
} catch {
  payload = {};
}

const cwd = typeof payload?.cwd === 'string' && payload.cwd
  ? payload.cwd
  : Array.isArray(payload?.workspace_roots) && payload.workspace_roots[0]
    ? payload.workspace_roots[0]
    : process.cwd();

const rawFile = extractFilePath(payload);
const warnings = [];

if (rawFile) {
  const absPath = path.resolve(cwd, rawFile);
  if (isRepoSourceMjs(cwd, absPath) && fs.existsSync(absPath)) {
    const stat = fs.lstatSync(absPath);
    const realRoot = fs.realpathSync(cwd);
    const realTarget = fs.realpathSync(absPath);
    const insideRealRoot = realTarget.startsWith(realRoot + path.sep);
    if (stat.isFile() && !stat.isSymbolicLink() && insideRealRoot) {
      const content = fs.readFileSync(absPath, 'utf8');
      const lines = content === '' ? 0 : content.split('\n').length - (content.endsWith('\n') ? 1 : 0);
      if (lines > 250) {
        warnings.push(`${path.relative(cwd, absPath)} has ${lines} physical lines (exceeds 250-line limit).`);
      }
      const syntax = spawnSync(process.execPath, ['--check', absPath], { encoding: 'utf8', shell: false });
      if (syntax.status !== 0) {
        warnings.push(`Syntax error in ${path.relative(cwd, absPath)}: ${(syntax.stderr || '').trim()}`);
      }
    }
  }
}

if (isAntigravity(payload) || warnings.length === 0) {
  process.stdout.write('{}\n');
} else if (payload?.hook_event_name === 'afterFileEdit' || payload?.hook_event_name === 'postToolUse') {
  process.stdout.write(`${JSON.stringify({ additional_context: warnings.join(' ') })}\n`);
} else {
  process.stdout.write(`${JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext: warnings.join(' '),
    },
  })}\n`);
}

