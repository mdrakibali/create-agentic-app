import { selectPreset, orchestration, profiles } from "./presets.mjs";
const json = (x) => JSON.stringify(x, null, 2) + "\n";
export function aiFiles(
  template,
  {
    hono = false,
    figma = false,
    clients = ["antigravity", "claude", "codex", "cursor"],
  } = {},
) {
  const { rules, skills, roles } = selectPreset(template, hono);
  const p = profiles[template];
  const f = {};
  const instruction = `# Engineering guide\n\nPreset: ${template}. Inspect the actual repository; template assumptions are not requirements.\n\n## Mandatory standards\n${rules.join("\n\n")}\n\n${orchestration}\nRead docs/requirements.md, docs/implementation-plan.md and docs/agentic-workflow.md. For existing repositories, use the actual folder conventions and commands unless the team approves restructuring.\n`;
  f["AGENTS.md"] = instruction;
  if (clients.includes("claude"))
    f["CLAUDE.md"] =
      "@AGENTS.md\n\nUse native Agent delegation for independent large tasks; launch concurrent workers when available. Read project skills under .claude/skills.\n";
  if (clients.includes("antigravity"))
    f[".agents/rules/engineering.md"] =
      "---\ntrigger: always_on\n---\n\n" +
      rules.join("\n\n") +
      "\n\n" +
      orchestration;
  if (clients.includes("cursor"))
    f[".cursor/rules/engineering.mdc"] =
      "---\ndescription: Mandatory project engineering standards and orchestration\nalwaysApply: true\n---\n\n" +
      rules.join("\n\n") +
      "\n\n" +
      orchestration +
      "\n";
  for (const [name, [description, steps]] of Object.entries(skills)) {
    const content = `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n---\n\n# ${name}\nRead AGENTS.md and applicable project rules first.\n\n${steps}\n\nReturn concrete evidence, changed paths, checks and unresolved blockers. Never invent successful results.\n`;
    if (
      clients.includes("antigravity") ||
      clients.includes("codex") ||
      clients.includes("cursor")
    )
      f[`.agents/skills/${name}/SKILL.md`] = content;
    if (clients.includes("claude"))
      f[`.claude/skills/${name}/SKILL.md`] = content;
  }
  for (const [name, description] of Object.entries(roles)) {
    const readOnly = [
      "code-reviewer",
      "security-auditor",
      "performance-auditor",
    ].includes(name);
    const body = `${description}\nRead AGENTS.md and relevant skills. Stay within assigned ownership. Report actual evidence, changed paths, checks and blockers to coordinator. ${readOnly ? "Do not modify files." : "Do not commit, push or deploy."}\n`;
    if (clients.includes("antigravity"))
      f[`.agents/agents/${name}.md`] =
        `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\nmainAgent: false\nsubagent: true\nmodel: inherit\ncommandExecutionPolicy: sandbox\ntools:\n  - read_file\n${readOnly ? "" : "  - edit_file\n  - write_file\n"}  - run_command\n---\n\n${body}`;
    if (clients.includes("claude"))
      f[`.claude/agents/${name}.md`] =
        `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n${readOnly ? "tools: Read, Grep, Glob\n" : ""}---\n\n${body}`;
    if (clients.includes("cursor"))
      f[`.cursor/agents/${name}.md`] =
        `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\nmodel: inherit\n${readOnly ? "readonly: true\n" : ""}---\n\n${body}`;
    if (clients.includes("codex"))
      f[`.codex/agents/${name}.toml`] =
        `name = ${JSON.stringify(name)}\ndescription = ${JSON.stringify(description)}\n${readOnly ? 'sandbox_mode = "read-only"\n' : ""}developer_instructions = ${JSON.stringify(body)}\n`;
  }
  // Default chat agent is coordinator; no custom main agent with an unverified tool allowlist.
  f["docs/agentic-workflow.md"] =
    orchestration +
    `\n## Client selection\n- Antigravity: default chat agent; invoke_subagent for parallel tasks; /swarm or /teamwork only if supported by the installed client.\n- Claude Code: default session and project agents; use native Agent tool with parallel calls. Agent teams are optional and version dependent.\n- Codex: default session, project TOML agents, shared .agents/skills. Ask to spawn independent agents.\n- Cursor: default Agent mode coordinates native subagents in parallel. Use .cursor/agents and .cursor/rules; shared .agents/skills is discovered natively. If third-party imports expose duplicate Claude definitions, prefer the project Cursor role and avoid launching duplicates. Inspect actual agent activity and use separate worktrees when needed. Do not assume Cloud Agents share local MCP credentials.\n- The CLI generates configuration, not running AI sessions. Verify client discovery and permissions; no tool auto-approval is configured.\n\n## Quality automation\nUse actual project scripts and CI as the enforcement layer. Native agent hooks are intentionally not auto-installed because event schemas and trust policies differ across clients.\n`;
  f["docs/requirements.md"] =
    "# Requirements\n\n- Business goal: TODO\n- Acceptance criteria: TODO\n- Authorized test environment: TODO\n- Team constraints: TODO\n";
  f["docs/implementation-plan.md"] =
    "# Implementation plan\n\n| Task | Dependency | Owner / paths | Acceptance criteria | Status | Evidence |\n|---|---|---|---|---|---|\n| Analyze requirements | None | Coordinator | Approved plan | Pending | |\n";
  f["docs/architecture.md"] =
    "# Architecture\n\nRecord actual stack, module boundaries, dependencies, deployment target, decisions and risks before implementation.\n";
  f["docs/api-contract.md"] =
    "# API contracts\n\nRecord actual methods, paths, request/response/error schemas, auth and staging URL. Agree contracts before parallel UI/backend work.\n";
  if (p.web || p.mobile)
    f["docs/design-map.md"] =
      "# Figma screen map\n\n| Screen | Route | Frame URL | Status | Evidence |\n|---|---|---|---|---|\n| TODO | TODO | TODO | Pending | |\n";
  if (p.backend)
    f["docs/database.md"] =
      "# Database\n\nRecord schema, migration owner, test database, transaction guarantees and rollback. Neon is the default. Supabase is an optional future adapter, not enabled by this generator.\n";
  f["docs/handover.md"] =
    "# Handover\n\nRecord completed acceptance criteria, exact validation commands and results, known risks, staging smoke tests, deployment and rollback instructions.\n";
  if (figma && (p.web || p.mobile)) {
    if (clients.includes("antigravity"))
      f[".agents/mcp_config.json"] = json({
        mcpServers: { figma: { serverUrl: "https://mcp.figma.com/mcp" } },
      });
    if (clients.includes("claude"))
      f[".mcp.json"] = json({
        mcpServers: {
          figma: { type: "http", url: "https://mcp.figma.com/mcp" },
        },
      });
    if (clients.includes("cursor"))
      f[".cursor/mcp.json"] = json({
        mcpServers: { figma: { url: "https://mcp.figma.com/mcp" } },
      });
    if (clients.includes("codex"))
      f[".codex/config.toml"] =
        '[mcp_servers.figma]\nurl = "https://mcp.figma.com/mcp"\n';
    f["docs/mcp-setup.md"] =
      "# Optional Figma MCP\n\nRemote endpoint: https://mcp.figma.com/mcp. Authorize through each supported client; never paste tokens in project files. Antigravity support depends on client OAuth capability. For Cursor, open Settings > Tools & MCP and connect Figma. Alternatively install the official Figma plugin instead of a duplicate manual connection. Test tools and frame access; if unavailable use exported assets and screenshots.\n";
  }
  return f;
}
