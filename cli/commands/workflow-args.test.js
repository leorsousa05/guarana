'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseWorkflowArgs } = require('./workflow-args.js');

test('workflow parser normalizes the documented commands and boolean values', () => {
  for (const [args, expected] of [
    [[], { command: 'help' }],
    [['--help'], { command: 'help' }],
    [['-h'], { command: 'help' }],
    [['read'], { command: 'read' }],
    [['set', 'specs', 'true'], { command: 'set', name: 'specs', enabled: true }],
    [['set', 'verify', 'false'], { command: 'set', name: 'verify', enabled: false }],
    [['set', 'memory.autoInject', 'false'], { command: 'set-auto-inject', enabled: false }],
    [['set', 'learningReview.autoAccept', 'false'], { command: 'set-auto-accept', enabled: false }],
    [['set', 'learningReview.enabled', 'true'], { command: 'set-field', section: 'learningReview', field: 'enabled', value: true }],
    [['set', 'advisor.consultationPolicy', 'manual'], { command: 'set-field', section: 'advisor', field: 'consultationPolicy', value: 'manual' }],
    [['set', 'advisor.maxConsultationsPerTask', '5'], { command: 'set-field', section: 'advisor', field: 'maxConsultationsPerTask', value: 5 }],
    [['set', 'memory.preferenceInjectionBudgetTokens', '1024'], { command: 'set-budget', budgetTokens: 1024 }],
    [['set', 'memory.recall.minRelevance', '0.3'], { command: 'set-recall', field: 'minRelevance', value: 0.3 }],
    [['set', 'memory.recall.triggers.taskStart', 'false'], { command: 'set-recall', field: 'triggers.taskStart', value: false }],
    [['set', 'memory.recall.strategy', 'hybrid'], { command: 'set-recall', field: 'strategy', value: 'hybrid' }],
    [['set', 'memory.recall.candidateLimit', '100'], { command: 'set-recall', field: 'candidateLimit', value: 100 }],
    [['set', 'memory.recall.minSimilarity', '0.25'], { command: 'set-recall', field: 'minSimilarity', value: 0.25 }],
    [['set', 'memory.remoteEmbeddingsAuthorized', 'true'], { command: 'set-field', section: 'memory', field: 'remoteEmbeddingsAuthorized', value: true }],
    [['set', 'memory.embeddingEndpoint', 'https://example.test'], { command: 'set-field', section: 'memory', field: 'embeddingEndpoint', value: 'https://example.test' }],
    [['clear', 'memory.recall.strategy'], { command: 'clear-recall', field: 'strategy' }],
    [['clear', 'memory.embeddingEndpoint'], { command: 'clear-field', section: 'memory', field: 'embeddingEndpoint' }],
    [['clear'], { command: 'clear', name: undefined }],
    [['clear', 'specs'], { command: 'clear', name: 'specs' }],
    [['clear', 'verify'], { command: 'clear', name: 'verify' }],
    [['clear', 'memory.autoInject'], { command: 'clear-auto-inject' }],
    [['clear', 'learningReview.autoAccept'], { command: 'clear-auto-accept' }],
    [['clear', 'learningReview.enabled'], { command: 'clear-field', section: 'learningReview', field: 'enabled' }],
    [['clear', 'advisor.consultationPolicy'], { command: 'clear-field', section: 'advisor', field: 'consultationPolicy' }],
    [['clear', 'memory.preferenceInjectionBudgetTokens'], { command: 'clear', name: 'memory' }],
    [['clear', 'memory.recall.triggers.taskStart'], { command: 'clear-recall', field: 'triggers.taskStart' }],
  ]) {
    assert.deepEqual(parseWorkflowArgs(args), expected, JSON.stringify(args));
  }
});

