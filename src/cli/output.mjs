/**
 * Stream writing and structured CLI output formatters.
 * @module cli/output
 */

/** Writes text to stdout unless quiet mode is active. */
export function writeStdout(io = {}, text = '') {
  if (io?.quiet) {
    return;
  }
  const body = String(text);
  if (body.length === 0) {
    return;
  }
  const stream = io?.stdout ?? process.stdout;
  stream.write(body.endsWith('\n') ? body : `${body}\n`);
}

/** Writes error or diagnostic text to stderr. */
export function writeStderr(io = {}, text = '') {
  const stream = io?.stderr ?? process.stderr;
  const body = String(text);
  stream.write(body.endsWith('\n') ? body : `${body}\n`);
}

function appendCompatibilityLines(lines, compat) {
  if (!compat) {
    return;
  }
  for (const item of compat.experimentalItems ?? []) {
    lines.push(`Experimental: ${item.dimension}=${item.value} (${item.label})`);
  }
  for (const item of compat.genericItems ?? []) {
    lines.push(`Custom/generic guidance: ${item.dimension}=${item.value} (${item.label})`);
  }
  for (const warn of compat.warnings ?? []) {
    lines.push(`Warning: ${warn}`);
  }
}

/** Formats create, init, or update execution summary for both dry-run and real apply. */
export function formatApplySummary({
  command = 'create',
  root,
  config,
  compat,
  result = {},
  conflicts,
  dry,
  quiet = false,
} = {}) {
  if (quiet) {
    return '';
  }
  const isDry = Boolean(dry ?? result.dry);
  const created = result.created ?? [];
  const updated = result.updated ?? [];
  const unchanged = result.unchanged ?? [];
  const backedUp = result.backedUp ?? [];
  const allConflicts = conflicts ?? result.conflicts ?? [];
  const targetLabel = root ? ` -> ${root}` : '';
  const lines = [`${isDry ? '[dry-run] ' : ''}${command}${targetLabel}`];

  if (config) {
    const clientsText = Array.isArray(config.clients) ? config.clients.join(', ') : '';
    lines.push(
      `Type: ${config.projectType} | Mode: ${config.generationMode} | Profile: ${config.profileName} | Clients: ${clientsText}`,
    );
  }
  const verb = isDry ? 'Would create' : 'Created';
  lines.push(`${verb} ${created.length} file(s), update ${updated.length}, unchanged ${unchanged.length}.`);

  if (isDry) {
    for (const rel of created) lines.push(`  create: ${rel}`);
    for (const rel of updated) lines.push(`  update: ${rel}`);
  }
  for (const item of backedUp) {
    lines.push(`  backup: ${item.rel} -> ${item.backupRel}`);
  }
  appendCompatibilityLines(lines, compat);

  if (allConflicts.length > 0) {
    lines.push('Preserved existing/modified files (manual merge required):');
    for (const rel of allConflicts) lines.push(`  conflict: ${rel}`);
  }
  if (!isDry && command === 'create' && config?.generationMode !== 'ai-only') {
    const pm = config?.dimensions?.packageManager;
    const runnablePm = ['npm', 'pnpm', 'yarn', 'bun'].includes(pm) ? pm : 'npm';
    const nextDir = root ?? config?.projectName ?? '.';
    lines.push(
      '',
      'Next steps:',
      `  cd ${nextDir}`,
      `  ${runnablePm} install`,
      `  ${runnablePm} run check`,
      '  Open in your AI editor and fill docs/requirements.md.',
    );
  }
  return `${lines.join('\n')}\n`;
}

