import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import test from 'node:test';
import { fmtTs } from '../lib/format.ts';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const render = (element) => renderToStaticMarkup(element);
const STATES = ['idle', 'planning', 'building', 'coding', 'verifying', 'debugging', 'completed'];
const LABELS = ['Idle', 'Planning', 'Building', 'Coding', 'Verifying', 'Debugging', 'Completed'];

// Tailwind classes of the element whose opening tag contains `marker` (an attribute such as aria-label).
const classesOn = (html, marker) => {
  const element = html.match(new RegExp(`<[a-z0-9]+\\b[^>]*\\sclass="([^"]*)"[^>]*${marker}`));
  assert.ok(element, `renders element with ${marker}`);
  return element[1].split(' ');
};

// Tailwind classes of the element whose text content is exactly `text`.
const classesOfText = (html, text) => {
  const element = html.match(new RegExp(`<[a-z0-9]+\\b[^>]*\\sclass="([^"]*)"[^>]*>${text}<`));
  assert.ok(element, `renders element with text ${text}`);
  return element[1].split(' ');
};

const assertClasses = (classes, expected) => {
  for (const className of expected) assert.ok(classes.includes(className), `has class ${className}`);
};

test('Workflow SSR preserves phase semantics, selected transition evidence, task metadata, and responsive folio layout', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { Workflow } = await vite.ssrLoadModule('/src/components/Workflow.tsx');
  const renderWorkflow = (data) => render(React.createElement(Workflow, { data }));
  // Node labels are the only font-display spans inside the phase strip.
  const stripLabels = (html) => {
    const strip = html.match(/<ol class="[^"]*" aria-label="Workflow phases">(.*?)<\/ol>/s)[1];
    return [...strip.matchAll(/<span class="[^"]*font-display[^"]*">([^<]*)<\/span>/g)].map(([, label]) => label);
  };

  for (const [index, state] of STATES.entries()) {
    const html = renderWorkflow({ state, engine: 'ok' });
    assert.match(html, /<ol class="[^"]*" aria-label="Workflow phases">/);
    assert.deepEqual(stripLabels(html), LABELS);
    const currentButton = html.match(/<button(?=[^>]*aria-current="step")([^>]*)>(.*?)<\/button>/s);
    assert.ok(currentButton, `${state} has an aria-current step`);
    assert.match(currentButton[1], /aria-pressed="true"/);
    assert.match(currentButton[2], new RegExp(`font-display[^"]*">${LABELS[index]}</span>`));
    assert.match(html, new RegExp(`>Current phase</p><h3 class="[^"]*">${LABELS[index]}</h3>`));
  }

  const fixture = {
    state: 'coding', engine: 'ok', activeTask: 'Redesign the Workflow folio', skill: 'code',
    goal: 'Make the current task and phase easy to scan', condition: 'Focused Workflow test and dashboard build pass', updatedAt: 1700000000000,
    history: [
      { ts: 100, event: 'new_task', from: 'idle', to: 'planning', note: 'Unrelated transition' },
      { ts: 200, event: 'run_start', from: 'building', to: 'coding', note: 'Implementation began' },
      { ts: 300, event: 'code_complete', from: 'coding', to: 'verifying', note: 'Build is ready' },
      { ts: 400, event: 'verify_pass', from: 'verifying', to: 'completed', note: 'Unrelated later transition' },
    ],
  };
  const html = renderWorkflow(fixture);
  for (const field of [fixture.activeTask, 'guarana:code', fixture.goal, fixture.condition, fmtTs(fixture.updatedAt)]) {
    assert.ok(html.includes(field), `renders ${field}`);
  }
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /aria-live="polite"/);
  for (const transition of ['plan_complete', 'run_start', 'code_complete', 'verify_pass', 'debug_complete']) {
    assert.ok(html.includes(transition), `phase path includes ${transition}`);
  }
  assert.match(html, />Passed<\/span>/);
  assert.match(html, />Current<\/span>/);
  assert.match(html, />Upcoming<\/span>/);
  assert.match(html, /Transitions · Coding/);
  assert.match(html, /Selected phase: <strong class="[^"]*">Coding<\/strong> · 2 related transitions/);
  assert.match(html, /Parallel run: <strong class="[^"]*">no parallel run<\/strong>/);
  assert.match(html, /<span class="[^"]*">building<\/span><span aria-hidden="true">→<\/span><span class="[^"]*">coding<\/span>/);
  assert.match(html, /run_start/);
  assert.match(html, /Implementation began/);
  assert.match(html, /code_complete/);
  assert.match(html, /Build is ready/);
  assert.doesNotMatch(html, /Unrelated transition|Unrelated later transition/);
  const historyMarkup = html.slice(html.indexOf('Transitions · Coding'));
  assert.ok(historyMarkup.indexOf('code_complete') < historyMarkup.indexOf('run_start'), 'related transition history is newest first');

  const noEngine = renderWorkflow({ state: 'idle', engine: 'not-found' });
  assert.match(noEngine, /Orchestrator core not deployed/);
  assert.match(noEngine, /guarana plugin install --project/);
  assert.doesNotMatch(noEngine, /Workflow phases|Task details/);

  const css = fs.readFileSync(path.join(webRoot, 'src/tailwind.css'), 'utf8');
  const activityTriggerRule = css.match(/\.activity-more\s*>\s*summary\s*,\s*\.activity-secondary\s*>\s*summary\s*\{[^}]*\}/s)?.[0];
  assert.ok(activityTriggerRule, 'Activity disclosure trigger styles exist');
  assert.doesNotMatch(css, /\.activity-(?:more|secondary)\s+summary\s*\{/);

  // The phase strip is a 7-column grid that folds to 4 and then 2 columns on narrow screens.
  assertClasses(classesOn(html, 'aria-label="Workflow phases"'), [
    'grid-cols-[repeat(7,minmax(0,1fr))]',
    '[@media(max-width:840px)]:grid-cols-[repeat(4,minmax(0,1fr))]',
    '[@media(max-width:480px)]:grid-cols-[repeat(2,minmax(0,1fr))]',
  ]);
  assertClasses(classesOn(html, 'aria-label="Workflow evidence"'), [
    'grid-cols-[minmax(0,1.45fr)_minmax(0,0.85fr)]',
    '[@media(max-width:700px)]:grid-cols-[minmax(0,1fr)]',
  ]);
  assertClasses(classesOn(html, 'aria-label="Workflow state machine"'), ['min-w-0', '**:min-w-0']);
  assertClasses(classesOfText(html, 'Redesign the Workflow folio'), ['[overflow-wrap:anywhere]']);
  assertClasses(classesOfText(html, 'Implementation began'), ['[overflow-wrap:anywhere]', 'line-clamp-2']);
  assertClasses(classesOn(html, 'aria-current="step"'), ['focus-visible:outline-2', 'focus-visible:outline-offset-2']);
});

