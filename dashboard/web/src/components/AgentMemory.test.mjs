import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import { after, before, test } from 'node:test';

const webRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AGENT_MEMORY_SOURCE_FILES = [
  'AgentMemory.tsx',
  'agent-memory/constants.ts', 'agent-memory/guards.ts', 'agent-memory/types.ts', 'agent-memory/timeline.ts',
  'agent-memory/safety.ts', 'agent-memory/icons.tsx', 'agent-memory/executionProjection.ts',
  'agent-memory/memoryProjection.ts', 'agent-memory/ExecutionGraph.tsx', 'agent-memory/MemoryPanels.tsx',
];
// The component is split across these modules; source-text assertions apply to the whole set.
const readAgentMemorySource = async () => (await Promise.all(AGENT_MEMORY_SOURCE_FILES.map((file) => readFile(new URL(`./${file}`, import.meta.url), 'utf8')))).join('\n');
let vite;
let projectAgentMemoryMap;
let projectExecutionGraph;
let projectObservedMemoryRelations;
let projectMemoryRecalls;
let recallProviderLabel;
let sessionLastObserved;
let visibleRecentRuns;
let sessionDateTime;
let projectSessionInteractions;
let projectWorkerInteraction;
let observeAgentMemoryEvents;
let executionGraphState;
let executionActivityIcon;
let projectExecutionScaffold;
let ExecutionGraph;
let ExecutionManager;
let ExecutionActivityFlow;
let formatExecutionDuration;
let projectOperationalEvents;
let operationalEventLabel;
let managerModelLabel;
let AgentMemory;
let SubagentGroups;
let RecentSessionHistory;
let MemoryContextContent;
let MemoryRecallContent;

before(async () => {
  vite = await createServer({ root: webRoot, server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true, include: [] } });
  ({ projectAgentMemoryMap, projectExecutionGraph, projectObservedMemoryRelations, projectMemoryRecalls, recallProviderLabel, sessionLastObserved, visibleRecentRuns, sessionDateTime, projectSessionInteractions, projectWorkerInteraction, observeAgentMemoryEvents, executionGraphState, executionActivityIcon, projectExecutionScaffold, ExecutionGraph, ExecutionManager, ExecutionActivityFlow, formatExecutionDuration, projectOperationalEvents, operationalEventLabel, managerModelLabel, AgentMemory, SubagentGroups, RecentSessionHistory, MemoryContextContent, MemoryRecallContent } = await vite.ssrLoadModule('/src/components/AgentMemory.tsx'));
});
after(async () => vite?.close());

const renderExecutionGraph = (execution, recalls = []) => renderToStaticMarkup(createElement(ExecutionGraph, {
  execution,
  graphState: execution.state,
  recalls,
}));
const renderExecutionManager = (managers, projectName) => renderToStaticMarkup(createElement(ExecutionManager, { managers, projectName }));

test('map projection contains observed parent and injection links, distinguishes stored nodes, and keeps supplied graph edges', () => {
  const root = { sessionID: 'private-root', status: 'running' };
  const child = { sessionID: 'private-child', parentSessionID: 'private-root', status: 'busy' };
  const memory = { id: 'private-memory', scope: 'project', type: 'decision' };
  const edge = { from: 'private-memory', to: 'other-memory', rel: 'depends-on' };
  const result = projectAgentMemoryMap([root, child], [
    { sessionID: root.sessionID, memories: [memory] },
    { sessionID: 'unobserved-session', memories: [{ id: 'phantom', type: 'bug' }] },
  ], [memory, { id: 'stored-memory', scope: 'global', type: 'bug' }], [edge, { from: 'made-up', to: '' }]);

  assert.equal(result.nodes.length, 5);
  assert.deepEqual(result.injectionLinks, [{ from: 'session:private-root', to: 'memory:project:private-memory' }]);
  assert.deepEqual(result.sessionLinks, [{ from: 'session:private-root', to: 'session:private-child' }]);
  assert.equal(result.nodes.find((node) => node.key === 'project:private-memory').injected, true);
  assert.equal(result.nodes.find((node) => node.key === 'global:stored-memory').injected, false);
  assert.deepEqual(result.memoryEdges, [edge]);
  const publicLabels = result.nodes.map((node) => node.kind === 'session' ? node.run.status : `${node.node.type || 'Memory'} memory · ${node.node.scope}`);
  assert.equal(publicLabels.some((label) => /private-root|private-child|private-memory|phantom/.test(label)), false);
  assert.equal(publicLabels.some((label) => /prompt|reasoning|task/i.test(label)), false);
});

test('recall provider label truthfully reflects the projected event identity', () => {
  const projectedEvent = { ts: 1_700_000_000_000, event: 'taskStart', candidateSources: {}, selected: 0, injected: 0, discarded: 0 };
  assert.equal(recallProviderLabel(projectedEvent), 'Provider identity not reported');
  assert.equal(recallProviderLabel({ ...projectedEvent, provider: 'ollama' }), 'Provider ollama');
});

test('recall projection keeps only allowlisted role and trigger, leaving historical events unattributed', () => {
  const projected = projectMemoryRecalls([
    {
      workerRole: 'Code',
      event: 'workerDispatch,taskResume,PRIVATE_TRIGGER',
      fallbackReason: 'provider_cooldown',
      providerHealth: 'available',
      retrievalLatencyMs: 12,
      sessionID: 'PRIVATE_SESSION',
      prompt: 'PRIVATE_PROMPT',
    },
    { event: 'contextCompaction', fallbackReason: 'semantic_unavailable' },
    { workerRole: 'Specs', event: 'PRIVATE_TRIGGER', fallbackReason: 'provider_unavailable' },
    null,
  ]);

  assert.deepEqual(projected, [
    { workerRole: 'Code', trigger: 'workerDispatch, taskResume' },
    { workerRole: null, trigger: 'contextCompaction' },
    { workerRole: 'Specs', trigger: null },
  ]);
  assert.doesNotMatch(JSON.stringify(projected), /PRIVATE_|provider_cooldown|provider_unavailable|semantic_unavailable|available|Latency|prompt/i);
});

test('interaction projection requires exact session match and allowlists display fields', () => {
  const runs = [{ sessionID: 'exact', status: 'created' }];
  const events = [
    { sessionID: 'exact', ts: 12, type: 'tool', tool: 'read', ok: true, prompt: 'secret prompt', args: ['private'], output: 'secret' },
    { sessionID: 'different', ts: 13, type: 'tool', tool: 'grep', ok: true },
    { sessionID: 'exact', ts: 14, type: 'tool', tool: 'token-password', error: 'secret' },
  ];
  const result = projectSessionInteractions(events, runs);
  assert.deepEqual(result, [
    { sessionID: 'exact', agent: 'Agent session', ts: 14, type: 'tool', tool: 'Tool', status: 'observed' },
    { sessionID: 'exact', agent: 'Agent session', ts: 12, type: 'tool', tool: 'read', ok: true, status: 'observed' },
  ]);
  assert.equal(JSON.stringify(result).includes('secret'), false);
  assert.equal(projectWorkerInteraction({ ts: 1, type: 'tool', tool: 'grep', ok: false, error: 'private' }).tool, 'grep');
  assert.equal(projectWorkerInteraction({ ts: 1, type: 'error', error: 'private' }), null);
});

test('tool execution projections preserve running and error status with exact-session matching and observed timestamps', () => {
  const events = ['running', 'completed', 'error'].map((status, index) => ({
    sessionID: 'exact',
    ts: 100 + index,
    type: 'tool-execution',
    tool: `safe_tool_${index}`,
    status,
    ok: false,
    args: 'PRIVATE_ARGS',
    output: 'PRIVATE_OUTPUT',
  }));
  events.push({ ...events[0], sessionID: 'exact-suffix', ts: 200, tool: 'wrong_session' });
  const projected = projectSessionInteractions(events, [{ sessionID: 'exact' }]);
  assert.deepEqual(projected.map(({ ts, tool, status, ok }) => ({ ts, tool, status, ok })), [
    { ts: 102, tool: 'safe_tool_2', status: 'error', ok: undefined },
    { ts: 101, tool: 'safe_tool_1', status: 'used', ok: undefined },
    { ts: 100, tool: 'safe_tool_0', status: 'running', ok: undefined },
  ]);
  for (const event of events.slice(0, 3)) {
    assert.deepEqual(projectWorkerInteraction(event), {
      type: 'tool-execution',
      ts: event.ts,
      status: event.status === 'running' || event.status === 'error' ? event.status : 'used',
      tool: event.tool,
    });
  }
  assert.equal(JSON.stringify(projected).includes('wrong_session'), false);
  assert.doesNotMatch(JSON.stringify(projected), /PRIVATE_/);
});

test('skill activity projection validates only the named skill and excludes private payload fields', () => {
  const skillEvent = {
    sessionID: 'exact',
    ts: 3,
    type: 'skill-execution',
    skill: 'git-release',
    status: 'running',
    args: { id: 'PRIVATE_ARGS' },
    body: 'PRIVATE_BODY',
    prompt: 'PRIVATE_PROMPT',
    output: 'PRIVATE_OUTPUT',
  };
  const projected = projectSessionInteractions([skillEvent, { ...skillEvent, skill: '../unsafe' }], [{ sessionID: 'exact' }]);
  assert.deepEqual(projected, [{
    sessionID: 'exact',
    agent: 'Agent session',
    ts: 3,
    type: 'skill-execution',
    skill: 'git-release',
    status: 'running',
  }]);
  assert.deepEqual(projectWorkerInteraction(skillEvent), {
    type: 'skill-execution', ts: 3, status: 'running', skill: 'git-release',
  });
  assert.equal(projectWorkerInteraction({ ...skillEvent, skill: 'api_key-secret' }), null);
  assert.doesNotMatch(JSON.stringify(projected), /PRIVATE_|unsafe/);
});

test('execution graph keeps safe skill metadata and omits individual tool data', () => {
  const graph = projectExecutionGraph([
    { key: 'opaque-a', agent: 'worker-code', status: 'busy', activity: [
      { sessionID: 'PRIVATE_SESSION', ts: 12, type: 'tool-execution', tool: 'read_file', status: 'running', prompt: 'PRIVATE_PROMPT', args: 'PRIVATE_ARGS' },
      { ts: 13, type: 'skill-execution', skill: 'git-release', status: 'completed', output: 'PRIVATE_OUTPUT' },
      { ts: 14, type: 'skill-execution', skill: '../unsafe', status: 'running' },
      { ts: 15, type: 'tool-execution', tool: 'bash', status: 'completed' },
      { ts: 16, type: 'tool', tool: 'skill', status: 'ok' },
    ] },
    { key: 'opaque-b', agent: 'unlisted-agent', status: 'running', activity: [{ ts: 17, type: 'tool-execution', tool: 'unobserved', status: 'running' }] },
    { key: 'opaque-c', agent: 'api_key', status: 'busy', activity: [{ ts: 14, type: 'secret-event', error: 'PRIVATE_ERROR' }] },
  ]);

  assert.deepEqual(graph.edges, []);
  assert.deepEqual(graph.roleSlots[0].skills, ['git-release']);
  assert.deepEqual(graph.workers[0].activity, { ts: 16 });
  assert.equal(graph.otherWorkers.length, 0);
  assert.equal(graph.roleSlots[0].active, true);
  assert.equal(JSON.stringify(graph).includes('PRIVATE_'), false);
  assert.equal(JSON.stringify(graph).includes('unsafe'), false);
  assert.equal(JSON.stringify(graph).includes('read_file'), false);
  assert.equal(JSON.stringify(graph).includes('bash'), false);
  assert.equal(JSON.stringify(graph).includes('unobserved'), false);
  assert.equal(projectExecutionGraph([{
    key: 'opaque-invalid-tool',
    agent: 'worker-code',
    activity: [{ ts: 18, type: 'tool-execution', tool: 'api_key=private', status: 'running' }],
  }]).edges.length, 0);
});

test('execution graph retains only safe observed skills and tool timestamps', () => {
  const graph = projectExecutionGraph([{
    key: 'private-worker',
    agent: 'worker-code',
    activity: [
      { ts: 12, type: 'tool-execution', tool: 'earlier', status: 'running', output: 'PRIVATE_OUTPUT' },
      { ts: 16, type: 'tool-execution', tool: 'earlier', status: 'completed', prompt: 'PRIVATE_PROMPT' },
      { ts: 17, type: 'tool', tool: 'skill', status: 'ok' },
      { ts: 18, type: 'skill-execution', skill: 'document-skill', status: 'running', body: 'PRIVATE_BODY' },
    ],
  }]);

  assert.deepEqual(graph.workers[0].skills, ['document-skill']);
  assert.deepEqual(graph.workers[0].activity, { ts: 18 });
  assert.deepEqual(graph.edges, []);
  assert.equal(JSON.stringify(graph).includes('PRIVATE_'), false);
  assert.equal(JSON.stringify(graph).includes('earlier'), false);
});

