import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import test from 'node:test';
import { readWorkflowSettings, writeWorkflowSettings } from '../../../../orchestrator/workflow-settings.js';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let estimatePollTestId = 0;

async function loadSettingsWithEstimate(t, result) {
  const callsKey = `__settingsEstimatePollCalls${estimatePollTestId += 1}`;
  const pollState = { result, calls: [] };
  globalThis[callsKey] = pollState;
  const vite = await createServer({
    root: webRoot,
    plugins: [{
      name: 'settings-estimate-test-poll',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === '../hooks/usePoll.ts' && importer?.endsWith('/Settings.tsx')) return '\0settings-estimate-test-poll';
      },
      load(id) {
        if (id === '\0settings-estimate-test-poll') {
          return `export function usePoll(url, intervalMs) {
            const state = globalThis[${JSON.stringify(callsKey)}];
            state.calls.push([url, intervalMs]);
            return state.result;
          }`;
        }
      },
    }],
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => vite.close());
  t.after(() => { delete globalThis[callsKey]; });
  const { Settings } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  return { Settings, pollState };
}

const readComponent = (name) => fs.readFileSync(path.join(webRoot, 'src/components', name), 'utf8');

function mediaBlock(source, query) {
  const at = source.indexOf(`@media (${query})`);
  assert.notEqual(at, -1, `has ${query} media rule`);
  const open = source.indexOf('{', at);
  let depth = 1;
  for (let i = open + 1; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}' && --depth === 0) return source.slice(open + 1, i);
  }
  assert.fail(`unclosed ${query} media rule`);
}

