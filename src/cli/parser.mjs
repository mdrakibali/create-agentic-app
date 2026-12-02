/**
 * Strict CLI argument parser built on node:util parseArgs.
 * @module cli/parser
 */

import { parseArgs } from 'node:util';

/** Supported top-level CLI subcommands. */
export const COMMANDS = Object.freeze([
  'create', 'init', 'update', 'detect', 'doctor', 'check', 'info', 'profile',
]);

/** Supported `agentic profile` subcommands. */
export const PROFILE_SUBCOMMANDS = Object.freeze([
  'list', 'show', 'save', 'delete', 'validate',
]);

/** Option definitions accepted by `node:util` parseArgs. */
export const PARSE_OPTIONS = Object.freeze({
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
  'project-type': { type: 'string', short: 'p' },
  template: { type: 'string', short: 't' },
  mode: { type: 'string', short: 'm' },
  starter: { type: 'boolean' },
  'agents-only': { type: 'boolean' },
  profile: { type: 'string' },
  config: { type: 'string', short: 'c' },
  detect: { type: 'boolean' },
  language: { type: 'string' },
  lang: { type: 'string' },
  runtime: { type: 'string' },
  framework: { type: 'string' },
  architecture: { type: 'string' },
  arch: { type: 'string' },
  styling: { type: 'string' },
  ui: { type: 'string' },
  state: { type: 'string' },
  'server-state': { type: 'string' },
  database: { type: 'string' },
  db: { type: 'string' },
  'db-provider': { type: 'string' },
  orm: { type: 'string' },
  auth: { type: 'string' },
  testing: { type: 'string' },
  deployment: { type: 'string' },
  deploy: { type: 'string' },
  pm: { type: 'string' },
  'custom-tech': { type: 'string', multiple: true },
  custom: { type: 'string', multiple: true },
  clients: { type: 'string' },
  'add-client': { type: 'string' },
  hono: { type: 'boolean' },
  figma: { type: 'boolean' },
  experimental: { type: 'boolean' },
  hooks: { type: 'boolean' },
  'no-ci': { type: 'boolean' },
  install: { type: 'boolean' },
  git: { type: 'boolean' },
  yes: { type: 'boolean', short: 'y' },
  interactive: { type: 'boolean', short: 'i' },
  'dry-run': { type: 'boolean' },
  force: { type: 'boolean' },
  backup: { type: 'boolean' },
  json: { type: 'boolean' },
  pretty: { type: 'boolean' },
  quiet: { type: 'boolean', short: 'q' },
});

function resolveAliasPair(primaryVal, aliasVal, primaryFlag, aliasFlag) {
  if (primaryVal !== undefined && aliasVal !== undefined && primaryVal !== aliasVal) {
    throw new Error(
      `Conflicting flags: --${primaryFlag} ("${primaryVal}") and --${aliasFlag} ("${aliasVal}") differ.`,
    );
  }
  return primaryVal !== undefined ? primaryVal : aliasVal;
}

function mergeCustomValues(customTechList, customList) {
  const combined = [
    ...(Array.isArray(customTechList) ? customTechList : []),
    ...(Array.isArray(customList) ? customList : []),
  ];
  return combined.length > 0 ? combined.join(',') : undefined;
}

function normalizeFlags(v) {
  return {
    template: v.template,
    projectType: v['project-type'],
    mode: v.mode,
    starter: v.starter,
    agentsOnly: v['agents-only'],
    profile: v.profile,
    config: v.config,
    detect: v.detect,
    language: resolveAliasPair(v.language, v.lang, 'language', 'lang'),
    runtime: v.runtime,
    framework: v.framework,
    architecture: resolveAliasPair(v.architecture, v.arch, 'architecture', 'arch'),
    styling: v.styling,
    uiLibrary: v.ui,
    stateManagement: v.state,
    serverState: v['server-state'],
    database: resolveAliasPair(v.database, v.db, 'database', 'db'),
    databaseProvider: v['db-provider'],
    orm: v.orm,
    auth: v.auth,
    testing: v.testing,
    deployment: resolveAliasPair(v.deployment, v.deploy, 'deployment', 'deploy'),
    packageManager: v.pm,
    pm: v.pm,
    custom: mergeCustomValues(v['custom-tech'], v.custom),
    clients: v.clients,
    addClient: v['add-client'],
    ...(v['add-client'] !== undefined ? { addClients: v['add-client'] } : {}),
    hono: v.hono,
    figma: v.figma,
    experimental: v.experimental,
    hooks: v.hooks,
    noCi: v['no-ci'],
    ...(v['no-ci'] !== undefined ? { 'no-ci': v['no-ci'] } : {}),
    install: v.install,
    git: v.git,
    yes: v.yes,
    interactive: v.interactive,
    dryRun: v['dry-run'],
    force: v.force,
    backup: v.backup,
    json: v.json,
    pretty: v.pretty,
    quiet: v.quiet,
  };
}

function collectProvidedFlags(tokens) {
  const provided = new Set();
  for (const token of tokens) {
    if (token.kind === 'option') {
      provided.add(token.name);
    }
  }
  return provided;
}

function metaAction(action, flags, providedFlags) {
  return {
    action,
    command: null,
    profileSubcommand: undefined,
    target: undefined,
    flags,
    providedFlags,
  };
}

/**
 * Parses CLI argv into a normalized command invocation descriptor.
 */
export function parseCliArgs(argv = process.argv.slice(2)) {
  const { values, positionals, tokens } = parseArgs({
    args: argv,
    options: PARSE_OPTIONS,
    strict: true,
    allowPositionals: true,
    tokens: true,
  });

  const providedFlags = collectProvidedFlags(tokens);
  const flags = normalizeFlags(values);

  if (values.help) {
    return metaAction('help', flags, providedFlags);
  }
  if (values.version) {
    return metaAction('version', flags, providedFlags);
  }

  let command;
  let rest;
  const firstPos = positionals[0];

  if (firstPos !== undefined && COMMANDS.includes(firstPos)) {
    if (values['agents-only'] === true && firstPos !== 'init') {
      throw new Error(`Flag --agents-only cannot be used with command "${firstPos}".`);
    }
    command = firstPos;
    rest = positionals.slice(1);
  } else {
    command = values['agents-only'] ? 'init' : 'create';
    rest = positionals;
  }

  let profileSubcommand;
  let target;

  if (command === 'profile') {
    if (rest.length > 2) {
      throw new Error('Too many arguments for profile command.');
    }
    profileSubcommand = rest[0];
    target = rest[1];
  } else {
    if (rest.length > 1) {
      throw new Error(`Too many arguments for "${command}" command.`);
    }
    target = rest[0];
  }

  return { action: 'run', command, profileSubcommand, target, flags, providedFlags };
}
