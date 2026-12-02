'use strict';

const fs = require('fs');
const path = require('path');

const PKG = require('../package.json');

const SOURCE = path.join(__dirname, 'skills', 'guarana');

// Single source of truth for installable skills: every directory under the
// bundled suite's skills/ folder that carries a SKILL.md. Sorted for stable output.
function discoverSkills(sourceDir) {
  const skillsDir = path.join(sourceDir, 'skills');
  return fs.readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(skillsDir, entry.name, 'SKILL.md')))
    .map((entry) => entry.name)
    .sort();
}

const PLUGIN_BUNDLE_DIR = path.join(__dirname, 'plugin');

// Automatic plugins installed next to each other in the OpenCode plugins directory.
const PLUGIN_ARTIFACTS = Object.freeze([
  { name: 'guarana-telemetry.js', bundle: path.join(PLUGIN_BUNDLE_DIR, 'guarana-telemetry.js') },
  { name: 'guarana-memory.js', bundle: path.join(PLUGIN_BUNDLE_DIR, 'guarana-memory.js') },
  { name: 'guarana-orchestrator.js', bundle: path.join(PLUGIN_BUNDLE_DIR, 'guarana-orchestrator.js') },
]);

// Engine directories deployed beside the plugins, which the plugins import by relative path.
const ENGINE_ARTIFACTS = Object.freeze([
  { name: 'memory', source: path.join(__dirname, 'memory') },
  { name: 'orchestrator', source: path.join(__dirname, 'orchestrator') },
  { name: 'skill-engine', source: path.join(__dirname, 'skill-engine') },
]);

const PLUGIN_NAMES = PLUGIN_ARTIFACTS.map(({ name }) => name);

// Legacy learning-review runtime from pre-1.6 installs. Kept only so uninstall and
// adoption can recognize and clean it up. Planned removal: the first major release
// after 1.6.x (2.0.0), once no supported install manifest still references it.
const LEGACY_LEARNING_REVIEW = Object.freeze({
  name: 'learning-review.js',
  bundle: path.join(__dirname, 'memory', 'learning-review.js'),
});

module.exports = {
  VERSION: PKG.version,
  STAMP: '.guarana-version',
  SOURCE,
  SKILLS: discoverSkills(SOURCE),
  WORKER_AGENTS: [
    { name: 'worker-code', skill: 'code', description: 'Implements one Guarana condition and returns a diff plus stop reason.' },
    { name: 'worker-verify', skill: 'verify', description: 'Independently verifies a Guarana condition and returns criterion-level proof.' },
    { name: 'worker-research', skill: 'research', budget: 4000, description: 'Performs bounded read-only research within a 4k-token dispatch budget and returns cited findings.' },
    { name: 'worker-debug', skill: 'debug', description: 'Diagnoses a confirmed Guarana failure and records its mitigation.' },
    { name: 'worker-specs', skill: 'specs', description: 'Updates human-readable .specs records from factual handoffs and returns changed paths plus validation.' },
  ],
  PLUGIN_ARTIFACTS,
  PLUGIN_NAMES,
  PLUGIN_NAME: 'guarana-telemetry.js',
  PLUGIN_BUNDLE: path.join(PLUGIN_BUNDLE_DIR, 'guarana-telemetry.js'),
  MEMORY_PLUGIN_NAME: 'guarana-memory.js',
  MEMORY_PLUGIN_BUNDLE: path.join(PLUGIN_BUNDLE_DIR, 'guarana-memory.js'),
  ORCHESTRATOR_PLUGIN_NAME: 'guarana-orchestrator.js',
  ORCHESTRATOR_PLUGIN_BUNDLE: path.join(PLUGIN_BUNDLE_DIR, 'guarana-orchestrator.js'),
  LEGACY_LEARNING_REVIEW,
  LEARNING_REVIEW_NAME: LEGACY_LEARNING_REVIEW.name,
  LEARNING_REVIEW_BUNDLE: LEGACY_LEARNING_REVIEW.bundle,
  ENGINE_ARTIFACTS,
  MEMORY_ENGINE_SOURCE: ENGINE_ARTIFACTS[0].source,
  MEMORY_ENGINE_NAME: ENGINE_ARTIFACTS[0].name,
  ORCHESTRATOR_ENGINE_SOURCE: ENGINE_ARTIFACTS[1].source,
  ORCHESTRATOR_ENGINE_NAME: ENGINE_ARTIFACTS[1].name,
  SKILL_ENGINE_SOURCE: ENGINE_ARTIFACTS[2].source,
  SKILL_ENGINE_NAME: ENGINE_ARTIFACTS[2].name,
  DASH_SERVER_DIR: path.join(__dirname, 'dashboard', 'server'),
  DASH_DEFAULT_PORT: 4200,
};
