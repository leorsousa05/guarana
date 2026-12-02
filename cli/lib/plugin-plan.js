const crypto = require('crypto');
const fs = require('fs');
const { LEARNING_REVIEW_NAME } = require('../constants.js');
const { pluginIsOurs, LEARNING_REVIEW_MARKER } = require('./guard.js');
const { pluginTarget, installManifestTarget } = require('./paths.js');
const engineArtifacts = require('./engine-artifacts.js');
const agents = require('./agents.js');
const advisorProfiles = require('./advisor-profiles.js');
const profileArtifacts = require('./profile-artifacts.js');

// Pure planning helpers: they compute plans and read the manifest/files, never write.
// `plugins` is the catalog built by commands/plugin.js from PLUGIN_ARTIFACTS.
const LEGACY_PLUGIN_NAMES = new Set([LEARNING_REVIEW_NAME]);

function hash(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function maybeStat(target) {
  try { return fs.lstatSync(target); } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function readPluginEntries(manifest, plugins) {
  if (!manifest || manifest.plugins === undefined) return null;
  if (!Array.isArray(manifest.plugins)) {
    throw new Error('refuse to use install manifest: invalid plugins entries');
  }
  const knownNames = new Set([...plugins.map(({ name }) => name), ...LEGACY_PLUGIN_NAMES]);
  const seen = new Set();
  for (const entry of manifest.plugins) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
        typeof entry.path !== 'string' || !knownNames.has(entry.path) ||
        typeof entry.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sha256) || seen.has(entry.path)) {
      throw new Error('refuse to use install manifest: invalid plugin artifact entry');
    }
    seen.add(entry.path);
  }
  return manifest.plugins;
}

function preflightPlugins(useProject, action, enginePlan, plugins) {
  const entries = readPluginEntries(enginePlan.manifest, plugins);
  const tracked = entries ? new Map(entries.map((entry) => [entry.path, entry.sha256])) : null;
  return plugins.map((artifact) => {
    const { name, bundle, marker } = artifact;
    const target = pluginTarget(useProject, name);
    const stat = maybeStat(target);
    if (stat && (!stat.isFile() || stat.isSymbolicLink())) {
      throw new Error(`refuse to ${action}: ${target} is not a regular plugin file`);
    }
    const exists = Boolean(stat);
    const currentHash = exists ? hash(fs.readFileSync(target)) : null;
    const expectedHash = tracked && tracked.get(name);
    if (expectedHash && exists && currentHash !== expectedHash) {
      throw new Error(`refuse to ${action}: managed plugin file was modified: ${target}`);
    }
    if (exists && !expectedHash && !pluginIsOurs(target, bundle, marker)) {
      const detail = action === 'install'
        ? 'exists and was not installed by guarana (content differs from bundle)'
        : 'was not installed by guarana (content differs from bundle)';
      throw new Error(`refuse to ${action}: ${target} ${detail}`);
    }
    return { ...artifact, target, exists, sha256: hash(fs.readFileSync(bundle)) };
  });
}

function preflightLegacyLearningReview(useProject, action, manifest, plugins) {
  const entries = readPluginEntries(manifest, plugins);
  const tracked = entries?.find(({ path: name }) => name === LEARNING_REVIEW_NAME);
  const target = pluginTarget(useProject, LEARNING_REVIEW_NAME);
  const stat = maybeStat(target);
  if (stat && (!stat.isFile() || stat.isSymbolicLink())) {
    throw new Error(`refuse to ${action}: ${target} is not a regular plugin file`);
  }
  const exists = Boolean(stat);
  if (!exists) return { name: LEARNING_REVIEW_NAME, target, exists: false };

  const bytes = fs.readFileSync(target);
  if (tracked && hash(bytes) !== tracked.sha256) {
    throw new Error(`refuse to ${action}: managed plugin file was modified: ${target}`);
  }
  if (!tracked && !bytes.toString('utf8', 0, 512).includes(LEARNING_REVIEW_MARKER)) {
    throw new Error(`refuse to ${action}: ${target} was not installed by guarana (content differs from bundle)`);
  }
  return { name: LEARNING_REVIEW_NAME, target, exists: true };
}

function preflightInstall(useProject, { pluginsOnly = false, plugins } = {}) {
  if (!pluginsOnly) {
    agents.assertInstallable(useProject);
    advisorProfiles.assertInstallable(useProject);
  }
  const engines = engineArtifacts.preflight(useProject, 'install');
  const pluginPlan = preflightPlugins(useProject, 'install', engines, plugins);
  const legacyLearningReview = preflightLegacyLearningReview(useProject, 'install', engines.manifest, plugins);
  const profiles = pluginsOnly
    ? { action: 'install', workers: [], advisor: [], groups: {}, removePaths: [] }
    : profileArtifacts.preflight(useProject, 'install', engines);
  return { engines, plugins: pluginPlan, legacyLearningReview, profiles, profilesEnabled: !pluginsOnly };
}

function preflightUninstall(useProject, { pluginsOnly = false, plugins } = {}) {
  if (pluginsOnly) {
    const manifestFile = installManifestTarget(useProject);
    const state = engineArtifacts.manifestState(manifestFile);
    const manifest = { ...state, manifestFile, manifestExists: state.exists };
    const pluginPlan = preflightPlugins(useProject, 'uninstall', manifest, plugins);
    const legacyLearningReview = preflightLegacyLearningReview(useProject, 'uninstall', manifest.manifest, plugins);
    return { manifest, plugins: pluginPlan, legacyLearningReview, pluginsOnly: true };
  }
  const engines = engineArtifacts.preflight(useProject, 'uninstall');
  const pluginPlan = preflightPlugins(useProject, 'uninstall', engines, plugins);
  const legacyLearningReview = preflightLegacyLearningReview(useProject, 'uninstall', engines.manifest, plugins);
  const profiles = profileArtifacts.preflight(useProject, 'uninstall', engines);
  return { engines, plugins: pluginPlan, legacyLearningReview, profiles };
}

function filesEqual(a, b) {
  try {
    return fs.readFileSync(a).equals(fs.readFileSync(b));
  } catch {
    return false;
  }
}

module.exports = {
  hash,
  maybeStat,
  readPluginEntries,
  preflightPlugins,
  preflightLegacyLearningReview,
  preflightInstall,
  preflightUninstall,
  filesEqual,
};