/** Formats a repository DetectionReport into readable text. */
export function formatDetectSummary(report = {}) {
  const gitLabel = report.git?.detected ? (report.git.isWorktree ? 'worktree' : 'yes') : 'no';
  const lines = [
    `Detection report for ${report.root ?? '.'}`,
    `  Project type: ${report.projectType ?? 'unknown'}`,
    `  Package manager: ${report.packageManager ?? 'none'}`,
    `  Git: ${gitLabel} | Monorepo: ${report.monorepo?.detected ? 'yes' : 'no'}`,
    `  Existing .agentic manifest: ${report.existingAgentic ? 'yes' : 'no'}`,
  ];

  if (Array.isArray(report.existingAiClients) && report.existingAiClients.length > 0) {
    lines.push(`  Existing AI clients: ${report.existingAiClients.join(', ')}`);
  }
  const dimPairs = Object.entries(report.dimensions ?? {});
  if (dimPairs.length > 0) {
    lines.push('  Detected stack:');
    for (const [key, val] of dimPairs) lines.push(`    ${key}: ${val}`);
  }
  if (Array.isArray(report.customTechnologies) && report.customTechnologies.length > 0) {
    const list = report.customTechnologies.map((item) => `${item.name} (${item.category})`).join(', ');
    lines.push(`  Generic/custom technologies: ${list}`);
  }
  for (const warn of report.warnings ?? []) {
    lines.push(`  Warning: ${warn}`);
  }
  if (report.recommendation) {
    lines.push(
      `  Recommended preview: ${report.recommendation.previewCommand}`,
      `  Recommended apply:   ${report.recommendation.applyCommand}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

/** Formats a doctor inspection report into readable text. */
export function formatDoctorSummary(report = {}) {
  const missing = report.missing ?? [];
  const modified = report.modified ?? [];
  const trackedCount = report.trackedCount ?? report.totalManaged ?? 0;
  const lines = [`Node ${report.nodeVersion ?? process.version}; target ${report.root ?? '.'}`];

  if (report.initialized === false || report.manifestExists === false) {
    lines.push('Status: not initialized (.agentic/manifest.json missing). Run init.');
    return `${lines.join('\n')}\n`;
  }
  if (report.projectType) {
    const clients = Array.isArray(report.clients) ? report.clients.join(', ') : '';
    lines.push(`Project: ${report.projectType} | Mode: ${report.generationMode ?? 'unknown'} | Clients: ${clients}`);
  }
  lines.push(`${trackedCount} tracked files; ${missing.length} missing; ${modified.length} modified.`);

  for (const rel of missing) lines.push(`Missing: ${rel}`);
  for (const rel of modified) lines.push(`Modified: ${rel}`);
  for (const err of report.errors ?? report.compatibility?.errors ?? []) lines.push(`Error: ${err}`);
  for (const warn of report.warnings ?? report.compatibility?.warnings ?? []) lines.push(`Warning: ${warn}`);

  lines.push('Client discovery, auth, dependencies and builds require separate validation.');
  return `${lines.join('\n')}\n`;
}

function formatProfileDetail(detail) {
  if (detail.saved) return `Saved profile "${detail.name}" -> ${detail.path}\n`;
  if (detail.deleted) return `Deleted profile "${detail.name}" (${detail.path})\n`;
  if (detail.dryRun && detail.deleted === false) {
    return `[dry-run] Would delete profile "${detail.name}".\n`;
  }
  if (detail.valid !== undefined) {
    const src = detail.source ? ` [${detail.source}]` : '';
    const lines = [`Profile "${detail.name ?? detail.target ?? 'config'}"${src} is ${detail.valid ? 'valid' : 'invalid'}.`];
    for (const err of detail.errors ?? []) lines.push(`  Error: ${err}`);
    return `${lines.join('\n')}\n`;
  }
  const origin = detail.builtin ? 'builtin' : 'custom';
  const lines = [`Profile: ${detail.name ?? 'unnamed'} (${detail.label ?? detail.name ?? 'custom'}) [${origin}]`];
  if (detail.description) lines.push(`Description: ${detail.description}`);
  if (detail.generationMode || detail.clients) {
    const clients = Array.isArray(detail.clients) ? detail.clients.join(', ') : '';
    lines.push(`Mode: ${detail.generationMode ?? 'architecture'} | Clients: ${clients}`);
  }
  const dims = detail.dimensions ?? detail.defaults;
  if (dims && typeof dims === 'object') {
    lines.push('Defaults:');
    for (const [key, val] of Object.entries(dims)) lines.push(`  ${key}: ${val}`);
  }
  return `${lines.join('\n')}\n`;
}

/** Formats profile list or detailed profile output. */
export function formatProfileSummary(profiles, detail) {
  if (detail && typeof detail === 'object') {
    return formatProfileDetail(detail);
  }
  const list = Array.isArray(profiles) ? profiles : [];
  if (list.length === 0) {
    return 'No profiles found.\n';
  }
  const lines = ['Available profiles:'];
  for (const entry of list) {
    const source = entry.source ?? (entry.builtin ? 'builtin' : 'custom');
    lines.push(`  - ${entry.name} [${source}]: ${entry.description ?? entry.label ?? ''}`);
  }
  return `${lines.join('\n')}\n`;
}