test('Settings SSR combines Models with scoped workflow and web preferences, effective sources, and clear actions', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { Settings } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const html = renderToStaticMarkup(React.createElement(Settings, {
    webSettings: {
      global: { appearance: { theme: 'dark' }, refresh: { intervalSeconds: 15 } },
      project: { appearance: { startPage: 'runs' }, server: { open: false } },
      effective: {
        appearance: { theme: 'dark', startPage: 'runs' },
        refresh: { intervalSeconds: 15 },
        server: { port: 4200, open: false },
      },
      sources: {
        appearance: { theme: 'global', startPage: 'project' },
        refresh: { intervalSeconds: 'global' },
        server: { port: 'default', open: 'project' },
      },
    },
    workflowSettings: {
      global: { verify: { enabled: false }, memory: { autoInject: false, preferenceInjectionBudgetTokens: 32768 }, learningReview: { autoAccept: true } },
      project: { specs: { enabled: false }, memory: { autoInject: true, preferenceInjectionBudgetTokens: 8192 }, learningReview: { autoAccept: false } },
      effective: { specs: { enabled: false }, verify: { enabled: false }, memory: { autoInject: true, preferenceInjectionBudgetTokens: 8192 }, learningReview: { autoAccept: false } },
      sources: { specs: 'project', verify: 'global', memory: { autoInject: 'project', preferenceInjectionBudgetTokens: 'project' }, learningReview: { autoAccept: 'project' } },
    },
  }));

  assert.match(html, /<section class="[^"]*" aria-label="Settings">/);
  assert.match(html, /<h2 class="[^"]*">Settings<\/h2>/);
  assert.match(html, /<div class="[^"]*" role="tablist" aria-label="Settings sections">/);
  assert.match(html, /<button type="button" role="tab" id="settings-tab-models" data-tab-id="models" aria-controls="settings-panel-models" aria-selected="true" tabindex="0" class="[^"]*text-\[color:var\(--guarana\)\][^"]*">Models<\/button>/);
  assert.match(html, /<button type="button" role="tab" id="settings-tab-automation" data-tab-id="automation" aria-controls="settings-panel-automation" aria-selected="false" tabindex="-1" class="[^"]*">Automation<\/button>/);
  assert.match(html, /<button type="button" role="tab" id="settings-tab-dashboard" data-tab-id="dashboard" aria-controls="settings-panel-dashboard" aria-selected="false" tabindex="-1" class="[^"]*">Dashboard<\/button>/);
  assert.match(html, /<div id="settings-panel-models" role="tabpanel" aria-labelledby="settings-tab-models" tabindex="0"><p class="[^"]*" role="status">loading model settings…<\/p><\/div>/);
  assert.match(html, /<section id="settings-panel-automation" role="tabpanel" aria-labelledby="settings-tab-automation settings-workflow-title" tabindex="0" hidden="" class="border-t border-ink mt-\[1\.2rem\] pt-\[0\.7rem\]">[\s\S]*?<h3 id="settings-workflow-title">Workflow preferences<\/h3>/);
  assert.match(html, /<section id="settings-panel-dashboard" role="tabpanel" aria-labelledby="settings-tab-dashboard settings-web-title" tabindex="0" hidden="" class="border-t border-ink mt-\[1\.2rem\] pt-\[0\.7rem\]">[\s\S]*?<h3 id="settings-web-title">Web preferences<\/h3>/);
  assert.match(html, /loading model settings/);
  assert.match(html, /<h3 id="settings-workflow-title">Workflow preferences<\/h3>/);
  assert.match(html, /<h3 id="settings-web-title">Web preferences<\/h3>/);
  assert.match(html, /Workflow preference scope/);
  assert.match(html, /Web preference scope/);
  assert.match(html, /Editing Project changes this checkout only/);
  assert.match(html, /<label[^>]*for="settings-workflow-specs"[^>]*><span>Specs \+ worker-specs<\/span>/);
  assert.match(html, /<label[^>]*for="settings-workflow-verify"[^>]*><span>Independent verification<\/span>/);
  assert.match(html, /<select id="settings-workflow-memory-preferenceInjectionBudgetTokens"/);
  assert.match(html, /<option value="">Automatic \(unset\)<\/option>/);
  assert.match(html, /<option value="8192" selected="">Less \(8192\)<\/option>/);
  assert.match(html, /<option value="32768">Medium \(32768\)<\/option>/);
  assert.match(html, /<option value="65536">More \(65536\)<\/option>/);
  assert.match(html, /Current-project \+ Global preference injection budget \(tokens\)/);
  assert.match(html, /<label[^>]*for="settings-workflow-memory-autoInject"[^>]*><span>Automatically inject saved memory preferences<\/span>/);
  assert.match(html, /<label[^>]*for="settings-workflow-learning-review-autoAccept"[^>]*><span>Automatically accept learning-review proposals<\/span>/);
  assert.match(html, /id="settings-workflow-learning-review-autoAccept" type="checkbox"/);
  assert.match(html, /Enable post-task learning review/);
  assert.match(html, /Advisor consultation policy/);
  assert.match(html, /Maximum Advisor consultations per task/);
  assert.match(html, /id="settings-workflow-advisor-consultationPolicy"/);
  assert.match(html, /id="settings-workflow-advisor-maxConsultationsPerTask" type="number"/);
  assert.match(html, /Effective for selected project: disabled · Source: Project/);
  assert.match(html, /id="settings-workflow-memory-autoInject" type="checkbox"[^>]*checked=""/);
  assert.match(html, /Effective for selected project: enabled · Source: Project/);
  assert.match(html, /Spec files are not automatically injected either; consult only relevant records when needed/);
  assert.match(html, /Effective for selected project: 8192 tokens · Source: Project/);
  assert.match(html, /UTF-8 serialized byte length is compared with the token budget as an estimate/);
  assert.match(html, /Effective for selected project: disabled · Source: Project/);
  assert.match(html, /Effective for selected project: disabled · Source: Global/);
  assert.match(html, /id="settings-web-appearance-theme"/);
  assert.match(html, /id="settings-web-appearance-startPage"/);
  assert.match(html, /<option value="knowledge">Knowledge<\/option>/);
  assert.match(html, /id="settings-web-refresh-intervalSeconds"/);
  assert.match(html, /id="settings-web-server-port" type="number"/);
  assert.match(html, /id="settings-web-server-open" type="checkbox"/);
  assert.match(html, /Effective: Dark · Source: Global/);
  assert.match(html, /Effective: Runs · Source: Project/);
  assert.match(html, /Effective: 15 seconds · Source: Global/);
  assert.match(html, /Effective: 4200 · Source: Default/);
  assert.match(html, /Server port and auto-open changes apply on the next guarana web invocation/);
  assert.match(html, /Clear project override/);
  assert.match(html, /aria-label="Clear project override for Specs \+ worker-specs"/);
  assert.match(html, /aria-label="Clear project override for preference injection budget"/);
  assert.match(html, /aria-label="Clear project override for automatic memory preference injection"/);
  assert.match(html, /Clear project override/);
  assert.match(html, /aria-label="Clear project override for Start page"/);
  assert.match(html, /Save Project web preferences/);
  assert.doesNotMatch(html, /Save Global/);

  const css = fs.readFileSync(path.join(webRoot, 'src/tailwind.css'), 'utf8');
  assert.match(css, /:root\[data-theme='dark'\]\s*\{[^}]*--paper:\s*#18221E;[^}]*--ink:\s*#E4EDE8;[^}]*--rule:\s*#394941/s);
  assert.match(css, /:root\[data-theme='dark'\] \.mem-type--decision\s*\{[^}]*--mem-fill:\s*#27394c/s);
  assert.match(css, /:root\[data-theme='dark'\]\s*\{[^}]*--global-accent:\s*#74CDBD/s);
  const settingsSource = readComponent('Settings.tsx');
  const classesSource = fs.readFileSync(path.join(webRoot, 'src/components/settings/classes.ts'), 'utf8');
  assert.match(classesSource, /SETTINGS_TOGGLE_CLASS = '[^']*\[&_input:focus-visible\]:outline-offset-\[3px\]!/);
  assert.match(classesSource, /SETTINGS_FIELD_CLASS = '[^']*focus-visible:outline-offset-\[3px\]!/);
  assert.match(classesSource, /SETTINGS_FIELDS_CLASS = '[^']*grid-cols-\[repeat\(2,minmax\(0,1fr\)\)\]/);
  assert.match(settingsSource, /<section className="[^"]*\[overflow-wrap:anywhere\][^"]*" aria-label="Settings">|<section className="w-full max-w-\[76rem\][^"]*\[overflow-wrap:anywhere\]/);
  assert.match(settingsSource, /grid-cols-\[repeat\(3,minmax\(0,1fr\)\)\]/);
  assert.match(css, /:focus-visible\s*\{\s*outline:\s*2px solid var\(--guarana\);\s*outline-offset:\s*2px;?\s*\}/);
  assert.match(settingsSource, /\[&_\[role='tabpanel'\]\[hidden\]\]:hidden/);
  const viewportWidth = 375;
  assert.match(classesSource, /SETTINGS_FIELDS_CLASS = '[^']*\[@media\(max-width:480px\)\]:grid-cols-\[minmax\(0,1fr\)\]/);
  assert.match(classesSource, /SETTINGS_CONTROL_CLASS = '[^']*\[@media\(max-width:480px\)\]:grid-cols-\[minmax\(0,1fr\)_minmax\(7rem,0\.9fr\)\]/);
  assert.match(settingsSource, /\[@media\(max-width:480px\)\]:gap-\[0\.15rem\]/);
  assert.match(settingsSource, /\[@media\(max-width:480px\)\]:text-\[0\.64rem\]/);
});

