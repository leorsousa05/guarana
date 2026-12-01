// Shared, host-independent workflow preference storage.
// Workflow settings are intentionally separate from advisor.json.

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PREFERENCE_NAMES = ['specs', 'verify'];
const PREFERENCE_BUDGET_FIELD = 'preferenceInjectionBudgetTokens';
const MEMORY_AUTO_INJECT_FIELD = 'autoInject';
const LEARNING_REVIEW_AUTO_ACCEPT_FIELD = 'autoAccept';
const ADVISOR_POLICY_FIELD = 'consultationPolicy';
const ADVISOR_LIMIT_FIELD = 'maxConsultationsPerTask';
const RECALL_FIELDS = ['enabled', 'maxMemoriesPerEvent', 'maxTokensPerInjection', 'maxTokensPerTask', 'minRelevance', 'strategy', 'embeddingProvider', 'embeddingModel', 'candidateLimit', 'minSimilarity', 'fusion', 'timeoutMs', 'batchSize', 'concurrency'];
export const MEMORY_RECALL_TRIGGERS = ['taskStart', 'taskResume', 'fileAccess', 'toolError', 'workflowTransition', 'workerDispatch', 'implementationFailure', 'verificationFailure', 'contextCompaction'];
const RECALL_DEFAULTS = { enabled: true, maxMemoriesPerEvent: 5, maxTokensPerInjection: 1500, maxTokensPerTask: 4000, minRelevance: 0.12, strategy: 'lexical', embeddingProvider: 'ollama', embeddingModel: 'bge-m3', candidateLimit: 20, minSimilarity: 0.65, fusion: 'rrf', timeoutMs: 500, batchSize: 8, concurrency: 1 };

