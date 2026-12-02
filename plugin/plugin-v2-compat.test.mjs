import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import MemoryPlugin, { GuaranaMemory } from './guarana-memory.js';
import OrchestratorPlugin, { GuaranaOrchestrator } from './guarana-orchestrator.js';
import TelemetryPlugin, { GuaranaTelemetry } from './guarana-telemetry.js';
import { summarize } from '../telemetry/summary.mjs';
import { apply, createWorkflow, load, save, workflowFile } from '../orchestrator/state.js';

const temporaryDirectories = [];
function temporaryDirectory(prefix) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function mockContext(directory, events = [], session = {}) {
  const tools = new Map();
  const toolHooks = new Map();
  const sessionHooks = new Map();
  let setDefaultAgent;
  let finishEvents;
  let subscriptionSignal;
  const eventDrained = new Promise((resolve) => { finishEvents = resolve; });
  return {
    tools,
    toolHooks,
    sessionHooks,
    eventDrained,
    get setDefaultAgent() { return setDefaultAgent; },
    get subscriptionSignal() { return subscriptionSignal; },
    location: { directory },
    tool: {
      transform: async (register) => register({ add: (tool) => tools.set(tool.name, tool) }),
      hook: async (name, hook) => toolHooks.set(name, hook),
    },
    session: {
      ...session,
      hook: async (name, hook) => sessionHooks.set(name, hook),
    },
    agent: {
      transform: async (register) => register({ default: (id) => { setDefaultAgent = id; } }),
    },
    event: {
      subscribe: ({ signal }) => {
        subscriptionSignal = signal;
        return {
          async *[Symbol.asyncIterator]() {
            try {
              yield* events;
            } finally {
              finishEvents();
            }
          },
        };
      },
    },
  };
}