test('Settings renders the workflow loading state without advanced settings when workflow data is unavailable', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { Settings } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const html = renderToStaticMarkup(React.createElement(Settings, { workflowSettings: null }));

  assert.match(html, /Loading workflow preferences…/);
  assert.doesNotMatch(html, /<summary>Advanced settings<\/summary>/);
});

test('Memory Recall presents simple modes and keeps advanced scoped settings and triggers collapsed', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { Settings } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const html = renderToStaticMarkup(React.createElement(Settings, {
    workflowSettings: {
      global: { memory: { autoInject: false, recall: { enabled: false, maxTokensPerTask: 3000, triggers: { fileAccess: false } } } },
      project: { memory: { recall: { maxTokensPerTask: 2000, triggers: { taskStart: false } } } },
      effective: { memory: { autoInject: false, recall: { enabled: false, strategy: 'semantic', embeddingProvider: 'openai-compatible', maxMemoriesPerEvent: 5, maxTokensPerInjection: 1500, maxTokensPerTask: 2000, minRelevance: 0.12, triggers: { taskStart: false, taskResume: true, fileAccess: false, toolError: true, workflowTransition: true, workerDispatch: true, implementationFailure: true, verificationFailure: true, contextCompaction: true } } } },
      sources: { memory: { autoInject: 'global', recall: { enabled: 'global', maxMemoriesPerEvent: 'default', maxTokensPerInjection: 'default', maxTokensPerTask: 'project', minRelevance: 'default', triggers: { taskStart: 'project', fileAccess: 'global' } } } },
    },
  }));
  assert.doesNotMatch(html, /Find useful project information during work/);
  assert.match(html, /<details><summary>Advanced settings<\/summary>/);
  assert.match(html, /<legend class="[^"]*">How should information be found\?<\/legend>/);
  assert.match(html, /<label class="[^"]*"><input type="radio" name="settings-memory-recall-mode"/);
  assert.match(html, /Find by words/);
  assert.match(html, /Find by meaning/);
  assert.match(html, /<option value="lexical"[^>]*>By words<\/option>[\s\S]*<option value="semantic"[^>]*>By meaning<\/option>[\s\S]*<option value="hybrid"[^>]*>Combined<\/option>/);
  assert.match(html, /<option value="ollama"[^>]*>On this computer<\/option>[\s\S]*<option value="openai-compatible"[^>]*>External service<\/option>/);
  assert.match(html, /<option value="rrf"[^>]*>Rank by position<\/option>/);
  assert.match(html, /role="status">Custom settings are active. Choose an option above to change them.<\/p>/);
  const visibleText = html.replace(/<[^>]*>/g, '');
  const simpleLabels = html.match(/<fieldset class="[^"]*"><legend class="[^"]*">How should information be found\?<\/legend>[\s\S]*?<\/fieldset>/)[0];
  assert.match(simpleLabels, /Find by words[\s\S]*Find by meaning/);
  assert.doesNotMatch(simpleLabels.replace(/<[^>]*>/g, ''), /[À-ÿ]|lexical|semantic|hybrid|ollama|openai|embedding|recall/i);
  assert.doesNotMatch(visibleText, /Lexical|Ollama|hybrid|OpenAI-compatible|embedding|Recall on|[À-ÿ]/);
  for (const title of ['Automatically find saved information', 'Results per event', 'Content limit per event', 'Content limit per task', 'Minimum relevance', 'Search method', 'Meaning search provider', 'Meaning search model', 'Candidates to compare', 'Minimum match score', 'Result ranking method', 'Search time limit (milliseconds)', 'Items per batch', 'Concurrent searches']) {
    assert.ok(html.includes(title), `visible title: ${title}`);
  }
  for (const title of ['At task start', 'When a task resumes', 'When a file is read', 'After a tool error', 'When a workflow step changes', 'When a worker is assigned', 'After an implementation failure', 'After a verification failure', 'When conversation history is shortened']) {
    assert.ok(html.includes(title), `visible trigger title: ${title}`);
  }
  for (const field of ['strategy', 'embeddingProvider', 'embeddingModel', 'candidateLimit', 'minSimilarity', 'fusion', 'timeoutMs', 'batchSize', 'concurrency']) {
    assert.match(html, new RegExp(`id="settings-workflow-memory-recall-${field}"`));
  }
  assert.match(html, /managed in Global settings and cannot be changed for this project/);
  assert.match(html, /External search sends project information to the configured address/);
  assert.match(html, /External search sends project information to the configured address/);
  assert.match(html, /These settings are managed in Global settings and cannot be changed for this project/);
  assert.doesNotMatch(visibleText, /GUARANA_EMBEDDING_API_KEY|Authorize remote embeddings|Embedding endpoint/);
  assert.doesNotMatch(html, /type="password"|API key/i);
  const css = fs.readFileSync(path.join(webRoot, 'src/tailwind.css'), 'utf8');
  const workflowSource = readComponent('settings/WorkflowPreferences.tsx');
  assert.match(workflowSource, /SETTINGS_MODE_CLASS = '[^']*grid-cols-\[repeat\(2,minmax\(0,1fr\)\)\][^']*\[@media\(max-width:480px\)\]:grid-cols-\[minmax\(0,1fr\)\]/);
  assert.match(workflowSource, /border-\[color:var\(--global-accent\)\] bg-hover/);
  assert.match(workflowSource, /\[&_input\]:accent-\[color:var\(--global-accent\)\]/);
  assert.match(workflowSource, /\[&_input:focus-visible\]:outline-offset-\[3px\]!/);
  assert.match(workflowSource, /focus-within:outline-2 focus-within:outline-offset-2/);
  for (const field of ['enabled', 'maxMemoriesPerEvent', 'maxTokensPerInjection', 'maxTokensPerTask', 'minRelevance']) {
    assert.match(html, new RegExp(`id="settings-workflow-memory-recall-${field}"`));
  }
  for (const trigger of ['taskStart', 'taskResume', 'fileAccess', 'toolError', 'workflowTransition', 'workerDispatch', 'implementationFailure', 'verificationFailure', 'contextCompaction']) {
    assert.match(html, new RegExp(`id="settings-workflow-memory-recall-triggers-${trigger}"`));
  }
  assert.match(html, /id="settings-workflow-memory-recall-enabled-source">Effective for selected project: disabled · Source: Global/);
  assert.match(html, /id="settings-workflow-memory-recall-timeoutMs" type="number"[^>]*value="500"/);
  assert.match(html, /id="settings-workflow-memory-recall-maxTokensPerTask-source">Effective for selected project: 2000 · Source: Project/);
  assert.match(html, /id="settings-workflow-memory-recall-triggers-fileAccess-source">Effective for selected project: disabled · Source: Global/);
  assert.match(html, /Clear project override for Content limit per task/);
  assert.match(html, /id="settings-workflow-memory-autoInject" type="checkbox"/);
});

