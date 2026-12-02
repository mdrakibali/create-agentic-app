/**
 * Low-level TTY detection and injectable readline/promises prompt primitives.
 * @module cli/prompt-primitives
 */

import { createInterface } from 'node:readline/promises';
import { slugify } from '../utils/text.mjs';

/** Checks whether the current or injected streams represent an interactive TTY. */
export function isInteractiveTty({ input = process.stdin, output = process.stdout, isTTY } = {}) {
  return isTTY ?? Boolean(input?.isTTY && output?.isTTY);
}

function normalizeChoices(choices) {
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error('Choices must be a non-empty array.');
  }
  return choices.map((item) => {
    if (typeof item === 'string') {
      return { id: item, label: item, tier: null, aliases: [] };
    }
    return {
      id: item.id,
      label: item.label ?? item.id,
      tier: item.tier ?? null,
      aliases: Array.isArray(item.aliases) ? item.aliases : [],
    };
  });
}

function matchChoice(token, choices) {
  if (/^\d+$/.test(token)) {
    const idx = Number(token) - 1;
    return idx >= 0 && idx < choices.length ? choices[idx] : null;
  }
  const lower = token.toLowerCase();
  return (
    choices.find((c) => c.id.toLowerCase() === lower) ??
    choices.find((c) => c.aliases.some((alias) => alias.toLowerCase() === lower)) ??
    choices.find((c) => slugify(c.label) === lower) ??
    null
  );
}

function formatChoiceLine(index, choice, marker = '') {
  const tag = choice.tier && choice.tier !== 'verified' ? ` [${choice.tier}]` : '';
  const name = choice.label !== choice.id ? `${choice.label} (${choice.id})` : choice.id;
  return `  ${index + 1}. ${name}${tag}${marker}`;
}

function makeAbortError(reason) {
  if (reason instanceof Error) return reason;
  return new DOMException('Prompt aborted.', 'AbortError');
}

function parseMultiTokens(trimmed, norm) {
  const selected = [];
  const seen = new Set();
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) {
      return { selected: null, error: `Empty entry in "${trimmed}".` };
    }
    const matched = matchChoice(token, norm);
    if (!matched) {
      return { selected: null, error: `Unknown selection "${token}".` };
    }
    if (!seen.has(matched.id)) {
      seen.add(matched.id);
      selected.push(matched.id);
    }
  }
  return { selected, error: null };
}

/** Creates a dependency-injected interactive readline prompter with guaranteed cleanup. */
export function createPrompter({ input = process.stdin, output = process.stdout, signal } = {}) {
  const rl = createInterface({ input, output });
  const lineQueue = [];
  let pending = null;
  let closed = false;

  function settlePending(fn) {
    if (!pending) return false;
    const current = pending;
    pending = null;
    current.cleanup();
    fn(current);
    return true;
  }

  rl.on('line', (line) => {
    if (!settlePending((current) => current.resolve(line))) lineQueue.push(line);
  });
  rl.on('SIGINT', () => {
    closed = true;
    settlePending((current) => current.reject(makeAbortError()));
    rl.close();
  });
  rl.on('close', () => {
    closed = true;
    const eofErr = new Error('Prompt stream closed before receiving input (EOF).');
    settlePending((current) => current.reject(eofErr));
  });

  function write(text = '') {
    const line = String(text);
    output.write(line.endsWith('\n') ? line : `${line}\n`);
  }

  function askRaw(label) {
    if (signal?.aborted) return Promise.reject(makeAbortError(signal.reason));
    output.write(label);
    if (lineQueue.length > 0) return Promise.resolve(lineQueue.shift());
    if (closed) return Promise.reject(new Error('Prompt stream closed before receiving input (EOF).'));
    return new Promise((resolve, reject) => {
      const onAbort = () => settlePending((current) => current.reject(makeAbortError(signal.reason)));
      const cleanup = () => {
        if (signal) signal.removeEventListener('abort', onAbort);
      };
      pending = { resolve, reject, cleanup };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  async function askText(prompt, { defaultValue, validate } = {}) {
    const suffix = defaultValue !== undefined && defaultValue !== '' ? ` [${defaultValue}]` : '';
    while (true) {
      const raw = await askRaw(`${prompt}${suffix}: `);
      const trimmed = raw.trim();
      const candidate =
        trimmed === '' && defaultValue !== undefined ? String(defaultValue) : trimmed;
      if (typeof validate !== 'function') return candidate;
      try {
        const res = validate(candidate);
        if (res === false) {
          write('Invalid input. Please try again.');
          continue;
        }
        return typeof res === 'string' ? res : candidate;
      } catch (err) {
        write(err?.message ?? 'Invalid input.');
      }
    }
  }

  async function selectOne(prompt, choices, { defaultIndex = 0 } = {}) {
    const norm = normalizeChoices(choices);
    const safeIdx = defaultIndex >= 0 && defaultIndex < norm.length ? defaultIndex : 0;
    write(prompt);
    for (let i = 0; i < norm.length; i += 1) write(formatChoiceLine(i, norm[i]));

    while (true) {
      const raw = await askRaw(`Select [${safeIdx + 1}]: `);
      const trimmed = raw.trim();
      if (trimmed === '') return norm[safeIdx].id;
      const matched = matchChoice(trimmed, norm);
      if (matched) return matched.id;
      write(`Invalid selection "${trimmed}". Enter 1-${norm.length} or a valid option ID.`);
    }
  }

  async function selectMulti(prompt, choices, { defaults = [], allowEmpty = false } = {}) {
    const norm = normalizeChoices(choices);
    const defaultIds = defaults.filter((id) => norm.some((c) => c.id === id));
    write(prompt);
    for (let i = 0; i < norm.length; i += 1) {
      write(formatChoiceLine(i, norm[i], defaultIds.includes(norm[i].id) ? ' *' : ''));
    }

    const hint = defaultIds.length > 0 ? ` [${defaultIds.join(',')}]` : '';
    while (true) {
      const raw = await askRaw(`Select (comma-separated)${hint}: `);
      const trimmed = raw.trim();
      if (trimmed === '') {
        if (defaultIds.length > 0 || allowEmpty) return [...defaultIds];
        write('Please select at least one option.');
        continue;
      }
      const { selected, error } = parseMultiTokens(trimmed, norm);
      if (error) {
        write(error);
        continue;
      }
      if (selected.length === 0 && !allowEmpty) {
        write('Please select at least one option.');
        continue;
      }
      return selected;
    }
  }

  async function confirmYesNo(prompt, { defaultYes = false } = {}) {
    const hint = defaultYes ? '[Y/n]' : '[y/N]';
    while (true) {
      const raw = await askRaw(`${prompt} ${hint}: `);
      const lower = raw.trim().toLowerCase();
      if (lower === '') return Boolean(defaultYes);
      if (lower === 'y' || lower === 'yes') return true;
      if (lower === 'n' || lower === 'no') return false;
      write('Please enter y (yes) or n (no).');
    }
  }

  function close() {
    if (!closed) {
      closed = true;
      settlePending((current) => current.reject(new Error('Prompt closed.')));
      rl.close();
    }
  }

  return { write, askText, selectOne, selectMulti, confirmYesNo, close };
}