test('Workflow is a state monitor and does not expose preference editing controls', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { Workflow } = await vite.ssrLoadModule('/src/components/Workflow.tsx');
  const html = render(React.createElement(Workflow, { data: { state: 'idle', engine: 'not-found' } }));
  assert.match(html, /Orchestrator core not deployed/);
  assert.match(html, /Workflow state machine/);
  assert.doesNotMatch(html, /Specs \+ worker-specs|Independent verification|workflow\/settings|wf-pref-/);
  assertClasses(classesOn(html, 'aria-label="Workflow state machine"'), ['min-w-0']);
});

test('Workflow renders the current parallel DAG read-only with accessible null and unavailable states', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { Workflow } = await vite.ssrLoadModule('/src/components/Workflow.tsx');
  const renderWorkflow = (parallelRun) => render(React.createElement(Workflow, {
    data: { state: 'coding', parallelRun },
  }));

  const empty = renderWorkflow(null);
  assert.match(empty, /aria-label="Parallel subtasks"/);
  assert.match(empty, /role="status">No parallel DAG is bound to this workflow run\./);
  const unavailable = renderWorkflow({ status: 'unavailable', error: 'PRIVATE_RAW_ERROR_SENTINEL' });
  assert.match(unavailable, /role="status">Parallel DAG status unavailable\./);
  assert.doesNotMatch(unavailable, /PRIVATE_RAW_ERROR_SENTINEL/);

  const html = renderWorkflow({
    status: 'running', updatedAt: 1700000000000,
    ownedPaths: ['PRIVATE_OWNED_PATH_SENTINEL'], baseCommit: 'PRIVATE_BASE_COMMIT_SENTINEL',
    worktreePath: 'PRIVATE_WORKTREE_PATH_SENTINEL', evidence: ['PRIVATE_EVIDENCE_SENTINEL'],
    goal: 'PRIVATE_GOAL_SENTINEL', condition: 'PRIVATE_CONDITION_SENTINEL',
    prompt: 'PRIVATE_PROMPT_SENTINEL', workerOutput: 'PRIVATE_WORKER_OUTPUT_SENTINEL',
    tasks: [
      { id: 'read-root', mode: 'read-only', status: 'completed', dependsOn: [], ownedPaths: ['PRIVATE_TASK_PATH_SENTINEL'] },
      { id: 'code-child', mode: 'code', status: 'running', dependsOn: ['read-root'], baseCommit: 'PRIVATE_TASK_COMMIT_SENTINEL' },
    ],
  });
  const panelStart = html.search(/<section class="[^"]*" aria-label="Parallel subtasks">/);
  assert.notEqual(panelStart, -1);
  const panelEnd = html.indexOf('</section>', panelStart) + '</section>'.length;
  const panel = html.slice(panelStart, panelEnd);
  for (const value of [
    'running', 'read-root', 'code-child', 'read-only', 'completed', 'code', 'Dependencies',
    'PRIVATE_OWNED_PATH_SENTINEL', 'PRIVATE_BASE_COMMIT_SENTINEL', 'PRIVATE_WORKTREE_PATH_SENTINEL',
    'PRIVATE_EVIDENCE_SENTINEL', 'PRIVATE_GOAL_SENTINEL', 'PRIVATE_CONDITION_SENTINEL',
    'PRIVATE_PROMPT_SENTINEL', 'PRIVATE_WORKER_OUTPUT_SENTINEL', 'PRIVATE_TASK_PATH_SENTINEL',
    'PRIVATE_TASK_COMMIT_SENTINEL',
  ]) {
    if (value.startsWith('PRIVATE_')) assert.ok(!panel.includes(value), `panel omits ${value}`);
    else assert.ok(panel.includes(value), `panel renders ${value}`);
  }
  assert.match(panel, /<h3 class="[^"]*">Parallel subtasks<\/h3>/);
  assert.match(panel, /<dt class="[^"]*">Run status<\/dt>/);
  assert.match(panel, /<dt class="[^"]*">Updated<\/dt>/);
  assert.match(panel, /<ul class="[^"]*" aria-label="Dependencies of code-child"><li><code class="[^"]*">read-root<\/code><\/li><\/ul>/);
  assert.doesNotMatch(panel, /<button\b|<input\b|<form\b|retry|cancel|create/i);
  assertClasses(classesOn(panel, 'aria-label="Parallel run status"'), ['[@media(max-width:480px)]:grid-cols-[minmax(0,1fr)]']);
  assertClasses(classesOn(panel, 'aria-label="Parallel tasks"'), ['[@media(max-width:700px)]:grid-cols-[minmax(0,1fr)]']);
  assertClasses(classesOn(panel, 'aria-label="Parallel subtasks"'), ['min-w-0']);
  assertClasses(classesOfText(panel, 'read-root'), ['[overflow-wrap:anywhere]']);
  assert.match(panel, /<header class="[^"]*flex-wrap[^"]*"><h4/);
});

test('long task metadata and transition notes are compact by default with full values in keyboard disclosures', async (t) => {
  const vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  t.after(() => vite.close());
  const { Workflow } = await vite.ssrLoadModule('/src/components/Workflow.tsx');
  const goal = 'Long goal metadata '.repeat(80);
  const condition = 'Long acceptance condition '.repeat(80);
  const note = 'Transition explanation '.repeat(80);
  const html = render(React.createElement(Workflow, { data: {
    state: 'coding', goal, condition,
    history: [{ ts: 1, event: 'run_start', from: 'building', to: 'coding', note }],
  } }));
  assert.match(html, new RegExp(`<summary class="[^"]*">${goal}</summary>`));
  assert.match(html, new RegExp(`<summary class="[^"]*">${condition}</summary>`));
  assert.match(html, new RegExp(`<summary class="[^"]*">${note}</summary>`));
  assert.match(html, new RegExp(`<p class="[^"]*">${goal}</p>`));
  assert.match(html, new RegExp(`<p class="[^"]*">${condition}</p>`));
  assert.match(html, new RegExp(`<p class="[^"]*">${note}</p>`));
  assert.match(html, /<details class="[^"]*">/);
});
