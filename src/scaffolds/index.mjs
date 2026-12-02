/**
 * Mode-gated application & architecture scaffold orchestrator.
 * @module scaffolds/index
 */

import { applyBackendScaffold } from './backend.mjs';
import {
  applyArchitectureGitkeeps,
  applyBaseFiles,
  createBasePackageJson,
  resolveArchitectureDirs,
} from './base.mjs';
import { generateCustomScaffold, isCustomOrGeneric } from './custom.mjs';
import { applyDatabaseAuthScaffold } from './database-auth.mjs';
import { buildEnvFiles } from './env.mjs';
import { applyMobileScaffold } from './mobile.mjs';
import { applyWebConfigScaffold } from './web-config.mjs';
import { applyWebStarterScaffold } from './web-starter.mjs';

/**
 * Generates mode-gated application and architecture scaffold files for a resolved config.
 *
 * @param {object} config Frozen v2 configuration produced by resolveConfig.
 * @param {object} [opts] Optional planner context ({ packPlan, detection }).
 * @returns {Record<string, string>} Relative file path to UTF-8 content map.
 */
export function generateScaffoldFiles(config, { packPlan, detection } = {}) {
  if (!config || typeof config !== 'object') {
    throw new TypeError('generateScaffoldFiles requires a resolved config object.');
  }
  if (config.generationMode === 'ai-only' || config.projectType === 'existing-project') {
    return {};
  }
  if (isCustomOrGeneric(config)) {
    return generateCustomScaffold(config, { packPlan, detection });
  }

  const files = {};
  const pkg = createBasePackageJson(config);
  const pt = config.projectType;
  const fw = config.dimensions?.framework;

  if (pt === 'mobile-frontend' || fw === 'expo') {
    applyMobileScaffold(files, pkg, config);
  } else if (pt === 'web-frontend' || pt === 'fullstack-web') {
    applyWebConfigScaffold(files, pkg, config);
    applyWebStarterScaffold(files, pkg, config);
    if (pt === 'fullstack-web') {
      applyDatabaseAuthScaffold(files, pkg, config, { isWeb: true });
    }
  } else if (pt === 'dedicated-backend') {
    applyBackendScaffold(files, pkg, config);
    applyDatabaseAuthScaffold(files, pkg, config, { isWeb: false });
  } else {
    return generateCustomScaffold(config, { packPlan, detection });
  }

  const rawEnvVars = packPlan?.envVars;
  const extraEnv =
    rawEnvVars instanceof Map
      ? [...rawEnvVars.values()]
      : Array.isArray(rawEnvVars)
        ? rawEnvVars
        : [];
  const envFiles = buildEnvFiles(config, extraEnv);
  applyBaseFiles(files, pkg, config, envFiles);
  applyArchitectureGitkeeps(files, resolveArchitectureDirs(config, packPlan));

  return files;
}
