import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../app.js';

const ACTIVE_PATH = '/api/session/active';
const SESSIONS_PATH = '/api/session?limit=100&order=desc';

async function withServer(execFileImpl, run) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-opencode-active-'));
  const root = path.join(tmp, 'project');
  fs.mkdirSync(root, { recursive: true });
  const app = createApp({ root, distDir: path.join(tmp, 'dist'), execFileImpl });
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, () => resolve(listener));
  });
  const base = `http://localhost:${server.address().port}`;
  try {
    await run({ base, root });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function requestOutputs(outputs, calls) {
  return (executable, args, options, callback) => {
    calls.push({ executable, args, options });
    const output = outputs[args[2]];
    callback(output?.error || null, output?.stdout ?? '', output?.stderr ?? '');
  };
}

test('active-subagents projects distinct explicitly linked busy/running sessions only', async () => {
  const calls = [];
  const outputs = {
    [ACTIVE_PATH]: { stdout: JSON.stringify({ data: {
      busy: { type: 'busy' },
      running: { type: 'running' },
      idle: { type: 'idle' },
      noParent: { type: 'busy' },
      noAgent: { type: 'running' },
      whitespace: { type: 'busy' },
      unlisted: { type: 'running' },
    } }) },
    [SESSIONS_PATH]: { stdout: JSON.stringify({ data: [
      { id: 'busy', parentID: 'parent-1', agent: 'worker', title: 'PRIVATE_TITLE', prompt: 'PRIVATE_PROMPT' },
      { id: 'busy', parentID: 'parent-1', agent: 'worker' },
      { id: 'running', parentID: 'parent-2', agent: 'verify' },
      { id: 'idle', parentID: 'parent-3', agent: 'worker' },
      { id: 'noParent', parentID: '', agent: 'worker' },
      { id: 'noAgent', parentID: 'parent-4', agent: '' },
      { id: 'whitespace', parentID: '  ', agent: 'worker' },
      { id: 'missing-agent', parentID: 'parent-5' },
    ] }) },
  };

  await withServer(requestOutputs(outputs, calls), async ({ base, root }) => {
    const response = await fetch(`${base}/api/opencode/active-subagents`);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.available, true);
    assert.equal(body.runningCount, 2);
    assert.deepEqual(body.workers.map(({ agent, status }) => ({ agent, status })), [
      { agent: 'worker', status: 'busy' },
      { agent: 'verify', status: 'running' },
    ]);
    assert.deepEqual(Object.keys(body).sort(), [
      'available', 'flow', 'logs', 'managerEdges', 'managers', 'projectName', 'recentRuns', 'runningCount', 'workers',
    ]);
    assert.deepEqual(body.managers.map(({ status }) => status), ['unavailable', 'unavailable']);
    assert.deepEqual(body.managerEdges.map(({ to }) => to), body.workers.map(({ key }) => key));
    assert.doesNotMatch(JSON.stringify(body), /parent-1|parent-2|PRIVATE_TITLE|PRIVATE_PROMPT/);
    assert.match(JSON.stringify(body), /worker|busy/);
    assert.doesNotMatch(JSON.stringify(body), /PRIVATE_TITLE|PRIVATE_PROMPT/);
    assert.equal(calls.length, 2);
    assert.deepEqual(calls.map(({ args }) => args).sort((a, b) => a[2].localeCompare(b[2])), [
      ['api', 'get', ACTIVE_PATH],
      ['api', 'get', SESSIONS_PATH],
    ].sort((a, b) => a[2].localeCompare(b[2])));
    for (const call of calls) {
      assert.equal(call.executable, process.env.OPENCODE_BIN || 'opencode');
      assert.equal(call.options.cwd, root);
      assert.equal(call.options.shell, false);
      assert.ok(call.options.timeout > 0 && call.options.timeout <= 5000);
      assert.ok(call.options.maxBuffer > 0 && call.options.maxBuffer <= 4 * 1024 * 1024);
    }
  });
});

test('active-subagents preserves a valid zero as available', async () => {
  const outputs = {
    [ACTIVE_PATH]: { stdout: JSON.stringify({}) },
    [SESSIONS_PATH]: { stdout: JSON.stringify([]) },
  };
  await withServer(requestOutputs(outputs, []), async ({ base }) => {
    const response = await fetch(`${base}/api/opencode/active-subagents`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      available: true, runningCount: 0, workers: [], recentRuns: [], managers: [], managerEdges: [],
      projectName: 'project', flow: [], logs: [],
    });
  });
});

