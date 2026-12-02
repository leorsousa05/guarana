const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const {
  PLUGIN_ARTIFACTS,
  LEARNING_REVIEW_BUNDLE, LEARNING_REVIEW_NAME,
} = require('../constants.js');
const { pluginIsOurs, PLUGIN_MARKER, MEMORY_PLUGIN_MARKER, ORCHESTRATOR_PLUGIN_MARKER } = require('../lib/guard.js');
const {
  pluginTarget, memoryEngineTarget, memoryModuleTarget, orchestratorEngineTarget, skillEngineTarget, installManifestTarget,
} = require('../lib/paths.js');
const engineArtifacts = require('../lib/engine-artifacts.js');
const agents = require('../lib/agents.js');
const advisorProfiles = require('../lib/advisor-profiles.js');
const profileArtifacts = require('../lib/profile-artifacts.js');
const artifactTransaction = require('../lib/artifact-transaction.js');
const planner = require('../lib/plugin-plan.js');
const { stdoutLine, stderrLine, writeStdout } = require('../lib/io.js');

// Markers are the guard.js headers identifying each plugin's guarana-authored versions.
const PLUGIN_MARKERS = { 'guarana-telemetry.js': PLUGIN_MARKER, 'guarana-memory.js': MEMORY_PLUGIN_MARKER, 'guarana-orchestrator.js': ORCHESTRATOR_PLUGIN_MARKER };
const PLUGINS = PLUGIN_ARTIFACTS.map(({ name, bundle }) => ({ name, bundle, marker: PLUGIN_MARKERS[name] }));

const { hash, maybeStat, readPluginEntries, filesEqual } = planner;
const preflightInstall = (useProject, options = {}) => planner.preflightInstall(useProject, { ...options, plugins: PLUGINS });
const preflightUninstall = (useProject, options = {}) => planner.preflightUninstall(useProject, { ...options, plugins: PLUGINS });

function pluginInstall(useProject, { quiet = false, preflight = null, pluginsOnly = false, skipTransaction = false, stdout = process.stdout } = {}) {
  const context = { stdout };
  const plan = preflight || preflightInstall(useProject, { pluginsOnly });
  const { engines, plugins, legacyLearningReview, profiles } = plan;
  const profilesEnabled = plan.profilesEnabled !== false;
  const apply = () => {
    if (legacyLearningReview.exists) {
      fs.rmSync(legacyLearningReview.target);
      if (!quiet) stdoutLine(context, `removed legacy runtime module ${legacyLearningReview.name.replace(/\.js$/, '')} from ${legacyLearningReview.target}`);
    }
    for (const { name, bundle, target, exists, kind = 'plugin' } of plugins) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(bundle, target);
      if (!quiet) stdoutLine(context, `${exists ? 'updated' : 'installed'} ${kind} ${name.replace(/\.js$/, '')} -> ${target}`);
    }
    if (profilesEnabled) profileArtifacts.applyInstall(profiles);
    engineArtifacts.applyInstall(
      engines,
      plugins.map(({ name, sha256 }) => ({ path: name, sha256 })),
      profilesEnabled ? profiles.groups : undefined,
    );
    if (!quiet) {
      const [memory, orchestrator, skills] = engines.engines;
      stdoutLine(context, `updated memory engine -> ${memory.root}`);
      stdoutLine(context, `updated orchestrator engine -> ${orchestrator.root}`);
      stdoutLine(context, `updated skill engine -> ${skills.root}`);
    }
    if (profilesEnabled) {
      for (const { name, target } of profiles.workers) {
        if (!quiet) stdoutLine(context, `installed/updated subagent ${name} -> ${target}`);
      }
      for (const { name, target } of profiles.advisor) {
        if (!quiet) stdoutLine(context, `installed/updated ${name} -> ${target}`);
      }
      if (!quiet && profiles.setupOnly) stdoutLine(context, `advisor setup-only command installed; model profiles unavailable: undefined`);
    }
  };
  if (skipTransaction) return apply();
  return artifactTransaction.run(artifactTransaction.pluginTargets(plan), apply);
}

