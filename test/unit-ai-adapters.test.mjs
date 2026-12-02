import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAiFiles, renderAgentsMd } from '../src/adapters/index.mjs';
import { SUPPORTED_CLIENTS } from '../src/catalog/clients.mjs';
import { resolveConfig } from '../src/core/schema.mjs';
import { composePackPlan } from '../src/packs/composer.mjs';
import { buildAiIr } from '../src/packs/ir.mjs';
import {
  assertValidJsonOrJsonc,
  parseTomlStructural,
  parseYamlFrontmatterStrict,
} from './helpers/validators.mjs';

function makeIr(overrides = {}) {
  const config = resolveConfig({
    command: 'create',
    projectName: 'demo-app',
    projectTypeInput: overrides.projectType ?? 'fullstack-web',
    modeInput: overrides.mode ?? 'architecture',
    flags: overrides.flags ?? {},
  });
  const plan = composePackPlan(config);
  return buildAiIr(config, { packRows: plan.packRows });
}

test('client isolation emits only requested client artifacts', () => {
  const byClient = Object.fromEntries(
    SUPPORTED_CLIENTS.map((client) => [client, Object.keys(generateAiFiles(makeIr({ flags: { clients: client } })))]),
  );

  assert.ok(byClient.antigravity.some((f) => f.startsWith('.agents/rules/')));
  assert.ok(byClient.antigravity.some((f) => f.startsWith('.agents/agents/')));
  assert.ok(byClient.antigravity.some((f) => f.startsWith('.agents/skills/')));
  assert.ok(!byClient.antigravity.some((f) => f.startsWith('.claude/') || f.startsWith('.codex/') || f.startsWith('.cursor/') || f === 'CLAUDE.md'));

  assert.ok(byClient.claude.includes('CLAUDE.md'));
  assert.ok(byClient.claude.some((f) => f.startsWith('.claude/agents/')));
  assert.ok(byClient.claude.some((f) => f.startsWith('.claude/skills/')));
  assert.ok(!byClient.claude.some((f) => f.startsWith('.agents/') || f.startsWith('.codex/') || f.startsWith('.cursor/')));

  assert.ok(byClient.codex.includes('.codex/config.toml'));
  assert.ok(byClient.codex.some((f) => f.startsWith('.codex/agents/')));
  assert.ok(byClient.codex.some((f) => f.startsWith('.agents/skills/')));
  assert.ok(!byClient.codex.some((f) => f.startsWith('.agents/rules/') || f.startsWith('.agents/agents/') || f.startsWith('.claude/') || f.startsWith('.cursor/')));

  assert.ok(byClient.cursor.includes('.cursorignore'));
  assert.ok(byClient.cursor.some((f) => f.startsWith('.cursor/rules/')));
  assert.ok(byClient.cursor.some((f) => f.startsWith('.cursor/agents/')));
  assert.ok(byClient.cursor.some((f) => f.startsWith('.agents/skills/')));
  assert.ok(!byClient.cursor.some((f) => f.startsWith('.agents/rules/') || f.startsWith('.agents/agents/') || f.startsWith('.claude/') || f.startsWith('.codex/')));
});

