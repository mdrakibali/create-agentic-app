import fs from 'node:fs';

const DENY_PATTERNS = [
  { re: /(?:^|[;&|\s])npm\s+publish(?:\s|$)/i, reason: 'Blocked: npm publish requires explicit human release action outside agent sessions.' },
  { re: /(?:^|[;&|\s])git\s+push(?:\s|$)/i, reason: 'Blocked: git push requires explicit human approval.' },
  { re: /(?:^|[;&|\s])rm\s+-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r)[a-z]*\s+(?:\/|~|\$HOME|\.\.)(?:\s|$)/i, reason: 'Blocked: destructive recursive deletion outside local workspace targets.' },
  { re: /:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;/, reason: 'Blocked: unsafe shell fork pattern.' },
];

const ASK_PATTERNS = [
  { re: /(?:^|[;&|\s])npm\s+(?:install|i|ci|link|unlink)(?:\s|$)/i, reason: 'Explicit user consent is required before installing or linking dependencies.' },
];

function extractCommand(payload) {
  if (payload?.toolCall?.args && typeof payload.toolCall.args.CommandLine === 'string') {
    return { client: 'antigravity', command: payload.toolCall.args.CommandLine };
  }
  if (typeof payload?.command === 'string' && payload?.hook_event_name) {
    return { client: 'cursor', command: payload.command };
  }
  if (payload?.tool_input && typeof payload.tool_input.command === 'string') {
    return {
      client: payload?.hook_event_name === 'preToolUse' ? 'cursor' : 'claude-codex',
      command: payload.tool_input.command,
    };
  }
  if (payload?.tool_input && typeof payload.tool_input.cmd === 'string') {
    return { client: 'claude-codex', command: payload.tool_input.cmd };
  }
  return { client: 'unknown', command: '' };
}

function respond(client, action, reason) {
  if (client === 'antigravity') {
    return action === 'pass' ? { decision: 'allow' } : { decision: action, reason };
  }
  if (client === 'cursor') {
    if (action === 'deny') {
      return { continue: false, permission: 'deny', user_message: reason, agent_message: reason };
    }
    if (action === 'ask') {
      return { continue: true, permission: 'ask', user_message: reason, agent_message: reason };
    }
    return { continue: true, permission: 'allow' };
  }
  if (action === 'pass') return {};
  return {
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: action,
      permissionDecisionReason: reason,
    },
  };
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

const { client, command } = extractCommand(payload);
let out = respond(client, 'pass', '');

for (const rule of DENY_PATTERNS) {
  if (rule.re.test(command)) {
    out = respond(client, 'deny', rule.reason);
    break;
  }
}

if (out === undefined || (!out.decision && !out.hookSpecificOutput && (!out.permission || out.permission === 'allow'))) {
  if (!(out.decision === 'deny' || out.permission === 'deny' || out.hookSpecificOutput?.permissionDecision === 'deny')) {
    for (const rule of ASK_PATTERNS) {
      if (rule.re.test(command)) {
        out = respond(client, 'ask', rule.reason);
        break;
      }
    }
  }
}

process.stdout.write(`${JSON.stringify(out)}\n`);
