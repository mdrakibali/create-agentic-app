import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseJsonSafe, stripJsonComments } from '../../src/utils/json.mjs';
import { countLines } from '../../src/utils/text.mjs';

const SECRET_RE = /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/;
const ENV_SECRET_LINE_RE = /^[ \t]*([A-Z0-9_]*(?:SECRET|TOKEN|KEY|PASSWORD)[A-Z0-9_]*)[ \t]*=[ \t]*([^\s#]+)/m;
const MAINTAINER_REF_RE = /(?:from\s+|import\s*\(|new\s+URL\s*\(|readFile(?:Sync)?\s*\()\s*['"`][^'"`]*(?:\.agents\/|\.claude\/|\.codex\/|\.cursor\/|AGENTS\.md|CLAUDE\.md|GEMINI\.md|\.\.\/docs\/)/;
const BARE_KEY_RE = /^[A-Za-z0-9_-]+$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const FRONTMATTER_MD_RE = /^(?:\.agents\/(?:skills\/[^/]+\/SKILL|rules\/[^/]+|agents\/[^/]+)|\.claude\/(?:skills\/[^/]+\/SKILL|agents\/[^/]+)|\.cursor\/agents\/[^/]+)\.md$/;

function assertUniqueKey(map, key, label) {
  if (FORBIDDEN_KEYS.has(key) || Object.hasOwn(map, key)) {
    throw new Error(`Invalid or duplicate ${label} key: ${key}`);
  }
}

export function listFilesRecursive(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((ent) => !ent.isDirectory())
    .map((ent) => path.relative(dir, path.join(ent.parentPath, ent.name)).split(path.sep).join('/'))
    .sort();
}

export const countPhysicalLines = countLines;

export function assertMaxLines(filePath, max = 250) {
  const lines = countPhysicalLines(fs.readFileSync(filePath, 'utf8'));
  assert.ok(lines <= max, `${filePath} has ${lines} lines (limit ${max})`);
  return lines;
}

function parseYamlScalar(raw) {
  if (raw === 'true' || raw === 'false') return raw === 'true';
  if (raw === 'null' || raw === '~') return null;
  if (/^[+-]?\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
  if (raw.startsWith('"') || raw.startsWith('[') || raw.startsWith('{')) return JSON.parse(raw);
  if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) return raw.slice(1, -1);
  return raw;
}

export function parseYamlFrontmatterStrict(markdown) {
  const m = String(markdown).match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/);
  if (!m) throw new Error('Missing or malformed YAML frontmatter block.');
  const frontmatter = {};
  let listKey = null;
  for (const rawLine of m[1].split(/\r?\n/)) {
    if (!rawLine.trim() || rawLine.trim().startsWith('#')) continue;
    const listMatch = rawLine.match(/^\s+-\s+(.*)$/);
    if (listMatch) {
      if (!listKey) throw new Error(`Orphan YAML list item: ${rawLine}`);
      frontmatter[listKey].push(parseYamlScalar(listMatch[1].trim()));
      continue;
    }
    const kv = rawLine.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!kv) throw new Error(`Invalid YAML frontmatter line: ${rawLine}`);
    const [, key, valRaw] = kv;
    assertUniqueKey(frontmatter, key, 'YAML');
    if (valRaw === '' || valRaw === '[]') {
      frontmatter[key] = [];
      listKey = valRaw === '' ? key : null;
    } else {
      frontmatter[key] = parseYamlScalar(valRaw.trim());
      listKey = null;
    }
  }
  return { frontmatter, body: m[2] };
}

function scanToml(text, onChar) {
  let depth = 0;
  let quote = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote === '"' && ch === '\\') { i += 1; continue; }
    if (quote) { if (ch === quote) quote = null; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '[' || ch === '{') depth += 1;
    else if (ch === ']' || ch === '}') depth -= 1;
    else if (onChar(ch, i, depth) === false) return { depth, quote, index: i };
  }
  return { depth, quote, index: text.length };
}

function splitTopLevel(text, sep) {
  const parts = [];
  let start = 0;
  const res = scanToml(text, (ch, i, depth) => {
    if (ch === sep && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  });
  if (res.depth !== 0 || res.quote) throw new Error(`Unbalanced TOML delimiters: ${text}`);
  parts.push(text.slice(start));
  return parts;
}

function parseTomlKeyToken(raw) {
  const k = raw.trim();
  if (k.startsWith('"') && k.endsWith('"')) return JSON.parse(k);
  if (BARE_KEY_RE.test(k)) return k;
  throw new Error(`Invalid TOML key: ${k}`);
}

function parseTomlValue(raw) {
  const v = raw.trim();
  if (!v) throw new Error('Empty TOML value.');
  if (v === 'true' || v === 'false') return v === 'true';
  if (v.startsWith('"') && v.endsWith('"')) return JSON.parse(v);
  if (v.startsWith("'") && v.endsWith("'") && v.length >= 2) return v.slice(1, -1);
  if (/^[+-]?(?:0|[1-9](?:_?\d)*)(?:\.\d(?:_?\d)*)?(?:[eE][+-]?\d(?:_?\d)*)?$/.test(v)) {
    return Number(v.replaceAll('_', ''));
  }
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim();
    if (!inner) return [];
    const items = splitTopLevel(inner, ',').map((s) => s.trim());
    return (items.at(-1) === '' ? items.slice(0, -1) : items).map(parseTomlValue);
  }
  if (v.startsWith('{') && v.endsWith('}')) {
    const inner = v.slice(1, -1).trim();
    const out = {};
    for (const pair of inner ? splitTopLevel(inner, ',') : []) {
      const [kRaw, vRaw] = splitTopLevel(pair, '=');
      if (vRaw === undefined) throw new Error(`Invalid TOML inline table entry: ${pair}`);
      const key = parseTomlKeyToken(kRaw);
      assertUniqueKey(out, key, 'TOML');
      out[key] = parseTomlValue(vRaw);
    }
    return out;
  }
  throw new Error(`Invalid TOML value: ${v}`);
}

export function parseTomlStructural(raw) {
  const root = {};
  let current = root;
  const seenTables = new Set();
  for (const rawLine of String(raw).split(/\r?\n/)) {
    const scan = scanToml(rawLine, (ch) => ch !== '#');
    if (scan.quote) throw new Error(`Unclosed TOML string in line: ${rawLine}`);
    const line = rawLine.slice(0, scan.index).trim();
    if (!line) continue;
    if (line.startsWith('[')) {
      if (!line.endsWith(']') || line.startsWith('[[')) throw new Error(`Invalid TOML table header: ${line}`);
      const parts = splitTopLevel(line.slice(1, -1), '.').map(parseTomlKeyToken);
      const tableId = parts.join('.');
      if (seenTables.has(tableId)) throw new Error(`Duplicate TOML table: [${tableId}]`);
      seenTables.add(tableId);
      current = root;
      for (const seg of parts) {
        if (FORBIDDEN_KEYS.has(seg)) throw new Error(`Forbidden TOML table key: ${seg}`);
        current[seg] ??= {};
        if (typeof current[seg] !== 'object' || Array.isArray(current[seg])) throw new Error(`TOML table conflict: [${tableId}]`);
        current = current[seg];
      }
      continue;
    }
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) throw new Error(`Expected TOML key = value: ${line}`);
    const key = parseTomlKeyToken(line.slice(0, eqIdx));
    assertUniqueKey(current, key, 'TOML');
    current[key] = parseTomlValue(line.slice(eqIdx + 1));
  }
  return root;
}

export function assertValidJsonOrJsonc(raw, label = 'JSON') {
  return parseJsonSafe(stripJsonComments(raw), label);
}

export function assertNodeSyntaxCheck(filePath) {
  execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe', encoding: 'utf8' });
}

export function assertNoSecretsOrMaintainerLeaks(content, label = 'file', { checkMaintainerLeaks = false } = {}) {
  assert.ok(!SECRET_RE.test(content), `${label} leaked secret/token`);
  const base = path.posix.basename(label);
  if (base === '.env.example' || base === '.dev.vars.example') {
    const hit = content.match(ENV_SECRET_LINE_RE);
    assert.ok(!hit, `${label} must not populate secret key ${hit?.[1]}`);
  }
  if (base === 'package.json') {
    const pkg = JSON.parse(content);
    for (const sec of ['dependencies', 'devDependencies', 'overrides', 'peerDependencies']) {
      for (const [dep, ver] of Object.entries(pkg[sec] ?? {})) {
        assert.notEqual(String(ver).trim().toLowerCase(), 'latest', `${label} ${sec}.${dep} uses "latest"`);
      }
    }
  }
  if (checkMaintainerLeaks) assert.ok(!MAINTAINER_REF_RE.test(content), `${label} references maintainer-only files`);
}

export function validateGeneratedWorkspace(rootDir, { checkLineCap = true, maxLines = 250 } = {}) {
  const files = listFilesRecursive(rootDir);
  for (const rel of files) {
    const full = path.join(rootDir, rel);
    const raw = fs.readFileSync(full, 'utf8');
    assertNoSecretsOrMaintainerLeaks(raw, rel);
    if (rel.endsWith('.json') || rel.endsWith('.jsonc')) assertValidJsonOrJsonc(raw, rel);
    else if (rel.endsWith('.toml')) parseTomlStructural(raw);
    else if (rel.endsWith('.mjs')) assertNodeSyntaxCheck(full);
    else if (FRONTMATTER_MD_RE.test(rel) || /^\.cursor\/rules\/[^/]+\.mdc$/.test(rel)) parseYamlFrontmatterStrict(raw);
    else if (/^\.claude\/rules\/[^/]+\.md$/.test(rel)) {
      if (raw.startsWith('---')) parseYamlFrontmatterStrict(raw);
      else assert.match(raw, /^# /);
    }
    if (checkLineCap && /\.(?:mjs|ts|tsx)$/.test(rel)) assertMaxLines(full, maxLines);
  }
  return files;
}