test('recall mode choices preserve unrelated configuration, triggers, remote values, and project inheritance', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { setRecallMode } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const custom = { memory: { recall: { strategy: 'semantic', embeddingProvider: 'openai-compatible', embeddingModel: 'custom', timeoutMs: 900, triggers: { taskStart: false } }, embeddingEndpoint: 'https://private.invalid', remoteEmbeddingsAuthorized: true }, verify: { enabled: false } };
  assert.deepEqual(setRecallMode(custom, 'local'), { memory: { recall: { strategy: 'hybrid', embeddingProvider: 'ollama', embeddingModel: 'custom', timeoutMs: 900, triggers: { taskStart: false } }, embeddingEndpoint: 'https://private.invalid', remoteEmbeddingsAuthorized: true }, verify: { enabled: false } });
  assert.deepEqual(setRecallMode(custom, 'lexical'), { memory: { recall: { strategy: 'lexical', embeddingProvider: 'openai-compatible', embeddingModel: 'custom', timeoutMs: 900, triggers: { taskStart: false } }, embeddingEndpoint: 'https://private.invalid', remoteEmbeddingsAuthorized: true }, verify: { enabled: false } });
  assert.deepEqual(setRecallMode({ verify: { enabled: false } }, 'local'), { verify: { enabled: false }, memory: { recall: { strategy: 'hybrid', embeddingProvider: 'ollama' } } });
});

