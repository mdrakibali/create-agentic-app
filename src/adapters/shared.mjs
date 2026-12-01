import { CLIENT_META } from '../catalog/clients.mjs';
import { PROTO_POLLUTION_KEYS, WINDOWS_RESERVED_RE } from '../constants.mjs';
import { formatYamlFrontmatter } from '../utils/json.mjs';
import { normalizeCustomTechItem } from '../utils/text.mjs';

const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SHARED_SKILLS_CLIENTS = new Set(['antigravity', 'codex', 'cursor']);

function isPlainObj(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function cleanLine(raw) {
  return String(raw ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function toStringArray(val) {
  if (typeof val === 'string') return val.trim() ? [val.trim()] : [];
  if (!Array.isArray(val)) return [];
  return val.map((v) => String(v ?? '').trim()).filter(Boolean);
}

/** Validate a rule, skill, or role identifier for safe relative filename construction. */
export function assertSafeId(id, label = 'identifier') {
  if (typeof id !== 'string' || !SAFE_ID_RE.test(id) || id.includes('..') || id.endsWith('.') || PROTO_POLLUTION_KEYS.has(id) || WINDOWS_RESERVED_RE.test(id.split('.')[0])) {
    throw new Error(`Invalid ${label}: "${String(id)}".`);
  }
  return id;
}

/** Normalize an array or plain object collection into ordered validated entries. */
export function normalizeList(collection, idKey = 'id', label = 'entry') {
  if (!collection) return [];
  const rawList = Array.isArray(collection)
    ? collection
    : isPlainObj(collection)
      ? Object.entries(collection).map(([k, v]) => (isPlainObj(v) ? { [idKey]: v[idKey] ?? k, ...v } : { [idKey]: k, value: v }))
      : null;
  if (!rawList) throw new TypeError(`Invalid ${label} collection: expected array or plain object.`);
  const seen = new Set();
  const out = [];
  for (const item of rawList) {
    if (!isPlainObj(item)) throw new TypeError(`Invalid ${label} item: expected plain object.`);
    const id = assertSafeId(item[idKey] ?? item.id ?? item.name, `${label} ${idKey}`);
    if (seen.has(id)) throw new Error(`Duplicate ${label} "${id}".`);
    seen.add(id);
    out.push({ ...item, [idKey]: id });
  }
  return out;
}

/** Return true only when Figma MCP is opted in AND the project includes a UI capability. */
export function isFigmaMcpActive(ir) {
  return Boolean(ir?.qualityGates?.figmaMcpEnabled && ir?.meta?.capabilities?.ui);
}

/** Find and normalize the command_safety rule from ir.rules, if present. */
export function getCommandSafetyRule(ir) {
  const rule = Array.isArray(ir?.rules) ? ir.rules.find((r) => r?.kind === 'command_safety') : null;
  if (!rule) return { allow: [], ask: [], deny: [] };
  return {
    allow: toStringArray(rule.allow ?? rule.allowed ?? rule.allowedCommands ?? rule.safePrefixes),
    ask: toStringArray(rule.ask ?? rule.prompt ?? rule.promptCommands ?? rule.askPrefixes),
    deny: toStringArray(rule.deny ?? rule.denied ?? rule.forbidden ?? rule.deniedPrefixes ?? rule.blockedPrefixes),
  };
}

/** Render a rule markdown body from body, content, or directives fields. */
export function renderRuleBody(rule) {
  const parts = [];
  if (typeof rule.body === 'string' && rule.body.trim()) parts.push(rule.body.trim());
  else if (typeof rule.content === 'string' && rule.content.trim()) parts.push(rule.content.trim());
  const directives = toStringArray(rule.directives ?? rule.rules);
  if (directives.length > 0) parts.push(directives.map((d) => (d.startsWith('-') ? d : `- ${d}`)).join('\n'));
  if (parts.length === 0 && typeof rule.description === 'string' && rule.description.trim()) parts.push(rule.description.trim());
  return `${parts.join('\n\n')}\n`;
}

/** Render markdown body sections (When to Use, Steps, References) for a skill. */
export function renderSkillBody(skill) {
  const name = assertSafeId(skill.name ?? skill.id, 'skill name');
  const whenLines = toStringArray(skill.whenToUse ?? skill.when ?? skill.description);
  const stepLines = toStringArray(skill.steps);
  const refLines = toStringArray(skill.references);
  const whenText = whenLines.length > 0 ? whenLines.join('\n') : `Apply ${name} when matching tasks arise.`;
  const stepsText = stepLines.length > 0 ? stepLines.map((s, idx) => (/^\d+\.|^-/.test(s) ? s : `${idx + 1}. ${s}`)).join('\n') : '1. Inspect repository context and execute verified workflow steps.';
  const refsText = (refLines.length > 0 ? refLines : ['AGENTS.md', 'docs/implementation-plan.md']).map((r) => (r.startsWith('-') ? r : `- ${r}`)).join('\n');
  return `# ${name}\n\n## When to Use\n${whenText}\n\n## Steps\n${stepsText}\n\n## References\n${refsText}\n`;
}

/** Render consistent role instructions with explicit read-only or non-destructive constraints. */
export function renderRoleBody(role) {
  const desc = cleanLine(role.description);
  const body = typeof role.instructions === 'string' && role.instructions.trim()
    ? role.instructions.trim()
    : typeof role.body === 'string' && role.body.trim()
      ? role.body.trim()
      : desc;
  const boundary = role.readOnly === true
    ? 'Read-only role: inspect files only. Do NOT modify files, execute mutating commands, or bypass read-only limits.'
    : 'Stay strictly within assigned file ownership. Do not commit, push, deploy, or mutate shared state without explicit approval.';
  const skillHint = Array.isArray(role.skills) && role.skills.length > 0 ? `Relevant skills: ${role.skills.join(', ')}.` : '';
  return [body, 'Read AGENTS.md and applicable project rules first.', skillHint, boundary, 'Report concrete file paths, commands run, results, and unresolved blockers.']
    .filter(Boolean)
    .join('\n\n') + '\n';
}

function buildQualityLines(gates) {
  if (!isPlainObj(gates)) return [];
  const lines = [];
  if (typeof gates.maxFileLines === 'number') lines.push(`- File size cap: <= ${gates.maxFileLines} physical lines per handwritten source file.`);
  if (gates.strictTypeScript === true) lines.push('- TypeScript: strict mode required; do not suppress errors.');
  if (gates.disallowAny === true) lines.push('- Type safety: avoid explicit `any` and unsafe type casts.');
  if (gates.ci === true || gates.ciEnabled === true) lines.push('- CI checks: verify lint, typecheck, test, and build scripts pass locally.');
  const cmds = gates.checks ?? gates.commands ?? gates.directives ?? gates.gates;
  if (isPlainObj(cmds)) {
    for (const [k, v] of Object.entries(cmds)) {
      if (typeof v === 'string' && v.trim()) lines.push(`- ${cleanLine(k)}: \`${cleanLine(v)}\``);
    }
  } else {
    for (const cmd of toStringArray(cmds)) lines.push(`- ${cleanLine(cmd)}`);
  }
  return lines;
}

function buildGenericLines(ir) {
  const rawCustom = ir?.customTechnologies ?? ir?.meta?.customTechnologies ?? ir?.projectInstructions?.customTechnologies ?? [];
  const rawGeneric = ir?.genericItems ?? ir?.meta?.genericItems ?? ir?.projectInstructions?.genericItems ?? [];
  const lines = [];
  for (const item of Array.isArray(rawCustom) ? rawCustom : []) {
    const norm = normalizeCustomTechItem(item);
    const note = norm.notes ? `: ${norm.notes}` : '';
    lines.push(`- [generic] ${norm.name} (${norm.category}${note}) — user-specified; inspect installed dependencies and official docs.`);
  }
  for (const g of Array.isArray(rawGeneric) ? rawGeneric : []) {
    if (isPlainObj(g)) lines.push(`- [generic] ${cleanLine(g.dimension)}: ${cleanLine(g.label ?? g.value)} — generic guidance; follow repo conventions.`);
  }
  return lines;
}

function buildWarningLines(ir) {
  const rawExp = ir?.experimentalItems ?? ir?.meta?.experimentalItems ?? ir?.projectInstructions?.experimentalItems ?? [];
  const rawWarn = ir?.warnings ?? ir?.meta?.warnings ?? ir?.projectInstructions?.warnings ?? [];
  const lines = [];
  for (const e of Array.isArray(rawExp) ? rawExp : []) {
    if (isPlainObj(e)) lines.push(`- [experimental] ${cleanLine(e.dimension)}=${cleanLine(e.value)} (${cleanLine(e.label ?? e.value)}) — verify pinned versions before use.`);
  }
  for (const w of Array.isArray(rawWarn) ? rawWarn : []) {
    const text = cleanLine(isPlainObj(w) ? (w.message ?? w.text) : w);
    if (!text) continue;
    const tagged = /^\[(?:experimental|runtime|warning)\]/i.test(text) ? text : `[runtime] ${text}`;
    lines.push(`- ${tagged}`);
  }
  return lines;
}

function buildDocPointerLines(ir, compact = false) {
  const raw = ir?.projectInstructions?.docPointers ?? ir?.docPointers ?? (isPlainObj(ir?.docs) ? Object.keys(ir.docs) : []);
  if (!Array.isArray(raw) || raw.length === 0) return [];
  return raw.map((entry) => {
    if (typeof entry === 'string') return `- ${cleanLine(entry)}`;
    if (isPlainObj(entry) && (entry.path || entry.file)) {
      const target = cleanLine(entry.path ?? entry.file);
      const desc = cleanLine(entry.description ?? entry.label ?? entry.purpose);
      return compact || !desc ? `- ${target}` : `- ${target}: ${desc}`;
    }
    return '';
  }).filter(Boolean);
}

function formatAgentsDocument(ir, compact = false) {
  const pi = ir?.projectInstructions;
  const piObj = isPlainObj(pi) ? pi : {};
  const title = cleanLine(piObj.title ?? piObj.heading) || 'Engineering Guide';
  const summary = typeof pi === 'string' ? pi.trim() : cleanLine(piObj.summary ?? piObj.overview ?? piObj.intro);
  const stackLine = cleanLine(piObj.stackSummary ?? piObj.stack);
  const directives = [
    ...toStringArray(piObj.alwaysOnDirectives ?? ir?.alwaysOnDirectives),
    ...(Array.isArray(ir?.rules) ? ir.rules.filter((r) => r?.kind === 'always_on').flatMap((r) => toStringArray(r.directives ?? r.body ?? r.description)) : []),
    ...toStringArray(piObj.orchestration ?? ir?.orchestration),
  ];
  const sections = [`# ${title}`];
  if (summary) sections.push(summary);
  if (stackLine && stackLine !== summary) sections.push(`Stack: ${stackLine}`);
  if (directives.length > 0) {
    sections.push(`## Mandatory Directives\n${[...new Set(directives)].map((d) => (d.startsWith('-') ? d : `- ${d}`)).join('\n')}`);
  }
  const qLines = buildQualityLines(ir?.qualityGates);
  if (qLines.length > 0) sections.push(`## Quality Gates\n${qLines.join('\n')}`);
  const gLines = buildGenericLines(ir);
  if (gLines.length > 0) sections.push(`## Custom & Generic Technologies\n${gLines.join('\n')}`);
  const wLines = buildWarningLines(ir);
  if (wLines.length > 0) sections.push(`## Runtime & Experimental Warnings\n${wLines.join('\n')}`);
  const dLines = buildDocPointerLines(ir, compact);
  if (dLines.length > 0) sections.push(`## Project Documentation\n${compact ? dLines.map((l) => l.slice(2)).join(', ') : dLines.join('\n')}`);
  return `${sections.join(compact ? '\n' : '\n\n')}\n`;
}

/** Render concise root AGENTS.md and enforce client instruction byte limits. */
export function renderAgentsMd(ir) {
  const clients = Array.isArray(ir?.meta?.clients) ? ir.meta.clients : [];
  const limits = clients.map((c) => CLIENT_META[c]?.maxInstructionBytes).filter((n) => typeof n === 'number' && n > 0);
  const maxBytes = limits.length > 0 ? Math.min(...limits) : CLIENT_META.antigravity.maxInstructionBytes;
  let content = formatAgentsDocument(ir, false);
  let bytes = Buffer.byteLength(content, 'utf8');
  if (bytes > maxBytes) {
    content = formatAgentsDocument(ir, true);
    bytes = Buffer.byteLength(content, 'utf8');
  }
  if (bytes > maxBytes) {
    throw new Error(`AGENTS.md exceeds ${maxBytes} byte cap (${bytes} bytes).`);
  }
  return content;
}

/** Render a portable .agents/skills/<name>/SKILL.md file with YAML frontmatter. */
export function renderPortableSkill(skill) {
  if (!isPlainObj(skill)) throw new TypeError('Skill entry must be a plain object.');
  const name = assertSafeId(skill.name ?? skill.id, 'skill name');
  const description = cleanLine(skill.description);
  if (!description) throw new Error(`Skill "${name}" is missing a description.`);
  return `${formatYamlFrontmatter({ name, description })}\n${renderSkillBody({ ...skill, name })}`;
}

/** Render root AGENTS.md and shared .agents/skills/ when Antigravity, Codex, or Cursor is enabled. */
export function renderSharedAiFiles(ir) {
  const files = { 'AGENTS.md': renderAgentsMd(ir) };
  const clients = Array.isArray(ir?.meta?.clients) ? ir.meta.clients : [];
  if (clients.some((c) => SHARED_SKILLS_CLIENTS.has(c))) {
    for (const skill of normalizeList(ir?.skills, 'name', 'skill')) {
      files[`${CLIENT_META.antigravity.skillsDir}/${skill.name}/SKILL.md`] = renderPortableSkill(skill);
    }
  }
  return files;
}