test('native read-only enforcement and client-specific schemas', () => {
  const files = generateAiFiles(makeIr({ flags: { figma: true } }));

  const agyReviewer = parseYamlFrontmatterStrict(files['.agents/agents/code-reviewer.md']);
  assert.equal(agyReviewer.frontmatter.commandExecutionPolicy, 'off');
  assert.ok(!agyReviewer.frontmatter.tools.includes('run_command'));
  assert.ok(!agyReviewer.frontmatter.tools.includes('edit_file'));
  assert.deepEqual(agyReviewer.frontmatter.tools, ['read_file', 'send_message']);

  const agyQa = parseYamlFrontmatterStrict(files['.agents/agents/qa-engineer.md']);
  assert.equal(agyQa.frontmatter.commandExecutionPolicy, 'sandbox');
  assert.ok(agyQa.frontmatter.tools.includes('run_command'));

  const agyGlob = parseYamlFrontmatterStrict(files['.agents/rules/web-frontend.md']);
  assert.equal(agyGlob.frontmatter.trigger, 'glob');
  assert.equal(typeof agyGlob.frontmatter.globs, 'string');
  assert.ok(agyGlob.frontmatter.globs.includes(', '));

  const agyMcp = assertValidJsonOrJsonc(files['.agents/mcp_config.json'], 'agy mcp');
  assert.equal(agyMcp.mcpServers.figma.url, 'https://mcp.figma.com/mcp');
  assert.equal(agyMcp.mcpServers.figma.disabled, true);

  assert.ok(files['CLAUDE.md'].startsWith('@AGENTS.md\n'));
  const claudeRule = parseYamlFrontmatterStrict(files['.claude/rules/web-frontend.md']);
  assert.ok(Array.isArray(claudeRule.frontmatter.paths));
  assert.ok(!files['.claude/rules/parallel-orchestration.md'].startsWith('---'));
  const claudeReviewer = parseYamlFrontmatterStrict(files['.claude/agents/code-reviewer.md']);
  assert.equal(claudeReviewer.frontmatter.tools, 'Read, Grep, Glob');
  assert.equal(claudeReviewer.frontmatter.disallowedTools, 'Edit, Write, Bash');
  const claudeMcp = assertValidJsonOrJsonc(files['.mcp.json'], 'claude mcp');
  assert.equal(claudeMcp.mcpServers.figma.type, 'http');

  const codexCfg = parseTomlStructural(files['.codex/config.toml']);
  assert.equal(codexCfg.approval_policy, 'on-request');
  assert.equal(codexCfg.sandbox_mode, 'workspace-write');
  assert.equal(codexCfg.mcp_servers.figma.enabled, false);
  const codexReviewer = parseTomlStructural(files['.codex/agents/code-reviewer.toml']);
  assert.equal(codexReviewer.features.shell_tool, false);
  assert.equal(codexReviewer.model_reasoning_effort, 'high');

  const cursorRule = parseYamlFrontmatterStrict(files['.cursor/rules/web-frontend.mdc']);
  assert.equal(cursorRule.frontmatter.alwaysApply, false);
  assert.equal(typeof cursorRule.frontmatter.globs, 'string');
  const cursorOrch = parseYamlFrontmatterStrict(files['.cursor/rules/parallel-orchestration.mdc']);
  assert.equal(cursorOrch.frontmatter.alwaysApply, false);
  const cursorReviewer = parseYamlFrontmatterStrict(files['.cursor/agents/code-reviewer.md']);
  assert.equal(cursorReviewer.frontmatter.readonly, true);
  assert.ok(files['.cursorignore'].includes('.env\n') && files['.cursorignore'].includes('.dev.vars\n'));
  const cursorMcp = assertValidJsonOrJsonc(files['.cursor/mcp.json'], 'cursor mcp');
  assert.equal(cursorMcp.mcpServers.figma.url, 'https://mcp.figma.com/mcp');
});

test('Claude read-only audit skills receive allowed-tools and fork context', () => {
  const files = generateAiFiles(makeIr({ projectType: 'existing-project', mode: 'ai-only', flags: { clients: 'claude' } }));
  const reviewSkill = parseYamlFrontmatterStrict(files['.claude/skills/code-review/SKILL.md']);
  assert.equal(reviewSkill.frontmatter['allowed-tools'], 'Read, Grep, Glob');
  assert.equal(reviewSkill.frontmatter.context, 'fork');
});

test('opt-in --hooks gating across all four clients', () => {
  const noHooks = generateAiFiles(makeIr({ flags: { hooks: false } }));
  for (const rel of [
    '.agents/hooks.json',
    '.claude/settings.json',
    '.codex/hooks.json',
    '.codex/rules/cli-safety.rules',
    '.cursor/hooks.json',
    '.cursor/worktrees.json',
  ]) {
    assert.equal(noHooks[rel], undefined, `unexpected hook file without --hooks: ${rel}`);
  }

  const withHooks = generateAiFiles(makeIr({ flags: { hooks: true } }));
  const agyHooks = assertValidJsonOrJsonc(withHooks['.agents/hooks.json'], 'agy hooks');
  assert.equal(agyHooks.post_write_code.enabled, false);
  const claudeSettings = assertValidJsonOrJsonc(withHooks['.claude/settings.json'], 'claude settings');
  assert.ok(Array.isArray(claudeSettings.permissions.allow));
  assert.ok(Array.isArray(claudeSettings.permissions.deny));
  assertValidJsonOrJsonc(withHooks['.codex/hooks.json'], 'codex hooks');
  assert.match(withHooks['.codex/rules/cli-safety.rules'], /prefix_rule\(/);
  assertValidJsonOrJsonc(withHooks['.cursor/hooks.json'], 'cursor hooks');
  assertValidJsonOrJsonc(withHooks['.cursor/worktrees.json'], 'cursor worktrees');
});

test('AGENTS.md enforces 16 KB compact instruction cap even with many custom packs', () => {
  const custom = Array.from({ length: 35 }, (_, i) => `CustomTech${i}:integration`).join(',');
  const ir = makeIr({
    projectType: 'fullstack-web',
    flags: { custom, figma: true, hooks: true, hono: true },
  });
  const files = generateAiFiles(ir);
  const bytes = Buffer.byteLength(files['AGENTS.md'], 'utf8');
  assert.ok(bytes <= 16000, `AGENTS.md too large: ${bytes} bytes`);
  assert.ok(ir.instructionBytes <= 16000);
  assert.ok(files['docs/custom-stack.md'].includes('CustomTech0'));

  assert.throws(
    () => renderAgentsMd({ clients: ['antigravity'], projectInstructions: `# Huge\n\n${'x'.repeat(30000)}` }),
    /exceeds 24576 byte cap/,
  );
});
