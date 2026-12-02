import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createSandbox, readTreeFile, runCliSubprocess } from './helpers/sandbox.mjs';
import {
  assertMaxLines,
  assertNoSecretsOrMaintainerLeaks,
  assertNodeSyntaxCheck,
  assertValidJsonOrJsonc,
  listFilesRecursive,
  parseTomlStructural,
  parseYamlFrontmatterStrict,
  validateGeneratedWorkspace,
} from './helpers/validators.mjs';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const FORBIDDEN_ROOT_PREFIX_RE = /^(?:\.agents|\.claude|\.codex|\.cursor|AGENTS\.md|CLAUDE\.md|GEMINI\.md|docs)(?:[\\/]|$)/;
const PATH_REF_RE = /(?:import\s+[^'"]*from\s+|import\s*\(|new\s+URL\s*\(|readFile(?:Sync)?\s*\(|readdir(?:Sync)?\s*\()\s*['"]([^'"]+)['"]/g;
const IMPORT_META_URL_RE = /new\s+URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url\s*\)/g;

const MATRIX = [
  ['web-next', ['-p', 'web-frontend', '--profile', 'personal', '--starter', '--hooks', '--figma']],
  ['web-vite', ['-p', 'web-frontend', '--framework', 'react-vite', '--styling', 'tailwind-v4', '--starter', '--hooks', '--figma']],
  ['mobile-expo', ['-p', 'mobile-frontend', '--profile', 'personal', '--experimental', '--starter', '--hooks', '--figma']],
  ['api-hono', ['-p', 'dedicated-backend', '--profile', 'personal', '--starter', '--hooks']],
  ['fullstack-hono', ['-p', 'fullstack-web', '--hono', '--starter', '--hooks', '--figma']],
  ['custom-py', ['-p', 'custom-project', '--language', 'python', '--runtime', 'custom', '--framework', 'custom', '--pm', 'none', '--testing', 'pytest', '--custom-tech', 'FastAPI:framework', '--hooks']],
];

function collectMjsFiles(relDir) {
  const base = path.join(REPO_ROOT, relDir);
  if (!fs.existsSync(base)) return [];
  const results = [];
  for (const ent of fs.readdirSync(base, { withFileTypes: true, recursive: true })) {
    if (ent.isFile() && ent.name.endsWith('.mjs')) {
      const full = path.join(ent.parentPath, ent.name);
      results.push({ full, rel: path.relative(REPO_ROOT, full).replace(/\\/g, '/') });
    }
  }
  return results.sort((a, b) => a.rel.localeCompare(b.rel));
}

function verifyGeneratedFile(dir, entry) {
  const rel = (path.isAbsolute(entry) ? path.relative(dir, entry) : entry).replace(/\\/g, '/');
  const full = path.isAbsolute(entry) ? entry : path.join(dir, entry);
  if (!fs.statSync(full).isFile()) return;
  const content = fs.readFileSync(full, 'utf8');

  assertNoSecretsOrMaintainerLeaks(content, rel, { checkMaintainerLeaks: true });
  if (rel.endsWith('.json') || rel.endsWith('.jsonc')) {
    assertValidJsonOrJsonc(content, rel);
  } else if (rel.endsWith('.toml')) {
    const parsedToml = parseTomlStructural(content);
    assert.ok(parsedToml && typeof parsedToml === 'object', `Invalid TOML in ${rel}`);
  } else if ((rel.endsWith('.md') || rel.endsWith('.mdc')) && content.startsWith('---\n')) {
    const fm = parseYamlFrontmatterStrict(content);
    assert.ok(fm && typeof fm === 'object', `Invalid YAML frontmatter in ${rel}`);
  } else if (rel.endsWith('.mjs') || rel.endsWith('.js')) {
    assertNodeSyntaxCheck(full);
  }
}

test('generated workspace matrix passes JSON/JSONC, TOML, YAML, node --check, size, pin, and leak gates', (t) => {
  const sb = createSandbox(t);

  for (const [slug, flags] of MATRIX) {
    const dir = path.join(sb.tmpRoot, slug);
    const res = runCliSubprocess(['create', dir, ...flags], { cwd: sb.tmpRoot, env: sb.env });
    assert.equal(res.status, 0, `Failed generating ${slug}: ${res.stderr}`);

    validateGeneratedWorkspace(dir, { checkLineCap: true, maxLines: 250 });

    const agentsBytes = Buffer.byteLength(readTreeFile(dir, 'AGENTS.md'), 'utf8');
    assert.ok(agentsBytes > 0 && agentsBytes <= 16000, `${slug} AGENTS.md size ${agentsBytes} exceeds 16 KB`);

    for (const entry of listFilesRecursive(dir)) {
      verifyGeneratedFile(dir, entry);
    }

    if (slug === 'mobile-expo') {
      const pkg = JSON.parse(readTreeFile(dir, 'package.json'));
      for (const section of ['dependencies', 'devDependencies', 'overrides']) {
        for (const [dep, spec] of Object.entries(pkg[section] || {})) {
          assert.notEqual(String(spec).trim().toLowerCase(), 'latest', `Unpinned latest tag for ${dep}`);
        }
      }
    }
  }
});

test('repository .mjs source files satisfy 250-line cap, multi-line formatting, and zero maintainer leaks', () => {
  const allSources = [
    ...collectMjsFiles('bin'),
    ...collectMjsFiles('src'),
    ...collectMjsFiles('test'),
    ...collectMjsFiles('smoke'),
  ];
  assert.ok(allSources.length > 0);

  for (const { full, rel } of allSources) {
    assertMaxLines(full, 250);
    assertNodeSyntaxCheck(full);

    const content = fs.readFileSync(full, 'utf8');
    assertNoSecretsOrMaintainerLeaks(content, rel, { checkMaintainerLeaks: false });

    const lines = content.split(/\r?\n/);
    if (content.length > 150) {
      assert.ok(lines.length >= 3, `${rel} looks single-line packed`);
    }
    for (let i = 0; i < lines.length; i += 1) {
      assert.ok(lines[i].length <= 800, `${rel}:${i + 1} exceeds 800 chars (${lines[i].length})`);
    }
  }
});

test('bin/ and src/ never import or read maintainer dotfiles or docs/ from repo root', () => {
  const runtimeFiles = [...collectMjsFiles('bin'), ...collectMjsFiles('src')];
  assert.ok(runtimeFiles.length > 0);

  for (const { full, rel } of runtimeFiles) {
    const content = fs.readFileSync(full, 'utf8');
    const dir = path.dirname(full);

    for (const match of content.matchAll(PATH_REF_RE)) {
      const spec = match[1];
      if (!spec.startsWith('.')) continue;
      const resolvedRel = path.relative(REPO_ROOT, path.resolve(dir, spec)).replace(/\\/g, '/');
      assert.equal(
        FORBIDDEN_ROOT_PREFIX_RE.test(resolvedRel),
        false,
        `${rel} references forbidden repo-root path "${spec}" -> "${resolvedRel}"`,
      );
    }

    for (const match of content.matchAll(IMPORT_META_URL_RE)) {
      assert.equal(
        match[1],
        '../package.json',
        `${rel} uses unexpected import.meta.url path "${match[1]}"`,
      );
    }
  }
});