test('recall mode selection reflects inherited values, pending scope overrides, and custom configurations', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { recallModeState } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const inheritedGlobal = { memory: { recall: { strategy: 'hybrid', embeddingProvider: 'ollama' } } };
  assert.deepEqual(recallModeState('project', {}, inheritedGlobal, {}), { lexical: false, local: true, custom: false });

  const pendingProject = { memory: { recall: { strategy: 'lexical' } } };
  assert.deepEqual(recallModeState('project', pendingProject, inheritedGlobal, { memory: { recall: { strategy: 'hybrid', embeddingProvider: 'ollama' } } }), { lexical: true, local: false, custom: false });
  assert.deepEqual(recallModeState('project', { memory: { recall: { strategy: 'semantic', embeddingProvider: 'openai-compatible' } } }, inheritedGlobal, {}), { lexical: false, local: false, custom: true });
  assert.deepEqual(recallModeState('project', {}, {}, { memory: { recall: { strategy: 'unrecognized' } } }), { lexical: false, local: false, custom: true });
});

test('Recall field updates preserve other memory settings, clear only one override, and save through workflow API', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { clearRecallField, putScopedSettings, recallCheckboxUpdate, setRecallField } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const initial = { memory: { autoInject: false, preferenceInjectionBudgetTokens: 8192, recall: { enabled: true, triggers: { taskStart: true, fileAccess: false } } }, verify: { enabled: false } };
  const updated = setRecallField(initial, 'maxTokensPerTask', 2500);
  assert.deepEqual(updated, { memory: { autoInject: false, preferenceInjectionBudgetTokens: 8192, recall: { enabled: true, triggers: { taskStart: true, fileAccess: false }, maxTokensPerTask: 2500 } }, verify: { enabled: false } });
  assert.deepEqual(clearRecallField(updated, 'triggers.taskStart'), { memory: { autoInject: false, preferenceInjectionBudgetTokens: 8192, recall: { enabled: true, triggers: { fileAccess: false }, maxTokensPerTask: 2500 } }, verify: { enabled: false } });
  const deferred = recallCheckboxUpdate('triggers.taskResume', { currentTarget: { checked: false } });
  assert.deepEqual(deferred(updated).memory.recall.triggers, { taskStart: true, fileAccess: false, taskResume: false });
  const calls = [];
  await putScopedSettings('/api/workflow/settings', 'project', updated, async (url, options) => {
    calls.push({ url, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({}) };
  });
  assert.deepEqual(calls, [{ url: '/api/workflow/settings', body: { scope: 'project', settings: updated } }]);
});

test('preference budget selector renders Automatic fallback and preserves custom inherited values', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { Settings } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const automaticHtml = renderToStaticMarkup(React.createElement(Settings, {
    workflowSettings: {
      global: {},
      project: { verify: { enabled: false } },
      effective: { verify: { enabled: false } },
      sources: { verify: 'project' },
    },
  }));
  const html = renderToStaticMarkup(React.createElement(Settings, {
    workflowSettings: {
      global: { memory: { preferenceInjectionBudgetTokens: 6144 } },
      project: { verify: { enabled: false } },
      effective: { verify: { enabled: false }, memory: { preferenceInjectionBudgetTokens: 6144 } },
      sources: { verify: 'project', memory: { preferenceInjectionBudgetTokens: 'global' } },
    },
  }));

  assert.match(automaticHtml, /<option value="" selected="">Automatic \(unset\)<\/option>/);
  assert.match(automaticHtml, /id="settings-workflow-memory-autoInject" type="checkbox"[^>]*checked=""/);
  assert.match(automaticHtml, /id="settings-workflow-learning-review-autoAccept" type="checkbox"/);
  assert.match(automaticHtml, /Effective for selected project: disabled · Source: Default/);
  assert.match(automaticHtml, /Effective for selected project: enabled · Source: Default/);
  assert.match(automaticHtml, /Effective for selected project: model context when available · Source: Default/);
  assert.match(automaticHtml, /Complete preference records are injected in trust and priority order when they fit the budget; records that do not fit are omitted without truncation\./);
  assert.doesNotMatch(automaticHtml, /complete preference set is injected or omitted as a whole/i);
  assert.match(html, /<option value="6144" selected="">Custom \(6144\)<\/option>/);
  assert.match(html, /Effective for selected project: 6144 tokens · Source: Global/);
  assert.doesNotMatch(html, /id="settings-workflow-memory-preferenceInjectionBudgetTokens" type="number"/);
});