function adoptPlugin(useProject, args, { stdout = process.stdout } = {}) {
  const usage = 'usage: guarana plugin adopt <plugin-file> --accept-current [--project]';
  if (args.length === 1 && args[0] !== '--accept-current') {
    throw new Error('refuse to adopt plugin: --accept-current is required');
  }
  if (args.length !== 2 || args[1] !== '--accept-current') throw new Error(usage);

  const selected = PLUGINS.find(({ name }) => name === args[0]);
  if (!selected) throw new Error(`refuse to adopt plugin: unknown Guarana plugin filename: ${args[0]}`);

  const manifestFile = installManifestTarget(useProject);
  const manifestState = engineArtifacts.manifestState(manifestFile);
  if (!manifestState.exists) throw new Error(`refuse to adopt plugin: install manifest does not exist: ${manifestFile}`);
  const entries = readPluginEntries(manifestState.manifest, PLUGINS);
  const matchingEntries = entries ? entries.filter(({ path: name }) => name === selected.name) : [];
  if (matchingEntries.length !== 1) {
    throw new Error(`refuse to adopt plugin: install manifest must contain exactly one tracked entry for ${selected.name}`);
  }

  const target = pluginTarget(useProject, selected.name);
  const stat = maybeStat(target);
  if (!stat) throw new Error(`refuse to adopt plugin: target does not exist: ${target}`);
  if (!stat.isFile() || stat.isSymbolicLink()) {
    throw new Error(`refuse to adopt plugin: target is not a regular non-symlink file: ${target}`);
  }
  const bytes = fs.readFileSync(target);
  if (!bytes.toString('utf8', 0, 512).includes(selected.marker)) {
    throw new Error(`refuse to adopt plugin: target has no recognized Guarana marker: ${target}`);
  }
  const currentHash = hash(bytes);
  if (currentHash === matchingEntries[0].sha256) {
    throw new Error(`refuse to adopt plugin: current bytes are already tracked for ${selected.name}`);
  }

  matchingEntries[0].sha256 = currentHash;
  artifactTransaction.run([manifestFile], () => engineArtifacts.writeManifest(manifestFile, manifestState.manifest));
  stdoutLine({ stdout }, `adopted current bytes for plugin ${selected.name}; updated its manifest SHA-256`);
}

function pluginUninstall(useProject, preflight = null, { pluginsOnly = false, skipTransaction = false, stdout = process.stdout } = {}) {
  const context = { stdout };
  const plan = preflight || preflightUninstall(useProject, { pluginsOnly });
  const { engines, plugins, legacyLearningReview, profiles } = plan;
  const apply = () => {
    for (const { name, target, exists, kind = 'plugin' } of plugins) {
      if (!exists) {
        stdoutLine(context, `nothing to uninstall: ${target} does not exist`);
        continue;
      }
      fs.rmSync(target);
      stdoutLine(context, `uninstalled ${kind} ${name.replace(/\.js$/, '')} from ${target}`);
    }
    if (legacyLearningReview.exists) {
      fs.rmSync(legacyLearningReview.target);
      stdoutLine(context, `uninstalled legacy runtime module ${legacyLearningReview.name.replace(/\.js$/, '')} from ${legacyLearningReview.target}`);
    }
    if (plan.pluginsOnly) {
      engineArtifacts.applyPluginOnlyUninstall(plan.manifest);
      return;
    }
    engineArtifacts.applyUninstall(engines, true, true);
    for (const item of engines.engines) {
      if (item.rootExisted) stdoutLine(context, `uninstalled ${item.engine.name === 'skill-engine' ? 'skill' : item.engine.name} engine from ${item.root}`);
    }
    const profileResult = profileArtifacts.applyUninstall(profiles);
    const removedProfiles = new Set(profileResult.removed);
    for (const { target } of profiles.workers) {
      if (removedProfiles.has(target)) stdoutLine(context, `removed Guarana worker agent -> ${target}`);
    }
    for (const target of profiles.preserved.filter((target) => profiles.workers.some((profile) => profile.target === target))) {
      stdoutLine(context, `preserved foreign worker agent -> ${target}`);
    }
    for (const { target } of profiles.advisorTargets) {
      if (removedProfiles.has(target)) stdoutLine(context, `removed Guarana advisor artifact -> ${target}`);
    }
    for (const target of profiles.preserved.filter((target) => !profiles.workers.some((profile) => profile.target === target))) {
      stdoutLine(context, `preserved foreign advisor artifact -> ${target}`);
    }
  };
  if (skipTransaction) return apply();
  if (plan.pluginsOnly) {
    const targets = [
      ...(plan.manifest.manifestExists ? [plan.manifest.manifestFile] : []),
      ...plugins.filter(({ exists }) => exists).map(({ target }) => target),
      ...(legacyLearningReview.exists ? [legacyLearningReview.target] : []),
    ];
    return artifactTransaction.run(targets, apply);
  }
  return artifactTransaction.run(artifactTransaction.pluginTargets(plan), apply);
}

// Async engine health: load the deployed engine's tools and confirm the required
// custom-tool handlers are present. Returns a status string (never throws).
async function engineHealthy(engineTarget) {
  try {
    if (!fs.existsSync(path.join(engineTarget, 'tools.js'))) return 'not deployed';
    const tools = await import(pathToFileURL(path.join(engineTarget, 'tools.js')).href);
    const handlers = [
      'memorySearch', 'memorySaveDecision', 'memoryGetContextForTask', 'memoryReviewDraft', 'memoryDeleteNode',
    ];
    const missing = handlers.filter((h) => typeof tools[h] !== 'function');
    return missing.length === 0 ? 'ok' : `missing handlers: ${missing.join(', ')}`;
  } catch (err) {
    return `load error: ${err && err.message ? err.message : err}`;
  }
}