test('active-subagents projects only observed parent sessions and opaque manager-child links', async () => {
  const privateParentID = 'PARENT_PRIVATE_DO_NOT_LEAK';
  const privateWorkerID = 'WORKER_PRIVATE_DO_NOT_LEAK';
  const privateUnlistedParentID = 'UNLISTED_PARENT_PRIVATE_DO_NOT_LEAK';
  const privateWorkerWithoutListedParentID = 'UNLISTED_WORKER_PRIVATE_DO_NOT_LEAK';
  const privateWorkerWithoutParentID = 'BLANK_PARENT_WORKER_PRIVATE_DO_NOT_LEAK';
  const privateSelfParentWorkerID = 'SELF_PARENT_WORKER_PRIVATE_DO_NOT_LEAK';
  const privateWorkerTwoID = 'WORKER_TWO_PRIVATE_DO_NOT_LEAK';
  const outputs = {
    [ACTIVE_PATH]: { stdout: JSON.stringify({ data: {
      [privateParentID]: { type: 'idle' },
      [privateWorkerID]: { type: 'busy' },
      [privateWorkerTwoID]: { type: 'running' },
      [privateWorkerWithoutListedParentID]: { type: 'busy' },
      [privateWorkerWithoutParentID]: { type: 'busy' },
      [privateSelfParentWorkerID]: { type: 'busy' },
    } }) },
    [SESSIONS_PATH]: { stdout: JSON.stringify({ data: [
      { id: privateParentID, title: 'PRIVATE_PARENT_TITLE', prompt: 'PRIVATE_PARENT_PROMPT' },
      { id: privateWorkerID, parentID: privateParentID, agent: 'worker-code', title: 'PRIVATE_WORKER_TITLE' },
      { id: privateWorkerTwoID, parentID: privateParentID, agent: 'worker-verify', args: 'PRIVATE_ARGS' },
      { id: privateWorkerWithoutListedParentID, parentID: privateUnlistedParentID, agent: 'worker-plan' },
      { id: privateWorkerWithoutParentID, parentID: '', agent: 'worker-blank-parent' },
      { id: privateSelfParentWorkerID, parentID: privateSelfParentWorkerID, agent: 'worker-self-parent' },
    ] }) },
  };

  await withServer(requestOutputs(outputs, []), async ({ base }) => {
    const endpoint = `${base}/api/opencode/active-subagents`;
    const first = await (await fetch(endpoint)).json();
    const second = await (await fetch(endpoint)).json();
    assert.equal(first.available, true);
    assert.equal(first.managers.length, 2);
    assert.deepEqual(first.managers.map(({ status }) => status), ['idle', 'unavailable']);
    assert.deepEqual(first.workers.map(({ agent }) => agent), [
      'worker-code', 'worker-verify', 'worker-plan', 'worker-self-parent',
    ]);
    assert.deepEqual(first.managerEdges, [
      { from: first.managers[0].key, to: first.workers[0].key },
      { from: first.managers[0].key, to: first.workers[1].key },
      { from: first.managers[1].key, to: first.workers[2].key },
    ]);
    assert.deepEqual(first.workers.map(({ key }) => key), second.workers.map(({ key }) => key));
    assert.deepEqual(first.managers.map(({ key }) => key), second.managers.map(({ key }) => key));
    assert.deepEqual(first.managerEdges, second.managerEdges);
    assert.match(first.managers[0].key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.match(first.workers[0].key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.notEqual(first.managers[0].key, privateParentID);
    assert.notEqual(first.workers[0].key, privateWorkerID);
    assert.notEqual(first.managerEdges[0].to, privateWorkerID);
    assert.deepEqual(Object.keys(first.managers[0]).sort(), ['key', 'model', 'status']);
    assert.equal(first.managers[0].model, null);
    assert.deepEqual(Object.keys(first.managerEdges[0]).sort(), ['from', 'to']);
    assert.doesNotMatch(JSON.stringify(first), /PARENT_PRIVATE|WORKER_PRIVATE|UNLISTED_|BLANK_PARENT_|SELF_PARENT_|PRIVATE_/);
  });
});

test('active-subagents returns opaque stable workers with safe newest-first matching activity', async () => {
  const privateSessionID = 'SESSION_PRIVATE_DO_NOT_LEAK';
  const calls = [];
  const outputs = {
    [ACTIVE_PATH]: { stdout: JSON.stringify({ data: {
      [privateSessionID]: { type: 'busy' },
      runningSession: { type: 'running' },
      secretAgent: { type: 'busy' },
      duplicate: { type: 'running' },
      noParent: { type: 'busy' },
      idle: { type: 'idle' },
    } }) },
    [SESSIONS_PATH]: { stdout: JSON.stringify({ data: [
      { id: privateSessionID, parentID: 'PARENT_PRIVATE_DO_NOT_LEAK', agent: 'worker-one', title: 'PRIVATE_TITLE', prompt: 'PRIVATE_PROMPT', time: { created: 1000, updated: 2000 } },
      { id: privateSessionID, parentID: 'another-parent', agent: 'duplicate-agent' },
      { id: 'runningSession', parentID: 'parent-running', agent: 'verify_worker', time: { created: 3000, updated: 1e100 } },
      { id: 'secretAgent', parentID: 'parent-secret', agent: 'api_key' },
      { id: 'duplicate', parentID: 'parent-duplicate', agent: 'worker two' },
      { id: 'noParent', parentID: '  ', agent: 'worker' },
      { id: 'idle', parentID: 'parent-idle', agent: 'worker' },
    ] }) },
  };
  const eventRows = [
    ...Array.from({ length: 25 }, (_, index) => ({
      ts: index + 1,
      type: 'workflow',
      status: index === 24 ? 'busy' : 'PRIVATE_STATUS',
      sessionID: privateSessionID,
      note: 'PRIVATE_NOTE',
      task: 'PRIVATE_TASK',
    })),
    { ts: 30, type: 'tool', status: 'private-status', tool: 'read_file', ok: true, sessionID: privateSessionID, args: 'PRIVATE_ARGS', output: 'PRIVATE_OUTPUT' },
    { ts: 31, type: 'skill-execution', status: 'running', skill: 'git-release', sessionID: privateSessionID, args: { id: 'PRIVATE_ARGS' }, body: 'PRIVATE_BODY', output: 'PRIVATE_OUTPUT' },
    { ts: 32, type: 'skill-execution', status: 'completed', skill: '../unsafe', sessionID: privateSessionID, args: 'PRIVATE_ARGS' },
    { ts: 33, type: 'skill-execution', status: 'running', skill: 'unmatched-skill', sessionID: 'OTHER_PRIVATE_SESSION', output: 'PRIVATE_OUTPUT' },
    { ts: 29, type: 'tool-execution', status: 'running', tool: 'search_files', sessionID: privateSessionID, args: 'PRIVATE_ARGS', output: 'PRIVATE_OUTPUT' },
    { ts: 41, type: 'tool-execution', status: 'running', tool: 'stale_tool', callID: 'same-call', sessionID: privateSessionID },
    { ts: 42, type: 'tool-execution', status: 'completed', tool: 'stale_tool', callID: 'same-call', sessionID: privateSessionID },
    { ts: 43, type: 'tool-execution', status: 'running', tool: 'current_tool', callID: 'current-call', sessionID: privateSessionID },
    { ts: 40, type: 'tool', tool: 'api_key=PRIVATE_CREDENTIAL', ok: false, sessionID: privateSessionID, error: 'PRIVATE_ERROR' },
    { ts: 50, type: 'secret-event', status: 'error', sessionID: privateSessionID, prompt: 'PRIVATE_PROMPT' },
    { ts: 60, type: 'session', status: 'error', sessionID: 'unrelated-session', prompt: 'PRIVATE_OTHER_SESSION' },
    { ts: 'invalid', type: 'todo', status: 'completed', sessionID: privateSessionID, todo: 'PRIVATE_TODO' },
    { ts: 100, type: 'session', status: 'running', sessionID: 'runningSession', parentSessionID: 'PRIVATE_PARENT_EVENT', output: 'PRIVATE_OUTPUT' },
  ];

  await withServer(requestOutputs(outputs, calls), async ({ base, root }) => {
    const telemetryDir = path.join(root, '.specs', 'state', 'telemetry');
    fs.mkdirSync(telemetryDir, { recursive: true });
    fs.writeFileSync(path.join(telemetryDir, 'events.jsonl'), `${eventRows.map((row) => JSON.stringify(row)).join('\n')}\n`);

    const first = await (await fetch(`${base}/api/opencode/active-subagents`)).json();
    const second = await (await fetch(`${base}/api/opencode/active-subagents`)).json();
    assert.equal(first.available, true);
    assert.equal(first.runningCount, 4);
    assert.equal(first.workers.length, 2);
    assert.deepEqual(first.managers.map(({ status }) => status), ['unavailable', 'unavailable']);
    assert.deepEqual(first.managerEdges.map(({ to }) => to), first.workers.map(({ key }) => key));
    assert.deepEqual(first.workers.map(({ agent, status, createdAt, updatedAt, startedAt }) => ({ agent, status, createdAt, updatedAt, startedAt })), [
      { agent: 'worker-one', status: 'busy', createdAt: 1000, updatedAt: 2000, startedAt: null },
      { agent: 'verify_worker', status: 'running', createdAt: 3000, updatedAt: null, startedAt: null },
    ]);
    assert.deepEqual(first.workers.map((worker) => worker.key), second.workers.map((worker) => worker.key));
    assert.match(first.workers[0].key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.notEqual(first.workers[0].key, privateSessionID);
    assert.equal(first.workers[0].activity.length, 20);
    assert.deepEqual(first.workers[0].activity[0], { ts: 43, type: 'tool-execution', status: 'running', tool: 'current_tool' });
    assert.deepEqual(first.workers[0].activity[1], { ts: 42, type: 'tool-execution', status: 'used', tool: 'stale_tool' });
    assert.deepEqual(first.workers[0].activity[2], { ts: 40, type: 'tool', status: 'error', ok: false });
    assert.deepEqual(first.workers[0].activity[3], { ts: 31, type: 'skill-execution', status: 'running', skill: 'git-release' });
    assert.deepEqual(first.workers[0].activity[4], { ts: 30, type: 'tool', status: 'ok', tool: 'read_file', ok: true });
    assert.deepEqual(first.workers[0].activity[5], { ts: 29, type: 'tool-execution', status: 'running', tool: 'search_files' });
    assert.deepEqual(first.workers[0].activity[6], { ts: 25, type: 'workflow', status: 'busy' });
    assert.deepEqual(first.workers[0].activity.at(-1), { ts: 12, type: 'workflow', status: 'observed' });
    assert.equal(first.workers[0].activity.filter((event) => event.tool === 'stale_tool').length, 1);
    assert.deepEqual(first.workers[1].activity, [{ ts: 100, type: 'session', status: 'running' }]);
    assert.deepEqual(Object.keys(first.workers[0]).sort(), ['activity', 'agent', 'createdAt', 'key', 'startedAt', 'status', 'updatedAt']);
    assert.deepEqual(Object.keys(first.workers[0].activity[2]).sort(), ['ok', 'status', 'ts', 'type']);
    assert.equal(first.workers[0].activity.some((event) => event.skill === 'unmatched-skill'), false);
    assert.equal(first.workers[0].activity.some((event) => event.sessionID), false);
    assert.doesNotMatch(JSON.stringify(first), /SESSION_PRIVATE|PARENT_PRIVATE|PRIVATE_|parent-running|parent-secret|same-call|current-call/);
    assert.doesNotMatch(JSON.stringify(first), /secretAgent|api_key|worker two|duplicate-agent/);
    assert.equal(calls.length, 4);
  });
});

test('active-subagents bounds the returned worker list to the public session limit', async () => {
  const sessions = Array.from({ length: 101 }, (_, index) => ({
    id: `session-${index}`, parentID: 'parent', agent: 'worker', time: { created: index, updated: index + 1 },
  }));
  const active = Object.fromEntries(sessions.map((session, index) => [session.id, { type: index % 2 ? 'running' : 'busy' }]));
  const outputs = {
    [ACTIVE_PATH]: { stdout: JSON.stringify(active) },
    [SESSIONS_PATH]: { stdout: JSON.stringify(sessions) },
  };
  await withServer(requestOutputs(outputs, []), async ({ base }) => {
    const body = await (await fetch(`${base}/api/opencode/active-subagents`)).json();
    assert.equal(body.available, true);
    assert.equal(body.runningCount, 101);
    assert.equal(body.workers.length, 100);
    assert.equal(body.managers.length, 1);
    assert.equal(body.managerEdges.length, 100);
    assert.equal(new Set(body.workers.map((worker) => worker.key)).size, 100);
  });
});

test('active-subagents returns the privacy-safe unavailable shape for malformed output and command failures', async () => {
  let mode = 'malformed-json';
  const calls = [];
  const execFileImpl = (executable, args, options, callback) => {
    calls.push({ executable, args, options });
    if (mode === 'malformed-json') {
      callback(null, args[2] === ACTIVE_PATH ? '{not json SECRET_SESSION' : '[]', 'SECRET_STDERR');
    } else if (mode === 'malformed-shape') {
      callback(null, args[2] === ACTIVE_PATH ? '{"data":[]}' : '[]', 'SECRET_STDERR');
    } else {
      callback(Object.assign(new Error('PRIVATE_RAW_ERROR /secret/path'), { code: mode === 'missing' ? 'ENOENT' : 'ETIMEDOUT' }),
        'PRIVATE_RAW_OUTPUT', 'PRIVATE_STDERR');
    }
  };

  await withServer(execFileImpl, async ({ base }) => {
    for (const nextMode of ['malformed-json', 'malformed-shape', 'error', 'missing']) {
      mode = nextMode;
      calls.length = 0;
      const response = await fetch(`${base}/api/opencode/active-subagents`);
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.deepEqual(body, { available: false, runningCount: 0 });
      assert.deepEqual(Object.keys(body).sort(), ['available', 'runningCount']);
      assert.doesNotMatch(JSON.stringify(body), /SECRET|PRIVATE|ENOENT|ETIMEDOUT|secret\/path/);
      assert.equal(calls.length, 2);
    }
  });
});

test('active-subagents projects V2 lifecycle timing, explicit outcomes, safe Manager context, and exact-match live logs', async () => {
  const privateIDs = {
    manager: 'PRIVATE_MANAGER_SESSION',
    codeOne: 'PRIVATE_CODE_SESSION_ONE',
    codeTwo: 'PRIVATE_CODE_SESSION_TWO',
    research: 'PRIVATE_RESEARCH_SESSION',
    verify: 'PRIVATE_VERIFY_SESSION',
    idle: 'PRIVATE_IDLE_WITHOUT_OUTCOME',
  };
  const outputs = {
    [ACTIVE_PATH]: { stdout: JSON.stringify({ data: {
      [privateIDs.manager]: { type: 'idle' },
      [privateIDs.codeOne]: { type: 'busy' },
      [privateIDs.codeTwo]: { type: 'running' },
    } }) },
    [SESSIONS_PATH]: { stdout: JSON.stringify({ data: [
      {
        id: privateIDs.manager, agent: 'general',
        model: { id: 'claude-sonnet-4', providerID: 'anthropic', variant: 'high', apiKey: 'PRIVATE_MODEL_SECRET' },
        time: { created: 4_000, updated: 8_000 },
      },
      { id: privateIDs.codeOne, parentID: privateIDs.manager, agent: 'worker-code', time: { created: 4_500, updated: 5_100 }, prompt: 'PRIVATE_TASK' },
      { id: privateIDs.codeTwo, parentID: privateIDs.manager, agent: 'worker-code', time: { created: 5_500, updated: 6_100 } },
      { id: privateIDs.research, parentID: privateIDs.manager, agent: 'worker-research', time: { created: 6_500, updated: 7_500 } },
      { id: privateIDs.verify, parentID: privateIDs.manager, agent: 'worker-verify', outcome: 'interrupted', time: { created: 7_000, updated: 8_000 } },
      { id: privateIDs.idle, parentID: privateIDs.manager, agent: 'worker-debug', outcome: 'succeeded', time: { created: 1_000, updated: 9_000 } },
    ] }) },
  };
  const eventRows = [
    { ts: 4_600, type: 'session-execution', status: 'started', sessionID: privateIDs.codeOne, prompt: 'PRIVATE_PROMPT' },
    { ts: 4_700, type: 'tool-execution', status: 'running', tool: 'read_file', callID: 'code-call', sessionID: privateIDs.codeOne, args: 'PRIVATE_ARGUMENTS' },
    { ts: 4_800, type: 'tool-execution', status: 'error', tool: 'failed_tool', callID: 'failed-call', sessionID: privateIDs.codeOne, error: 'PRIVATE_ERROR' },
    { ts: 5_000, type: 'tool-execution', status: 'completed', tool: 'read_file', callID: 'code-call', sessionID: privateIDs.codeOne, output: 'PRIVATE_OUTPUT' },
    { ts: 5_050, type: 'tool-execution', status: 'completed', tool: 'wrong_session', sessionID: `${privateIDs.codeOne}-suffix` },
    { ts: 5_600, type: 'session-execution', status: 'started', sessionID: privateIDs.codeTwo },
    { ts: 5_700, type: 'skill-execution', status: 'completed', skill: 'safe-skill', sessionID: privateIDs.codeTwo, body: 'PRIVATE_SKILL_BODY' },
    { ts: 6_600, type: 'session-execution', status: 'started', sessionID: privateIDs.research },
    { ts: 7_500, type: 'session-execution', status: 'failed', sessionID: privateIDs.research, error: 'PRIVATE_ERROR_BODY' },
    { ts: 9_000, type: 'session-execution', status: 'succeeded', sessionID: `${privateIDs.research}-suffix` },
  ];

  await withServer(requestOutputs(outputs, []), async ({ base, root }) => {
    const telemetryDir = path.join(root, '.specs', 'state', 'telemetry');
    fs.mkdirSync(telemetryDir, { recursive: true });
    fs.writeFileSync(path.join(telemetryDir, 'events.jsonl'), `${eventRows.map((row) => JSON.stringify(row)).join('\n')}\n`);

    const response = await fetch(`${base}/api/opencode/active-subagents`);
    const body = await response.json();
    assert.equal(body.available, true);
    assert.equal(body.runningCount, 2);
    assert.equal(body.projectName, 'project');
    assert.equal(body.workers.length, 2);
    assert.deepEqual(body.workers.map(({ agent, status, startedAt }) => ({ agent, status, startedAt })), [
      { agent: 'worker-code', status: 'busy', startedAt: 4_600 },
      { agent: 'worker-code', status: 'running', startedAt: 5_600 },
    ]);
    assert.deepEqual(body.managers.map(({ status, model }) => ({ status, model })), [{
      status: 'idle',
      model: { id: 'claude-sonnet-4', providerID: 'anthropic', variant: 'high' },
    }]);
    assert.deepEqual(body.workers[0].activity.find(({ tool }) => tool === 'read_file'), {
      ts: 5_000, type: 'tool-execution', status: 'used', tool: 'read_file',
    });
    assert.deepEqual(body.workers[0].activity.find(({ tool }) => tool === 'failed_tool'), {
      ts: 4_800, type: 'tool-execution', status: 'error', tool: 'failed_tool',
    });
    assert.equal(body.workers[0].activity.some(({ tool }) => tool === 'wrong_session'), false);
    assert.deepEqual(body.recentRuns.map(({ agent, status, startedAt, endedAt, durationMs }) =>
      ({ agent, status, startedAt, endedAt, durationMs })), [
      { agent: 'worker-research', status: 'failed', startedAt: 6_600, endedAt: 7_500, durationMs: 900 },
      { agent: 'worker-verify', status: 'interrupted', startedAt: null, endedAt: null, durationMs: null },
      { agent: 'worker-debug', status: 'succeeded', startedAt: null, endedAt: null, durationMs: null },
    ]);
    assert.equal(body.recentRuns.find(({ agent }) => agent === 'worker-debug').updatedAt, 9_000);
    assert.equal(body.recentRuns.find(({ agent }) => agent === 'worker-research').status, 'failed', 'a suffix event cannot complete the exact session');
    assert.ok(body.flow.some(({ type, role, status }) => type === 'dispatch' && role === 'Research' && status === 'observed'));
    assert.ok(body.flow.some(({ type, role, status, tool }) => type === 'tool' && role === 'Code' && status === 'used' && tool === 'read_file'));
    assert.ok(body.flow.some(({ type, role, status, tool }) => type === 'tool' && role === 'Code' && status === 'error' && tool === 'failed_tool'));
    assert.ok(body.flow.some(({ type, role, status, skill }) => type === 'skill' && role === 'Code' && status === 'completed' && skill === 'safe-skill'));
    assert.ok(body.flow.some(({ type, role, status }) => type === 'execution' && role === 'Research' && status === 'failed'));
    assert.deepEqual(body.logs[0], body.flow.at(-1));
    assert.doesNotMatch(JSON.stringify(body), /PRIVATE_|apiKey|api_key|PRIVATE_ERROR|PRIVATE_OUTPUT|PRIVATE_ARGUMENTS|PRIVATE_SKILL_BODY/);
    assert.doesNotMatch(JSON.stringify(body), new RegExp(root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    for (const id of Object.values(privateIDs)) assert.equal(JSON.stringify(body).includes(id), false);
  });
});

test('latest lifecycle event controls stale outcomes and active elapsed timing', async () => {
  const outputs = {
    [ACTIVE_PATH]: { stdout: JSON.stringify({ data: {
      'PRIVATE_BUSY_AFTER_TERMINAL': { type: 'busy' },
    } }) },
    [SESSIONS_PATH]: { stdout: JSON.stringify({ data: [
      {
        id: 'PRIVATE_BUSY_AFTER_TERMINAL',
        parentID: 'PRIVATE_PARENT',
        agent: 'worker-code',
        time: { created: 100, updated: 250 },
      },
      {
        id: 'PRIVATE_RESTARTED_NOT_ACTIVE',
        parentID: 'PRIVATE_PARENT',
        agent: 'worker-debug',
        outcome: 'succeeded',
        time: { created: 300, updated: 550 },
      },
      {
        id: 'PRIVATE_INVALID_TERMINAL_TIMESTAMP',
        parentID: 'PRIVATE_PARENT',
        agent: 'worker-research',
        outcome: 'succeeded',
        time: { created: 600, updated: 950 },
      },
    ] }) },
  };
  const eventRows = [
    { ts: 150, type: 'session-execution', status: 'started', sessionID: 'PRIVATE_BUSY_AFTER_TERMINAL' },
    { ts: 200, type: 'session-execution', status: 'succeeded', sessionID: 'PRIVATE_BUSY_AFTER_TERMINAL' },
    { ts: 350, type: 'session-execution', status: 'started', sessionID: 'PRIVATE_RESTARTED_NOT_ACTIVE' },
    { ts: 400, type: 'session-execution', status: 'succeeded', sessionID: 'PRIVATE_RESTARTED_NOT_ACTIVE' },
    { ts: 500, type: 'session-execution', status: 'started', sessionID: 'PRIVATE_RESTARTED_NOT_ACTIVE' },
    { ts: 'INVALID_TIMESTAMP', type: 'session-execution', status: 'succeeded', sessionID: 'PRIVATE_INVALID_TERMINAL_TIMESTAMP' },
  ];

  await withServer(requestOutputs(outputs, []), async ({ base, root }) => {
    const telemetryDir = path.join(root, '.specs', 'state', 'telemetry');
    fs.mkdirSync(telemetryDir, { recursive: true });
    fs.writeFileSync(path.join(telemetryDir, 'events.jsonl'), `${eventRows.map((row) => JSON.stringify(row)).join('\n')}\n`);

    const body = await (await fetch(`${base}/api/opencode/active-subagents`)).json();
    assert.equal(body.runningCount, 1);
    assert.deepEqual(body.workers.map(({ agent, status, startedAt, createdAt, updatedAt }) =>
      ({ agent, status, startedAt, createdAt, updatedAt })), [
      { agent: 'worker-code', status: 'busy', startedAt: null, createdAt: 100, updatedAt: 250 },
    ]);
    assert.deepEqual(body.recentRuns.map(({ agent, endedAt, updatedAt, terminalTimestampInvalid }) =>
      ({ agent, endedAt, updatedAt, terminalTimestampInvalid })), [
      { agent: 'worker-research', endedAt: null, updatedAt: 950, terminalTimestampInvalid: true },
    ], 'invalid terminal timestamps remain distinguishable from absent timestamps');
    assert.doesNotMatch(JSON.stringify(body), /PRIVATE_/);
  });
});