test('workflow parser recognizes --project for read, set, and clear', () => {
  assert.deepEqual(parseWorkflowArgs(['read', '--project']), { command: 'read', useProject: true });
  assert.deepEqual(parseWorkflowArgs(['set', 'learningReview.autoAccept', 'true', '--project']), {
    command: 'set-auto-accept', enabled: true, useProject: true,
  });
  assert.deepEqual(parseWorkflowArgs(['clear', 'learningReview.autoAccept', '--project']), {
    command: 'clear-auto-accept', useProject: true,
  });
});

test('workflow parser rejects unknown commands and fields, invalid booleans, and extra args', () => {
  for (const [args, expected] of [
    [['bogus'], { error: 'unknown workflow command: bogus', usage: 'usage: guarana workflow <read|set|clear> [--project]' }],
    [['read', 'extra'], { error: 'usage: guarana workflow read [--project]' }],
     [['set'], { error: parseWorkflowArgs(['set']).error }],
     [['set', 'specs'], { error: parseWorkflowArgs(['set']).error }],
    [['set', 'other', 'true'], { error: 'unknown workflow preference: other' }],
    [['set', 'verify', 'False'], { error: 'invalid boolean value for verify: False (expected true or false)' }],
    [['set', 'verify', '1'], { error: 'invalid boolean value for verify: 1 (expected true or false)' }],
    [['set', 'memory.autoInject', '1'], { error: 'invalid boolean value for memory.autoInject: 1 (expected true or false)' }],
    [['set', 'memory.preferenceInjectionBudgetTokens', '0'], { error: 'invalid positive integer token budget for memory.preferenceInjectionBudgetTokens: 0' }],
    [['set', 'memory.preferenceInjectionBudgetTokens', '1.5'], { error: 'invalid positive integer token budget for memory.preferenceInjectionBudgetTokens: 1.5' }],
    [['set', 'advisor.consultationPolicy', 'always'], { error: 'invalid value for advisor.consultationPolicy: always (expected manual or recommended)' }],
    [['set', 'advisor.maxConsultationsPerTask', '0'], { error: 'invalid positive integer for advisor.maxConsultationsPerTask: 0' }],
    [['set', 'memory.recall.maxTokensPerTask', '0'], { error: 'invalid positive integer for memory.recall.maxTokensPerTask: 0' }],
    [['set', 'memory.recall.minRelevance', '1.1'], { error: 'invalid relevance for memory.recall.minRelevance: 1.1 (expected a finite number in [0,1])' }],
    [['set', 'memory.recall.triggers.unknown', 'true'], { error: 'unknown workflow preference: memory.recall.triggers.unknown' }],
    [['set', 'memory.recall.strategy', 'automatic'], { error: 'invalid value for memory.recall.strategy: automatic' }],
    [['set', 'memory.recall.concurrency', '3'], { error: 'invalid integer for memory.recall.concurrency: 3 (expected 1..2)' }],
    [['set', 'memory.remoteEmbeddingsAuthorized', 'true', '--project'], { error: 'memory.remoteEmbeddingsAuthorized is global-only' }],
    [['clear', 'memory.embeddingEndpoint', '--project'], { error: 'memory.embeddingEndpoint is global-only' }],
    [['set', 'verify', 'true', 'extra'], { error: 'unexpected extra arguments' }],
    [['clear', 'other'], { error: 'unknown workflow preference: other' }],
    [['clear', 'specs', 'verify'], { error: 'unexpected extra arguments' }],
  ]) {
    assert.deepEqual(parseWorkflowArgs(args), expected, JSON.stringify(args));
  }
});

test('workflow parser does not mutate arguments and requires literal boolean strings', () => {
  for (const args of [
    ['read', 'extra'],
    ['set', 'specs', 'false'],
    ['clear', 'verify'],
  ]) {
    const original = [...args];
    parseWorkflowArgs(args);
    assert.deepEqual(args, original);
  }
  assert.deepEqual(parseWorkflowArgs(['set', 'specs', false]), {
    error: 'invalid boolean value for specs: false (expected true or false)',
  });
});