async function pluginStatus(useProject, context) {
  stdoutLine(context, 'guarana plugin status');
  const globalOpenCodeRoot = path.dirname(path.dirname(pluginTarget(false)));
  stdoutLine(context, `target: ${useProject ? 'project (.opencode/)' : `global (${globalOpenCodeRoot}/)`}`);
  for (const { name, bundle, marker } of PLUGINS) {
    const target = pluginTarget(useProject, name);
    const installed = fs.existsSync(target);
    const upToDate = installed && filesEqual(target, bundle);
    stdoutLine(context, `- ${name}: ${installed ? (upToDate ? 'ok (up to date)' : 'stale (re-run: guarana plugin install)') : 'not installed'}`);
    if (installed && !pluginIsOurs(target, bundle, marker)) {
      stdoutLine(context, `  ! foreign file (not installed by guarana) — manual review required`);
    }
  }
  const legacyTarget = pluginTarget(useProject, LEARNING_REVIEW_NAME);
  if (fs.existsSync(legacyTarget))
    stdoutLine(context, `- legacy learning-review file (${legacyTarget}): migration pending`);
  const engineTarget = memoryEngineTarget(useProject);
  const hasEngine = fs.existsSync(path.join(engineTarget, 'tools.js')) &&
    fs.existsSync(path.join(engineTarget, 'vault.js')) &&
    fs.existsSync(path.join(engineTarget, 'graph.js'));
  stdoutLine(context, `- memory engine (${engineTarget}): ${hasEngine ? 'deployed' : 'not deployed (re-run: guarana plugin install)'}`);
  const reviewModuleTarget = memoryModuleTarget(useProject, LEARNING_REVIEW_NAME);
  const reviewModuleInstalled = fs.existsSync(reviewModuleTarget);
  const reviewModuleUpToDate = reviewModuleInstalled && filesEqual(reviewModuleTarget, LEARNING_REVIEW_BUNDLE);
  stdoutLine(context, `- learning-review runtime module (${reviewModuleTarget}): ${reviewModuleInstalled
    ? (reviewModuleUpToDate ? 'ok (up to date)' : 'stale (re-run: guarana plugin install)')
    : 'not installed (re-run: guarana plugin install)'}`);
  const vaultDir = path.join(process.cwd(), '.guarana', 'memory');
  const vaultInit = fs.existsSync(path.join(vaultDir, 'nodes.jsonl'));
  stdoutLine(context, `- vault (${vaultDir}): ${vaultInit ? 'initialized' : 'not initialized (created automatically on first task)'}`);
  if (hasEngine) {
    stdoutLine(context, `- engine health: ${await engineHealthy(engineTarget)}`);
  }
  const orchTarget = orchestratorEngineTarget(useProject);
  const hasOrch = fs.existsSync(path.join(orchTarget, 'state.js')) &&
    fs.existsSync(path.join(orchTarget, 'decide.js')) &&
    fs.existsSync(path.join(orchTarget, 'prompt.js'));
  stdoutLine(context, `- orchestrator engine (${orchTarget}): ${hasOrch ? 'deployed' : 'not deployed (re-run: guarana plugin install)'}`);
  const skillsTarget = skillEngineTarget(useProject);
  const hasSkills = fs.existsSync(path.join(skillsTarget, 'index.js'));
  stdoutLine(context, `- skill engine (${skillsTarget}): ${hasSkills ? 'deployed' : 'not deployed (re-run: guarana plugin install)'}`);
  for (const profile of agents.workerAgentStatus(useProject)) {
    stdoutLine(context, `- subagent ${profile.name} (${profile.target}): ${profile.status}`);
  }
  for (const artifact of advisorProfiles.advisorArtifactStatus(useProject)) {
    stdoutLine(context, `- advisor ${artifact.name} (${artifact.target}): ${artifact.status}`);
  }
}

async function run(args, { useProject, stdout = process.stdout, stderr = process.stderr } = {}) {
  const context = { stdout, stderr };
  const sub = args[0];
  switch (sub) {
    case 'install': pluginInstall(useProject, { ...context, pluginsOnly: args.includes('--plugins-only') }); break;
    case 'uninstall': pluginUninstall(useProject, null, { ...context, pluginsOnly: args.includes('--plugins-only') }); break;
    case 'adopt': adoptPlugin(useProject, args.slice(1), context); break;
    case 'status': await pluginStatus(useProject, context); break;
    default:
      stderrLine(context, `unknown plugin command: ${sub === undefined ? '(missing)' : sub}`);
      writeStdout(context, require('../help.js').HELP);
      return 1;
  }
  return 0;
}

module.exports = {
  run,
  install: pluginInstall,
  uninstall: pluginUninstall,
  preflightInstall,
  preflightUninstall,
};