test('worker activation highlights only the exact newly observed worker after hydration', async () => {
  const source = await readAgentMemorySource();
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const attached = (key, ts) => [{ key, agent: 'worker-code', status: 'busy', activity: [{ ts, type: 'tool-execution', tool: 'read', status: 'running' }] }];
  const first = attached('opaque-a', 10);
  const safeFirst = [{ key: 'opaque-a', event: projectWorkerInteraction(first[0].activity[0]) }];
  const initial = observeAgentMemoryEvents(null, 'worker:opaque-a:10:tool-execution:read:undefined', true, [], safeFirst);
  const baseline = initial.baseline;
  assert.deepEqual(initial.workerKeys, []);
  const changed = attached('opaque-b', 11);
  const safeChanged = [{ key: 'opaque-b', event: projectWorkerInteraction(changed[0].activity[0]) }];
  const observed = observeAgentMemoryEvents(baseline, 'worker:opaque-b:11:tool-execution:read:undefined', true, [], safeChanged);
  const graph = projectExecutionGraph([...first, ...changed], new Set(observed.workerKeys));

  assert.deepEqual(observed.workerKeys, ['opaque-b']);
  assert.deepEqual(graph.workers.map(({ key, highlighted }) => [key, highlighted]), [['opaque-a', false], ['opaque-b', true]]);
  assert.match(source, /worker\.highlighted \? ' has-new-event' : ''/);
  assert.match(source, /slot\.active \? ' is-active' : ''/);
  assert.match(css, /\.agent-role-slot-tile\.is-active\s*\{[^}]*border:2px solid var\(--am-green\)/);
  assert.doesNotMatch(css, /\.agent-graph-activity/);
  assert.match(css, /\.agent-subagent-list li\.has-new-event\s*\{[^}]*border:2px solid var\(--am-amber\)/);
});

test('observed memory relationships require both actual endpoints and do not expose IDs', () => {
  const nodes = [
    { id: 'private-project-id', scope: 'project', type: 'decision' },
    { id: 'private-global-id', scope: 'global', type: 'bug' },
  ];
  const relations = projectObservedMemoryRelations(nodes, [
    { from: 'private-project-id', to: 'private-global-id' },
    { from: 'private-project-id', to: 'not-observed' },
  ]);
  assert.deepEqual(relations, [{ from: 'Project decision', to: 'Global bug' }]);
  assert.equal(JSON.stringify(relations).includes('private-'), false);
});

test('initial event hydration never pulses historical entries regardless of summary/event ordering', () => {
  const historical = [{ sessionID: 'session-a', ts: 10, type: 'tool', tool: 'read', ok: true }];
  const signature = 'session:session-a:10:tool:read:true';
  for (const order of [['summary', 'events'], ['events', 'summary']]) {
    let baseline = null;
    let result = observeAgentMemoryEvents(baseline, '', false, [], []);
    baseline = result.baseline;
    assert.deepEqual(result.sessionKeys, []);
    if (order[0] === 'events') {
      result = observeAgentMemoryEvents(baseline, signature, false, historical, []);
      baseline = result.baseline;
      assert.deepEqual(result.sessionKeys, []);
    }
    result = observeAgentMemoryEvents(baseline, signature, true, historical, []);
    baseline = result.baseline;
    assert.deepEqual(result.sessionKeys, []);
    const unrelated = [{ sessionID: 'session-b', ts: 11, type: 'tool', tool: 'grep', ok: true }];
    result = observeAgentMemoryEvents(baseline, `${signature}|session:session-b:11:tool:grep:true`, true, [...historical, ...unrelated], []);
    assert.deepEqual(result.sessionKeys, ['session-b']);
    assert.equal(result.sessionKeys.includes('session-a'), false);
  }
});

test('App marks events ready only after the latest summary query has a matching event result', async () => {
  const source = await readFile(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.match(source, /eventsReady=\{!recentIDs \|\| Boolean\(recentEvents\.lastUpdated && summary\.lastUpdated && recentEvents\.lastUpdated >= summary\.lastUpdated\)\}/);
  assert.match(source, /eventQueryKey=\{recentIDs\}/);
});

test('event readiness defers baseline until the current fetch, and worker pulses remain exact', () => {
  const historical = 'session:session-a:10:tool:read:true';
  assert.deepEqual(observeAgentMemoryEvents(null, historical, false, [], []), {
    baseline: null, sessionKeys: [], workerKeys: [],
  });
  const baseline = observeAgentMemoryEvents(null, historical, true, [], []);
  assert.deepEqual(baseline.sessionKeys, []);
  const nextWorkers = [{ key: 'worker-b', event: { ts: 12, type: 'tool', tool: 'read', ok: true } }];
  const nextSignature = `${historical}|worker:worker-b:12:tool:read:true`;
  assert.deepEqual(observeAgentMemoryEvents(baseline.baseline, nextSignature, true, [], nextWorkers), {
    baseline: { queryKey: '', signature: nextSignature }, sessionKeys: [], workerKeys: ['worker-b'],
  });
});

test('query changes rebaseline historical session events, then pulse only exact new-session events when ready', () => {
  const oldEvents = [{ sessionID: 'old', ts: 10, type: 'tool', tool: 'read', ok: true }];
  const oldSignature = 'session:old:10:tool:read:true';
  let baseline = observeAgentMemoryEvents(null, oldSignature, true, oldEvents, [], 'old').baseline;
  const historical = [{ sessionID: 'new', ts: 20, type: 'tool', tool: 'grep', ok: true }];
  const historicalSignature = 'session:new:20:tool:grep:true';
  assert.deepEqual(observeAgentMemoryEvents(baseline, historicalSignature, false, historical, [], 'new'), {
    baseline, sessionKeys: [], workerKeys: [],
  });
  const rebaseline = observeAgentMemoryEvents(baseline, historicalSignature, true, historical, [], 'new');
  assert.deepEqual(rebaseline.sessionKeys, []);
  baseline = rebaseline.baseline;
  const later = [...historical, { sessionID: 'new', ts: 21, type: 'tool', tool: 'read', ok: true }];
  const changed = observeAgentMemoryEvents(baseline, `${historicalSignature}|session:new:21:tool:read:true`, true, later, [], 'new');
  assert.deepEqual(changed.sessionKeys, ['new']);
});

test('query changes preserve pulses for genuinely changed worker signatures', () => {
  const initial = [{ key: 'worker-a', event: { ts: 1, type: 'tool', tool: 'read', ok: true } }];
  const baseline = observeAgentMemoryEvents(null, 'worker:worker-a:1:tool:read:true', true, [], initial, 'old').baseline;
  const changed = [{ key: 'worker-a', event: { ts: 2, type: 'tool', tool: 'grep', ok: true } }];
  const result = observeAgentMemoryEvents(baseline, 'worker:worker-a:2:tool:grep:true', true, [], changed, 'new');
  assert.deepEqual(result.workerKeys, ['worker-a']);
});

test('recent created telemetry interactions remain explicitly last observed, never active', () => {
  const source = projectSessionInteractions([{ sessionID: 's', status: 'created' }].map((run) => ({
    sessionID: run.sessionID, ts: 3, type: 'tool', tool: 'read', ok: true,
  })), [{ sessionID: 's', status: 'created' }]);
  assert.equal(source[0].agent, 'Agent session');
  assert.equal(source.length, 1);
});

test('recent session rows expose compact last-observed time and an unavailable label when missing', async () => {
  const source = await readAgentMemorySource();
  assert.equal(sessionLastObserved({ start: 1_700_000_000_000, end: 1_700_000_060_000 }), new Date(1_700_000_060_000).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }));
  assert.equal(sessionLastObserved({ start: 1_700_000_000_000 }), new Date(1_700_000_000_000).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }));
  assert.equal(sessionLastObserved({}), 'Unavailable');
  assert.match(source, /<time dateTime=\{sessionDateTime\(run\)\}>\{sessionLastObserved\(run\)\}<\/time>/);
  assert.match(source, /run\.agent \? workerRoleLabel\(run\.agent\) : 'Observed session'/);
  assert.match(source, /Reported status · \{sessionStatus\(run\.status\)\}/);
});

