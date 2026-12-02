import { CLIENT_META } from '../catalog/clients.mjs';
import { PROTO_POLLUTION_KEYS, WINDOWS_RESERVED_RE } from '../constants.mjs';
import { formatYamlFrontmatter } from '../utils/json.mjs';
import { normalizeCustomTechItem } from '../utils/text.mjs';

const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SHARED_SKILLS_CLIENTS = new Set(['antigravity', 'codex', 'cursor']);
const QUALITY_FLAG_LINES = [
  ['strictTypeScript', '- TypeScript: strict mode required; do not suppress errors.'],
  ['disallowAny', '- Type safety: avoid explicit `any` and unsafe type casts.'],
];

const isPlainObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Collapse line breaks and tabs into single spaces for safe single-line text. */
export function cleanLine(raw) {
  return String(raw ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Coerce a string or array into trimmed non-empty strings. */
export function toStringArray(val) {
  if (typeof val === 'string') return val.trim() ? [val.trim()] : [];
  return Array.isArray(val) ? val.map((v) => String(v ?? '').trim()).filter(Boolean) : [];
}

/** Extract resolved client array from meta.clients or top-level clients. */
export const getIrClients = (ir) => (
  Array.isArray(ir?.meta?.clients) ? ir.meta.clients : Array.isArray(ir?.clients) ? ir.clients : []
);

/** Extract capability flags from meta.capabilities or top-level capabilities. */
export const getIrCapabilities = (ir) => (
  isPlainObj(ir?.meta?.capabilities) ? ir.meta.capabilities : isPlainObj(ir?.capabilities) ? ir.capabilities : {}
);

/** Return true only when Figma MCP is opted in AND UI/Figma capability is active. */
export function isFigmaMcpActive(ir) {
  const caps = getIrCapabilities(ir);
  if (ir?.qualityGates?.figmaMcpEnabled !== undefined) {
    return Boolean(ir.qualityGates.figmaMcpEnabled && caps.ui);
  }
  return Boolean(ir?.mcpServers?.figma?.enabled && (caps.ui || caps.figma));
}

/** Return true only when optional client hooks were explicitly opted into. */
export function isHooksOptIn(ir) {
  const caps = getIrCapabilities(ir);
  return Boolean(ir?.qualityGates?.hooksOptIn ?? ir?.hooksRecommended ?? caps.hooks);
}

/** Validate a rule, skill, or role identifier for safe relative filename construction. */
export function assertSafeId(id, label = 'identifier') {
  const bad = typeof id !== 'string' || !SAFE_ID_RE.test(id) || id.includes('..') || id.endsWith('.')
    || PROTO_POLLUTION_KEYS.has(id) || WINDOWS_RESERVED_RE.test(id.split('.')[0]);
  if (bad) throw new Error(`Invalid ${label}: "${String(id)}".`);
  return id;
}

/** Normalize an array or plain object collection into ordered validated entries. */
export function normalizeList(collection, idKey = 'id', label = 'entry') {
  if (!collection) return [];
  const rawList = Array.isArray(collection) ? collection
    : isPlainObj(collection)
      ? Object.entries(collection).map(([k, v]) => (isPlainObj(v) ? { [idKey]: v[idKey] ?? k, ...v } : { [idKey]: k, value: v }))
      : null;
  if (!rawList) throw new TypeError(`Invalid ${label} collection: expected array or plain object.`);
  const seen = new Set();
  return rawList.map((item) => {
    if (!isPlainObj(item)) throw new TypeError(`Invalid ${label} item: expected plain object.`);
    const id = assertSafeId(item[idKey] ?? item.id ?? item.name, `${label} ${idKey}`);
    if (seen.has(id)) throw new Error(`Duplicate ${label} "${id}".`);
    seen.add(id);
    return { ...item, [idKey]: id };
  });
}

/** Find and normalize the command_safety rule from ir.rules, if present. */
export function getCommandSafetyRule(ir) {
  const rule = Array.isArray(ir?.rules) ? ir.rules.find((r) => r?.kind === 'command_safety') : null;
  if (!rule) return { allow: [], ask: [], deny: [] };
  const clean = (v) => [...new Set(toStringArray(v).map((s) => cleanLine(s).replace(/\s+<[^>]+>$/, '').trim()).filter(Boolean))];
  return {
    allow: clean(rule.allow ?? rule.allowCommands ?? rule.allowed ?? rule.allowedCommands ?? rule.safePrefixes),
    ask: clean(rule.ask ?? rule.promptCommands ?? rule.prompt ?? rule.askPrefixes),
    deny: clean(rule.deny ?? rule.forbidCommands ?? rule.denied ?? rule.forbidden ?? rule.deniedPrefixes ?? rule.blockedPrefixes),
  };
}

/** Render a rule markdown body from body, content, or directive/bullet lists. */
export function renderRuleBody(rule) {
  if (typeof rule.body === 'string' && rule.body.trim()) return `${rule.body.trim()}\n`;
  if (typeof rule.content === 'string' && rule.content.trim()) return `${rule.content.trim()}\n`;
  const items = toStringArray(rule.directives ?? rule.bullets ?? rule.rules);
  if (items.length > 0) return `${items.map((d) => (d.startsWith('-') ? d : `- ${d}`)).join('\n')}\n`;
  return `${cleanLine(rule.description)}\n`;
}

/** Render markdown body sections (When to Use, Steps, References) for a skill. */
export function renderSkillBody(skill) {
  const name = assertSafeId(skill.name ?? skill.id, 'skill name');
  const when = toStringArray(skill.whenToUse ?? skill.when ?? skill.description).join('\n') || `Apply ${name} when matching tasks arise.`;
  const steps = toStringArray(skill.steps);
  const stepsText = steps.length > 0
    ? steps.map((s, i) => (/^\d+\.|^-/.test(s) ? s : `${i + 1}. ${s}`)).join('\n')
    : '1. Inspect repository context and execute verified workflow steps.';
  const verify = toStringArray(skill.verification).map((v) => (v.startsWith('-') ? v : `- ${v}`));
  const refs = toStringArray(skill.references);
  const refsText = (refs.length > 0 ? refs : ['AGENTS.md', 'docs/implementation-plan.md']).map((r) => (r.startsWith('-') ? r : `- ${r}`)).join('\n');
  const extra = verify.length > 0 ? `\n## Verification\n${verify.join('\n')}\n` : '';
  return `# ${name}\n\n## When to Use\n${when}\n\n## Steps\n${stepsText}\n${extra}\n## References\n${refsText}\n`;
}

/** Render consistent role instructions with explicit read-only or non-destructive constraints. */
export function renderRoleBody(role) {
  const raw = typeof role.instructions === 'string' && role.instructions.trim() ? role.instructions.trim()
    : typeof role.body === 'string' && role.body.trim() ? role.body.trim() : cleanLine(role.description);
  const roNote = 'Read-only role: inspect files only. Do NOT modify files, execute mutating commands, or bypass read-only limits.';
  if (raw.includes('AGENTS.md')) {
    return role.readOnly === true && !/read-only/i.test(raw) ? `${raw}\n\n${roNote}\n` : `${raw}\n`;
  }
  const boundary = role.readOnly === true ? roNote
    : 'Stay strictly within assigned file ownership. Do not commit, push, deploy, or mutate shared state without explicit approval.';
  const skills = toStringArray(role.skills ?? role.recommendedSkills);
  const skillHint = skills.length > 0 ? `Relevant skills: ${skills.join(', ')}.` : '';
  return `${[raw, 'Read AGENTS.md and applicable project rules first.', skillHint, boundary, 'Report concrete file paths, commands run, results, and unresolved blockers.'].filter(Boolean).join('\n\n')}\n`;
}

function buildQualityLines(gates) {
  if (!isPlainObj(gates)) return [];
  const lines = [];
  if (typeof gates.maxFileLines === 'number') lines.push(`- File size cap: <= ${gates.maxFileLines} physical lines per handwritten source file.`);
  for (const [key, line] of QUALITY_FLAG_LINES) {
    if (gates[key] === true) lines.push(line);
  }
  if (gates.ci === true || gates.ciEnabled === true) lines.push('- CI checks: verify lint, typecheck, test, and build scripts pass locally.');
  const cmds = gates.checks ?? gates.commands ?? gates.scripts ?? gates.directives ?? gates.gates;
  if (isPlainObj(cmds)) {
    for (const [k, v] of Object.entries(cmds)) {
      if (typeof v === 'string' && v.trim()) lines.push(`- ${cleanLine(k).replace(/([a-z])([A-Z])/g, '$1:$2').toLowerCase()}: \`${cleanLine(v)}\``);
    }
  } else {
    for (const cmd of toStringArray(cmds)) lines.push(`- ${cleanLine(cmd)}`);
  }
  return lines;
}

const pickIrArray = (ir, key) => {
  const val = ir?.[key] ?? ir?.meta?.[key] ?? ir?.compat?.[key] ?? ir?.projectInstructions?.[key];
  return Array.isArray(val) ? val : [];
};

function collectNotices(ir) {
  const generic = [
    ...pickIrArray(ir, 'customTechnologies').map((item) => {
      const n = normalizeCustomTechItem(item);
      return `- [generic] ${n.name} (${n.category}${n.notes ? `: ${n.notes}` : ''}) — user-specified; inspect installed dependencies and official docs.`;
    }),
    ...pickIrArray(ir, 'genericItems').filter(isPlainObj).map(
      (g) => `- [generic] ${cleanLine(g.dimension)}: ${cleanLine(g.label ?? g.value)} — generic guidance; follow repo conventions.`,
    ),
  ];
  const warnings = [
    ...pickIrArray(ir, 'experimentalItems').filter(isPlainObj).map(
      (e) => `- [experimental] ${cleanLine(e.dimension)}=${cleanLine(e.value)} (${cleanLine(e.label ?? e.value)}) — verify pinned versions before use.`,
    ),
    ...pickIrArray(ir, 'warnings').map((w) => cleanLine(isPlainObj(w) ? (w.message ?? w.text) : w)).filter(Boolean).map(
      (text) => `- ${/^\[(?:experimental|runtime|warning)\]/i.test(text) ? text : `[runtime] ${text}`}`,
    ),
  ];
  return { generic, warnings };
}

function formatAgentsDocument(ir, compact = false) {
  const pi = ir?.projectInstructions;
  const { generic, warnings } = collectNotices(ir);
  const qLines = buildQualityLines(ir?.qualityGates);
  const tail = [];
  if (qLines.length > 0) tail.push(['## Quality Gates', qLines.join('\n')]);
  if (generic.length > 0) tail.push(['## Custom & Generic Technologies', generic.join('\n')]);
  if (warnings.length > 0) tail.push(['## Runtime & Experimental Warnings', warnings.join('\n')]);
  if (typeof pi === 'string' && pi.trim().startsWith('# ')) {
    const extra = tail.filter(([h]) => !pi.includes(h) && !(h.includes('Generic') && pi.includes('[generic]'))).map(([h, b]) => `${h}\n${b}`);
    return `${[pi.trim(), ...extra].join(compact ? '\n' : '\n\n')}\n`;
  }
  const piObj = isPlainObj(pi) ? pi : {};
  const title = cleanLine(piObj.title ?? piObj.heading) || 'Engineering Guide';
  const summary = typeof pi === 'string' ? pi.trim() : cleanLine(piObj.summary ?? piObj.overview ?? piObj.intro);
  const stackLine = cleanLine(piObj.stackSummary ?? piObj.stack);
  const alwaysOn = Array.isArray(ir?.rules) ? ir.rules.filter((r) => r?.kind === 'always_on').flatMap((r) => toStringArray(r.directives ?? r.bullets ?? r.body ?? r.description)) : [];
  const dirs = [...new Set([...toStringArray(piObj.alwaysOnDirectives ?? ir?.alwaysOnDirectives), ...alwaysOn, ...toStringArray(piObj.orchestration ?? ir?.orchestration)])];
  const rawDocs = piObj.docPointers ?? ir?.docPointers ?? (isPlainObj(ir?.docs) ? Object.keys(ir.docs) : []);
  const dLines = (Array.isArray(rawDocs) ? rawDocs : []).map((d) => {
    if (typeof d === 'string') return `- ${cleanLine(d)}`;
    if (!isPlainObj(d) || !(d.path || d.file)) return '';
    const desc = cleanLine(d.description ?? d.label ?? d.purpose);
    return `- ${cleanLine(d.path ?? d.file)}${!compact && desc ? `: ${desc}` : ''}`;
  }).filter(Boolean);
  const sections = [`# ${title}`];
  if (summary) sections.push(summary);
  if (stackLine && stackLine !== summary) sections.push(`Stack: ${stackLine}`);
  if (dirs.length > 0) sections.push(`## Mandatory Directives\n${dirs.map((d) => (d.startsWith('-') ? d : `- ${d}`)).join('\n')}`);
  for (const [h, b] of tail) sections.push(`${h}\n${b}`);
  if (dLines.length > 0) sections.push(`## Project Documentation\n${compact ? dLines.map((l) => l.slice(2)).join(', ') : dLines.join('\n')}`);
  return `${sections.join(compact ? '\n' : '\n\n')}\n`;
}

/** Render concise root AGENTS.md and enforce client instruction byte limits. */
export function renderAgentsMd(ir) {
  const limits = getIrClients(ir).map((c) => CLIENT_META[c]?.maxInstructionBytes).filter((n) => typeof n === 'number' && n > 0);
  const maxBytes = limits.length > 0 ? Math.min(...limits) : CLIENT_META.antigravity.maxInstructionBytes;
  let content = formatAgentsDocument(ir, false);
  let bytes = Buffer.byteLength(content, 'utf8');
  if (bytes > maxBytes) {
    content = formatAgentsDocument(ir, true);
    bytes = Buffer.byteLength(content, 'utf8');
  }
  if (bytes > maxBytes) throw new Error(`AGENTS.md exceeds ${maxBytes} byte cap (${bytes} bytes).`);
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
  if (getIrClients(ir).some((c) => SHARED_SKILLS_CLIENTS.has(c))) {
    for (const skill of normalizeList(ir?.skills, 'name', 'skill')) {
      files[`${CLIENT_META.antigravity.skillsDir}/${skill.name}/SKILL.md`] = renderPortableSkill(skill);
    }
  }
  return files;
}
