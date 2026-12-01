'use strict';

const PREFERENCES = ['specs', 'verify'];
const BUDGET_PREFERENCE = 'memory.preferenceInjectionBudgetTokens';
const AUTO_INJECT_PREFERENCE = 'memory.autoInject';
const AUTO_ACCEPT_PREFERENCE = 'learningReview.autoAccept';
const LEARNING_ENABLED_PREFERENCE = 'learningReview.enabled';
const ADVISOR_POLICY = 'advisor.consultationPolicy';
const ADVISOR_LIMIT = 'advisor.maxConsultationsPerTask';
const RECALL_BOOLEAN_FIELDS = ['memory.recall.enabled'];
const RECALL_INTEGER_FIELDS = ['memory.recall.maxMemoriesPerEvent', 'memory.recall.maxTokensPerInjection', 'memory.recall.maxTokensPerTask'];
const HYBRID_INTEGER_BOUNDS = { 'memory.recall.candidateLimit': [1, 100], 'memory.recall.timeoutMs': [100, 60000], 'memory.recall.batchSize': [1, 32], 'memory.recall.concurrency': [1, 2] };
const HYBRID_ENUMS = { 'memory.recall.strategy': ['lexical', 'semantic', 'hybrid'], 'memory.recall.embeddingProvider': ['ollama', 'openai-compatible'], 'memory.recall.fusion': ['rrf'] };
const HYBRID_STRING_FIELDS = ['memory.recall.embeddingModel', 'memory.embeddingEndpoint'];
const HYBRID_RECALL_NAMES = ['strategy', 'embeddingProvider', 'embeddingModel', 'candidateLimit', 'minSimilarity', 'fusion', 'timeoutMs', 'batchSize', 'concurrency'];
const RECALL_TRIGGER_NAMES = ['taskStart', 'taskResume', 'fileAccess', 'toolError', 'workflowTransition', 'workerDispatch', 'implementationFailure', 'verificationFailure', 'contextCompaction'];
const RECALL_FIELDS = [...RECALL_BOOLEAN_FIELDS, ...RECALL_INTEGER_FIELDS, 'memory.recall.minRelevance', ...HYBRID_RECALL_NAMES.map((name) => `memory.recall.${name}`), ...RECALL_TRIGGER_NAMES.map((name) => `memory.recall.triggers.${name}`)];
const WORKFLOW_USAGE = 'usage: guarana workflow <read|set|clear> [--project]';
const READ_USAGE = 'usage: guarana workflow read [--project]';
const GLOBAL_ONLY_FIELDS = ['memory.embeddingEndpoint', 'memory.remoteEmbeddingsAuthorized'];
const SET_USAGE = `usage: guarana workflow set <specs|verify|memory.autoInject|learningReview.enabled|learningReview.autoAccept|advisor.consultationPolicy|advisor.maxConsultationsPerTask|memory.preferenceInjectionBudgetTokens|${RECALL_FIELDS.join('|')}|${GLOBAL_ONLY_FIELDS.join('|')}> <value> [--project]`;
const CLEAR_USAGE = `usage: guarana workflow clear [specs|verify|memory.autoInject|learningReview.enabled|learningReview.autoAccept|advisor.consultationPolicy|advisor.maxConsultationsPerTask|memory.preferenceInjectionBudgetTokens|${RECALL_FIELDS.join('|')}|${GLOBAL_ONLY_FIELDS.join('|')}] [--project]`;