test('session nodes are not exposed through the current memory selection UI', async () => {
  const source = await readAgentMemorySource();
  assert.match(source, /const memoryItems = mapNodes\.filter\(\(node\) => node\.kind === 'memory'\)/);
  assert.match(source, /onSelect\(node, event\)/);
  assert.doesNotMatch(source, /setSelected\(`session:/);
});

test('mobile source order prioritizes execution graph, subagents, recent sessions, and memory column', async () => {
  const source = await readAgentMemorySource();
  const order = [
    source.indexOf('id="agent-execution-title">Execution graph'),
    source.indexOf('id="agent-subagents-title">Subagents'),
    source.indexOf('id="agent-recent-title">Recent sessions'),
    source.indexOf('id="agent-memory-context-title">Memory context'),
    source.indexOf('id="agent-recall-title">Memory recall'),
  ];
  assert.equal(order.every((index) => index >= 0), true);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test('selected sessions without parent metadata are not labeled as roots', async () => {
  const source = await readAgentMemorySource();
  const modal = await readFile(new URL('./AgentMemoryDetailsModal.tsx', import.meta.url), 'utf8');
  assert.match(modal, /node\.run\.parentSessionID \? 'Child session' : 'Agent session'/);
  assert.doesNotMatch(modal, /node\.run\.parentSessionID \? 'Child session' : 'Root session'/);
});

test('Lucide mappings distinguish known worker roles and keep a generic fallback', async () => {
  const source = await readAgentMemorySource();
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const graph = projectExecutionGraph([
    { key: 'code', agent: 'worker-code', status: 'running', activity: [] },
    { key: 'debug', agent: 'worker-debug', status: 'running', activity: [] },
    { key: 'build', agent: 'worker-build', status: 'running', activity: [] },
    { key: 'one', agent: 'worker-verify', status: 'running', activity: [] },
    { key: 'research', agent: 'worker-research', status: 'running', activity: [] },
    { key: 'plan', agent: 'worker-plan', status: 'running', activity: [] },
    { key: 'specs', agent: 'worker-specs', status: 'running', activity: [] },
    { key: 'two', agent: 'unknown-role', status: 'busy', activity: [] },
  ]);
  assert.deepEqual(graph.workers.map((worker) => worker.icon), ['code', 'debug', 'build', 'verify', 'research', 'plan', 'specs', 'generic']);
  assert.match(source, /import \{[\s\S]*?\} from 'lucide-react';/);
  for (const mapping of [
    'code: Code2', 'debug: Bug', 'build: Blocks', 'verify: BadgeCheck', 'research: Search',
    'plan: GitBranch', 'specs: FileText', 'generic: Network',
  ]) assert.ok(source.includes(mapping), `missing Lucide role mapping: ${mapping}`);
  assert.match(source, /<Sprout className="agent-manager-icon" aria-hidden="true" focusable="false" \/>/);
  assert.match(source, /const RoleIcon = ROLE_ICON_COMPONENTS\[slot\.icon\] \|\| ROLE_ICON_COMPONENTS\.generic/);
  assert.match(source, /<RoleIcon className=\{`agent-role-icon agent-role-icon--\$\{slot\.icon\}`\}/);
  assert.equal((source.match(/<svg\b/g) || []).length, 1, 'only the role-level Manager connector remains');
  assert.equal((source.match(/<path\b/g) || []).length, 1, 'the Manager connector uses the measured path');
  assert.doesNotMatch(source, /function (ExecutionRoleIcon|ManagerIcon|ExecutionActivityIcon)/);
  assert.match(css, /\.agent-role-icon\s*\{/);
});

test('one Manager root shares the graph world and reports role-level calls', () => {
  const graph = projectExecutionGraph(
    [{ key: 'opaque-worker', agent: 'worker-code', status: 'busy', activity: [{ ts: 2, type: 'tool-execution', tool: 'read_file', status: 'running' }] }],
    new Set(),
    [{ key: 'opaque-manager', status: 'running' }],
    [{ from: 'opaque-manager', to: 'opaque-worker' }],
  );
  const html = renderExecutionGraph({ ...graph, state: 'active' });
  const managerHtml = renderExecutionManager(graph.managers);
  assert.deepEqual(graph.managers, [{ key: 'opaque-manager', status: 'running', model: null, calls: ['Code'] }]);
  assert.match(managerHtml, /Observed parent · running · Calling Code/);
  assert.doesNotMatch(`${html}${managerHtml}`, /read_file|opaque-manager|opaque-worker|agent-manager-links/);
  const document = new JSDOM(html).window.document;
  const scaffold = document.querySelector('.agent-execution-scaffold');
  assert.equal(scaffold.querySelectorAll('.agent-graph-manager').length, 1);
  assert.ok(scaffold.querySelector('.agent-graph-manager').compareDocumentPosition(
    scaffold.querySelector('.agent-execution-roles'),
  ) & 4, 'Manager root precedes the role row in the same graph world');
  assert.match(html, /Observed parent · running · Calling Code/);
  assert.equal((html.match(/agent-graph-activity/g) || []).length, 0);
});

test('Manager grid item centers horizontally in the 960px graph scaffold', async () => {
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const dashboard = css.slice(css.lastIndexOf('/* Guarana execution dashboard. */'));
  const scaffold = dashboard.match(/\.agent-execution-scaffold\s*\{([^}]*)\}/)?.[1].replace(/\s/g, '') || '';
  const manager = dashboard.match(/\.agent-graph-manager\s*\{([^}]*)\}/)?.[1].replace(/\s/g, '') || '';

  assert.ok(scaffold.includes('display:grid') && scaffold.includes('width:960px'));
  assert.ok(manager.includes('justify-self:center'), 'Manager is centered in the scaffold grid track');
  assert.ok(manager.includes('align-self:center'), 'Manager keeps its existing vertical alignment');
});

test('Lucide activity mappings distinguish safe telemetry and fall back for unknown types', async () => {
  const source = await readAgentMemorySource();
  for (const [activity, icon] of [
    ['tool', 'Wrench'], ['tool-execution', 'Wrench'], ['skill-execution', 'Sparkles'], ['workflow', 'GitBranch'], ['session', 'Clock3'],
    ['todo', 'ListChecks'], ['advisor-dispatch', 'Sparkles'],
    ['advisor-execution', 'Sparkles'], ['memory-injected', 'Brain'],
    ['memory-session', 'Brain'], ['tokens', 'Ellipsis'], ['interaction', 'Activity'],
  ]) assert.match(source, new RegExp(`['"]?${activity}['"]?: ${icon}`));
  assert.equal(executionActivityIcon('advisor-dispatch'), 'advisor-dispatch');
  assert.equal(executionActivityIcon('memory-session'), 'memory-session');
  assert.equal(executionActivityIcon('private-prompt'), 'interaction');
  assert.doesNotMatch(source, /<ActivityIcon/);
});

test('execution graph preserves exact Manager relationships and renders one aggregate root', async () => {
  const source = await readAgentMemorySource();
  const graph = projectExecutionGraph(
    [
      { key: 'worker-a', agent: 'worker-code', status: 'busy', activity: [] },
      { key: 'worker-b', agent: 'worker-verify', status: 'running', activity: [] },
      { key: 'worker-c', agent: 'worker-plan', status: 'running', activity: [] },
      { key: 'worker-d', agent: 'worker-debug', status: 'busy', activity: [] },
    ],
    new Set(),
    [
      { key: 'manager-a', status: 'idle' },
      { key: 'manager-b', status: 'running' },
      { key: 'manager-parent-absent', status: 'unavailable' },
      { key: 'manager-without-children', status: 'busy' },
    ],
    [
      { from: 'manager-a', to: 'worker-a' },
      { from: 'manager-a', to: 'worker-b' },
      { from: 'manager-b', to: 'worker-a' },
      { from: 'manager-parent-absent', to: 'worker-c' },
      { from: 'missing-manager', to: 'worker-d' },
      { from: 'manager-without-children', to: 'missing-worker' },
      { from: 'manager-a', to: 'manager-a' },
      { from: '', to: 'worker-d' },
    ],
  );

  assert.deepEqual(graph.managers, [
    { key: 'manager-a', status: 'idle', model: null, calls: ['Code', 'Verify'] },
    { key: 'manager-b', status: 'running', model: null, calls: ['Code'] },
    { key: 'manager-parent-absent', status: 'unavailable', model: null, calls: ['worker-plan'] },
    { key: 'manager-without-children', status: 'busy', model: null, calls: [] },
  ]);
  assert.deepEqual(graph.managerEdges, [
    { from: 'manager-a', to: 'worker-a' },
    { from: 'manager-a', to: 'worker-b' },
    { from: 'manager-b', to: 'worker-a' },
    { from: 'manager-parent-absent', to: 'worker-c' },
  ]);
  assert.deepEqual(graph.workers.map(({ key }) => key), ['worker-a', 'worker-b', 'worker-c', 'worker-d']);
  assert.match(source, /edge\.from !== edge\.to && managerKeys\.has\(edge\.from\) && workerKeys\.has\(edge\.to\)/);
  assert.match(source, /manager\.calls\.join\(', '\)/);

  const html = renderExecutionGraph({ ...graph, state: 'active' });
  const managerHtml = renderExecutionManager(graph.managers);
  assert.match(managerHtml, /Observed parent · idle · Calling Code, Verify/);
  assert.match(managerHtml, /Observed parent · running · Calling Code/);
  assert.match(managerHtml, /Observed parent · unavailable · Calling worker-plan/);
  assert.match(managerHtml, /Observed parent · busy · No worker calls observed/);
  assert.equal((html.match(/agent-manager-links/g) || []).length, 0, 'server rendering does not invent unmeasured connector geometry');
  assert.equal((html.match(/agent-graph-manager/g) || []).length, 1);
  assert.equal((managerHtml.match(/agent-graph-manager/g) || []).length, 1);
  assert.doesNotMatch(`${html}${managerHtml}`, /manager-a|worker-a|worker-b|worker-c|worker-d|parent-absent/);
});

test('available zero-worker response preserves its observed Manager without inventing calls or worker activity', () => {
  const execution = projectExecutionScaffold({
    available: true,
    workers: [],
    managers: [{ key: 'private-manager', status: 'idle' }],
    managerEdges: [{ from: 'private-manager', to: 'missing-worker' }],
  });
  const html = renderExecutionGraph(execution);
  const managerHtml = renderExecutionManager(execution.managers);

  assert.equal(execution.state, 'empty');
  assert.deepEqual(execution.managers, [{ key: 'private-manager', status: 'idle', model: null, calls: [] }]);
  assert.deepEqual(execution.managerEdges, []);
  assert.deepEqual(execution.edges, []);
  assert.match(managerHtml, /Observed parent · idle · No worker calls observed/);
  assert.doesNotMatch(`${html}${managerHtml}`, /Calling|private-manager|missing-worker|agent-graph-activity|agent-manager-links/);

  const unavailable = projectExecutionScaffold({
    available: true,
    workers: [],
    managers: [{ key: 'stale-manager', status: 'running' }],
    managerEdges: [],
  }, new Error('offline'));
  assert.deepEqual(unavailable.managers, []);
  assert.doesNotMatch(renderExecutionManager(unavailable.managers), /No parent session observed\./);
});

test('persistent visual manager and five role slots render truthfully in loading, idle/zero, and unavailable states', async () => {
  const source = await readAgentMemorySource();
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(source, /<section className="agent-execution agent-widget"/);
  assert.match(source, /<Sprout className="agent-manager-icon" aria-hidden="true" focusable="false" \/>/);
   assert.match(source, /<div className="agent-execution-scaffold" ref=\{scaffoldRef\}>[\s\S]*?<ExecutionManager[\s\S]*?<div className="agent-execution-roles">/);
   assert.doesNotMatch(source, /<ExecutionManager[^>]*\/>\s*<div className="agent-execution-graph"/);
  const fixtures = [
    [undefined, null, 'loading'],
    [{ available: true, workers: [], managers: [], managerEdges: [] }, null, 'empty'],
    [{ available: false, workers: [], managers: [], managerEdges: [] }, null, 'unavailable'],
    [undefined, new Error('offline'), 'unavailable'],
  ];
  const expectedSlots = [
    ['Code', 'code'], ['Debug', 'debug'], ['Research', 'research'], ['Specs', 'specs'], ['Verify', 'verify'],
  ];

  for (const [data, error, state] of fixtures) {
    const execution = projectExecutionScaffold(data, error);
    const html = renderExecutionGraph(execution);
    const managerHtml = renderExecutionManager(execution.managers);
    assert.equal(execution.state, state);
    assert.deepEqual(execution.roleSlots.map(({ label, icon }) => [label, icon]), expectedSlots);
     assert.equal((managerHtml.match(/class="agent-graph-manager"/g) || []).length, 1);
     assert.equal((html.match(/class="agent-graph-manager"/g) || []).length, 1);
     assert.match(managerHtml, /Manager/);
     assert.match(html, /agent-graph-manager|Manager/);
    assert.doesNotMatch(html, /Visual role slot · not a session/);
    assert.doesNotMatch(html, /No parent session observed\./);
    const renderedSlots = html.match(/<section class="agent-role-slot"[\s\S]*?<\/section>/g) || [];
    assert.equal(renderedSlots.length, expectedSlots.length);
    for (const [index, [label, icon]] of expectedSlots.entries()) {
      const renderedSlot = renderedSlots[index];
      assert.match(renderedSlot, new RegExp(`aria-label="${label} role slot"`));
       assert.match(renderedSlot, new RegExp(`<div class="agent-role-slot-tile" role="group" aria-label="${label} role · inactive" aria-description="[^"]*"><div class="agent-role-slot-heading"><svg[^>]*agent-role-icon--${icon}" aria-hidden="true"`));
       assert.match(renderedSlot, new RegExp(`<strong class="agent-role-slot-label">${label}<\\/strong>`));
       assert.match(renderedSlot, /<span>Status \/ outcome<\/span><strong class="agent-role-slot-status">Inactive<\/strong>/);
    }
    assert.deepEqual(execution.managers, []);
    assert.deepEqual(execution.managerEdges, []);
    assert.deepEqual(execution.edges, []);
    assert.equal(execution.roleSlots.every((slot) => slot.workers.length === 0), true);
    assert.doesNotMatch(html, /Observed session|Status not reported|agent-graph-activity|agent-manager-links|agent-role-slot-links/);
    assert.doesNotMatch(html, /sessionID|private|busy|running|idle/);
    const slotIndexes = expectedSlots.map(([label]) => html.indexOf(`aria-label="${label} role slot"`));
    assert.ok(slotIndexes.every((index) => index >= 0));
    assert.deepEqual(slotIndexes, [...slotIndexes].sort((a, b) => a - b));
    const stateNoticeIndex = ['Loading current subagent state…', 'No active subagents reported.', 'Current subagent state could not be observed.']
      .map((notice) => html.indexOf(notice)).find((index) => index >= 0);
    if (stateNoticeIndex !== undefined) assert.ok(stateNoticeIndex > slotIndexes.at(-1));
  }
  const dashboard = css.slice(css.lastIndexOf('/* Guarana execution dashboard. */'));
  assert.match(dashboard, /\.agent-execution-roles\s*\{[^}]*grid-template-columns:repeat\(5,176px\)/);
  assert.match(dashboard, /\.agent-execution-world\s*\{[^}]*width:960px/);
  const roleTileRule = dashboard.match(/\.agent-role-slot-tile\s*\{([^}]*)\}/)?.[1].replace(/\s/g, '') || '';
  assert.ok(roleTileRule.includes('width:100%'));
  assert.ok(roleTileRule.includes('min-height:6.25rem'));
  assert.equal(roleTileRule.includes('aspect-ratio:'), false);
  assert.ok(roleTileRule.includes('padding:.62rem.7rem'));
  assert.match(dashboard, /\.agent-execution-canvas\s*\{[^}]*overflow:hidden[^}]*touch-action:none/);
  assert.match(dashboard, /\.agent-graph-controls button:focus-visible[^}]*outline:2px solid var\(--am-amber\)/);
  assert.doesNotMatch(dashboard, /\.agent-role-placeholder-kind|\.agent-role-placeholder-long/);
  assert.match(dashboard, /\.agent-role-slot-tile\.is-active\s*\{[^}]*border:2px solid var\(--am-green\)/);
  assert.match(dashboard, /\.agent-role-slot-status\s*\{[^}]*font:600 \.68rem\/1\.15 var\(--mono\)/);
  assert.match(dashboard, /@media \(max-width:760px\)[\s\S]*\.agent-execution-graph \{ flex:none; height:20rem; min-height:20rem; padding:\.55rem; overflow:hidden; \}/);
  assert.equal(executionGraphState(undefined, null), 'loading');
  assert.equal(executionGraphState(undefined, new Error('offline')), 'unavailable');
  assert.equal(executionGraphState({ available: false, workers: [] }, null), 'unavailable');
  assert.equal(executionGraphState({ available: true, workers: [] }, null), 'empty');
  assert.equal(executionGraphState({ available: true, workers: [{ key: 'worker-a' }] }, null), 'active');
});

test('one actually busy worker activates only its fixed role/session tile', () => {
  const execution = projectExecutionScaffold({
    available: true,
    workers: [{ key: 'private-worker-key', agent: 'worker-code', status: 'busy', activity: [] }],
    managers: [],
    managerEdges: [],
  });
  const html = renderExecutionGraph(execution);

  assert.equal(execution.state, 'active');
  assert.deepEqual(execution.roleSlots.map((slot) => slot.workers.length), [1, 0, 0, 0, 0]);
  assert.equal(execution.roleSlots.map(({ active }) => active).join(','), 'true,false,false,false,false');
  assert.match(html, /class="agent-role-slot-tile is-active" role="group" aria-label="Code role · 1 active"/);
  assert.match(html, /<strong class="agent-role-slot-label">Code<\/strong><\/div><div class="agent-role-observation"><span>Status \/ outcome<\/span><strong class="agent-role-slot-status">1 active<\/strong>/);
  assert.doesNotMatch(html, /Placeholder|No session observed|agent-graph-worker/);
  assert.doesNotMatch(html, /private-worker-key|active now|No interaction observed/);
  assert.equal((html.match(/class="agent-role-slot-tile is-active"/g) || []).length, 1);
});

test('all five fixed role/session tiles persist without per-session cards in the graph', () => {
  const workers = [
    ['worker-code', 'busy'],
    ['worker-debug', 'running'],
    ['worker-research', 'idle'],
    ['worker-specs', 'busy'],
    ['worker-verify', 'running'],
  ].map(([agent, status]) => ({ key: `private-${agent}`, agent, status, activity: [] }));
  const execution = projectExecutionScaffold({ available: true, workers, managers: [], managerEdges: [] });
  const html = renderExecutionGraph(execution);
  const renderedSlots = html.match(/<section class="agent-role-slot"[\s\S]*?<\/section>/g) || [];

  assert.equal(renderedSlots.length, 5);
  for (const [index, [label, icon]] of [
    ['Code', 'code'], ['Debug', 'debug'], ['Research', 'research'], ['Specs', 'specs'], ['Verify', 'verify'],
  ].entries()) {
    const renderedSlot = renderedSlots[index];
    assert.ok(renderedSlot.includes('agent-role-slot-tile'));
    assert.match(renderedSlot, new RegExp(`agent-role-icon--${icon}`));
    const active = ['worker-research'].includes(`worker-${label.toLowerCase()}`) ? 'inactive' : 'active';
    assert.match(renderedSlot, new RegExp(`aria-label="${label} role · ${active === 'active' ? '1 active' : 'inactive'}"`));
    assert.doesNotMatch(renderedSlot, /private-worker-/);
  }
  assert.equal((html.match(/agent-role-slot-tile is-active/g) || []).length, 4);
  assert.equal((html.match(/agent-graph-worker/g) || []).length, 0);
  assert.equal((html.match(/agent-graph-activity/g) || []).length, 0);
});

