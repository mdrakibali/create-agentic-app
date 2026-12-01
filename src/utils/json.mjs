import { PROTO_POLLUTION_KEYS } from '../constants.mjs';

const YAML_KEYWORD_RE = /^(?:true|false|null|yes|no|on|off|~|[+-]?\.inf|\.nan)$/i;
const YAML_NUMBER_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const YAML_PLAIN_SAFE_RE = /^[A-Za-z0-9][A-Za-z0-9 _./-]*$/;
const BARE_KEY_RE = /^[A-Za-z0-9_-]+$/;
const TOML_ESCAPES = {
  '\\': '\\\\',
  '"': '\\"',
  '\b': '\\b',
  '\t': '\\t',
  '\n': '\\n',
  '\f': '\\f',
  '\r': '\\r',
};

/** Format a JSON-serializable value with 2-space indentation and trailing newline. */
export function formatJson(value) {
  const json = JSON.stringify(value, null, 2);
  if (json === undefined) {
    throw new TypeError('Value is not JSON-serializable.');
  }
  return `${json}\n`;
}

/** Parse a JSON string and wrap syntax failures with contextual labels. */
export function parseJsonSafe(raw, label = 'JSON') {
  if (typeof raw !== 'string') {
    throw new Error(`Invalid ${label}: expected JSON string.`);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid ${label}: ${err.message}`, { cause: err });
  }
}

/** Strip // and /* *\/ comments outside JSON string literals. */
export function stripJsonComments(raw) {
  if (typeof raw !== 'string') {
    throw new TypeError('stripJsonComments expects a string.');
  }
  let out = '';
  let inString = false;
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];
    if (inString) {
      if (ch === '\\' && i + 1 < raw.length) {
        out += ch + raw[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') inString = false;
      out += ch;
      i += 1;
    } else if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
    } else if (ch === '/' && raw[i + 1] === '/') {
      i += 2;
      while (i < raw.length && raw[i] !== '\n' && raw[i] !== '\r') i += 1;
    } else if (ch === '/' && raw[i + 1] === '*') {
      i += 2;
      while (i < raw.length && !(raw[i] === '*' && raw[i + 1] === '/')) i += 1;
      if (i < raw.length) i += 2;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

/** Format a scalar value for YAML frontmatter lines. */
export function formatYamlScalar(val) {
  if (typeof val === 'boolean') return String(val);
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) throw new TypeError('YAML number must be finite.');
    return String(val);
  }
  if (val === null || val === undefined) return 'null';
  if (typeof val !== 'string') {
    throw new TypeError(`Unsupported YAML scalar type: ${typeof val}`);
  }
  if (
    val.length === 0 ||
    val !== val.trim() ||
    YAML_KEYWORD_RE.test(val) ||
    YAML_NUMBER_RE.test(val) ||
    !YAML_PLAIN_SAFE_RE.test(val)
  ) {
    return JSON.stringify(val);
  }
  return val;
}

/** Render YAML frontmatter delimited by --- lines for scalar and array fields. */
export function formatYamlFrontmatter(fields) {
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
    throw new TypeError('YAML frontmatter fields must be a plain object.');
  }
  const lines = [];
  for (const [key, val] of Object.entries(fields)) {
    if (val === undefined) continue;
    if (!BARE_KEY_RE.test(key) || PROTO_POLLUTION_KEYS.has(key)) {
      throw new Error(`Invalid YAML frontmatter key: ${key}`);
    }
    if (Array.isArray(val)) {
      if (val.length === 0) {
        lines.push(`${key}: []`);
      } else {
        lines.push(`${key}:`);
        for (const item of val) lines.push(`  - ${formatYamlScalar(item)}`);
      }
    } else {
      lines.push(`${key}: ${formatYamlScalar(val)}`);
    }
  }
  return lines.length > 0 ? `---\n${lines.join('\n')}\n---\n` : '---\n---\n';
}

/** Escape and quote a string as a TOML 1.0 basic string. */
export function formatTomlString(str) {
  if (typeof str !== 'string') {
    throw new TypeError('TOML string value expected.');
  }
  let out = '"';
  for (const ch of str) {
    const escaped = TOML_ESCAPES[ch];
    if (escaped) {
      out += escaped;
    } else {
      const code = ch.charCodeAt(0);
      out +=
        code < 0x20 || code === 0x7f
          ? `\\u${code.toString(16).toUpperCase().padStart(4, '0')}`
          : ch;
    }
  }
  return `${out}"`;
}

function formatTomlKey(key) {
  if (typeof key !== 'string' || key.length === 0 || PROTO_POLLUTION_KEYS.has(key)) {
    throw new Error(`Invalid TOML key: ${String(key)}`);
  }
  return BARE_KEY_RE.test(key) ? key : formatTomlString(key);
}

function formatTomlDottedPath(name) {
  if (Array.isArray(name)) return name.map(formatTomlKey).join('.');
  if (typeof name !== 'string' || name.length === 0) {
    throw new TypeError('TOML table name must be a non-empty string.');
  }
  return name.split('.').map(formatTomlKey).join('.');
}

/** Format a TOML primitive, array, or inline table value. */
export function formatTomlValue(val) {
  if (typeof val === 'string') return formatTomlString(val);
  if (typeof val === 'boolean') return String(val);
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) throw new TypeError('TOML number must be finite.');
    return String(val);
  }
  if (Array.isArray(val)) return `[${val.map(formatTomlValue).join(', ')}]`;
  if (val && typeof val === 'object') {
    const pairs = Object.entries(val)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${formatTomlKey(k)} = ${formatTomlValue(v)}`);
    return pairs.length > 0 ? `{ ${pairs.join(', ')} }` : '{}';
  }
  throw new TypeError(`Unsupported TOML value: ${String(val)}`);
}

function toEntries(source) {
  if (!source) return [];
  return Array.isArray(source) ? source : Object.entries(source);
}

/** Render a TOML document from root entries and named [table] sections. */
export function renderTomlDoc({ rootEntries = {}, tables = {} } = {}) {
  const blocks = [];
  const rootLines = [];

  for (const [key, val] of toEntries(rootEntries)) {
    if (val !== undefined) {
      rootLines.push(`${formatTomlKey(key)} = ${formatTomlValue(val)}`);
    }
  }
  if (rootLines.length > 0) blocks.push(rootLines.join('\n'));

  for (const [tableName, fields] of toEntries(tables)) {
    if (!fields || typeof fields !== 'object') continue;
    const tableLines = [`[${formatTomlDottedPath(tableName)}]`];
    for (const [key, val] of toEntries(fields)) {
      if (val !== undefined) {
        tableLines.push(`${formatTomlKey(key)} = ${formatTomlValue(val)}`);
      }
    }
    blocks.push(tableLines.join('\n'));
  }

  return blocks.length > 0 ? `${blocks.join('\n\n')}\n` : '';
}