test('combined injection estimate renders the byte-based value and count without exposing record content', async (t) => {
  const { Settings, pollState } = await loadSettingsWithEstimate(t, {
    data: { candidateCount: 8, serializedBytes: 12345, text: 'private text', id: 'private-id' },
    error: null,
  });
  const html = renderToStaticMarkup(React.createElement(Settings, { workflowSettings: { global: {}, project: {}, effective: {}, sources: {} } }));

  assert.match(html, /Full injectable current-project \+ Global candidate set \(before budget fitting or session dedup\): approximately 12,345 UTF-8 bytes across 8 records \(byte estimate; not exact model tokenization\)\./);
  assert.doesNotMatch(html, /private text|private-id/);
  assert.deepEqual(pollState.calls, [['/api/memory/preference-estimate', 15000]]);
});

test('updated combined injection estimate appears beside the budget selector', async (t) => {
  const { Settings, pollState } = await loadSettingsWithEstimate(t, {
    data: { candidateCount: 3, serializedBytes: 1234 },
    error: null,
  });
  const props = { workflowSettings: { global: {}, project: {}, effective: {}, sources: {} } };
  const estimateA = 'Full injectable current-project + Global candidate set (before budget fitting or session dedup): approximately 1,234 UTF-8 bytes across 3 records (byte estimate; not exact model tokenization).';
  const initialHtml = renderToStaticMarkup(React.createElement(Settings, props));
  assert.ok(initialHtml.includes(estimateA), 'initial successful estimate A is rendered');

  pollState.result = { data: { candidateCount: 5, serializedBytes: 6789 }, error: null };
  const updatedHtml = renderToStaticMarkup(React.createElement(Settings, props));
  const estimateB = 'Full injectable current-project + Global candidate set (before budget fitting or session dedup): approximately 6,789 UTF-8 bytes across 5 records (byte estimate; not exact model tokenization).';
  assert.ok(updatedHtml.includes(estimateB), 'updated successful estimate B is rendered');
  assert.ok(!updatedHtml.includes(estimateA), 'stale successful estimate A is no longer rendered');

  const estimateRow = [...updatedHtml.matchAll(/<div class="grid grid-cols-\[minmax\(0,1fr\)_auto\][^"]*">([\s\S]*?)<\/div>/g)]
    .map(([, row]) => row)
    .find((row) => row.includes('id="settings-workflow-memory-preferenceInjectionBudgetTokens-estimate"'));
  assert.ok(estimateRow, 'estimate is inside a settings row');
  assert.ok(estimateRow.includes('id="settings-workflow-memory-preferenceInjectionBudgetTokens"'), 'budget selector shares the estimate settings row');
  assert.ok(estimateRow.includes('Current-project + Global preference injection budget (tokens)'), 'row identifies the shared preference injection budget selector');
  assert.ok(estimateRow.includes(estimateB), 'updated estimate is inside the selector settings row');
});

test('combined injection estimate shows loading and safe unavailable states', async (t) => {
  const { Settings, pollState } = await loadSettingsWithEstimate(t, { data: null, error: null });
  const props = { workflowSettings: { global: {}, project: {}, effective: {}, sources: {} } };
  const loadingHtml = renderToStaticMarkup(React.createElement(Settings, props));
  assert.match(loadingHtml, /role="status">Loading preference injection estimate…<\/p>/);

  pollState.result = { data: null, error: 'private backend detail' };
  const unavailableHtml = renderToStaticMarkup(React.createElement(Settings, props));
  assert.match(unavailableHtml, /role="alert">Preference injection estimate is unavailable right now\.<\/p>/);
  assert.doesNotMatch(unavailableHtml, /private backend detail/);
  assert.deepEqual(pollState.calls, [
    ['/api/memory/preference-estimate', 15000],
    ['/api/memory/preference-estimate', 15000],
  ]);
});

test('live refresh changes 5-second data polls while fixed configuration polls remain at 15 seconds', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { pollIntervalFor } = await vite.ssrLoadModule('/src/hooks/usePoll.ts');
  assert.equal(pollIntervalFor(5000, 15000), 15000);
  assert.equal(pollIntervalFor(5000, 30000), 30000);
  assert.equal(pollIntervalFor(15000, 30000), 15000);
});