test('fixed role tiles activate only on observed busy/running sessions and fit mobile row', async () => {
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const graph = projectExecutionGraph([
    { key: 'private-busy', agent: 'worker-code', status: 'busy', activity: [] },
    { key: 'private-running', agent: 'worker-debug', status: 'running', activity: [] },
    { key: 'private-idle', agent: 'worker-research', status: 'idle', activity: [] },
    { key: 'private-unknown', agent: 'worker-specs', status: 'unknown', activity: [] },
  ]);
  const html = renderExecutionGraph({ ...graph, state: 'active' });

  assert.match(html, /aria-label="Code role · 1 active"/);
  assert.match(html, /aria-label="Debug role · 1 active"/);
  assert.match(html, /aria-label="Research role · inactive"/);
  assert.match(html, /aria-label="Specs role · inactive"/);
  assert.equal((html.match(/class="agent-role-slot-tile is-active"/g) || []).length, 2);
  assert.doesNotMatch(html, /private-busy|private-running|private-idle|private-unknown/);
  assert.match(css, /\.agent-role-slot-tile\s*\{[^}]*min-height:6\.25rem/);
  assert.doesNotMatch(css, /\.agent-role-slot-tile\s*\{[^}]*aspect-ratio/);
  assert.doesNotMatch(css, /\.agent-graph-activity/);
  assert.match(css, /\.agent-execution-roles\s*\{[^}]*grid-template-columns:repeat\(5,176px\)[^}]*width:960px/);
  assert.doesNotMatch(css.slice(css.lastIndexOf('/* Guarana execution dashboard. */')), /\.agent-execution-roles[^}]*overflow-x:auto/);
});

test('graph controls zoom, reset, pan with pointers, and expose keyboard camera controls', async () => {
  const { createRoot } = await import('react-dom/client');
  const dom = new JSDOM('<!doctype html><div id="root"></div>');
  const { window } = dom;
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
    actEnvironment: globalThis.IS_REACT_ACT_ENVIRONMENT,
  };
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const rootElement = window.document.getElementById('root');
  const root = createRoot(rootElement);
  const execution = projectExecutionGraph([]);
  const render = () => createElement(ExecutionGraph, {
    execution,
    graphState: 'empty',
    activityLabel: () => 'Tool',
    activityOutcome: () => 'used',
  });
  const pointer = (target, type, clientX, clientY) => {
    const event = new window.MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 });
    Object.defineProperty(event, 'pointerId', { value: 7 });
    target.dispatchEvent(event);
  };

  try {
    await act(async () => root.render(render()));
    const canvas = rootElement.querySelector('.agent-execution-canvas');
    const world = rootElement.querySelector('.agent-execution-world');
    const buttons = [...rootElement.querySelectorAll('.agent-graph-controls button')];
    assert.deepEqual(buttons.map((button) => button.getAttribute('aria-label')), [
      'Zoom in', 'Zoom out', 'Fit graph', 'Reset graph view',
    ]);
    assert.equal(canvas.getAttribute('aria-label'), 'Live execution graph');
    assert.equal(canvas.getAttribute('aria-describedby'), 'agent-graph-instructions');
    assert.match(rootElement.textContent, /Fit graph to inspect all roles/);
    const scaffold = rootElement.querySelector('.agent-execution-scaffold');
    Object.defineProperties(canvas, {
      offsetWidth: { configurable: true, value: 285 },
      offsetHeight: { configurable: true, value: 320 },
    });
    Object.defineProperties(scaffold, {
      offsetWidth: { configurable: true, value: 960 },
      offsetHeight: { configurable: true, value: 600 },
    });

    await act(async () => buttons[0].click());
    assert.match(world.style.transform, /scale\(1\.2\)$/);
    await act(async () => buttons[1].click());
    assert.match(world.style.transform, /scale\(1\)$/);
    await act(async () => buttons[2].click());
    const fittedTransform = world.style.transform;
    const fitScale = Number(fittedTransform.match(/scale\(([^)]+)\)/)[1]);
    assert.ok(fitScale > 0 && fitScale < 0.5, 'mobile-sized Fit reaches below 0.5');
    assert.ok(fitScale * scaffold.offsetWidth <= canvas.offsetWidth);
    assert.ok(fitScale * scaffold.offsetHeight <= canvas.offsetHeight);
    const [, fitX, fitY] = fittedTransform.match(/translate\(([^,]+)px, ([^)]+)px\)/);
    assert.ok(Math.abs(Number(fitX) + fitScale * scaffold.offsetWidth / 2 - canvas.offsetWidth / 2) < 0.001);
    assert.ok(Math.abs(Number(fitY) + fitScale * scaffold.offsetHeight / 2 - canvas.offsetHeight / 2) < 0.001);
    await act(async () => buttons[1].click());
    const zoomedOutScale = Number(world.style.transform.match(/scale\(([^)]+)\)/)[1]);
    assert.ok(zoomedOutScale <= fitScale, 'Zoom out after Fit never increases scale');
    assert.ok(zoomedOutScale >= 0.1, 'Zoom out remains above the shared nonzero floor');
    await act(async () => buttons[0].click());
    const zoomedInScale = Number(world.style.transform.match(/scale\(([^)]+)\)/)[1]);
    assert.ok(zoomedInScale > zoomedOutScale, 'Zoom in can recover after fitting below 0.5');
    await act(async () => buttons[3].click());
    assert.match(world.style.transform, /translate\(0px, 0px\) scale\(1\)/, 'Reset returns to the default view');
    await act(async () => buttons[2].click());
    assert.equal(world.style.transform, fittedTransform, 'repeated fit uses stable untransformed layout dimensions');
    await act(async () => buttons[3].click());
    assert.match(world.style.transform, /translate\(0px, 0px\) scale\(1\)/);

    await act(async () => pointer(canvas, 'pointerdown', 10, 20));
    await act(async () => pointer(canvas, 'pointermove', 45, 40));
    assert.match(world.style.transform, /translate\(35px, 20px\) scale\(1\)/);
    await act(async () => pointer(canvas, 'pointerup', 45, 40));
    await act(async () => buttons[3].click());
    assert.match(world.style.transform, /translate\(0px, 0px\) scale\(1\)/);

    await act(async () => canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key: '+', bubbles: true, cancelable: true })));
    assert.match(world.style.transform, /scale\(1\.2\)$/);
    await act(async () => canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true })));
    assert.match(world.style.transform, /translate\(-48px, 0px\) scale\(1\.2\)/);
    await act(async () => canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key: '0', bubbles: true, cancelable: true })));
    assert.match(world.style.transform, /translate\(0px, 0px\) scale\(1\)/);
    for (let index = 0; index < 20; index += 1) await act(async () => buttons[1].click());
    assert.match(world.style.transform, /scale\(0\.1\)$/);
    for (let index = 0; index < 20; index += 1) await act(async () => buttons[0].click());
    assert.match(world.style.transform, /scale\(2\.5\)$/);
    await act(async () => buttons[3].click());
    assert.equal(rootElement.querySelectorAll('.agent-role-slot').length, 5);
    assert.equal(rootElement.querySelector('.agent-role-slot').style.transform, '');
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [name, value] of Object.entries({
      window: previous.window,
      document: previous.document,
      HTMLElement: previous.HTMLElement,
    })) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
    if (previous.actEnvironment === undefined) delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    else globalThis.IS_REACT_ACT_ENVIRONMENT = previous.actEnvironment;
  }
});

test('same-role sessions aggregate into one tile, expose skills as badges, and omit tools', () => {
  const graph = projectExecutionGraph([
    { key: 'private-one', agent: 'worker-code', status: 'busy', activity: [{ ts: 1, type: 'tool-execution', tool: 'read', status: 'running' }] },
    { key: 'private-two', agent: 'worker-code', status: 'running', activity: [{ ts: 2, type: 'skill-execution', skill: 'git-release', status: 'completed' }] },
    { key: 'private-unknown', agent: 'unknown-role', status: 'busy', activity: [{ ts: 3, type: 'tool-execution', tool: 'unknown-tool', status: 'running' }] },
  ]);
  const html = renderExecutionGraph({ ...graph, state: 'active' });

  assert.deepEqual(graph.roleSlots.find((slot) => slot.id === 'code').workers.map(({ key }) => key), ['private-one', 'private-two']);
  assert.deepEqual(graph.roleSlots.find((slot) => slot.id === 'code').skills, ['git-release']);
  assert.equal(graph.otherWorkers.length, 0);
  assert.deepEqual(graph.edges, []);
  assert.equal((html.match(/class="agent-role-slot-tile is-active"/g) || []).length, 1);
  const document = new JSDOM(html).window.document;
  const codeTileText = document.querySelector('.agent-role-slot[aria-label="Code role slot"] .agent-role-slot-tile').textContent;
  assert.match(codeTileText, /git-release/);
  assert.doesNotMatch(html, /read|unknown-tool/);
  assert.doesNotMatch(html, /unknown-role|unknown-tool/);
  assert.doesNotMatch(html, /private-one|private-two|private-unknown/);
});

test('role tiles have no per-tool connectors at desktop or mobile widths', async () => {
  const source = await readAgentMemorySource();
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const graph = projectExecutionGraph([
    { key: 'private-code', agent: 'worker-code', status: 'busy', activity: [
      { type: 'tool-execution', ts: 1, status: 'running', tool: 'PRIVATE_TOOL' },
      { type: 'skill-execution', ts: 2, status: 'running', skill: 'safe-skill' },
    ] },
  ]);
  const html = renderExecutionGraph({ ...graph, state: 'active' });
  assert.deepEqual(graph.edges, []);
  assert.match(html, /agent-role-skill-badge">safe-skill/);
  assert.doesNotMatch(html, /PRIVATE_TOOL|agent-graph-activity|agent-role-slot-links/);
  assert.doesNotMatch(source, /roleSlotLinks|activityRefs|roleSlotRect/);
  assert.doesNotMatch(css, /\.agent-role-slot-links|\.agent-graph-activity/);
  assert.match(css, /@media \(max-width:760px\)[\s\S]*\.agent-execution-graph \{ flex:none; height:20rem/);
});

test('desktop dashboard combines memory context and recall in one column', async () => {
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const desktop = css.slice(css.lastIndexOf('/* Guarana execution dashboard. */'));
  assert.match(desktop, /@media \(min-width:761px\)\s*\{[\s\S]*main\.app-main:has\(\.agent-memory\)\s*\{[^}]*grid-template-rows:auto auto minmax\(0,1fr\)[^}]*height:100dvh[^}]*overflow:hidden/);
  assert.match(desktop, /main\.app-main:has\(\.agent-memory\) \.app-content\s*\{[^}]*min-height:0[^}]*overflow:hidden/);
  assert.match(desktop, /\.agent-memory-layout\s*\{[^}]*grid-template-columns:minmax\(10rem,.68fr\) minmax\(0,2\.7fr\) minmax\(11rem,.72fr\)[^}]*grid-template-areas:"subagents execution memory" "recent execution memory" "recent execution memory"/);
  assert.match(desktop, /\.agent-execution\s*\{[^}]*grid-area:execution/);
  assert.match(desktop, /\.agent-subagents\s*\{[^}]*grid-area:subagents/);
  assert.match(desktop, /\.agent-recent\s*\{[^}]*grid-area:recent/);
  assert.doesNotMatch(desktop, /\.agent-interactions\s*\{|\.agent-recall\s*\{[^}]*grid-area:recall/);
  assert.match(desktop, /\.agent-memory-column\s*\{[^}]*grid-area:memory/);
});

test('five Agent + Memory widgets pair decorative Lucide icons with visible headings and textual state', async () => {
  const html = renderToStaticMarkup(createElement(AgentMemory, {
    summary: { runs: [] },
    summaryLoading: false,
  }));
  const document = new JSDOM(html).window.document;
  const headers = [...document.querySelectorAll('.agent-widget-heading')];
  const expectedWidgets = [
    ['Execution graph', 'lucide-activity'],
    ['Subagents', 'lucide-network'],
    ['Recent sessions', 'lucide-clock3'],
    ['Memory context', 'lucide-brain'],
    ['Memory recall', 'lucide-search'],
  ];

  assert.equal(headers.length, expectedWidgets.length);
  for (const [index, [label, iconClass]] of expectedWidgets.entries()) {
    const header = headers[index];
    const title = header.querySelector('h2');
    const icon = header.querySelector('svg.agent-widget-icon');
    assert.equal(title.textContent, label);
    assert.ok(icon?.classList.contains(iconClass), `${label} uses its purposeful Lucide icon`);
    assert.equal(icon.getAttribute('aria-hidden'), 'true');
    assert.equal(icon.getAttribute('focusable'), 'false');
    assert.equal(icon.hasAttribute('aria-label'), false);
  }

  const statuses = [...document.querySelectorAll('.agent-widget-status')];
  assert.deepEqual(statuses.map((status) => status.textContent), [
    'Loading', 'Loading', '0 observed', '0 nodes',
  ]);
  assert.equal(statuses.every((status) => !status.hasAttribute('aria-hidden')), true);
  assert.match(document.querySelector('.agent-recall-content').textContent, /Loading recall history/);

  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const dashboard = css.slice(css.lastIndexOf('/* Guarana execution dashboard. */'));
  assert.match(dashboard, /\.agent-widget-heading\s*\{[^}]*background:var\(--am-panel-alt\)/);
  assert.match(dashboard, /\.agent-widget-icon\s*\{[^}]*color:var\(--am-green\)/);
  assert.match(dashboard, /\.agent-widget-status\s*\{[^}]*border-left:1px solid var\(--am-line-strong\)[^}]*color:var\(--am-secondary\)/);
});

