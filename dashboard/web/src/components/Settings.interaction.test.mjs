import assert from 'node:assert/strict';
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import test from 'node:test';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Save buttons are identified by their visible label, not by a styling hook.
const findSaveButton = (root) => [...root.querySelectorAll('button')].find((button) => /^Save (Project|Global)\b/.test(button.textContent));

test('inherited Global recall mode renders locally and saves unchanged Project settings', async (t) => {
  const vite = await createServer({
    root: webRoot,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => vite.close());
  const { Settings } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost/',
  });
  const previous = new Map();
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'MutationObserver', 'IS_REACT_ACT_ENVIRONMENT']) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'MutationObserver']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
  }
  Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { configurable: true, value: true });
  const originalFetch = globalThis.fetch;
  const calls = [];
  const workflowSettings = {
    global: { memory: { recall: { strategy: 'hybrid', embeddingProvider: 'ollama', maxTokensPerTask: 2400 } } },
    project: { specs: { enabled: false } },
    effective: {
      specs: { enabled: false },
      memory: { recall: { strategy: 'hybrid', embeddingProvider: 'ollama', maxTokensPerTask: 2400 } },
    },
    sources: {
      specs: 'project',
      memory: { recall: { strategy: 'global', embeddingProvider: 'global', maxTokensPerTask: 'global' } },
    },
  };
  globalThis.fetch = async (url, options = {}) => {
    if (url === '/api/workflow/settings' && options.method === 'PUT') {
      calls.push(JSON.parse(options.body));
      return { ok: true, json: async () => workflowSettings };
    }
    return { ok: true, json: async () => ({}) };
  };
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    globalThis.fetch = originalFetch;
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  await act(async () => {
    root.render(React.createElement(Settings, { workflowSettings }));
  });
  const tab = [...document.querySelectorAll('[role="tab"]')].find((item) => item.textContent === 'Automation');
  await act(async () => tab.click());

  const panel = document.querySelector('#settings-panel-automation');
  const radios = [...panel.querySelectorAll('input[type="radio"][name="settings-memory-recall-mode"]')];
  const recallMode = radios[0].closest('fieldset');
  assert.equal(radios.length, 2);
  assert.equal(radios[0].type, 'radio');
  assert.equal(radios[1].type, 'radio');
  assert.equal(radios[0].name, radios[1].name);
  assert.match(radios[0].closest('label').className, /bg-paper/);
  assert.match(radios[1].closest('label').className, /bg-hover/);
  const verifyPreference = panel.querySelector('#settings-workflow-specs');
  assert.ok(recallMode.compareDocumentPosition(verifyPreference) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(radios[0].checked, false);
  assert.equal(radios[1].checked, true);
  assert.match(radios[0].closest('label').textContent, /Find by words/);
  assert.match(radios[1].closest('label').textContent, /Find by meaning/);
  assert.doesNotMatch(panel.textContent, /Custom settings are active. Choose an option above to change them./);
  const advanced = panel.querySelector('details');
  assert.equal(advanced.open, false);
  const preferenceBudget = panel.querySelector('#settings-workflow-memory-preferenceInjectionBudgetTokens');
  const budgetNote = panel.querySelector('#settings-workflow-budget-note');
  const memoryNote = panel.querySelector('#settings-workflow-memory-note');
  const saveButton = findSaveButton(panel);
  assert.ok(preferenceBudget.compareDocumentPosition(advanced) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  for (const preceding of [budgetNote, memoryNote, saveButton]) {
    assert.ok(preceding.compareDocumentPosition(advanced) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING);
  }
  assert.equal(panel.lastElementChild, advanced);
  assert.equal(advanced.querySelector('fieldset').disabled, false);
  const maxTokens = panel.querySelector('#settings-workflow-memory-recall-maxTokensPerTask');
  assert.equal(maxTokens.value, '2400');
  assert.match(panel.querySelector('#settings-workflow-memory-recall-maxTokensPerTask-source').textContent, /Source: Global/);
  await act(async () => advanced.querySelector('summary').click());
  assert.equal(advanced.open, true);
  await act(async () => advanced.querySelector('summary').click());
  assert.equal(advanced.open, false);

  await act(async () => findSaveButton(panel).click());
  assert.deepEqual(calls, [{ scope: 'project', settings: workflowSettings.project }]);
});