test('scoped Settings requests send only the selected scope and clear helpers preserve other fields', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { clearWebField, clearWorkflowField, clearWorkflowBudgetField, clearWorkflowMemoryAutoInject, clearWorkflowLearningReviewAutoAccept, putScopedSettings, setWorkflowBudgetField, setWorkflowMemoryAutoInject, setWorkflowLearningReviewAutoAccept } = await vite.ssrLoadModule('/src/components/Settings.tsx');

  const calls = [];
  const request = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ global: {}, project: {}, effective: {}, sources: {} }) };
  };
  await putScopedSettings('/api/web/settings', 'global', { appearance: { theme: 'dark' } }, request);
  await putScopedSettings('/api/workflow/settings', 'project', clearWorkflowField({ specs: { enabled: false }, verify: { enabled: true } }, 'specs'), request);
  await putScopedSettings('/api/workflow/settings', 'project', setWorkflowBudgetField({ specs: { enabled: false } }, 2048), request);
  await putScopedSettings('/api/workflow/settings', 'project', clearWorkflowBudgetField({ memory: { preferenceInjectionBudgetTokens: 1024 }, verify: { enabled: false } }), request);
  await putScopedSettings('/api/web/settings', 'project', clearWebField({ appearance: { startPage: 'runs', theme: 'dark' }, server: { open: false } }, 'appearance', 'startPage'), request);
  await putScopedSettings('/api/workflow/settings', 'global', clearWorkflowBudgetField({ memory: { preferenceInjectionBudgetTokens: 4096 }, verify: { enabled: false } }), request);
  await putScopedSettings('/api/workflow/settings', 'project', setWorkflowMemoryAutoInject({ memory: { preferenceInjectionBudgetTokens: 2048 } }, false), request);
  await putScopedSettings('/api/workflow/settings', 'project', clearWorkflowMemoryAutoInject({ memory: { autoInject: false, preferenceInjectionBudgetTokens: 2048 }, verify: { enabled: false } }), request);
  await putScopedSettings('/api/workflow/settings', 'global', setWorkflowLearningReviewAutoAccept({}, true), request);
  await putScopedSettings('/api/workflow/settings', 'project', clearWorkflowLearningReviewAutoAccept({ learningReview: { autoAccept: false }, verify: { enabled: false } }), request);

  assert.equal(calls[0].url, '/api/web/settings');
  assert.equal(calls[1].url, '/api/workflow/settings');
  assert.equal(calls[2].url, '/api/workflow/settings');
  assert.equal(calls[3].url, '/api/workflow/settings');
  assert.equal(calls[4].url, '/api/web/settings');
  assert.equal(calls[5].url, '/api/workflow/settings');
  assert.equal(calls[6].url, '/api/workflow/settings');
  assert.equal(calls[7].url, '/api/workflow/settings');
  assert.equal(calls[8].url, '/api/workflow/settings');
  assert.equal(calls[9].url, '/api/workflow/settings');
  assert.deepEqual(calls.map(({ body }) => body), [
    { scope: 'global', settings: { appearance: { theme: 'dark' } } },
    { scope: 'project', settings: { verify: { enabled: true } } },
    { scope: 'project', settings: { specs: { enabled: false }, memory: { preferenceInjectionBudgetTokens: 2048 } } },
    { scope: 'project', settings: { verify: { enabled: false } } },
    { scope: 'project', settings: { appearance: { theme: 'dark' }, server: { open: false } } },
    { scope: 'global', settings: { verify: { enabled: false } } },
    { scope: 'project', settings: { memory: { preferenceInjectionBudgetTokens: 2048, autoInject: false } } },
    { scope: 'project', settings: { verify: { enabled: false }, memory: { preferenceInjectionBudgetTokens: 2048 } } },
    { scope: 'global', settings: { learningReview: { autoAccept: true } } },
    { scope: 'project', settings: { verify: { enabled: false } } },
  ]);
  assert.ok(calls.every(({ options }) => options.method === 'PUT'));
  assert.ok(calls.every(({ options }) => options.headers['Content-Type'] === 'application/json'));
});

test('workflow checkbox updates capture checked before the deferred state updater runs', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { workflowFieldUpdate } = await vite.ssrLoadModule('/src/components/Settings.tsx');

  let deferredUpdater;
  const setWorkflowDraft = (update) => { deferredUpdater = update; };
  const event = { currentTarget: { checked: true } };

  setWorkflowDraft(workflowFieldUpdate('verify', event));
  event.currentTarget = null;

  assert.deepEqual(deferredUpdater({ specs: { enabled: false } }), {
    specs: { enabled: false },
    verify: { enabled: true },
  });
});

test('learning-review and Advisor controls capture values before deferred state updaters run', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { scopedFieldUpdate } = await vite.ssrLoadModule('/src/components/Settings.tsx');

  for (const { section, field, currentTarget, expected } of [
    { section: 'learningReview', field: 'enabled', currentTarget: { type: 'checkbox', checked: true }, expected: true },
    { section: 'learningReview', field: 'autoAccept', currentTarget: { type: 'checkbox', checked: true }, expected: true },
    { section: 'advisor', field: 'consultationPolicy', currentTarget: { type: 'select-one', value: 'manual' }, expected: 'manual' },
  ]) {
    let deferredUpdater;
    const event = { currentTarget };
    deferredUpdater = scopedFieldUpdate(section, field, event);
    event.currentTarget = null;
    assert.equal(deferredUpdater({})[section][field], expected);
  }
});

test('memory auto-injection checkbox captures checked before the deferred state updater runs', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { workflowMemoryAutoInjectUpdate } = await vite.ssrLoadModule('/src/components/Settings.tsx');

  let deferredUpdater;
  const setWorkflowDraft = (update) => { deferredUpdater = update; };
  const event = { currentTarget: { checked: false } };

  setWorkflowDraft(workflowMemoryAutoInjectUpdate(event));
  event.currentTarget = null;

  assert.deepEqual(deferredUpdater({ memory: { preferenceInjectionBudgetTokens: 8192, autoInject: true } }), {
    memory: { preferenceInjectionBudgetTokens: 8192, autoInject: false },
  });
});

