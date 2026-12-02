import { EXIT } from '../../constants.mjs';
import { detectRepository } from '../../detect/index.mjs';
import { validateTargetRoot } from '../../utils/fs-safe.mjs';
import { formatJson } from '../../utils/json.mjs';
import { formatDetectSummary, writeStdout } from '../output.mjs';

/**
 * Executes read-only repository detection and emits JSON or formatted summary output.
 *
 * @param {{ parsed: object, io?: object }} ctx Command execution context.
 * @returns {number} CLI exit code.
 */
export function runDetectCommand({ parsed, io = {} }) {
  const flags = parsed?.flags ?? {};
  const target = parsed?.target ?? '.';
  const { root } = validateTargetRoot(target, 'detect');
  const report = detectRepository(root);

  if (flags.json) {
    writeStdout(io, formatJson(report));
    return EXIT.OK;
  }

  writeStdout(io, formatDetectSummary(report));
  return EXIT.OK;
}