// Remote API credentials are read only from GUARANA_EMBEDDING_API_KEY, never workflow config.
function assertObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be an object`);
  }
}

function lstatIfPresent(file) {
  try {
    return fs.lstatSync(file);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

function assertSafeScopePath(file) {
  const directory = lstatIfPresent(path.dirname(file));
  if (directory?.isSymbolicLink()) {
    throw new Error('Workflow settings scope contains a symlink; refusing access');
  }
  if (directory && !directory.isDirectory()) {
    throw new Error('Workflow settings scope directory is not a directory');
  }
  const target = lstatIfPresent(file);
  if (target?.isSymbolicLink()) {
    throw new Error('Workflow settings file is a symlink; refusing access');
  }
  if (target && !target.isFile()) {
    throw new Error('Workflow settings target is not a regular file');
  }
}

// Settings files are partial: omitted fields inherit from the next scope.
export function validateWorkflowSettings(settings, scope) {
  assertObject(settings, 'Workflow settings');
  const normalized = {};

  for (const section of Object.keys(settings)) {
    if (![...PREFERENCE_NAMES, 'memory', 'learningReview', 'advisor'].includes(section)) {
      throw new TypeError(`Unknown workflow settings section: ${section}`);
    }
  }

  for (const name of PREFERENCE_NAMES) {
    if (!Object.prototype.hasOwnProperty.call(settings, name)) continue;
    const section = settings[name];
    assertObject(section, `Workflow settings section "${name}"`);
    for (const field of Object.keys(section)) {
      if (field !== 'enabled') {
        throw new TypeError(`Unknown workflow settings field: ${name}.${field}`);
      }
    }
    if (Object.prototype.hasOwnProperty.call(section, 'enabled')) {
      if (typeof section.enabled !== 'boolean') {
        throw new TypeError(`Workflow setting ${name}.enabled must be a boolean`);
      }
      normalized[name] = { enabled: section.enabled };
    } else {
      normalized[name] = {};
    }
  }

  if (Object.hasOwn(settings, 'memory')) {
    const memory = settings.memory;
    assertObject(memory, 'Workflow settings section "memory"');
    for (const field of Object.keys(memory)) {
      if (field !== PREFERENCE_BUDGET_FIELD && field !== MEMORY_AUTO_INJECT_FIELD && field !== 'recall' && field !== 'embeddingEndpoint' && field !== 'remoteEmbeddingsAuthorized') {
        throw new TypeError(`Unknown workflow settings field: memory.${field}`);
      }
    }
    if (scope === 'project' && (Object.hasOwn(memory, 'embeddingEndpoint') || Object.hasOwn(memory, 'remoteEmbeddingsAuthorized'))) {
      throw new TypeError('Workflow setting memory.embeddingEndpoint and memory.remoteEmbeddingsAuthorized are global-only');
    }
    if (Object.hasOwn(memory, 'embeddingEndpoint')) {
      if (typeof memory.embeddingEndpoint !== 'string' || !memory.embeddingEndpoint.trim()) throw new TypeError('Workflow setting memory.embeddingEndpoint must be a non-empty string');
      normalized.memory = { ...(normalized.memory || {}), embeddingEndpoint: memory.embeddingEndpoint };
    }
    if (Object.hasOwn(memory, 'remoteEmbeddingsAuthorized')) {
      if (typeof memory.remoteEmbeddingsAuthorized !== 'boolean') throw new TypeError('Workflow setting memory.remoteEmbeddingsAuthorized must be a boolean');
      normalized.memory = { ...(normalized.memory || {}), remoteEmbeddingsAuthorized: memory.remoteEmbeddingsAuthorized };
    }
    if (Object.hasOwn(memory, MEMORY_AUTO_INJECT_FIELD)) {
      if (typeof memory[MEMORY_AUTO_INJECT_FIELD] !== 'boolean') {
        throw new TypeError(`Workflow setting memory.${MEMORY_AUTO_INJECT_FIELD} must be a boolean`);
      }
      normalized.memory = { [MEMORY_AUTO_INJECT_FIELD]: memory[MEMORY_AUTO_INJECT_FIELD] };
    }
    if (Object.hasOwn(memory, PREFERENCE_BUDGET_FIELD)) {
      const budget = memory[PREFERENCE_BUDGET_FIELD];
      if (!Number.isSafeInteger(budget) || budget <= 0) {
        throw new TypeError(`Workflow setting memory.${PREFERENCE_BUDGET_FIELD} must be a positive integer token budget`);
      }
      normalized.memory = { ...(normalized.memory || {}), [PREFERENCE_BUDGET_FIELD]: budget };
    }
    if (Object.hasOwn(memory, 'recall')) {
      const recall = memory.recall;
      assertObject(recall, 'Workflow setting memory.recall');
      for (const field of Object.keys(recall)) {
        if (!RECALL_FIELDS.includes(field) && field !== 'triggers') throw new TypeError(`Unknown workflow settings field: memory.recall.${field}`);
      }
      const normalizedRecall = {};
      for (const field of RECALL_FIELDS) {
        if (!Object.hasOwn(recall, field)) continue;
        const value = recall[field];
        if (field === 'enabled') {
          if (typeof value !== 'boolean') throw new TypeError(`Workflow setting memory.recall.${field} must be a boolean`);
        } else if (['strategy', 'embeddingProvider', 'fusion'].includes(field)) {
          const allowed = { strategy: ['lexical', 'semantic', 'hybrid'], embeddingProvider: ['ollama', 'openai-compatible'], fusion: ['rrf'] }[field];
          if (!allowed.includes(value)) throw new TypeError(`Invalid workflow setting memory.recall.${field}`);
        } else if (['embeddingModel'].includes(field)) {
          if (typeof value !== 'string' || !value.trim()) throw new TypeError(`Workflow setting memory.recall.${field} must be a non-empty string`);
        } else if (field === 'minRelevance' || field === 'minSimilarity') {
          if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) throw new TypeError(`Workflow setting memory.recall.${field} must be a finite number in [0,1]`);
        } else {
          const bounds = { candidateLimit: [1, 100], timeoutMs: [100, 60000], batchSize: [1, 32], concurrency: [1, 2] };
          const [min, max] = bounds[field] || [1, Number.MAX_SAFE_INTEGER];
          if (!Number.isSafeInteger(value) || value < min || value > max) throw new TypeError(`Workflow setting memory.recall.${field} must be an integer in [${min},${max}]`);
        }
        normalizedRecall[field] = value;
      }
      if (Object.hasOwn(recall, 'triggers')) {
        assertObject(recall.triggers, 'Workflow setting memory.recall.triggers');
        normalizedRecall.triggers = {};
        for (const [name, value] of Object.entries(recall.triggers)) {
          if (!MEMORY_RECALL_TRIGGERS.includes(name)) throw new TypeError(`Unknown workflow memory recall trigger: ${name}`);
          if (typeof value !== 'boolean') throw new TypeError(`Workflow setting memory.recall.triggers.${name} must be a boolean`);
          normalizedRecall.triggers[name] = value;
        }
      }
      normalized.memory = { ...(normalized.memory || {}), recall: normalizedRecall };
    }
  }

  if (Object.hasOwn(settings, 'learningReview')) {
    const learningReview = settings.learningReview;
    assertObject(learningReview, 'Workflow settings section "learningReview"');
    for (const field of Object.keys(learningReview)) {
      if (field !== LEARNING_REVIEW_AUTO_ACCEPT_FIELD && field !== 'enabled') {
        throw new TypeError(`Unknown workflow settings field: learningReview.${field}`);
      }
    }
    normalized.learningReview = {};
    for (const field of ['enabled', LEARNING_REVIEW_AUTO_ACCEPT_FIELD]) {
      if (!Object.hasOwn(learningReview, field)) continue;
      if (typeof learningReview[field] !== 'boolean') throw new TypeError(`Workflow setting learningReview.${field} must be a boolean`);
      normalized.learningReview[field] = learningReview[field];
    }
  }

  if (Object.hasOwn(settings, 'advisor')) {
    const advisor = settings.advisor;
    assertObject(advisor, 'Workflow settings section "advisor"');
    for (const field of Object.keys(advisor)) {
      if (![ADVISOR_POLICY_FIELD, ADVISOR_LIMIT_FIELD].includes(field)) throw new TypeError(`Unknown workflow settings field: advisor.${field}`);
    }
    normalized.advisor = {};
    if (Object.hasOwn(advisor, ADVISOR_POLICY_FIELD)) {
      if (!['manual', 'recommended'].includes(advisor[ADVISOR_POLICY_FIELD])) throw new TypeError(`Workflow setting advisor.${ADVISOR_POLICY_FIELD} must be "manual" or "recommended"`);
      normalized.advisor[ADVISOR_POLICY_FIELD] = advisor[ADVISOR_POLICY_FIELD];
    }
    if (Object.hasOwn(advisor, ADVISOR_LIMIT_FIELD)) {
      if (!Number.isSafeInteger(advisor[ADVISOR_LIMIT_FIELD]) || advisor[ADVISOR_LIMIT_FIELD] <= 0) throw new TypeError(`Workflow setting advisor.${ADVISOR_LIMIT_FIELD} must be a positive integer`);
      normalized.advisor[ADVISOR_LIMIT_FIELD] = advisor[ADVISOR_LIMIT_FIELD];
    }
  }

  return normalized;
}

export function workflowSettingsPaths({
  directory = process.cwd(),
  env = process.env,
  home = os.homedir(),
} = {}) {
  const configHome = env.XDG_CONFIG_HOME || path.join(home, '.config');
  return {
    project: path.join(directory, '.guarana', 'workflow.json'),
    global: path.join(configHome, 'guarana', 'workflow.json'),
  };
}

function readScope(file, scope) {
  assertSafeScopePath(file);
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
  return validateWorkflowSettings(JSON.parse(raw), scope);
}

export function mergeWorkflowSettings(globalSettings, projectSettings) {
  const global = validateWorkflowSettings(globalSettings, 'global');
  const project = validateWorkflowSettings(projectSettings, 'project');
  const effective = {};
  const sources = {};

  for (const name of PREFERENCE_NAMES) {
    if (Object.prototype.hasOwnProperty.call(project[name] || {}, 'enabled')) {
      effective[name] = { enabled: project[name].enabled };
      sources[name] = 'project';
    } else if (Object.prototype.hasOwnProperty.call(global[name] || {}, 'enabled')) {
      effective[name] = { enabled: global[name].enabled };
      sources[name] = 'global';
    } else {
      effective[name] = { enabled: true };
      sources[name] = 'default';
    }
  }

  const projectBudget = project.memory?.[PREFERENCE_BUDGET_FIELD];
  const globalBudget = global.memory?.[PREFERENCE_BUDGET_FIELD];
  const projectAutoInject = project.memory?.[MEMORY_AUTO_INJECT_FIELD];
  const globalAutoInject = global.memory?.[MEMORY_AUTO_INJECT_FIELD];
  const budget = projectBudget ?? globalBudget ?? null;
  effective.memory = { [PREFERENCE_BUDGET_FIELD]: budget };
  sources.memory = {
    [PREFERENCE_BUDGET_FIELD]: projectBudget !== undefined
      ? 'project'
      : globalBudget !== undefined ? 'global' : 'default',
  };
  if (projectAutoInject !== undefined || globalAutoInject !== undefined) {
    effective.memory[MEMORY_AUTO_INJECT_FIELD] = projectAutoInject ?? globalAutoInject;
    sources.memory[MEMORY_AUTO_INJECT_FIELD] = projectAutoInject !== undefined ? 'project' : 'global';
  }
  effective.memory.recall = {};
  sources.memory.recall = {};
  for (const field of RECALL_FIELDS) {
    const projectValue = project.memory?.recall?.[field];
    const globalValue = global.memory?.recall?.[field];
    effective.memory.recall[field] = projectValue ?? globalValue ?? RECALL_DEFAULTS[field];
    sources.memory.recall[field] = projectValue !== undefined ? 'project' : globalValue !== undefined ? 'global' : 'default';
  }
  effective.memory.remoteEmbeddingsAuthorized = global.memory?.remoteEmbeddingsAuthorized ?? false;
  sources.memory.remoteEmbeddingsAuthorized = global.memory?.remoteEmbeddingsAuthorized === undefined ? 'default' : 'global';
  if (global.memory?.embeddingEndpoint !== undefined) {
    effective.memory.embeddingEndpoint = global.memory.embeddingEndpoint;
    sources.memory.embeddingEndpoint = 'global';
  }
  effective.memory.recall.triggers = {};
  sources.memory.recall.triggers = {};
  for (const name of MEMORY_RECALL_TRIGGERS) {
    const projectValue = project.memory?.recall?.triggers?.[name];
    const globalValue = global.memory?.recall?.triggers?.[name];
    effective.memory.recall.triggers[name] = projectValue ?? globalValue ?? true;
    sources.memory.recall.triggers[name] = projectValue !== undefined ? 'project' : globalValue !== undefined ? 'global' : 'default';
  }

  effective.learningReview = {};
  sources.learningReview = {};
  for (const field of ['enabled', LEARNING_REVIEW_AUTO_ACCEPT_FIELD]) {
    const fallback = false;
    const projectValue = project.learningReview?.[field];
    const globalValue = global.learningReview?.[field];
    effective.learningReview[field] = projectValue ?? globalValue ?? fallback;
    sources.learningReview[field] = projectValue !== undefined ? 'project' : globalValue !== undefined ? 'global' : 'default';
  }
  effective.advisor = {};
  sources.advisor = {};
  for (const [field, fallback] of [[ADVISOR_POLICY_FIELD, 'recommended'], [ADVISOR_LIMIT_FIELD, 3]]) {
    const projectValue = project.advisor?.[field];
    const globalValue = global.advisor?.[field];
    effective.advisor[field] = projectValue ?? globalValue ?? fallback;
    sources.advisor[field] = projectValue !== undefined ? 'project' : globalValue !== undefined ? 'global' : 'default';
  }

  return { global, project, effective, sources };
}

// Missing scope files and fields keep the established defaults (enabled).
// Malformed or invalid files fail closed by throwing; callers can report it.
export function readWorkflowSettings(options = {}) {
  const files = workflowSettingsPaths(options);
  return mergeWorkflowSettings(readScope(files.global, 'global'), readScope(files.project, 'project'));
}

function scopeFile(scope, options) {
  if (scope !== 'global' && scope !== 'project') {
    throw new TypeError('Workflow settings scope must be "global" or "project"');
  }
  return workflowSettingsPaths(options)[scope];
}

function atomicWriteJson(file, value) {
  const directory = path.dirname(file);
  assertSafeScopePath(file);
  fs.mkdirSync(directory, { recursive: true });
  assertSafeScopePath(file);
  const tempFile = path.join(directory, `.${path.basename(file)}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`);
  let fd;
  try {
    fd = fs.openSync(tempFile, 'wx', 0o600);
    fs.writeFileSync(fd, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    assertSafeScopePath(file);
    fs.renameSync(tempFile, file);
  } catch (error) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* preserve the original failure */ }
    }
    try { fs.rmSync(tempFile, { force: true }); } catch { /* preserve the original failure */ }
    throw error;
  }
}

// Replaces one scope after full validation; the other scope is never touched.
export function writeWorkflowSettings(scope, settings, options = {}) {
  const normalized = validateWorkflowSettings(settings, scope);
  const file = scopeFile(scope, options);
  atomicWriteJson(file, normalized);
  return normalized;
}

export function setWorkflowPreference(scope, name, enabled, options = {}) {
  if (!PREFERENCE_NAMES.includes(name)) {
    throw new TypeError(`Unknown workflow preference: ${name}`);
  }
  if (typeof enabled !== 'boolean') {
    throw new TypeError(`Workflow setting ${name}.enabled must be a boolean`);
  }
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  current[name] = { ...(current[name] || {}), enabled };
  return writeWorkflowSettings(scope, current, options);
}

// Removing a project field restores inheritance from global, then the default.
export function clearWorkflowPreference(scope, name, options = {}) {
  if (name === 'memory') {
    const file = scopeFile(scope, options);
    const current = readScope(file, scope);
    delete current.memory;
    return writeWorkflowSettings(scope, current, options);
  }
  if (!PREFERENCE_NAMES.includes(name)) {
    throw new TypeError(`Unknown workflow preference: ${name}`);
  }
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  delete current[name];
  return writeWorkflowSettings(scope, current, options);
}

export function setPreferenceInjectionBudget(scope, budget, options = {}) {
  if (!Number.isSafeInteger(budget) || budget <= 0) {
    throw new TypeError(`Workflow setting memory.${PREFERENCE_BUDGET_FIELD} must be a positive integer token budget`);
  }
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  current.memory = { ...(current.memory || {}), [PREFERENCE_BUDGET_FIELD]: budget };
  return writeWorkflowSettings(scope, current, options);
}

export function clearPreferenceInjectionBudget(scope, options = {}) {
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  if (current.memory) {
    delete current.memory[PREFERENCE_BUDGET_FIELD];
    if (!Object.keys(current.memory).length) delete current.memory;
  }
  return writeWorkflowSettings(scope, current, options);
}

export function setMemoryAutoInject(scope, enabled, options = {}) {
  if (typeof enabled !== 'boolean') {
    throw new TypeError(`Workflow setting memory.${MEMORY_AUTO_INJECT_FIELD} must be a boolean`);
  }
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  current.memory = { ...(current.memory || {}), [MEMORY_AUTO_INJECT_FIELD]: enabled };
  return writeWorkflowSettings(scope, current, options);
}

export function clearMemoryAutoInject(scope, options = {}) {
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  if (current.memory) {
    delete current.memory[MEMORY_AUTO_INJECT_FIELD];
    if (!Object.keys(current.memory).length) delete current.memory;
  }
  return writeWorkflowSettings(scope, current, options);
}

export function setLearningReviewAutoAccept(scope, enabled, options = {}) {
  if (typeof enabled !== 'boolean') {
    throw new TypeError(`Workflow setting learningReview.${LEARNING_REVIEW_AUTO_ACCEPT_FIELD} must be a boolean`);
  }
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  current.learningReview = {
    ...(current.learningReview || {}),
    [LEARNING_REVIEW_AUTO_ACCEPT_FIELD]: enabled,
  };
  return writeWorkflowSettings(scope, current, options);
}

export function clearLearningReviewAutoAccept(scope, options = {}) {
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  if (current.learningReview) {
    delete current.learningReview[LEARNING_REVIEW_AUTO_ACCEPT_FIELD];
    if (!Object.keys(current.learningReview).length) delete current.learningReview;
  }
  return writeWorkflowSettings(scope, current, options);
}

export function setScopedWorkflowField(scope, section, field, value, options = {}) {
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  current[section] = { ...(current[section] || {}), [field]: value };
  return writeWorkflowSettings(scope, current, options);
}

export function clearScopedWorkflowField(scope, section, field, options = {}) {
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  if (current[section]) {
    delete current[section][field];
    if (!Object.keys(current[section]).length) delete current[section];
  }
  return writeWorkflowSettings(scope, current, options);
}

export function setMemoryRecallField(scope, field, value, options = {}) {
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  current.memory = { ...(current.memory || {}), recall: { ...(current.memory?.recall || {}) } };
  if (field.startsWith('triggers.')) current.memory.recall.triggers = { ...(current.memory.recall.triggers || {}), [field.slice(9)]: value };
  else current.memory.recall[field] = value;
  return writeWorkflowSettings(scope, current, options);
}

export function clearMemoryRecallField(scope, field, options = {}) {
  const file = scopeFile(scope, options);
  const current = readScope(file, scope);
  const recall = current.memory?.recall;
  if (!recall) return current;
  if (field.startsWith('triggers.')) {
    if (recall.triggers) {
      delete recall.triggers[field.slice(9)];
      if (!Object.keys(recall.triggers).length) delete recall.triggers;
    }
  } else delete recall[field];
  if (!Object.keys(recall).length) delete current.memory.recall;
  if (current.memory && !Object.keys(current.memory).length) delete current.memory;
  return writeWorkflowSettings(scope, current, options);
}