test('workflow budget updates capture value before the deferred state updater runs', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { workflowBudgetUpdate } = await vite.ssrLoadModule('/src/components/Settings.tsx');

  let deferredUpdater;
  const setWorkflowDraft = (update) => { deferredUpdater = update; };
  const event = { currentTarget: { value: '32768' } };

  setWorkflowDraft(workflowBudgetUpdate(event));
  event.currentTarget = null;

  assert.deepEqual(deferredUpdater({ specs: { enabled: false } }), {
    specs: { enabled: false },
    memory: { preferenceInjectionBudgetTokens: 32768 },
  });

  for (const value of [8192, 32768, 65536]) {
    const update = workflowBudgetUpdate({ currentTarget: { value: String(value) } });
    assert.deepEqual(update({}), { memory: { preferenceInjectionBudgetTokens: value } });
  }

  const automatic = workflowBudgetUpdate({ currentTarget: { value: '' } });
  assert.deepEqual(automatic({ memory: { preferenceInjectionBudgetTokens: 6144 } }), {});
});

test('Project Automatic budget save removes the override and restores the Global effective value and source', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { putScopedSettings, workflowBudgetUpdate } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-settings-budget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const settingsOptions = {
    directory: path.join(root, 'project'),
    env: { XDG_CONFIG_HOME: path.join(root, 'xdg') },
    home: path.join(root, 'home'),
  };
  writeWorkflowSettings('global', { memory: { preferenceInjectionBudgetTokens: 6144 } }, settingsOptions);

  const projectDraft = {
    specs: { enabled: false },
    verify: { enabled: true },
    memory: { preferenceInjectionBudgetTokens: 1024 },
  };
  const automaticUpdate = workflowBudgetUpdate({ currentTarget: { value: '' } });
  const automaticDraft = automaticUpdate(projectDraft);
  assert.deepEqual(automaticDraft, {
    specs: { enabled: false },
    verify: { enabled: true },
  });
  assert.equal(Object.hasOwn(automaticDraft, 'memory'), false);

  const calls = [];
  const request = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ url, options, body });
    writeWorkflowSettings(body.scope, body.settings, settingsOptions);
    return { ok: true, json: async () => readWorkflowSettings(settingsOptions) };
  };
  const saved = await putScopedSettings('/api/workflow/settings', 'project', automaticDraft, request);

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/workflow/settings');
  assert.equal(calls[0].body.scope, 'project');
  assert.deepEqual(calls[0].body.settings, { specs: { enabled: false }, verify: { enabled: true } });
  assert.equal(Object.hasOwn(saved.project, 'memory'), false);
  assert.equal(saved.effective.memory.preferenceInjectionBudgetTokens, 6144);
  assert.equal(saved.sources.memory.preferenceInjectionBudgetTokens, 'global');
});

test('Global Automatic budget save removes the setting and restores Default model-context behavior', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { putScopedSettings, workflowBudgetUpdate } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-settings-global-budget-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const settingsOptions = {
    directory: path.join(root, 'project'),
    env: { XDG_CONFIG_HOME: path.join(root, 'xdg') },
    home: path.join(root, 'home'),
  };
  writeWorkflowSettings('global', { verify: { enabled: false }, memory: { preferenceInjectionBudgetTokens: 6144 } }, settingsOptions);

  const automaticDraft = workflowBudgetUpdate({ currentTarget: { value: '' } })({
    verify: { enabled: false },
    memory: { preferenceInjectionBudgetTokens: 6144 },
  });
  assert.deepEqual(automaticDraft, { verify: { enabled: false } });

  const calls = [];
  const request = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push({ url, options, body });
    writeWorkflowSettings(body.scope, body.settings, settingsOptions);
    return { ok: true, json: async () => readWorkflowSettings(settingsOptions) };
  };
  const saved = await putScopedSettings('/api/workflow/settings', 'global', automaticDraft, request);
  const globalFile = path.join(settingsOptions.env.XDG_CONFIG_HOME, 'guarana', 'workflow.json');
  const persisted = fs.readFileSync(globalFile, 'utf8');

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/api/workflow/settings');
  assert.equal(calls[0].body.scope, 'global');
  assert.deepEqual(calls[0].body.settings, { verify: { enabled: false } });
  assert.equal(Object.hasOwn(saved.global.memory || {}, 'preferenceInjectionBudgetTokens'), false);
  assert.doesNotMatch(persisted, /preferenceInjectionBudgetTokens|6144/);
  assert.equal(saved.effective.memory.preferenceInjectionBudgetTokens, null);
  assert.equal(saved.sources.memory.preferenceInjectionBudgetTokens, 'default');
});