function parseWorkflowArgs(args = []) {
  const [subcommand, ...rest] = args;
  const useProject = rest.includes('--project');
  const values = rest.filter((arg) => arg !== '--project');
  if (subcommand === undefined || subcommand === '--help' || subcommand === '-h') {
    return { command: 'help' };
  }

  if (subcommand === 'read') {
    if (values.length) return { error: READ_USAGE };
    return { command: 'read', ...(useProject ? { useProject: true } : {}) };
  }

  if (subcommand === 'set') {
    if (values.length < 2) return { error: SET_USAGE };
    if (values.length > 2) return { error: 'unexpected extra arguments' };
    const [name, value] = values;
    if (GLOBAL_ONLY_FIELDS.includes(name)) {
      if (useProject) return { error: `${name} is global-only` };
      if (name === 'memory.remoteEmbeddingsAuthorized') {
        if (value !== 'true' && value !== 'false') return { error: `invalid boolean value for ${name}: ${value} (expected true or false)` };
        return { command: 'set-field', section: 'memory', field: 'remoteEmbeddingsAuthorized', value: value === 'true' };
      }
      if (!value.trim()) return { error: `invalid value for ${name}` };
      return { command: 'set-field', section: 'memory', field: 'embeddingEndpoint', value };
    }
    if (name in HYBRID_ENUMS) {
      if (!HYBRID_ENUMS[name].includes(value)) return { error: `invalid value for ${name}: ${value}` };
      return { command: 'set-recall', field: name.slice('memory.recall.'.length), value, ...(useProject ? { useProject: true } : {}) };
    }
    if (HYBRID_STRING_FIELDS.includes(name)) {
      if (!value.trim()) return { error: `invalid value for ${name}` };
      return name === 'memory.embeddingEndpoint'
        ? useProject ? { error: `${name} is global-only` } : { command: 'set-field', section: 'memory', field: 'embeddingEndpoint', value }
        : { command: 'set-recall', field: name.slice('memory.recall.'.length), value, ...(useProject ? { useProject: true } : {}) };
    }
    if (name === 'memory.recall.minSimilarity') {
      const parsedValue = Number(value);
      if (value.trim() === '' || !Number.isFinite(parsedValue) || parsedValue < 0 || parsedValue > 1) return { error: `invalid similarity for ${name}: ${value}` };
      return { command: 'set-recall', field: 'minSimilarity', value: parsedValue, ...(useProject ? { useProject: true } : {}) };
    }
    if (name in HYBRID_INTEGER_BOUNDS) {
      const parsedValue = Number(value);
      const [min, max] = HYBRID_INTEGER_BOUNDS[name];
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsedValue) || parsedValue < min || parsedValue > max) return { error: `invalid integer for ${name}: ${value} (expected ${min}..${max})` };
      return { command: 'set-recall', field: name.slice('memory.recall.'.length), value: parsedValue, ...(useProject ? { useProject: true } : {}) };
    }
    if (RECALL_FIELDS.includes(name)) {
      const field = name.slice('memory.recall.'.length);
      let parsedValue;
      if (RECALL_BOOLEAN_FIELDS.includes(name) || name.startsWith('memory.recall.triggers.')) {
        if (value !== 'true' && value !== 'false') return { error: `invalid boolean value for ${name}: ${value} (expected true or false)` };
        parsedValue = value === 'true';
      } else if (RECALL_INTEGER_FIELDS.includes(name)) {
        parsedValue = Number(value);
        if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(parsedValue)) return { error: `invalid positive integer for ${name}: ${value}` };
      } else {
        parsedValue = Number(value);
        if (value.trim() === '' || !Number.isFinite(parsedValue) || parsedValue < 0 || parsedValue > 1) return { error: `invalid relevance for ${name}: ${value} (expected a finite number in [0,1])` };
      }
      return { command: 'set-recall', field, value: parsedValue, ...(useProject ? { useProject: true } : {}) };
    }
    if ([AUTO_INJECT_PREFERENCE, AUTO_ACCEPT_PREFERENCE, LEARNING_ENABLED_PREFERENCE].includes(name)) {
      if (value !== 'true' && value !== 'false') {
        return { error: `invalid boolean value for ${name}: ${value} (expected true or false)` };
      }
      if (name === AUTO_INJECT_PREFERENCE) return { command: 'set-auto-inject', enabled: value === 'true', ...(useProject ? { useProject: true } : {}) };
      if (name === AUTO_ACCEPT_PREFERENCE) return { command: 'set-auto-accept', enabled: value === 'true', ...(useProject ? { useProject: true } : {}) };
      return { command: 'set-field', section: 'learningReview', field: 'enabled', value: value === 'true', ...(useProject ? { useProject: true } : {}) };
    }
    if (name === ADVISOR_POLICY) {
      if (!['manual', 'recommended'].includes(value)) return { error: `invalid value for ${name}: ${value} (expected manual or recommended)` };
      return { command: 'set-field', section: 'advisor', field: 'consultationPolicy', value, ...(useProject ? { useProject: true } : {}) };
    }
    if (name === ADVISOR_LIMIT) {
      const limit = Number(value);
      if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(limit)) return { error: `invalid positive integer for ${name}: ${value}` };
      return { command: 'set-field', section: 'advisor', field: 'maxConsultationsPerTask', value: limit, ...(useProject ? { useProject: true } : {}) };
    }
    if (name === BUDGET_PREFERENCE) {
      const budgetTokens = Number(value);
      if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(budgetTokens)) {
        return { error: `invalid positive integer token budget for ${name}: ${value}` };
      }
      return { command: 'set-budget', budgetTokens, ...(useProject ? { useProject: true } : {}) };
    }
    if (!PREFERENCES.includes(name)) return { error: `unknown workflow preference: ${name}` };
    if (value !== 'true' && value !== 'false') {
      return { error: `invalid boolean value for ${name}: ${value} (expected true or false)` };
    }
    return { command: 'set', name, enabled: value === 'true', ...(useProject ? { useProject: true } : {}) };
  }

  if (subcommand === 'clear') {
    if (values.length > 1) return { error: 'unexpected extra arguments' };
    const [name] = values;
    if (name && GLOBAL_ONLY_FIELDS.includes(name)) {
      if (useProject) return { error: `${name} is global-only` };
      return { command: 'clear-field', section: 'memory', field: name.slice('memory.'.length) };
    }
    if (name && name.startsWith('memory.recall.')) {
      if (!RECALL_FIELDS.includes(name)) return { error: `unknown workflow preference: ${name}` };
      return { command: 'clear-recall', field: name.slice('memory.recall.'.length), ...(useProject ? { useProject: true } : {}) };
    }
    if (name === AUTO_INJECT_PREFERENCE) return { command: 'clear-auto-inject', ...(useProject ? { useProject: true } : {}) };
    if (name === AUTO_ACCEPT_PREFERENCE) return { command: 'clear-auto-accept', ...(useProject ? { useProject: true } : {}) };
    if (name === LEARNING_ENABLED_PREFERENCE) return { command: 'clear-field', section: 'learningReview', field: 'enabled', ...(useProject ? { useProject: true } : {}) };
    if (name === ADVISOR_POLICY || name === ADVISOR_LIMIT) return { command: 'clear-field', section: 'advisor', field: name.split('.')[1], ...(useProject ? { useProject: true } : {}) };
    if (name !== undefined && name !== BUDGET_PREFERENCE && !PREFERENCES.includes(name)) {
      return { error: `unknown workflow preference: ${name}` };
    }
    return { command: 'clear', name: name === BUDGET_PREFERENCE ? 'memory' : name, ...(useProject ? { useProject: true } : {}) };
  }

  return { error: `unknown workflow command: ${subcommand || '(missing)'}`, usage: WORKFLOW_USAGE };
}

module.exports = { parseWorkflowArgs };