const eventsFile = (directory) => path.join(directory, '.specs', 'state', 'telemetry', 'events.jsonl');
const readEvents = (directory) => {
  try {
    return fs.readFileSync(eventsFile(directory), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
  } catch {
    return [];
  }
};

describe('hybrid V1/V2 plugin entrypoints', () => {
  const plugins = [
    [MemoryPlugin, GuaranaMemory, 'guarana.memory'],
    [OrchestratorPlugin, GuaranaOrchestrator, 'guarana.orchestrator'],
    [TelemetryPlugin, GuaranaTelemetry, 'guarana.telemetry'],
  ];

  for (const [definition, legacyFactory, id] of plugins) {
    it(`${id} exposes a stable V2 setup and the V1 server factory`, async () => {
      assert.equal(definition.id, id);
      assert.equal(typeof definition.setup, 'function');
      assert.equal(typeof definition.server, 'function');
      const hooks = await definition.server({ directory: temporaryDirectory('guarana-v1-entrypoint-') });
      if (id === 'guarana.memory') {
        assert.ok(hooks.tool.memory_search);
        assert.equal(typeof hooks['session.created'], 'function');
      } else if (id === 'guarana.orchestrator') {
        assert.ok(hooks.tool.workflow_get);
        assert.equal(typeof hooks['chat.message'], 'function');
      } else {
        assert.equal(typeof hooks['tool.execute.after'], 'function');
        assert.equal(typeof hooks.event, 'function');
      }
    });
  }

  it('memory setup registers V2 tools, context, and lifecycle event behavior', async () => {
    const directory = temporaryDirectory('guarana-v2-memory-');
    const sessionID = 'memory-v2-session';
    const context = mockContext(directory, [
      { type: 'session.created', properties: { info: { id: sessionID } } },
    ], {
      get: async ({ sessionID: id }) => ({ id, directory }),
    });
    const cleanup = await MemoryPlugin.setup(context);
    await context.eventDrained;

    assert.ok(context.tools.has('memory_save_node'));
    const result = await context.tools.get('memory_search').execute({ query: 'missing' }, { sessionID });
    assert.deepEqual(JSON.parse(result.content), { results: [], count: 0 });
    const request = { sessionID, system: [] };
    await context.sessionHooks.get('context')(request);
    assert.match(request.system.map((item) => item.text).join('\n'), /Guarana automatic memory/);
    assert.ok(readEvents(directory).some((event) => event.type === 'memory-session' && event.status === 'created'));
    cleanup();
    assert.equal(context.subscriptionSignal.aborted, true);
  });

  it('orchestrator setup adapts prompt, context, tools, and agent default transforms', async () => {
    const directory = temporaryDirectory('guarana-v2-orchestrator-');
    const oldXdg = process.env.XDG_CONFIG_HOME;
    process.env.XDG_CONFIG_HOME = path.join(directory, 'xdg');
    try {
      fs.mkdirSync(path.join(directory, '.guarana'), { recursive: true });
      fs.writeFileSync(path.join(directory, '.guarana', 'advisor.json'), JSON.stringify({
        primary: { provider: 'test-provider', model: 'test-model' },
      }));
      fs.mkdirSync(path.join(directory, '.opencode', 'agents'), { recursive: true });
      fs.writeFileSync(path.join(directory, '.opencode', 'agents', 'guarana.md'), '<!-- guarana-managed-advisor-artifact -->');

      // Session lookup resolves every session to the setup directory; without it the
      // sessionID hooks below are unresolved and correctly no-op.
      const context = mockContext(directory, [], {
        get: async ({ sessionID }) => ({ id: sessionID, directory }),
      });
      const cleanup = await OrchestratorPlugin.setup(context);
      await context.eventDrained;
      assert.equal(context.setDefaultAgent, 'guarana');
      assert.ok(context.tools.has('workflow_get'));
      const recorder = context.tools.get('guarana_specs_record');
      assert.equal(recorder.input.properties.task.type, 'object');
      const denied = await recorder.execute({ schema: 'v1' }, { sessionID: 'v2-orchestrator-session', agent: 'build' });
      assert.equal(JSON.parse(denied.content).ok, false);

      await context.sessionHooks.get('prompt')({
        sessionID: 'v2-orchestrator-session',
        messageID: 'v2-orchestrator-message',
        agent: 'build',
        prompt: { text: 'Implement the V2 workflow adapter' },
      });
      assert.equal(load(directory).state, 'planning');

      const request = { sessionID: 'v2-orchestrator-session', agent: 'build', system: [] };
      await context.sessionHooks.get('context')(request);
      assert.match(request.system.map((item) => item.text).join('\n'), /Guarana workflow/);
      const workflow = await context.tools.get('workflow_get').execute({}, {});
      assert.equal(JSON.parse(workflow.content).state, 'planning');

      await assert.rejects(
        context.toolHooks.get('execute.before')({
          tool: 'task', sessionID: 'v2-orchestrator-session',
          input: { subagent_type: 'guarana-advisor', prompt: 'blocked' },
        }),
        /Advisor consultation is disabled/i,
      );
      const tick = context.tools.get('workflow_tick').execute;
      for (const action of ['plan_complete', 'run_start', 'code_complete']) {
        await tick({ action }, { sessionID: 'v2-orchestrator-session', agent: 'build' });
      }
      await context.toolHooks.get('execute.after')({
        tool: 'bash', sessionID: 'v2-orchestrator-session', input: {},
        output: { output: 'Error: v2 verification failed' },
      });
      assert.equal(load(directory).state, 'verifying');
      const verification = {
        verdict: 'FAIL',
        criteria: [{ condition: 'Fixture checks pass', verdict: 'FAIL', evidence: 'Fixture mismatch' }],
      };
      const result = await tick({ action: 'verify_fail', verification }, {
        sessionID: 'v2-orchestrator-session', agent: 'build',
      });
      assert.equal(JSON.parse(result.content).ok, true);
      assert.equal(load(directory).state, 'debugging');
      cleanup();
      assert.equal(context.subscriptionSignal.aborted, true);
    } finally {
      if (oldXdg === undefined) delete process.env.XDG_CONFIG_HOME;
      else process.env.XDG_CONFIG_HOME = oldXdg;
    }
  });

  it('returns V2 tool content as text when the session is unresolved', async () => {
    const directory = temporaryDirectory('guarana-v2-orchestrator-unresolved-');
    const context = mockContext(directory);
    const cleanup = await OrchestratorPlugin.setup(context);
    try {
      const tick = context.tools.get('workflow_tick');
      const result = await tick.execute({ action: 'new_task' }, { sessionID: 'unknown', agent: 'guarana' });
      assert.deepEqual(JSON.parse(result.content), {
        ok: false,
        error: 'session directory is unknown; no workflow action applied',
      });
      assert.equal(fs.existsSync(workflowFile(directory)), false);
    } finally {
      cleanup();
    }
  });

  it('persists V2 workflow_tick transitions in the directory from session.get location', async () => {
    const setupDirectory = temporaryDirectory('guarana-v2-orchestrator-setup-');
    const sessionDirectory = temporaryDirectory('guarana-v2-orchestrator-session-');
    const context = mockContext(setupDirectory, [], {
      get: async ({ sessionID }) => ({ id: sessionID, location: { directory: sessionDirectory } }),
    });
    const cleanup = await OrchestratorPlugin.setup(context);
    try {
      const tick = context.tools.get('workflow_tick');
      const result = await tick.execute({ action: 'new_task', goal: 'Location routing' }, { sessionID: 'v2-location-session', agent: 'guarana' });
      const parsed = JSON.parse(result.content);
      assert.equal(parsed.ok, true, JSON.stringify(parsed));
      assert.equal(parsed.state, 'planning');
      assert.equal(load(sessionDirectory).state, 'planning');
      assert.equal(fs.existsSync(workflowFile(setupDirectory)), false);
    } finally {
      cleanup();
    }
  });

  it('orchestrator V2 setup resolves agentless children using V2 session metadata before prompt processing', async () => {
    const directory = temporaryDirectory('guarana-v2-orchestrator-child-');
    const oldXdg = process.env.XDG_CONFIG_HOME;
    process.env.XDG_CONFIG_HOME = path.join(directory, 'xdg');
    const childSessionID = 'v2-agentless-child';
    const envelopedChildSessionID = 'v2-enveloped-agentless-child';
    const primarySessionID = 'v2-agentless-primary';
    const failedSessionID = 'v2-agentless-lookup-failure';
    const workflowPath = workflowFile(directory);
    const startingWorkflow = ['new_task', 'plan_complete', 'run_start']
      .reduce((workflow, event) => apply(workflow, event), createWorkflow());
    assert.equal(startingWorkflow.state, 'coding');
    assert.ok(save(directory, startingWorkflow));
    const workflowBeforeChild = fs.readFileSync(workflowPath);
    const sessionLookups = [];
    const context = mockContext(directory, [], {
      get: async (args) => {
        sessionLookups.push(args);
        if (args.sessionID === childSessionID) {
          return { id: childSessionID, parentID: 'v2-parent-session', agent: 'worker-code' };
        }
        if (args.sessionID === envelopedChildSessionID) {
          return { data: { id: envelopedChildSessionID, parentID: 'v2-parent-session', agent: 'worker-code' } };
        }
        if (args.sessionID === primarySessionID) {
          return { id: primarySessionID, agent: 'guarana', directory };
        }
        return { error: { name: 'NotFoundError' } };
      },
    });
    let cleanup;

    try {
      cleanup = await OrchestratorPlugin.setup(context);
      await context.eventDrained;
      assert.equal(Object.hasOwn(context, 'client'), false);
      assert.equal(typeof context.session.get, 'function');
      const promptHook = context.sessionHooks.get('prompt');
      const contextHook = context.sessionHooks.get('context');

      await promptHook({
        sessionID: childSessionID,
        messageID: 'v2-agentless-child-message',
        prompt: { text: 'Implement a child-only task' },
      });
      const childContext = {
        sessionID: childSessionID,
        system: [{ type: 'text', text: 'existing system instructions' }],
      };
      const systemBeforeChild = structuredClone(childContext.system);
      await contextHook(childContext);

      assert.deepEqual(sessionLookups, [{ sessionID: childSessionID, directory }]);
      assert.deepEqual(fs.readFileSync(workflowPath), workflowBeforeChild);
      assert.deepEqual(load(directory), startingWorkflow);
      assert.equal(fs.existsSync(path.join(directory, '.specs', 'README.md')), false);
      assert.equal(fs.existsSync(path.join(directory, '.guarana', 'memory')), false);
      assert.deepEqual(childContext.system, systemBeforeChild);

      await promptHook({
        sessionID: envelopedChildSessionID,
        messageID: 'v2-enveloped-agentless-child-message',
        prompt: { text: 'Implement an enveloped child-only task' },
      });
      const envelopedChildContext = {
        sessionID: envelopedChildSessionID,
        system: [{ type: 'text', text: 'existing enveloped-child system instructions' }],
      };
      const systemBeforeEnvelopedChild = structuredClone(envelopedChildContext.system);
      await contextHook(envelopedChildContext);
      assert.deepEqual(fs.readFileSync(workflowPath), workflowBeforeChild);
      assert.deepEqual(load(directory), startingWorkflow);
      assert.equal(fs.existsSync(path.join(directory, '.specs', 'README.md')), false);
      assert.equal(fs.existsSync(path.join(directory, '.guarana', 'memory')), false);
      assert.deepEqual(envelopedChildContext.system, systemBeforeEnvelopedChild);

      await promptHook({
        sessionID: primarySessionID,
        messageID: 'v2-agentless-primary-message',
        prompt: { text: 'Implement a V2 primary metadata task' },
      });
      assert.equal(load(directory).state, 'planning');
      assert.equal(load(directory).goal, 'Implement a V2 primary metadata task');

      // The lookup for this session fails (NotFoundError). The failure is not cached:
      // the orchestrator drops the failed entry, so this hook call is a no-op and the
      // prompt must not be applied to the setup project. The next hook call for this
      // session retries the metadata lookup.
      await promptHook({
        sessionID: failedSessionID,
        messageID: 'v2-agentless-lookup-failure-message',
        prompt: { text: 'Implement after metadata lookup failure' },
      });
      assert.equal(load(directory).state, 'planning');
      assert.equal(load(directory).goal, 'Implement a V2 primary metadata task');
      assert.deepEqual(sessionLookups, [
        { sessionID: childSessionID, directory },
        { sessionID: envelopedChildSessionID, directory },
        { sessionID: primarySessionID, directory },
        { sessionID: failedSessionID, directory },
      ]);

      cleanup();
      cleanup = null;
      assert.equal(context.subscriptionSignal.aborted, true);
    } finally {
      cleanup?.();
      if (oldXdg === undefined) delete process.env.XDG_CONFIG_HOME;
      else process.env.XDG_CONFIG_HOME = oldXdg;
    }
  });

  it('telemetry setup adapts V2 tool hooks and the public event stream', async () => {
    const directory = temporaryDirectory('guarana-v2-telemetry-');
    const childSessionID = 'telemetry-v2-child';
    const parentSessionID = 'telemetry-v2-parent';
    const idleChildSessionID = 'telemetry-v2-idle-child';
    const sessionInfo = (id, fields = {}) => ({
      id,
      slug: `${id}-slug`,
      projectID: 'telemetry-v2-project',
      directory,
      title: `Synthetic session ${id}`,
      version: 'test-v2-version',
      time: { created: 1, updated: 2 },
      ...fields,
    });
    const context = mockContext(directory, [
      {
        type: 'message.updated',
        properties: { info: { sessionID: 'telemetry-v2-session', tokens: { input: 2, output: 3 } } },
      },
      {
        id: 'evt_setup_child_created',
        type: 'session.created',
        properties: { sessionID: childSessionID, info: sessionInfo(childSessionID) },
      },
      {
        id: 'evt_setup_child_status',
        type: 'session.status',
        properties: { sessionID: childSessionID, status: { type: 'busy' } },
      },
      {
        id: 'evt_setup_child_updated',
        type: 'session.updated',
        properties: { sessionID: childSessionID, info: sessionInfo(childSessionID, {
          parentID: parentSessionID,
          agent: 'worker-verify',
          title: 'PRIVATE TASK TITLE SENTINEL',
          metadata: {
            prompt: 'PRIVATE PROMPT SENTINEL',
            output: 'PRIVATE OUTPUT SENTINEL',
            reasoning: 'PRIVATE REASONING SENTINEL',
          },
        }) },
      },
      {
        id: 'evt_setup_idle_child_created',
        type: 'session.created',
        properties: { sessionID: idleChildSessionID, info: sessionInfo(idleChildSessionID, {
          parentID: parentSessionID, agent: 'worker-verify',
        }) },
      },
      {
        id: 'evt_setup_idle_child_idle',
        type: 'session.idle',
        properties: { sessionID: idleChildSessionID },
      },
    ], {
      get: async ({ sessionID }) => ({ id: sessionID, location: { directory } }),
    });
    const cleanup = await TelemetryPlugin.setup(context);
    await context.eventDrained;
    await context.toolHooks.get('execute.before')({
      tool: 'task', sessionID: 'telemetry-v2-session', callID: 'telemetry-v2-call',
      input: { subagent_type: 'guarana-advisor', description: 'Review the migration' },
    });
    await context.toolHooks.get('execute.after')({
      tool: 'task', sessionID: 'telemetry-v2-session', callID: 'telemetry-v2-call',
      input: { subagent_type: 'guarana-advisor', description: 'Review the migration' },
      output: { output: 'ok', metadata: { sessionID: 'telemetry-v2-child' } },
    });

    const events = readEvents(directory);
    assert.ok(events.some((event) => event.type === 'tokens' && event.tokens === 5));
    assert.ok(events.some((event) => event.type === 'tool' && event.tool === 'task' && event.ok));
    assert.ok(events.some((event) => event.type === 'advisor-dispatch' && event.status === 'completed' && event.childSessionID === 'telemetry-v2-child'));
    const serializedTelemetry = JSON.stringify(events);
    const excludedValues = [
      'evt_setup_child_created', 'evt_setup_child_status', 'evt_setup_child_updated',
      'evt_setup_idle_child_created', 'evt_setup_idle_child_idle',
      'PRIVATE TASK TITLE SENTINEL', 'PRIVATE PROMPT SENTINEL',
      'PRIVATE OUTPUT SENTINEL', 'PRIVATE REASONING SENTINEL',
    ];
    assert.ok(excludedValues.every((value) => !serializedTelemetry.includes(value)), 'persisted telemetry excludes synthetic event IDs and private lifecycle values');

    const runs = summarize(events);
    const activeChild = runs.find((run) => run.sessionID === childSessionID);
    assert.ok(
      activeChild?.sessionID === childSessionID &&
      activeChild.parentSessionID === parentSessionID &&
      activeChild.agent === 'worker-verify' &&
      activeChild.status === 'busy' &&
      Number.isFinite(activeChild.statusTs),
      'session summary retains the parent-linked running child identity',
    );
    const idleChild = runs.find((run) => run.sessionID === idleChildSessionID);
    assert.ok(
      idleChild?.sessionID === idleChildSessionID &&
      idleChild.parentSessionID === parentSessionID &&
      idleChild.agent === 'worker-verify' &&
      idleChild.status === 'idle' &&
      Number.isFinite(idleChild.statusTs),
      'session summary retains a distinct parent-linked idle child',
    );
    cleanup();
    assert.equal(context.subscriptionSignal.aborted, true);
  });

  it('telemetry resubscribes after an event-stream failure and records recovered events', async () => {
    const directory = temporaryDirectory('guarana-v2-telemetry-retry-');
    let subscriptionCount = 0;
    let firstFailureComplete;
    const firstFailure = new Promise((resolve) => { firstFailureComplete = resolve; });
    let recoveredStreamComplete;
    const recoveredStream = new Promise((resolve) => { recoveredStreamComplete = resolve; });
    const context = {
      location: { directory },
      tool: { hook: async () => {} },
      session: { get: async ({ sessionID }) => ({ id: sessionID, location: { directory } }) },
      event: {
        subscribe: () => {
          subscriptionCount += 1;
          const attempt = subscriptionCount;
          return {
            async *[Symbol.asyncIterator]() {
              if (attempt === 1) {
                try {
                  throw new Error();
                } finally {
                  firstFailureComplete();
                }
              }
              try {
                yield { type: 'session.created', data: { sessionID: 'recovered-stream-session' } };
              } finally {
                recoveredStreamComplete();
              }
            },
          };
        },
      },
    };

    const cleanup = await TelemetryPlugin.setup(context);
    await firstFailure;
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(subscriptionCount, 1, 'the failed stream is not retried immediately');
    await recoveredStream;

    assert.equal(subscriptionCount, 2);
    assert.ok(readEvents(directory).some((event) => event.type === 'session' && event.sessionID === 'recovered-stream-session'));
    cleanup();
  });

  it('telemetry cleanup aborts a pending event-stream retry', async () => {
    const directory = temporaryDirectory('guarana-v2-telemetry-abort-retry-');
    let subscriptionCount = 0;
    let firstFailureComplete;
    const firstFailure = new Promise((resolve) => { firstFailureComplete = resolve; });
    let subscriptionSignal;
    const context = {
      location: { directory },
      tool: { hook: async () => {} },
      event: {
        subscribe: ({ signal }) => {
          subscriptionCount += 1;
          subscriptionSignal = signal;
          return {
            async *[Symbol.asyncIterator]() {
              try {
                throw new Error();
              } finally {
                firstFailureComplete();
              }
            },
          };
        },
      },
    };

    const cleanup = await TelemetryPlugin.setup(context);
    await firstFailure;
    await new Promise((resolve) => setTimeout(resolve, 20));
    cleanup();
    assert.equal(subscriptionSignal.aborted, true);
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal(subscriptionCount, 1, 'cleanup prevents another subscription after the pending retry delay');
  });
});