test('recall mode controls interact without disclosure side effects and save only scoped mode changes', async (t) => {
  const vite = await createServer({
    root: webRoot,
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => vite.close());
  const { Settings } = await vite.ssrLoadModule('/src/components/Settings.tsx');
  const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: 'http://localhost/',
  });
  const previous = new Map();
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'MutationObserver', 'IS_REACT_ACT_ENVIRONMENT']) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }
  for (const key of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'MutationObserver']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
  }
  Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { configurable: true, value: true });
  const originalFetch = globalThis.fetch;
  const calls = [];
  const remoteMemory = {
    recall: {
      enabled: true,
      maxMemoriesPerEvent: 7,
      maxTokensPerInjection: 1700,
      maxTokensPerTask: 2800,
      minRelevance: 0.2,
      strategy: 'semantic',
      embeddingProvider: 'openai-compatible',
      embeddingModel: 'custom-embedder',
      candidateLimit: 31,
      minSimilarity: 0.7,
      fusion: 'rrf',
      timeoutMs: 900,
      batchSize: 4,
      concurrency: 2,
      triggers: { taskStart: false, fileAccess: true },
    },
    embeddingEndpoint: 'https://embeddings.example.invalid',
    remoteEmbeddingsAuthorized: true,
  };
  const workflowSettings = {
    global: { memory: remoteMemory, verify: { enabled: false } },
    project: { memory: { recall: { triggers: { taskResume: false }, maxTokensPerTask: 2300 } }, specs: { enabled: false } },
    effective: { memory: remoteMemory, verify: { enabled: false }, specs: { enabled: false } },
    sources: {},
  };
  globalThis.fetch = async (url, options = {}) => {
    if (url === '/api/workflow/settings' && options.method === 'PUT') {
      const body = JSON.parse(options.body);
      calls.push(body);
      return { ok: true, json: async () => workflowSettings };
    }
    return { ok: true, json: async () => ({}) };
  };
  const root = createRoot(document.getElementById('root'));
  t.after(async () => {
    await act(async () => root.unmount());
    dom.window.close();
    globalThis.fetch = originalFetch;
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });

  await act(async () => {
    root.render(React.createElement(Settings, { workflowSettings }));
  });
  const tab = [...document.querySelectorAll('[role="tab"]')].find((item) => item.textContent === 'Automation');
  await act(async () => tab.click());

  const radios = [...document.querySelectorAll('input[type="radio"][name="settings-memory-recall-mode"]')];
  assert.equal(radios.length, 2);
  assert.equal(radios[0].checked, false);
  assert.equal(radios[1].checked, false);
  assert.match(document.querySelector('#settings-panel-automation').textContent, /Custom settings are active. Choose an option above to change them./);
  const details = document.querySelector('#settings-panel-automation details');
  assert.equal(details.open, false);
  await act(async () => details.querySelector('summary').click());
  assert.equal(details.open, true);
  await act(async () => details.querySelector('summary').click());
  assert.equal(details.open, false);
  assert.equal(radios[0].checked, false);
  assert.equal(radios[1].checked, false);
  assert.equal(document.querySelector('#settings-workflow-memory-recall-timeoutMs').value, '900');
  await act(async () => findSaveButton(document).click());
  assert.deepEqual(calls[0], { scope: 'project', settings: workflowSettings.project });

  const projectRadios = [...document.querySelectorAll('input[type="radio"][name="settings-memory-recall-mode"]')];
  await act(async () => projectRadios[1].click());
  assert.equal(projectRadios[1].checked, true);
  assert.equal(projectRadios[0].checked, false);
  assert.match(projectRadios[1].closest('label').className, /bg-hover/);
  assert.doesNotMatch(projectRadios[0].closest('label').className, /bg-hover/);
  assert.equal(document.querySelector('#settings-workflow-remote-authorized'), null);
  assert.equal(document.querySelector('#settings-workflow-embedding-endpoint'), null);
  assert.equal(document.querySelector('[type="password"]'), null);
  await act(async () => findSaveButton(document).click());
  assert.equal(calls[1].scope, 'project');
  assert.deepEqual(calls[1].settings, {
    ...workflowSettings.project,
    memory: {
      ...workflowSettings.project.memory,
      recall: {
        ...workflowSettings.project.memory.recall,
        strategy: 'hybrid',
        embeddingProvider: 'ollama',
      },
    },
  });
  assert.equal(JSON.stringify(calls[1]).includes('embeddingEndpoint'), false);
  assert.equal(JSON.stringify(calls[1]).includes('remoteEmbeddingsAuthorized'), false);

  const scope = document.querySelector('#settings-panel-automation label select');
  await act(async () => {
    scope.value = 'global';
    scope.dispatchEvent(new dom.window.Event('change', { bubbles: true }));
  });
  assert.equal(document.querySelector('#settings-workflow-remote-authorized').checked, true);
  assert.equal(document.querySelector('#settings-workflow-embedding-endpoint').value, remoteMemory.embeddingEndpoint);
  assert.match(document.querySelector('label[for="settings-workflow-remote-authorized"]').textContent, /Allow external search/);
  assert.match(document.querySelector('label[for="settings-workflow-embedding-endpoint"]').textContent, /Search service address/);
  const globalRadios = [...document.querySelectorAll('input[type="radio"][name="settings-memory-recall-mode"]')];
  await act(async () => globalRadios[0].click());
  assert.equal(globalRadios[0].checked, true);
  assert.equal(globalRadios[1].checked, false);
  await act(async () => findSaveButton(document).click());
  assert.equal(calls[2].scope, 'global');
  assert.deepEqual(calls[2].settings, {
    memory: { ...remoteMemory, recall: { ...remoteMemory.recall, strategy: 'lexical' } },
    verify: { enabled: false },
  });
});
