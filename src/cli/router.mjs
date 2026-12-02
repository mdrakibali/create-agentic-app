import { EXIT, VERSION } from '../constants.mjs';
import { detectRepository } from '../detect/index.mjs';
import { listProfiles, loadProfile } from '../presets/profile-store.mjs';
import { runCheckCommand, runInfoCommand } from './commands/check-info.mjs';
import { runCreateCommand } from './commands/create.mjs';
import { runDetectCommand } from './commands/detect.mjs';
import { runDoctorCommand } from './commands/doctor.mjs';
import { runInitCommand } from './commands/init.mjs';
import { buildProfileStoreOpts, runProfileCommand } from './commands/profile.mjs';
import { runUpdateCommand } from './commands/update.mjs';
import { formatHelpText } from './help.mjs';
import { writeStderr, writeStdout } from './output.mjs';
import { parseCliArgs } from './parser.mjs';
import { validateParsedInvocation } from './validate.mjs';
import { runConditionalWizard } from './wizard.mjs';

const COMMAND_HANDLERS = Object.freeze({
  create: runCreateCommand,
  init: runInitCommand,
  update: runUpdateCommand,
  detect: runDetectCommand,
  doctor: runDoctorCommand,
  check: runCheckCommand,
  info: runInfoCommand,
  profile: runProfileCommand,
});

function resolveExitCode(err) {
  if (Number.isInteger(err?.exitCode) && err.exitCode > 0) {
    return err.exitCode;
  }
  return EXIT.ERROR;
}

/**
 * Parses CLI arguments, validates invocations, runs conditional wizards, and dispatches commands.
 *
 * @param {string[]} argv CLI argument array (without node/script prefix).
 * @param {object} [io] Optional injected I/O streams and environment for deterministic testing.
 * @returns {Promise<number>} Standard CLI exit code (`0`, `1`, or `2`).
 */
export async function runCli(argv, io = {}) {
  try {
    const parsed = parseCliArgs(argv);

    if (parsed.action === 'help') {
      writeStdout(io, formatHelpText(VERSION));
      return EXIT.OK;
    }

    if (parsed.action === 'version') {
      writeStdout(io, `${VERSION}\n`);
      return EXIT.OK;
    }

    validateParsedInvocation(parsed);

    const effectiveIo = parsed.flags?.quiet ? { ...io, quiet: true } : io;
    const handler = COMMAND_HANDLERS[parsed.command];
    if (!handler) {
      throw new Error(`Unknown command: "${String(parsed.command)}". See --help.`);
    }

    let wizardResult;
    if (parsed.command === 'create' || parsed.command === 'init') {
      const storeOpts = buildProfileStoreOpts(effectiveIo);
      wizardResult = await runConditionalWizard({
        command: parsed.command,
        parsed,
        io: effectiveIo,
        detectFn: detectRepository,
        listProfilesFn: () => listProfiles(storeOpts),
        loadProfileFn: (name) => loadProfile(name, storeOpts),
      });
    }

    return await handler({ parsed, wizardResult, io: effectiveIo });
  } catch (err) {
    const msg = err?.message || String(err);
    writeStderr(io, msg.endsWith('\n') ? msg : `${msg}\n`);
    return resolveExitCode(err);
  }
}