test('all five widgets organize safe content by role, time, memory scope/state, and independent recall', async () => {
  const originalNow = Date.now;
  Date.now = () => 10_000;
  try {
    const recalls = projectMemoryRecalls([
      {
        workerRole: 'Code', event: 'workerDispatch', selected: 2, injected: 1, discarded: 1,
        sessionID: 'PRIVATE_SESSION', output: 'PRIVATE_OUTPUT', prompt: 'PRIVATE_PROMPT',
      },
      { workerRole: 'Unlisted private role', event: 'PRIVATE_TRIGGER', selected: -1, args: 'PRIVATE_ARGS' },
    ]);
    const graph = projectExecutionGraph([
      { key: 'PRIVATE_CODE_SESSION', agent: 'worker-code', status: 'busy', startedAt: 2_000, activity: [
        { ts: 2, type: 'tool-execution', tool: 'PRIVATE_TOOL_ENTRY', status: 'running', output: 'PRIVATE_OUTPUT' },
        { ts: 3, type: 'skill-execution', skill: 'safe-skill', status: 'running', args: 'PRIVATE_ARGS' },
      ] },
      { key: 'PRIVATE_DEBUG_SESSION', agent: 'worker-debug', status: 'running', startedAt: 4_000, activity: [] },
    ]);
    const executionHtml = renderExecutionGraph({ ...graph, state: 'active' }, recalls);
    const subagentHtml = renderToStaticMarkup(createElement(SubagentGroups, { workers: graph.workers, recalls }));

    assert.match(executionHtml, /Status \/ outcome/);
    assert.match(executionHtml, /Elapsed · 0m 08s/);
    assert.match(executionHtml, /Observed skills/);
    assert.match(executionHtml, /safe-skill/);
    assert.match(executionHtml, /Independent recall · role only/);
    assert.match(subagentHtml, /Code/);
    assert.match(subagentHtml, /busy/);
    assert.match(subagentHtml, /running/);
    assert.match(subagentHtml, /Elapsed/);
    assert.match(subagentHtml, /0m 08s/);
    assert.match(subagentHtml, /Observed skills/);
    assert.match(subagentHtml, /Independent recall · role only/);
    assert.doesNotMatch(`${executionHtml}${subagentHtml}`, /PRIVATE_(?:CODE_SESSION|DEBUG_SESSION|TOOL_ENTRY|OUTPUT|ARGS|SESSION|PROMPT)|Unlisted private role/);

    const sortedRuns = projectAgentMemoryMap([
      { sessionID: 'PRIVATE_RECENT_NEW', agent: 'worker-verify', status: 'failed', end: 20_000 },
      { sessionID: 'PRIVATE_RECENT_OLD', status: 'created', start: 10_000 },
    ], [], [], []).recentRuns;
    const history = new JSDOM(renderToStaticMarkup(createElement(RecentSessionHistory, { runs: sortedRuns }))).window.document;
    const historyRows = [...history.querySelectorAll('.agent-recent-list > li')];
    assert.deepEqual(historyRows.map((row) => row.querySelector('.agent-recent-identity strong').textContent), ['worker-verify', 'Observed session']);
    assert.match(history.body.textContent, /Outside busy\/running · newest first/);
    assert.match(history.body.textContent, /Reported role/);
    assert.match(history.body.textContent, /Reported status · failed/);
    assert.match(history.body.textContent, /Reported status · created/);
    assert.equal(history.querySelectorAll('.agent-recent-time time').length, 2);
    assert.match(history.body.textContent, /Last observed/);
    assert.doesNotMatch(history.body.innerHTML, /PRIVATE_RECENT_/);

    const memoryNodes = [
      { id: 'PRIVATE_PROJECT_NODE', scope: 'project', type: 'decision', intent: 'Preserve observed links', summary: 'Only source-backed edges' },
      { id: 'PRIVATE_GLOBAL_NODE', scope: 'global', type: 'preference', intent: 'Prefer concise status', summary: 'Keep labels readable' },
    ];
    const memoryItems = [
      { kind: 'memory', key: 'project:PRIVATE_PROJECT_NODE', node: memoryNodes[0], injected: true },
      { kind: 'memory', key: 'global:PRIVATE_GLOBAL_NODE', node: memoryNodes[1], injected: false },
    ];
    const memory = new JSDOM(renderToStaticMarkup(createElement(MemoryContextContent, {
      memoryItems,
      memoryRelations: projectObservedMemoryRelations(memoryNodes, [{ from: memoryNodes[0].id, to: memoryNodes[1].id }]),
      injectionDetails: [{
        id: memoryNodes[0].id, scope: 'project', intent: memoryNodes[0].intent,
        summary: memoryNodes[0].summary, reason: 'session-start',
      }],
      loading: false,
      unavailable: false,
      injectionUnavailable: false,
      projectMemoryUnavailable: false,
      globalMemoryUnavailable: false,
      selected: 'memory:project:PRIVATE_PROJECT_NODE',
      onSelect: () => {},
    }))).window.document;
    assert.ok(memory.querySelector('[aria-label="Project · Injected"]'));
    assert.ok(memory.querySelector('[aria-label="Project · Stored"]'));
    assert.ok(memory.querySelector('[aria-label="Global · Injected"]'));
    assert.ok(memory.querySelector('[aria-label="Global · Stored"]'));
    assert.match(memory.querySelector('[aria-label="Project · Injected"]').textContent, /Preserve observed links.*Only source-backed edges.*session-start/);
    assert.match(memory.querySelector('[aria-label="Global · Stored"]').textContent, /Prefer concise status.*Keep labels readable/);
    const selectedButton = memory.querySelector('.agent-memory-item[aria-pressed="true"]');
    assert.equal(selectedButton.type, 'button');
    assert.match(selectedButton.getAttribute('aria-label'), /Project decision memory · injected/);
    assert.ok(memory.querySelector('[aria-label="Observed memory relationships"]'));
    assert.match(memory.querySelector('[aria-label="Observed memory relationships"]').textContent, /Project decision.*Global preference/);
    assert.match(memory.querySelector('[aria-label="Project · Injected"] h4').textContent, /1 node · 1 record/);
    assert.doesNotMatch(memory.body.innerHTML, /PRIVATE_PROJECT_NODE|PRIVATE_GLOBAL_NODE/);

    const recallDocument = new JSDOM(renderToStaticMarkup(createElement(MemoryRecallContent, { recalls, state: 'ready' }))).window.document;
    assert.equal(recallDocument.querySelectorAll('.agent-recall-group').length, 2);
    assert.match(recallDocument.querySelector('[aria-label="Code recall history"]').textContent, /workerDispatch.*Selected2.*Injected1.*Discarded1/);
    assert.match(recallDocument.querySelector('[aria-label="Role not reported recall history"]').textContent, /Trigger not reported/);
    assert.match(recallDocument.body.textContent, /grouped by reported role, not session/);
    assert.doesNotMatch(recallDocument.body.textContent, /PRIVATE_SESSION|PRIVATE_OUTPUT|PRIVATE_PROMPT|PRIVATE_ARGS|PRIVATE_TRIGGER|Unlisted private role/);

    const source = await readAgentMemorySource();
    const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
    assert.match(source, /onClick=\{\(event\) => onSelect\(node, event\)\}/);
    assert.match(source, /onSelect=\{selectMemory\}/);
    assert.match(source, /setSelected\(`memory:\$\{node\.key\}`\)/);
    assert.match(css, /\.agent-subagent-list > li\s*\{/);
    for (const selector of [
      '.agent-role-observation', '.agent-recent-list li',
      '.agent-memory-group', '.agent-memory-relations', '.agent-recall-group',
    ]) assert.match(css, new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{`), `${selector} keeps its content hierarchy`);
  } finally {
    Date.now = originalNow;
  }
});

test('Agent + Memory palette follows Guarana light tokens and preserves the dark dashboard palette', async () => {
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const dashboard = css.slice(css.lastIndexOf('/* Guarana execution dashboard. */'));
  const declarations = (selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = dashboard.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
    assert.ok(match, `missing CSS rule: ${selector}`);
    return match[1].replace(/\s/g, '');
  };
  const light = declarations('.agent-memory');
  const dark = declarations(":root[data-theme='dark'] .agent-memory");

  for (const token of [
    '--am-bg:var(--paper)',
    '--am-green:var(--healthy)',
    '--am-amber:var(--warning)',
    '--am-amber-text:#7F5010',
    '--am-rust:var(--critical)',
    '--am-line:var(--rule)',
    '--am-secondary:#43594D',
    '--am-secondary-strong:#43594D',
    'color-scheme:light',
  ]) assert.ok(light.includes(token), `light palette is missing ${token}`);
  for (const value of [
    '--am-bg:#101713', '--am-panel:#18221c', '--am-line:#33463b',
    '--am-green:#91bd82', '--am-amber:#e0b66f', '--am-amber-text:#e0b66f', '--am-rust:#dd8068',
    '--am-text:#e7eee8', '--am-panel-alt:#202e25', '--am-node-bg:#1a2820',
    '--am-activity-bg:#202720', '--am-recent-bg:#151f19',
    '--am-line-subtle:#2d3d33', '--am-line-strong:#506b56',
    '--am-node-line:#3a5140', '--am-modal-line:#769577',
    '--am-strong:#f0eee5', '--am-muted:#aebbb2', '--am-secondary:#bdc9c0',
    '--am-secondary-strong:#c8d3cb',
    '--am-alert:#f09b84', '--am-recent-text:#dce6de',
    '--am-scroll-thumb:#526b58', '--am-scroll-track:#18221c',
    '--am-pulse:rgba(224,182,111,.85)',
    '--am-pulse-end:rgba(224,182,111,0)', 'color-scheme:dark',
  ]) assert.ok(dark.includes(value), `dark palette is missing ${value}`);

  assert.match(dashboard, /\.agent-widget\s*\{[^}]*background:var\(--am-panel\)/);
  assert.match(dashboard, /\.agent-widget-state\s*\{[^}]*color:var\(--am-secondary-strong\)/);
  assert.match(dashboard, /\.agent-relation-list li\s*\{[^}]*color:var\(--am-secondary-strong\)/);
  assert.match(dashboard, /\.agent-recall-result dd\s*\{[^}]*color:var\(--am-secondary\)/);
  for (const selector of [
    '.agent-role-skill-badge',
    '.agent-memory-node-content',
    '.agent-recall-result dd',
  ]) assert.ok(declarations(selector).includes('color:var(--am-secondary)'), `${selector} should retain --am-secondary`);
  assert.doesNotMatch(dashboard, /\.agent-graph-activity|\.agent-interaction-list/);
  assert.match(dashboard, /\.agent-details-modal\s*\{[^}]*color:var\(--am-text\)[^}]*background:var\(--am-panel\)/);
  const pulse = dashboard.match(/@keyframes agent-event-pulse\s*\{[\s\S]*?\n(?=@media)/)?.[0] || '';
  assert.ok(pulse.includes('var(--am-pulse)') && pulse.includes('var(--am-pulse-end)'));

  for (const selector of [
    '.agent-memory-kicker',
    '.agent-memory-detail strong',
  ]) assert.ok(declarations(selector).includes('color:var(--am-amber-text)'), `${selector} should use the accessible amber text token`);
  assert.ok(declarations('.agent-recall-group h3').includes('color:var(--am-strong)'));

  const paper = css.match(/:root\s*\{[^}]*--paper:\s*(#[\da-f]{6})/i)?.[1];
  const node = light.match(/--am-node-bg:(#[\da-f]{6})/i)?.[1];
  const activity = light.match(/--am-activity-bg:(#[\da-f]{6})/i)?.[1];
  const panelAlt = light.match(/--am-panel-alt:(#[\da-f]{6})/i)?.[1];
  assert.equal(paper, '#F0F4F1');
  assert.equal(node, '#F1F6F2');
  assert.equal(activity, '#E8F0EB');
  assert.equal(panelAlt, '#F7FAF8');
  assert.ok(light.includes('--am-panel:#fff'), 'modal panel should remain white');

  const relativeLuminance = (hex) => {
    const channels = hex.slice(1).match(/../g).map((channel) => parseInt(channel, 16) / 255);
    const [red, green, blue] = channels.map((channel) => (
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    ));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const contrastRatio = (foreground, background) => {
    const luminances = [relativeLuminance(foreground), relativeLuminance(background)].sort((a, b) => b - a);
    return (luminances[0] + 0.05) / (luminances[1] + 0.05);
  };
  const lightAmberText = light.match(/--am-amber-text:(#[\da-f]{6})/i)?.[1];
  assert.equal(lightAmberText, '#7F5010');
  const minimumContrast = 5.88;
  for (const [surface, background] of [
    ['paper', paper],
    ['default node', node],
    ['activity', activity],
    ['white panel/modal', '#FFFFFF'],
    ['panel-alt', panelAlt],
  ]) {
    const ratio = contrastRatio(lightAmberText, background);
    assert.ok(
      ratio >= minimumContrast,
      `light amber text contrast on ${surface} must be at least ${minimumContrast.toFixed(2)}:1; got ${ratio.toFixed(2)}:1`,
    );
  }
});

test('map projection keeps only active sessions and sorts every other observed status into recent runs', () => {
  const runs = Array.from({ length: 389 }, (_, index) => ({
    sessionID: `session-${index}`,
    status: index % 10 === 0 ? 'running' : 'completed',
    start: 1_700_000_000_000 + index * 1000,
    end: 1_700_000_000_000 + index * 1000,
    ...(index === 388 ? { parentSessionID: 'session-380' } : {}),
  })).reverse();
  const project = () => projectAgentMemoryMap(runs, [], [], []);
  const result = project();
  const sessionNodes = result.nodes.filter((node) => node.kind === 'session');

  assert.equal(result.observedSessionCount, 389);
  assert.equal(result.displayedSessionCount, 39);
  assert.equal(sessionNodes.length, 39);
  assert.deepEqual(sessionNodes.map((node) => node.key), project().nodes.filter((node) => node.kind === 'session').map((node) => node.key));
  assert.equal(sessionNodes.every((node) => ['busy', 'running'].includes(node.run.status)), true);
  assert.equal(result.recentRuns.length, 350);
  assert.deepEqual(result.recentRuns.slice(0, 2).map((run) => run.sessionID), ['session-388', 'session-387']);
  assert.deepEqual(result.sessionLinks, []);
});

test('recent sessions paginate in batches of twelve and retain status and safe timestamp metadata', () => {
  const runs = Array.from({ length: 30 }, (_, index) => ({
    sessionID: `private-${index}`, status: index === 0 ? 'created' : 'completed',
    start: 1_700_000_000_000 + index * 1000, end: 1_700_000_000_000 + index * 1000,
  }));
  const result = projectAgentMemoryMap(runs, [], [], []);
  assert.equal(result.nodes.some((node) => node.kind === 'session'), false);
  assert.equal(visibleRecentRuns(result.recentRuns, 12).length, 12);
  assert.equal(visibleRecentRuns(result.recentRuns, 24).length, 24);
  assert.equal(visibleRecentRuns(result.recentRuns, 36).length, 30);
  assert.equal(result.recentRuns.find((run) => run.sessionID === 'private-0').status, 'created');
  assert.equal(sessionDateTime(runs[0]), new Date(runs[0].start).toISOString());
});

test('active session projection retains every active node and observed parent link', () => {
  const runs = [
    ...Array.from({ length: 42 }, (_, index) => ({
      sessionID: `active-${index}`, status: 'running', start: index,
      ...(index === 41 ? { parentSessionID: 'active-0' } : {}),
    })),
    ...Array.from({ length: 12 }, (_, index) => ({ sessionID: `terminal-${index}`, status: 'completed', start: index })),
  ];
  const result = projectAgentMemoryMap(runs, [], [], []);
  const sessions = result.nodes.filter((node) => node.kind === 'session');

  assert.equal(result.displayedSessionCount, 42);
  assert.equal(sessions.length, 42);
  assert.equal(sessions.every((node) => node.run.status === 'running'), true);
  assert.deepEqual(result.sessionLinks, [{ from: 'session:active-0', to: 'session:active-41' }]);
});

test('same-session status transition moves active node to recent without changing its observed time', () => {
  const start = 1_700_000_000_000;
  const active = projectAgentMemoryMap([{ sessionID: 'x', status: 'busy', start }], [], [], []);
  const completed = projectAgentMemoryMap([{ sessionID: 'x', status: 'created', start }], [], [], []);

  assert.equal(active.nodes.some((node) => node.kind === 'session' && node.key === 'x'), true);
  assert.equal(completed.nodes.some((node) => node.kind === 'session' && node.key === 'x'), false);
  assert.deepEqual(completed.recentRuns, [{ sessionID: 'x', status: 'created', start }]);
  assert.equal(completed.recentRuns[0].end ?? completed.recentRuns[0].start, start);
});

test('expiry projections use only explicit succeeded/used status and valid observed timestamps', () => {
  const endedAt = 1_700_000_000_000;
  const run = { sessionID: 'success', key: 'success', agent: 'worker-code', status: 'succeeded', end: endedAt, activity: [] };
  const executionRun = { ...run, endedAt };
  const missingTime = { ...run, sessionID: 'missing', start: endedAt - 60_000, end: undefined };
  const invalidTime = { ...run, sessionID: 'invalid', start: endedAt - 60_000, end: 'not-a-time' };
  const invalidObservedTerminal = {
    ...executionRun, key: 'invalid-observed-terminal', agent: 'worker-debug',
    endedAt: null, updatedAt: endedAt, terminalTimestampInvalid: true,
  };
  const absentTerminal = {
    ...executionRun, key: 'absent-terminal', agent: 'worker-research',
    endedAt: null, updatedAt: endedAt,
  };
  const tool = { ts: endedAt, type: 'tool-execution', status: 'used', tool: 'read_file' };
  const runningTool = { ...tool, status: 'running', tool: 'running_tool' };
  const errorTool = { ...tool, status: 'error', tool: 'error_tool' };
  const sessionTool = { ...tool, sessionID: 'success' };
  const succeededInteraction = { sessionID: 'success', ts: endedAt, type: 'session', status: 'succeeded' };
  const skill = { ts: endedAt, type: 'skill-execution', status: 'succeeded', skill: 'git-release' };
  const succeededFlow = { ts: endedAt, type: 'execution', role: 'Code', status: 'succeeded' };
  const at = (age) => endedAt + age;

  assert.equal(projectAgentMemoryMap([run], [], [], [], at(59_999)).recentRuns.length, 1);
  assert.equal(projectAgentMemoryMap([run], [], [], [], at(60_000)).recentRuns.length, 0);
  assert.deepEqual(
    projectAgentMemoryMap([missingTime, invalidTime], [], [], [], at(60_000)).recentRuns.map(({ sessionID }) => sessionID),
    ['missing', 'invalid'],
  );
  assert.equal(projectExecutionGraph([], new Set(), [], [], [executionRun], at(59_999)).roleSlots[0].latestRun.status, 'succeeded');
  assert.equal(projectExecutionGraph([], new Set(), [], [], [executionRun], at(60_000)).roleSlots[0].latestRun, null);
  const invalidTerminalGraph = projectExecutionGraph([], new Set(), [], [], [invalidObservedTerminal], at(60_000));
  assert.equal(invalidTerminalGraph.roleSlots.find((slot) => slot.id === 'debug').latestRun.status, 'succeeded');
  const absentTerminalGraph = projectExecutionGraph([], new Set(), [], [], [absentTerminal], at(60_000));
  assert.equal(absentTerminalGraph.roleSlots.find((slot) => slot.id === 'research').latestRun, null);
  assert.equal(projectWorkerInteraction(tool, at(59_999)).status, 'used');
  assert.equal(projectWorkerInteraction(tool, at(60_000)), null);
  assert.equal(projectWorkerInteraction(runningTool, at(60_000)).status, 'running');
  assert.equal(projectWorkerInteraction(errorTool, at(60_000)).status, 'error');
  assert.equal(projectSessionInteractions([sessionTool], [{ sessionID: 'success' }], at(59_999)).length, 1);
  assert.equal(projectSessionInteractions([sessionTool], [{ sessionID: 'success' }], at(60_000)).length, 0);
  assert.equal(projectSessionInteractions([succeededInteraction], [{ sessionID: 'success' }], at(59_999)).length, 1);
  assert.equal(projectSessionInteractions([succeededInteraction], [{ sessionID: 'success' }], at(60_000)).length, 0);
  assert.equal(projectWorkerInteraction(succeededInteraction, at(60_000)), null);
  assert.equal(projectWorkerInteraction(skill, at(60_000)).skill, 'git-release');
  assert.equal(projectOperationalEvents([succeededFlow], at(59_999)).length, 1);
  assert.equal(projectOperationalEvents([succeededFlow], at(60_000)).length, 0);
});

test('recent session list uses an observed status and semantic time without exposing session IDs', async () => {
  const source = await readAgentMemorySource();
  assert.match(source, /run\.agent \? workerRoleLabel\(run\.agent\) : 'Observed session'/);
  assert.match(source, /Reported status · \{sessionStatus\(run\.status\)\}/);
  assert.match(source, /<time dateTime=\{sessionDateTime\(run\)\}>/);
  assert.doesNotMatch(source, /stopped/i);
});

test('recent list has responsive, readable styles', async () => {
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  assert.match(css, /\.agent-recent\s*\{/);
  assert.match(css, /\.agent-recent-list li\s*\{/);
  assert.match(css, /@media \(max-width:760px\)[\s\S]*\.agent-memory-layout > \* \{ grid-area:auto; \}/);
  assert.match(css, /@media \(max-width:760px\)[\s\S]*\.agent-widget-scroll \{ flex:none; max-height:none; overflow:visible; \}/);
});

test('execution role tiles show safe skill badges without rendering individual tool entries', async () => {
  const source = await readAgentMemorySource();
  assert.match(source, /event\.type === 'skill-execution' && event\.skill/);
  assert.match(source, /agent-role-skill-badge/);
  assert.doesNotMatch(source, /ExecutionWorkerStack|agent-graph-worker/);
  assert.match(source, /className="agent-manager-links"/);

  const graph = projectExecutionGraph([
    { key: 'private-attached', agent: 'worker-code', status: 'busy', activity: [
      { ts: 1, type: 'tool-execution', tool: 'private_read_tool', status: 'running', sessionID: 'private-attached' },
      { ts: 2, type: 'tool', tool: 'skill', status: 'ok' },
      { ts: 3, type: 'skill-execution', skill: 'git-release', status: 'completed' },
    ] },
    { key: 'private-empty', agent: 'worker-debug', status: 'running', activity: [{ ts: 4, type: 'tool-execution', tool: 'private_debug_tool', status: 'completed' }] },
  ]);
  const html = renderExecutionGraph({ ...graph, state: 'active' });
  assert.deepEqual(graph.edges, []);
  assert.deepEqual(graph.roleSlots.find((slot) => slot.id === 'code').skills, ['git-release']);
  assert.deepEqual(graph.roleSlots.find((slot) => slot.id === 'debug').skills, []);
  assert.equal((html.match(/class="agent-graph-worker/g) || []).length, 0);
  assert.match(html, /agent-role-skill-badge">git-release/);
  assert.equal((html.match(/class="agent-role-slot-tile is-active"/g) || []).length, 2);
  assert.doesNotMatch(html, /private_read_tool|private_debug_tool/);
  assert.doesNotMatch(html, /No interaction observed|private-attached|private-empty/);
});

test('execution graph retains manager links without per-tool activity branches', async () => {
  const source = await readAgentMemorySource();
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /roleSlotLinks|activityRefs|agent-role-slot-links/);
  assert.doesNotMatch(css, /\.agent-role-slot-links path\s*\{/);
  assert.match(css, /\.agent-manager-links path\s*\{[^}]*stroke-width:1\.5[^}]*vector-effect:non-scaling-stroke/);
});

test('five fixed role tiles and one Manager root share the graph while Subagents stay outside', async () => {
  const source = await readAgentMemorySource();
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');

  assert.match(source, /<div className="agent-execution-scaffold" ref=\{scaffoldRef\}>[\s\S]*?<ExecutionManager[\s\S]*?<div className="agent-execution-roles">/);
  assert.match(source, /export function ExecutionManager\(\{ managers, projectName, managerRef \}: ExecutionManagerProps\)[\s\S]*?<article className="agent-graph-manager" ref=\{managerRef\}>/);
  assert.match(source, /execution\.roleSlots\.map\(\(slot\) =>[\s\S]*?<section className="agent-role-slot"/);
  assert.match(source, /<SubagentGroups workers=\{execution\.workers\}/, 'Subagents panel keeps its observed worker list');
  assert.match(source, /slot\.skills\.map\(\(skill\)/);
  assert.doesNotMatch(source, /ExecutionWorkerStack|agent-graph-worker/);
  assert.match(source, /className="agent-manager-links"/);
  assert.match(source, /managerRoleIds = new Set\(execution\.managerEdges\.flatMap/);
  assert.doesNotMatch(source, /No parent session observed\./);
   assert.match(css, /\.agent-execution-roles\s*\{[^}]*grid-template-columns:repeat\(5,176px\)/);
  assert.doesNotMatch(source, /agent-role-placeholder|Placeholder|No session observed/);
   assert.match(css, /@media \(max-width:760px\)[\s\S]*\.agent-execution-graph \{ flex:none; height:20rem; min-height:20rem; padding:\.55rem; overflow:hidden; \}/);
  assert.doesNotMatch(css, /\.agent-manager-connector|\.agent-execution-row|\.agent-execution-roles[^}]*overflow-x:auto/);

  const graph = projectExecutionGraph(
    [{ key: 'unparented-worker', agent: 'worker-code', status: 'busy', activity: [] }],
    new Set(),
    [{ key: 'manager-a', status: 'running' }],
    [],
  );
  assert.deepEqual(graph.managers, [{ key: 'manager-a', status: 'running', model: null, calls: [] }]);
  assert.deepEqual(graph.managerEdges, []);
  assert.deepEqual(graph.edges, []);
  const html = renderExecutionGraph({ ...graph, state: 'active' });
  assert.match(renderExecutionManager(graph.managers), /Observed parent · running · No worker calls observed/);
  assert.equal((html.match(/class="agent-graph-manager"/g) || []).length, 1);
  assert.doesNotMatch(html, /agent-manager-links/);
});

test('individual tool and recent-interaction details are absent from the Agent + Memory UI', async () => {
  const source = await readAgentMemorySource();
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const componentFile = await readFile(new URL('./AgentMemory.tsx', import.meta.url), 'utf8');
  const component = componentFile.slice(componentFile.indexOf('export function AgentMemory'));
  assert.doesNotMatch(source, /Operational logs|Recent interactions|agent-interaction-list/);
  assert.doesNotMatch(component, /projectSessionInteractions\(/, 'session interactions are not projected into this UI');
  assert.match(source, /No active subagents reported/);
  assert.match(source, /usePoll\('\/api\/opencode\/active-subagents'/);
  assert.match(source, /projectExecutionScaffold\(activeAgents\.data, activeAgents\.error, newWorkerKeys, now\)/);
  assert.match(source, /available \? data\.workers : \[\]/);
  assert.match(source, /available \? data\.managers : \[\]/);
  assert.match(source, /Memory context/);
  assert.match(source, /agent-memory-column/);
  assert.doesNotMatch(css, /\.agent-interactions\s*\{/);
  assert.match(css, /prefers-reduced-motion: reduce/);
});

test('same-role overlap shows one active count and longest live timer, then retains explicit terminal results', async () => {
  const source = await readAgentMemorySource();
  const active = projectExecutionScaffold({
    available: true,
    workers: [
      { key: 'opaque-code-one', agent: 'worker-code', status: 'busy', startedAt: 1_000, activity: [] },
      { key: 'opaque-code-two', agent: 'code', status: 'running', startedAt: 5_000, activity: [] },
    ],
    recentRuns: [
      { key: 'old-code-result', agent: 'worker-code', status: 'failed', endedAt: 9_000, durationMs: 4_000, activity: [] },
      { key: 'research-result', agent: 'worker-research', status: 'interrupted', endedAt: 8_000, durationMs: 3_000, activity: [] },
      { key: 'not-an-outcome', agent: 'worker-debug', status: 'completed', endedAt: 7_000, durationMs: 2_000, activity: [] },
    ],
    managers: [],
    managerEdges: [],
  });
  const code = active.roleSlots.find((slot) => slot.id === 'code');
  const research = active.roleSlots.find((slot) => slot.id === 'research');
  assert.equal(code.activeCount, 2);
  assert.equal(code.longestStartedAt, 1_000);
  assert.equal(code.latestRun, null, 'a new active execution supersedes the prior terminal result');
  assert.equal(research.active, false);
  assert.equal(research.latestRun.status, 'interrupted');
  assert.equal(active.roleSlots.find((slot) => slot.id === 'debug').latestRun, null);
  assert.equal(formatExecutionDuration(61_000), '1m 01s');
  assert.equal(formatExecutionDuration(3_661_000), '1h 01m');
  assert.equal(formatExecutionDuration(null), null);

  const noObservedStart = projectExecutionScaffold({
    available: true,
    workers: [{ key: 'created-only', agent: 'worker-code', status: 'busy', createdAt: 1_000, activity: [] }],
    managers: [],
    managerEdges: [],
  });
  assert.equal(noObservedStart.roleSlots.find((slot) => slot.id === 'code').longestStartedAt, null);
  assert.match(renderExecutionGraph(noObservedStart), /aria-description="Status or outcome: 1 active"/);
  assert.doesNotMatch(renderExecutionGraph(noObservedStart), /Time unavailable/);

  const originalNow = Date.now;
  Date.now = () => 11_000;
  try {
    const html = renderExecutionGraph(active);
    assert.match(html, /aria-description="Status or outcome: 2 active · Elapsed · 0m 10s"/);
    assert.match(html, /aria-label="Research role · interrupted"/);
  assert.match(html, /interrupted/);
  } finally {
    Date.now = originalNow;
  }
  assert.match(source, /setInterval\(\(\) => setNow\(Date\.now\(\)\), 1000\)/);

  const terminal = projectExecutionGraph([], new Set(), [], [], [
    { key: 'success', agent: 'worker-code', status: 'succeeded', endedAt: 3_000, durationMs: 1_000, activity: [] },
    { key: 'failed', agent: 'worker-debug', status: 'failed', endedAt: 2_000, durationMs: 2_000, activity: [] },
    { key: 'interrupted', agent: 'worker-research', status: 'interrupted', endedAt: 1_000, durationMs: null, activity: [] },
    { key: 'unsupported', agent: 'worker-specs', status: 'completed', endedAt: 4_000, activity: [] },
  ]);
  const terminalHtml = renderExecutionGraph(terminal);
  assert.match(terminalHtml, /✓ Succeeded/);
  assert.match(terminalHtml, /Failed/);
  assert.match(terminalHtml, /Interrupted/);
  assert.equal((terminalHtml.match(/<strong class="agent-role-slot-status">✓ Succeeded<\/strong>/g) || []).length, 1, 'only an explicit succeeded outcome receives a checkmark');
  assert.doesNotMatch(terminalHtml, /Completed|unsupported|private/);

  const derived = projectExecutionGraph([], new Set(), [], [], [
    { key: 'derived-duration', agent: 'worker-code', status: 'succeeded', startedAt: 2_000, endedAt: 4_000, activity: [] },
  ]);
  assert.equal(derived.roleSlots.find((slot) => slot.id === 'code').latestRun.durationMs, 2_000);
  assert.match(renderExecutionGraph(derived), /0m 02s/);
});

test('successful outcome expiry uses terminal timestamps or absent-timestamp updatedAt only', () => {
  const base = 1_000;
  const recentRuns = [
    { key: 'ended-at', agent: 'worker-code', status: 'succeeded', endedAt: base, updatedAt: 0 },
    { key: 'updated-at', agent: 'worker-debug', status: 'succeeded', updatedAt: base },
    { key: 'unknown-time', agent: 'worker-research', status: 'succeeded', startedAt: base },
    { key: 'invalid-terminal', agent: 'worker-specs', status: 'succeeded', endedAt: 'invalid', updatedAt: base },
    { key: 'failed-old', agent: 'worker-verify', status: 'failed', endedAt: base, updatedAt: base },
  ];
  const visibleAt59999 = projectExecutionGraph([], new Set(), [], [], recentRuns, base + 59_999);
  assert.deepEqual(
    new Set(visibleAt59999.roleSlots.flatMap(({ workers }) => workers.map(({ key }) => key))),
    new Set(recentRuns.map(({ key }) => key)),
  );
  const visibleAt60000 = projectExecutionGraph([], new Set(), [], [], recentRuns, base + 60_000);
  assert.deepEqual(
    new Set(visibleAt60000.roleSlots.flatMap(({ workers }) => workers.map(({ key }) => key))),
    new Set(['unknown-time', 'invalid-terminal', 'failed-old']),
  );

  const sessionRuns = [
    { sessionID: 'end-source', status: 'succeeded', end: base, updatedAt: 0, start: 0 },
    { sessionID: 'updated-source', status: 'succeeded', updatedAt: base, start: 0 },
    { sessionID: 'invalid-source', status: 'succeeded', end: 'invalid', updatedAt: base, start: 0 },
    { sessionID: 'no-time', status: 'succeeded', start: 0 },
    { sessionID: 'failed-source', status: 'failed', end: base, updatedAt: base },
  ];
  assert.equal(projectAgentMemoryMap(sessionRuns, [], [], [], base + 59_999).recentRuns.length, 5);
  assert.deepEqual(
    projectAgentMemoryMap(sessionRuns, [], [], [], base + 60_000).recentRuns.map(({ sessionID }) => sessionID).sort(),
    ['failed-source', 'invalid-source', 'no-time'],
  );
});

test('Manager context uses only safe mapped project name and the observed session model', () => {
  const execution = projectExecutionScaffold({
    available: true,
    workers: [],
    managers: [
      { key: 'opaque-manager', status: 'idle', model: { providerID: 'anthropic', id: 'claude-sonnet-4', variant: 'high' } },
      { key: 'opaque-manager-without-model', status: 'unavailable', model: null },
    ],
    managerEdges: [],
    projectName: 'guarana',
    flow: [],
    logs: [],
  });
  const managerHtml = renderExecutionManager(execution.managers, execution.projectName);
  assert.match(managerHtml, /Project · guarana/);
  assert.match(managerHtml, /Model · anthropic \/ claude-sonnet-4 \/ high/);
  assert.match(managerHtml, /Model · Model not observed/);
  assert.equal(managerModelLabel({ id: 'PRIVATE_SECRET_MODEL' }), 'Model not observed');
  assert.doesNotMatch(managerHtml, /opaque-manager|\/home\/|configured primary model/);

  const unobserved = projectExecutionScaffold({
    available: true, workers: [], managers: [], managerEdges: [], projectName: '/private/project-root',
  });
  assert.equal(unobserved.projectName, null);
  assert.match(renderExecutionManager(unobserved.managers, unobserved.projectName), /Project not observed/);
  assert.match(renderExecutionManager(unobserved.managers, unobserved.projectName), /Manager model not observed/);
});

test('live flow projects only role-level metadata and preserves empty states', () => {
  const events = projectOperationalEvents([
    { ts: 10, type: 'dispatch', role: 'Research', status: 'observed', sessionID: 'PRIVATE_ID', task: 'PRIVATE_TASK' },
    { ts: 11, type: 'tool', role: 'Code', tool: 'read_file', status: 'used', args: 'PRIVATE_ARGS' },
    { ts: 12, type: 'skill', role: 'Code', skill: 'safe-skill', status: 'completed', body: 'PRIVATE_BODY' },
    { ts: 13, type: 'execution', role: 'Verify', status: 'succeeded' },
    { ts: 14, type: 'execution', role: 'Verify', status: 'completed' },
    { ts: 15, type: 'tool', role: 'Unknown private role', tool: 'read_file', status: 'used' },
    { ts: 16, type: 'tool', role: 'Debug', tool: 'api_key=PRIVATE', status: 'used' },
    { ts: 17, type: 'skill', role: 'Specs', skill: '../unsafe', status: 'completed' },
    { ts: 'bad', type: 'dispatch', role: 'Research', status: 'observed' },
  ]);
  assert.deepEqual(events, [
    { ts: 10, type: 'dispatch', role: 'Research', status: 'observed' },
    { ts: 13, type: 'execution', role: 'Verify', status: 'succeeded' },
  ]);
  assert.equal(operationalEventLabel(events[0]), 'Manager called Research');
  const html = renderToStaticMarkup(createElement(ExecutionActivityFlow, { events, state: 'active' }));
  assert.match(html, /Manager called Research/);
  assert.match(html, /succeeded/);
  assert.doesNotMatch(html, /read_file|safe-skill|PRIVATE|unsafe|Unknown private role/);
  assert.equal(projectWorkerInteraction({ ts: 20, type: 'tool-execution', tool: 'running_tool', status: 'running' }).status, 'running');
  assert.equal(projectWorkerInteraction({ ts: 21, type: 'tool-execution', tool: 'error_tool', status: 'error' }).status, 'error');
  assert.match(renderToStaticMarkup(createElement(ExecutionActivityFlow, { events: [], state: 'empty' })), /No safe live activity observed/);
  assert.match(renderToStaticMarkup(createElement(ExecutionActivityFlow, { events: [], state: 'loading' })), /Loading observed activity/);
  assert.match(renderToStaticMarkup(createElement(ExecutionActivityFlow, { events: [], state: 'unavailable' })), /Activity flow unavailable/);
});

test('current worker state distinguishes loading, successful zero, and unavailable responses', async () => {
  const source = await readAgentMemorySource();
  assert.match(source, /projectExecutionScaffold\(activeAgents\.data, activeAgents\.error, newWorkerKeys, now\)/);
  assert.match(source, /graphState === 'loading' && <p className="agent-widget-state" role="status">Loading current subagent state…<\/p>/);
  assert.match(source, /graphState === 'empty' && <p className="agent-widget-state" role="status">No active subagents reported/);
  assert.match(source, /graphState === 'unavailable' && <p className="agent-widget-state" role="status">Current subagent state could not be observed/);
});

test('successful outcomes and used tools expire across the open page at 60 seconds only', async () => {
  const { createRoot } = await import('react-dom/client');
  const base = 1_700_000_000_000;
  let clock = base + 1_000;
  const activePayload = {
    available: true,
    workers: [
      { key: 'opaque-old-tool', agent: 'worker-code', status: 'busy', activity: [
        { ts: base, type: 'tool-execution', status: 'used', tool: 'expired_worker_tool' },
      ] },
      { key: 'opaque-fresh-tool', agent: 'worker-code', status: 'busy', activity: [
        { ts: base + 1_000, type: 'tool-execution', status: 'used', tool: 'fresh_worker_tool' },
      ] },
      { key: 'opaque-running-tool', agent: 'worker-debug', status: 'busy', activity: [
        { ts: base - 10, type: 'tool-execution', status: 'running', tool: 'running_worker_tool' },
        { ts: base - 20, type: 'tool-execution', status: 'error', tool: 'error_worker_tool' },
        { ts: base - 30, type: 'skill-execution', status: 'succeeded', skill: 'old-skill' },
      ] },
    ],
    recentRuns: [
      { key: 'opaque-success', agent: 'worker-research', status: 'succeeded', endedAt: base, durationMs: 1_000, activity: [] },
      { key: 'opaque-failed', agent: 'worker-specs', status: 'failed', endedAt: base, durationMs: 1_000, activity: [] },
      { key: 'opaque-interrupted', agent: 'worker-verify', status: 'interrupted', endedAt: base, durationMs: 1_000, activity: [] },
      { key: 'opaque-no-ended-at', agent: 'worker-plan', status: 'succeeded', durationMs: null, activity: [] },
    ],
    flow: [
      { ts: base, type: 'tool', role: 'Code', tool: 'expired_flow_tool', status: 'used' },
      { ts: base + 1_000, type: 'tool', role: 'Code', tool: 'fresh_flow_tool', status: 'used' },
      { ts: base - 10, type: 'tool', role: 'Debug', tool: 'running_flow_tool', status: 'running' },
      { ts: base - 20, type: 'tool', role: 'Debug', tool: 'error_flow_tool', status: 'error' },
      { ts: base - 30, type: 'skill', role: 'Specs', skill: 'old-skill', status: 'succeeded' },
      { ts: base, type: 'execution', role: 'Research', status: 'succeeded' },
    ],
    logs: [
      { ts: base, type: 'tool', role: 'Code', tool: 'expired_log_tool', status: 'used' },
      { ts: base + 1_000, type: 'tool', role: 'Code', tool: 'fresh_log_tool', status: 'used' },
      { ts: base - 10, type: 'tool', role: 'Debug', tool: 'running_log_tool', status: 'running' },
      { ts: base - 20, type: 'tool', role: 'Debug', tool: 'error_log_tool', status: 'error' },
      { ts: base, type: 'execution', role: 'Build', status: 'succeeded' },
    ],
  };
  const summary = {
    runs: [
      { sessionID: 'old-success', agent: 'worker-plan', status: 'succeeded', start: base, end: base },
      { sessionID: 'fresh-success', agent: 'worker-build', status: 'succeeded', start: base + 1_000, end: base + 1_000 },
      { sessionID: 'old-failure', agent: 'worker-debug', status: 'failed', start: base, end: base, endedAt: base },
      { sessionID: 'old-interruption', agent: 'worker-verify', status: 'interrupted', start: base, end: base, endedAt: base },
      { sessionID: 'missing-ended-at', agent: 'worker-specs', status: 'succeeded', start: base },
      { sessionID: 'invalid-ended-at', agent: 'worker-research', status: 'succeeded', start: base, end: 'not-a-time' },
    ],
  };
  const events = [
    { sessionID: 'old-success', ts: base, type: 'tool-execution', status: 'used', tool: 'expired_interaction_tool' },
    { sessionID: 'old-success', ts: base + 1_000, type: 'tool-execution', status: 'used', tool: 'fresh_interaction_tool' },
      { sessionID: 'old-success', ts: base - 10, type: 'tool-execution', status: 'running', tool: 'running_interaction_tool' },
      { sessionID: 'old-success', ts: base - 20, type: 'tool-execution', status: 'error', tool: 'error_interaction_tool' },
       { sessionID: 'old-success', ts: base + 1, type: 'session', status: 'succeeded' },
      { sessionID: 'old-success', ts: base - 30, type: 'skill-execution', status: 'succeeded', skill: 'old-skill' },
  ];
  const dom = new JSDOM('<!doctype html><div id="root"></div>');
  const { window } = dom;
  const original = {
    window: globalThis.window,
    document: globalThis.document,
    HTMLElement: globalThis.HTMLElement,
    actEnvironment: globalThis.IS_REACT_ACT_ENVIRONMENT,
    fetch: globalThis.fetch,
    dateNow: Date.now,
    setTimeout: window.setTimeout,
    clearTimeout: window.clearTimeout,
  };
  const scheduled = new Map();
  let nextTimerID = 0;
  let fetchCalls = 0;
  Date.now = () => clock;
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.HTMLElement = window.HTMLElement;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.fetch = async (url) => {
    fetchCalls += 1;
    const data = String(url).includes('active-subagents')
      ? activePayload
      : String(url).includes('injections')
        ? { injections: [{
          id: 'injection:PRIVATE_SESSION',
          sessionID: 'PRIVATE_SESSION',
          reason: 'compacted',
          memories: [{
            id: 'memory-safe-intent', scope: 'project', type: 'preference',
            intent: 'Prefer minimal output',
            summary: 'Describe only role-level activity',
          }],
        }] }
        : String(url).includes('graph')
          ? { nodes: [], edges: [] }
          : { recalls: [
            {
              ts: base, event: 'workerDispatch,taskResume', workerRole: 'Code',
              fallbackReason: 'provider_cooldown', strategy: 'hybrid', providerHealth: 'available',
              retrievalLatencyMs: 12, sessionID: 'PRIVATE_SESSION',
              task: 'PRIVATE_TASK', context: 'PRIVATE_CONTEXT', output: 'PRIVATE_OUTPUT',
            },
            { ts: base - 1, event: 'toolError', workerRole: 'Debug', fallbackReason: 'semantic_unavailable' },
            { ts: base - 2, event: 'contextCompaction', fallbackReason: 'provider_configuration' },
            { ts: base - 3, event: 'workerDispatch,PRIVATE_TRIGGER', workerRole: 'Research', fallbackReason: 'provider_unavailable' },
            { ts: base - 4, event: 'PRIVATE_TRIGGER', workerRole: 'Specs', fallbackReason: 'remote_not_authorized' },
          ] };
    return { ok: true, json: async () => data };
  };
  window.setTimeout = (callback, delay = 0) => {
    const id = ++nextTimerID;
    scheduled.set(id, { callback, due: clock + Number(delay) });
    return id;
  };
  window.clearTimeout = (id) => scheduled.delete(id);

  const rootElement = window.document.getElementById('root');
  const root = createRoot(rootElement);
  const render = () => createElement(AgentMemory, {
    summary,
    summaryLoading: false,
    events,
    eventsReady: true,
  });
  const advance = async (milliseconds) => {
    clock += milliseconds;
    const dueTimers = [...scheduled.entries()].filter(([, timer]) => timer.due <= clock);
    await act(async () => {
      for (const [id, timer] of dueTimers) {
        scheduled.delete(id);
        timer.callback();
      }
      await Promise.resolve();
    });
  };
  const pageText = () => rootElement.textContent;
  const checkBeforeExpiry = () => {
    const page = pageText();
    assert.doesNotMatch(page, /expired_worker_tool|fresh_worker_tool|running_worker_tool|error_worker_tool/);
    assert.doesNotMatch(page, /expired_flow_tool|fresh_flow_tool|running_flow_tool|error_flow_tool/);
    assert.doesNotMatch(page, /expired_log_tool|fresh_log_tool|running_log_tool|error_log_tool/);
    assert.doesNotMatch(page, /expired_interaction_tool|fresh_interaction_tool|running_interaction_tool|error_interaction_tool/);
    assert.doesNotMatch(page, /Operational logs|Recent interactions/);
    assert.match(page, /Prefer minimal output/);
    assert.match(page, /Describe only role-level activity/);
    const memoryContent = [...rootElement.querySelectorAll('.agent-memory-node-content > span')].map((field) => field.textContent);
    assert.deepEqual(memoryContent, [
      'IntentPrefer minimal output',
      'SummaryDescribe only role-level activity',
      'Reasoncompacted',
    ]);
    const recallPanel = rootElement.querySelector('.agent-recall');
    const recallRows = [...recallPanel.querySelectorAll('.agent-recall-group li')];
    assert.deepEqual(recallRows.map((row) => row.querySelector('strong')?.textContent), [
      'workerDispatch, taskResume', 'toolError', 'contextCompaction', 'workerDispatch', 'Trigger not reported',
    ]);
    assert.deepEqual([...recallPanel.querySelectorAll('.agent-recall-result dt')].map((field) => field.textContent),
      recallRows.flatMap(() => ['Selected', 'Injected', 'Discarded']));
    assert.doesNotMatch(recallPanel.textContent, /Reason|provider_cooldown|semantic_unavailable|provider_configuration|provider_unavailable|remote_not_authorized|hybrid|retrievalLatencyMs|available|PRIVATE_/);
    const roleRecallTexts = (role) => [...rootElement.querySelectorAll(`[aria-label="${role} role slot"] .agent-role-recall-badge`)]
      .map((badge) => badge.textContent.trim().replace(/\s+/g, ' '));
    assert.deepEqual(roleRecallTexts('Code'), ['workerDispatch, taskResume']);
    assert.deepEqual(roleRecallTexts('Debug'), ['toolError']);
    assert.deepEqual(roleRecallTexts('Research'), ['workerDispatch']);
    assert.deepEqual(roleRecallTexts('Specs'), ['Trigger not reported']);
    assert.deepEqual(roleRecallTexts('Verify'), []);
    assert.doesNotMatch(page, /PRIVATE_SESSION|PRIVATE_TASK|PRIVATE_CONTEXT|PRIVATE_OUTPUT/);
    const memoryColumn = rootElement.querySelector('.agent-memory-column');
    assert.ok(memoryColumn.querySelector('#agent-memory-context-title'));
    assert.ok(memoryColumn.querySelector('#agent-recall-title'));
    assert.equal(rootElement.querySelector('.agent-interactions'), null);
    assert.match(page, /worker-planReported status · succeeded/);
    assert.match(page, /worker-researchReported status · succeeded/);
    assert.match(page, /worker-buildReported status · succeeded/);
    assert.match(rootElement.querySelector('[aria-label="Research role slot"]').textContent, /Succeeded/);
    assert.equal(rootElement.querySelector('[aria-label="Debug role slot"] .agent-role-skill-badge')?.textContent, 'old-skill');
  };

  try {
    await act(async () => {
      root.render(render());
      await new Promise((resolve) => setImmediate(resolve));
    });
    checkBeforeExpiry();
    const callsBeforeExpiry = fetchCalls;
    await advance(58_999);
    checkBeforeExpiry();
    assert.equal(fetchCalls, callsBeforeExpiry, 'time-based expiry does not wait for a network refresh');

    await advance(1);
    const page = pageText();
    assert.doesNotMatch(page, /expired_worker_tool|expired_flow_tool|expired_log_tool|expired_interaction_tool/);
    assert.doesNotMatch(page, /Research · succeeded|Build · succeeded/);
    assert.doesNotMatch(rootElement.querySelector('[aria-label="Research role slot"]').textContent, /Succeeded/);
    assert.match(page, /worker-buildReported status · succeeded/, 'the newer successful session remains inside its own TTL');
    assert.doesNotMatch(page, /fresh_worker_tool|fresh_flow_tool|fresh_interaction_tool/);
    assert.doesNotMatch(page, /running_worker_tool|running_flow_tool|running_interaction_tool/);
    assert.doesNotMatch(page, /error_worker_tool|error_flow_tool|error_interaction_tool/);
    assert.match(page, /old-skill/);
    assert.match(page, /worker-debugReported status · failed/);
    assert.match(page, /worker-verifyReported status · interrupted/);
    assert.match(page, /worker-specsReported status · succeeded/);
    assert.match(page, /worker-researchReported status · succeeded/);
    assert.match(rootElement.querySelector('[aria-label="Specs role slot"]').textContent, /Failed/);
    assert.match(rootElement.querySelector('[aria-label="Verify role slot"]').textContent, /Interrupted/);
    assert.equal(activePayload.workers[0].activity[0].tool, 'expired_worker_tool', 'expiry leaves the observed API data unchanged');
    assert.equal(summary.runs[0].status, 'succeeded');
    assert.equal(events[0].tool, 'expired_interaction_tool');
    assert.equal(fetchCalls, callsBeforeExpiry, 'the page hid entries without fetching new history');

    await advance(1);
    assert.equal(events.find((event) => event.type === 'session').status, 'succeeded', 'the unrendered history remains unchanged');
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    Date.now = original.dateNow;
    globalThis.fetch = original.fetch;
    window.setTimeout = original.setTimeout;
    window.clearTimeout = original.clearTimeout;
    for (const [name, value] of Object.entries({
      window: original.window,
      document: original.document,
      HTMLElement: original.HTMLElement,
    })) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
    if (original.actEnvironment === undefined) delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    else globalThis.IS_REACT_ACT_ENVIRONMENT = original.actEnvironment;
  }
});

test('memory context shows only observed graph relationships and preserves safe modal selection', async () => {
  const source = await readAgentMemorySource();
  assert.match(source, /projectObservedMemoryRelations\(graphNodes, map\.memoryEdges\)/);
  assert.match(source, /Observed relationships/);
  assert.match(source, /injectionDetails/);
  assert.match(source, /entry\.intent/);
  assert.match(source, /entry\.summary/);
  assert.match(source, /reasons\.length \? reasons\.join\(', '\) : 'Not reported'/);
  assert.match(source, /aria-pressed=\{selected === key\}/);
  assert.match(source, /<AgentMemoryDetailsModal node=\{selectedNode\}/);
});

test('desktop internal scroll regions and mobile natural flow are explicitly reachable', async () => {
  const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');
  const dashboard = css.slice(css.lastIndexOf('/* Guarana execution dashboard. */'));
  assert.match(dashboard, /\.agent-widget-scroll\s*\{[^}]*overflow:auto/);
  assert.match(dashboard, /\.agent-execution-graph\s*\{[^}]*overflow:hidden/);
  assert.match(dashboard, /@media \(max-width:760px\)\s*\{[\s\S]*main\.app-main:has\(\.agent-memory\)\s*\{[^}]*height:auto[^}]*overflow:visible/);
  assert.match(dashboard, /@media \(max-width:760px\)\s*\{[\s\S]*\.agent-memory-layout\s*\{[^}]*grid-template-columns:minmax\(0,1fr\)[^}]*grid-template-areas:none/);
  assert.match(dashboard, /\.agent-memory-layout > \* \{ grid-area:auto; \}/);
  assert.match(dashboard, /\.agent-memory-layout\s*\{[^}]*min-width:0/);
  assert.match(dashboard, /\.agent-execution-roles\s*\{[^}]*grid-template-columns:repeat\(5,176px\)/);
  assert.match(dashboard, /\.agent-execution-canvas\s*\{[^}]*overflow:hidden/);
  assert.match(dashboard, /\.agent-role-skill-badges\s*\{/);
  assert.doesNotMatch(dashboard, /\.agent-role-slot-activities\s*\{/);
  assert.doesNotMatch(dashboard, /agent-execution-roles[^}]*overflow-x:auto/);
  assert.doesNotMatch(dashboard, /\.agent-execution-row/);
  assert.match(dashboard, /prefers-reduced-motion:reduce/);
});
