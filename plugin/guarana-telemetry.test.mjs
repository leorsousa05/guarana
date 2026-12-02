import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { GuaranaTelemetry } from './guarana-telemetry.js';
import { summarize } from '../telemetry/summary.mjs';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

describe('GuaranaTelemetry', () => {
  let tmpDir;
  let eventsFile;
  let api;
  const projectName = () => path.basename(tmpDir);

  // Fake V2 session.get: returns session metadata with location.directory for
  // sessions that directoryFor resolves, and null for the rest.
  function sessionApi(directoryFor) {
    return {
      get: async ({ sessionID }) => {
        const directory = directoryFor(sessionID);
        return directory == null ? null : { id: sessionID, location: { directory } };
      },
    };
  }

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-plugin-'));
    // Every session resolves to tmpDir, so existing assertions read this project's events.
    api = await GuaranaTelemetry({ directory: tmpDir, sdkVersion: 'v2', session: sessionApi(() => tmpDir) });
    eventsFile = path.join(tmpDir, '.specs', 'state', 'telemetry', 'events.jsonl');
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function readEvents() {
    try {
      return fs
        .readFileSync(eventsFile, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l));
    } catch {
      return [];
    }
  }

  describe('recordTokens via message.part.updated', () => {
    it('writes numeric token totals directly, tagged with the project', async () => {
      await api['message.part.updated']({ properties: { part: { tokens: 42, sessionID: 's1' } } });
      const events = readEvents();
      assert.equal(events.length, 1);
      assert.equal(events[0].type, 'tokens');
      assert.equal(events[0].tokens, 42);
      assert.equal(events[0].project, projectName());
    });

    it('sums object token fields', async () => {
      await api['message.part.updated']({
        properties: {
          part: {
            tokens: { input: 10, output: 20, reasoning: 5, cache: 3 },
            sessionID: 's2',
          },
        },
      });
      const ev = readEvents()[0];
      assert.equal(ev.tokens, 38);
    });

    it('uses total field when present', async () => {
      await api['message.part.updated']({
        properties: { part: { tokens: { total: 99, input: 1 }, sessionID: 's3' } },
      });
      const ev = readEvents()[0];
      assert.equal(ev.tokens, 99);
    });

    it('writes no event when there is no usable total', async () => {
      await api['message.part.updated']({
        properties: { part: { tokens: { input: 0, output: 0 }, sessionID: 's4' } },
      });
      assert.equal(readEvents().length, 0);
    });
  });

  describe('recordTokens via message.updated (assistant messages)', () => {
    it('records tokens from properties.info.tokens', async () => {
      await api.event({
        event: {
          type: 'message.updated',
          properties: {
            info: {
              sessionID: 's5',
              tokens: { input: 100, output: 200, reasoning: 0, cache: 50 },
              cost: 0.01,
              providerID: 'anthropic',
              modelID: 'claude',
            },
          },
        },
      });
      const events = readEvents();
      assert.equal(events.length, 1);
      assert.equal(events[0].tokens, 350);
      assert.equal(events[0].sessionID, 's5');
      assert.equal(events[0].cost, 0.01);
      assert.equal(events[0].project, projectName());
    });

    it('ignores message.updated without tokens (e.g. user messages)', async () => {
      await api.event({
        event: { type: 'message.updated', properties: { info: { sessionID: 's6' } } },
      });
      assert.equal(readEvents().length, 0);
    });
  });

  describe('project tagging', () => {
    it('tags tool events with the project basename', async () => {
      await api['tool.execute.after']({ tool: 'bash', sessionID: 's7' }, {});
      const ev = readEvents()[0];
      assert.equal(ev.project, projectName());
    });

    it('tags session events with the project basename', async () => {
      await api.event({
        event: { type: 'session.idle', properties: { info: { id: 's8' } } },
      });
      const ev = readEvents()[0];
      assert.equal(ev.project, projectName());
    });
  });

  it('records only safe tool start and end metadata with exact session association', async () => {
    const input = { tool: 'read_file', sessionID: 'worker-session', callID: 'tool-call-7', args: { path: 'PRIVATE_ARGUMENT' } };
    await api['tool.execute.before'](input, { args: input.args });
    await api['tool.execute.after'](input, { output: 'PRIVATE_OUTPUT' });
    await api['tool.execute.before']({ ...input, tool: 'api_key=PRIVATE' }, {});
    const execution = readEvents().filter((event) => event.type === 'tool-execution');
    assert.deepEqual(execution.map(({ type, tool, status, sessionID }) => ({ type, tool, status, sessionID })), [
      { type: 'tool-execution', tool: 'read_file', status: 'running', sessionID: 'worker-session' },
      { type: 'tool-execution', tool: 'read_file', status: 'completed', sessionID: 'worker-session' },
    ]);
    assert.deepEqual(execution.map(({ callID }) => callID), ['tool-call-7', 'tool-call-7']);
    assert.doesNotMatch(JSON.stringify(execution), /PRIVATE_ARGUMENT|PRIVATE_OUTPUT|api_key/);
  });

  it('records only a validated skill ID for an actual skill-tool call', async () => {
    const privateData = {
      prompt: 'PRIVATE_PROMPT',
      body: 'PRIVATE_BODY',
      output: 'PRIVATE_OUTPUT',
      args: { id: 'valid-skill', body: 'PRIVATE_BODY' },
    };
    await api['tool.execute.before'](
      { tool: 'skill', sessionID: 'skill-session', args: privateData.args },
      { args: privateData.args, ...privateData },
    );
    await api['tool.execute.after'](
      { tool: 'skill', sessionID: 'skill-session', args: privateData.args },
      { ...privateData, isError: false },
    );
    await api['tool.execute.before']({ tool: 'bash', sessionID: 'not-skill', args: { id: 'decoy' } }, {});
    for (const id of ['../unsafe', 'api_key-secret', 'PRIVATE ID']) {
      await api['tool.execute.before']({ tool: 'skill', sessionID: 'skill-session', args: { id } }, {});
      await api['tool.execute.after']({ tool: 'skill', sessionID: 'skill-session', args: { id } }, { output: 'PRIVATE_OUTPUT' });
    }
    await api['tool.execute.before']({ tool: 'skill', args: { id: 'no-session' } }, {});

    const events = readEvents();
    const skills = events.filter((event) => event.type === 'skill-execution');
    assert.deepEqual(skills.map(({ type, skill, status, sessionID }) => ({ type, skill, status, sessionID })), [
      { type: 'skill-execution', skill: 'valid-skill', status: 'completed', sessionID: 'skill-session' },
    ]);
    assert.equal(events.some((event) => event.type === 'tool-execution' && event.tool === 'skill'), false);
    assert.equal(events.some((event) => event.type === 'tool' && event.tool === 'skill'), false);
    assert.doesNotMatch(JSON.stringify(events), /PRIVATE_PROMPT|PRIVATE_BODY|PRIVATE_OUTPUT|unsafe|api_key-secret|no-session|decoy/);
  });

  it('marks failed tool results as execution end errors without recording their text', async () => {
    const input = { tool: 'grep', sessionID: 'worker-session', args: { pattern: 'PRIVATE_ARGUMENT' } };
    await api['tool.execute.before'](input, {});
    await api['tool.execute.after'](input, { output: JSON.stringify({ error: 'PRIVATE_OUTPUT' }) });
    const events = readEvents();
    const execution = events.filter((event) => event.type === 'tool-execution');
    assert.deepEqual(execution.map(({ status }) => status), ['running', 'error']);
    const toolEvent = events.find((event) => event.type === 'tool');
    assert.equal(toolEvent.ok, false);
    assert.equal(toolEvent.error, undefined);
    assert.doesNotMatch(JSON.stringify(events), /PRIVATE/);
  });

  it('records one sanitized completed Advisor execution correlated to its parent', async () => {
    await api.event({ event: { type: 'session.created', properties: { info: { id: 'advisor-child-proof', parentID: 'parent-proof' } } } });
    const completed = { role: 'assistant', agent: 'guarana-advisor', sessionID: 'advisor-child-proof', time: { completed: 123 }, providerID: 'openai', modelID: 'gpt-proof', variant: 'high', prompt: 'PRIVATE PROMPT', output: 'PRIVATE OUTPUT', apiKey: 'PRIVATE CREDENTIAL' };
    await api.event({ event: { type: 'message.updated', properties: { info: completed } } });
    await api.event({ event: { type: 'message.updated', properties: { info: completed } } });
    const events = readEvents().filter((event) => event.type === 'advisor-execution');
    assert.equal(events.length, 1);
    assert.deepEqual(events[0], { project: projectName(), ts: events[0].ts, type: 'advisor-execution', childSessionID: 'advisor-child-proof', status: 'completed', parentSessionID: 'parent-proof', providerID: 'openai', modelID: 'gpt-proof', variant: 'high' });
    const created = readEvents().find((event) => event.type === 'session' && event.status === 'created');
    assert.equal(created.sessionID, 'advisor-child-proof');
    assert.equal(created.parentSessionID, 'parent-proof');
    assert.doesNotMatch(JSON.stringify(events[0]), /PRIVATE|prompt|output|apiKey|tokens|cost/i);
  });

  it('normalizes V2 lifecycle events from data without persisting event IDs or private metadata', async () => {
    const privateSentinels = {
      prompt: 'PRIVATE PROMPT SENTINEL',
      output: 'PRIVATE OUTPUT SENTINEL',
      reasoning: 'PRIVATE REASONING SENTINEL',
      taskTitle: 'PRIVATE TASK TITLE SENTINEL',
    };
    await api.event({ event: {
      id: 'evt_v2_created', type: 'session.created',
      data: { sessionID: 'v2-child', info: { id: 'info-id-decoy', parentID: 'v2-parent', agent: 'worker-code', ...privateSentinels } },
    } });
    await api.event({ event: {
      id: 'evt_v2_busy', type: 'session.status',
      data: { sessionID: 'v2-child', info: { parentID: 'v2-parent', agent: 'worker-code', ...privateSentinels }, status: { type: 'busy' } },
    } });
    await api.event({ event: { id: 'evt_v2_idle', type: 'session.idle', data: { sessionID: 'v2-child' } } });
    await api.event({ event: { id: 'evt_v2_error', type: 'session.error', data: { sessionID: 'v2-child' } } });
    await api.event({ event: { id: 'evt_v2_compacted', type: 'session.compacted', data: { sessionID: 'v2-child' } } });
    await api.event({ event: { id: 'evt_without_created_session', type: 'session.created', data: { info: { agent: 'worker-code' } } } });
    await api.event({ event: { id: 'evt_without_session', type: 'session.status', data: { status: { type: 'running' } } } });
    await api.event({ event: { id: 'evt_without_idle_session', type: 'session.idle', data: {} } });
    await api.event({ event: { id: 'evt_unknown_session', type: 'session.status', data: { sessionID: 'unknown', status: { type: 'running' } } } });

    const sessions = readEvents().filter((event) => event.type === 'session');
    assert.deepEqual(sessions.map(({ status, sessionID }) => [status, sessionID]), [
      ['created', 'v2-child'], ['busy', 'v2-child'], ['idle', 'v2-child'], ['error', 'v2-child'], ['compacted', 'v2-child'],
    ]);
    assert.equal(sessions[0].parentSessionID, 'v2-parent');
    assert.equal(sessions[0].agent, 'worker-code');
    assert.equal(sessions[1].parentSessionID, 'v2-parent');
    assert.equal(sessions[1].agent, 'worker-code');
    for (const session of sessions) {
      assert.ok(Object.keys(session).every((key) => ['project', 'ts', 'type', 'status', 'sessionID', 'parentSessionID', 'agent'].includes(key)));
      assert.equal(typeof session.ts, 'number');
    }
    assert.doesNotMatch(JSON.stringify(readEvents()), /evt_v2_|evt_without_|evt_unknown_session|info-id-decoy|PRIVATE (?:PROMPT|OUTPUT|REASONING|TASK TITLE) SENTINEL/);
    assert.ok(sessions.every((session) => session.sessionID !== 'unknown'));
  });

  it('records explicit V2 execution lifecycle outcomes with exact session identity and observed timestamps', async () => {
    const lifecycle = [
      ['session.execution.started', 'started', 1_700_000_000_100],
      ['session.execution.succeeded', 'succeeded', 1_700_000_001_200],
      ['session.execution.failed', 'failed', 1_700_000_002_300],
      ['session.execution.interrupted', 'interrupted', 1_700_000_003_400],
    ];
    for (const [index, [type, status, ts]] of lifecycle.entries()) {
      await api.event({ event: {
        id: `PRIVATE_EVENT_ID_${index}`,
        type,
        created: ts,
        data: {
          sessionID: 'exact-v2-session',
          prompt: 'PRIVATE_PROMPT',
          output: 'PRIVATE_OUTPUT',
          reasoning: 'PRIVATE_REASONING',
        },
      } });
      assert.equal(readEvents().at(-1).status, status);
      assert.equal(readEvents().at(-1).ts, ts);
    }
    await api.event({ event: {
      type: 'session.execution.succeeded',
      created: 1_700_000_004_500,
      data: { sessionID: 'exact-v2-session-suffix' },
    } });
    await api.event({ event: {
      type: 'session.execution.failed',
      data: { sessionID: 'missing-timestamp' },
    } });

    const events = readEvents();
    assert.deepEqual(events.map(({ type, status, ts, sessionID }) => [type, status, ts, sessionID]), [
      ...lifecycle.map(([type, status, ts]) => ['session-execution', status, ts, 'exact-v2-session']),
      ['session-execution', 'succeeded', 1_700_000_004_500, 'exact-v2-session-suffix'],
    ]);
    assert.doesNotMatch(JSON.stringify(events), /PRIVATE_EVENT_ID|PRIVATE_PROMPT|PRIVATE_OUTPUT|PRIVATE_REASONING|missing-timestamp/);
  });

  it('retains legacy properties-shaped lifecycle identity and status', async () => {
    await api.event({ event: {
      id: 'evt_legacy_created', type: 'session.created',
      properties: { info: { id: 'legacy-child', parentID: 'legacy-parent', agent: 'worker-verify' } },
    } });
    await api.event({ event: {
      id: 'evt_legacy_running', type: 'session.status',
      properties: { info: { id: 'legacy-child', parentID: 'legacy-parent', agent: 'worker-verify', status: { type: 'running' } } },
    } });
    await api.event({ event: { id: 'evt_legacy_idle', type: 'session.idle', properties: { sessionID: 'legacy-child' } } });
    await api.event({ event: { id: 'evt_legacy_error', type: 'session.error', properties: { sessionID: 'legacy-child' } } });
    await api.event({ event: { id: 'evt_legacy_compacted', type: 'session.compacted', properties: { sessionID: 'legacy-child' } } });

    const sessions = readEvents().filter((event) => event.type === 'session');
    assert.deepEqual(sessions.map(({ status, sessionID }) => [status, sessionID]), [
      ['created', 'legacy-child'], ['running', 'legacy-child'], ['idle', 'legacy-child'], ['error', 'legacy-child'], ['compacted', 'legacy-child'],
    ]);
    assert.equal(sessions[0].parentSessionID, 'legacy-parent');
    assert.equal(sessions[0].agent, 'worker-verify');
    assert.doesNotMatch(JSON.stringify(sessions), /evt_legacy/);
  });

  it('records only late V2 session metadata without status or private lifecycle content', async () => {
    await api.event({ event: {
      id: 'evt_late_v2_metadata', type: 'session.updated',
      data: { sessionID: 'late-v2-child', info: {
        id: 'info-id-decoy', parentID: 'late-v2-parent', agent: 'worker-code',
        status: { type: 'error' }, title: 'PRIVATE TASK TITLE SENTINEL',
        prompt: 'PRIVATE PROMPT SENTINEL', output: 'PRIVATE OUTPUT SENTINEL',
        reasoning: 'PRIVATE REASONING SENTINEL',
      } },
    } });

    const sessions = readEvents().filter((event) => event.type === 'session');
    assert.equal(sessions.length, 1);
    assert.deepEqual(sessions[0], {
      project: projectName(), ts: sessions[0].ts, type: 'session', sessionID: 'late-v2-child',
      parentSessionID: 'late-v2-parent', agent: 'worker-code',
    });
    assert.doesNotMatch(JSON.stringify(readEvents()), /evt_late_v2_metadata|info-id-decoy|PRIVATE (?:TASK TITLE|PROMPT|OUTPUT|REASONING) SENTINEL|error/);
  });

  it('records late legacy properties metadata using the actual session ID only', async () => {
    await api.event({ event: {
      id: 'evt_late_legacy_metadata', type: 'session.updated',
      properties: { sessionID: 'late-legacy-child', info: {
        id: 'legacy-info-id-decoy', parentID: 'late-legacy-parent', agent: 'worker-verify',
        status: { type: 'error' }, title: 'PRIVATE TASK TITLE SENTINEL',
        prompt: 'PRIVATE PROMPT SENTINEL', output: 'PRIVATE OUTPUT SENTINEL',
        reasoning: 'PRIVATE REASONING SENTINEL',
      } },
    } });

    const sessions = readEvents().filter((event) => event.type === 'session');
    assert.equal(sessions.length, 1);
    assert.deepEqual(sessions[0], {
      project: projectName(), ts: sessions[0].ts, type: 'session', sessionID: 'late-legacy-child',
      parentSessionID: 'late-legacy-parent', agent: 'worker-verify',
    });
    assert.doesNotMatch(JSON.stringify(readEvents()), /evt_late_legacy_metadata|legacy-info-id-decoy|PRIVATE (?:TASK TITLE|PROMPT|OUTPUT|REASONING) SENTINEL|error/);
  });

  it('summarizes V2 busy status with following metadata without applying its contrary status', async () => {
    const privateSentinels = {
      title: 'V2 PRIVATE TASK TITLE SENTINEL',
      prompt: 'V2 PRIVATE PROMPT SENTINEL',
      output: 'V2 PRIVATE OUTPUT SENTINEL',
      reasoning: 'V2 PRIVATE REASONING SENTINEL',
    };
    await api.event({ event: {
      id: 'evt_v2_busy_regression', type: 'session.status',
      data: {
        sessionID: 'v2-child-regression',
        info: { parentID: 'v2-parent-regression', agent: 'worker-code' },
        status: { type: 'busy' },
      },
    } });
    await api.event({ event: {
      id: 'evt_v2_updated_regression', type: 'session.updated',
      data: { sessionID: 'v2-child-regression', info: {
        id: 'v2-info-id-decoy', parentID: 'v2-parent-regression', agent: 'worker-code',
        status: { type: 'error' }, ...privateSentinels,
      } },
    } });

    const events = readEvents();
    const sessions = events.filter((event) => event.type === 'session');
    const observedStatus = sessions.find((event) => event.status === 'busy');
    assert.ok(observedStatus);
    assert.equal(sessions.length, 2);
    assert.equal(sessions[1].status, undefined, 'session.updated must not emit its stale status');
    const runs = summarize(events);
    assert.equal(runs.length, 1);
    const [run] = runs;
    assert.equal(run.sessionID, 'v2-child-regression');
    assert.equal(run.parentSessionID, 'v2-parent-regression');
    assert.equal(run.agent, 'worker-code');
    assert.equal(run.status, 'busy');
    assert.equal(run.statusTs, observedStatus.ts);
    assert.doesNotMatch(JSON.stringify({ events, run }), /evt_v2_busy_regression|evt_v2_updated_regression|v2-info-id-decoy|V2 PRIVATE (?:TASK TITLE|PROMPT|OUTPUT|REASONING) SENTINEL/);
  });

  it('summarizes legacy running status with following metadata without applying its contrary status', async () => {
    const privateSentinels = {
      title: 'LEGACY PRIVATE TASK TITLE SENTINEL',
      prompt: 'LEGACY PRIVATE PROMPT SENTINEL',
      output: 'LEGACY PRIVATE OUTPUT SENTINEL',
      reasoning: 'LEGACY PRIVATE REASONING SENTINEL',
    };
    await api.event({ event: {
      id: 'evt_legacy_running_regression', type: 'session.status',
      properties: { info: {
        id: 'legacy-child-regression', parentID: 'legacy-parent-regression', agent: 'worker-verify',
        status: { type: 'running' },
      } },
    } });
    await api.event({ event: {
      id: 'evt_legacy_updated_regression', type: 'session.updated',
      properties: { sessionID: 'legacy-child-regression', info: {
        id: 'legacy-info-id-decoy', parentID: 'legacy-parent-regression', agent: 'worker-verify',
        status: { type: 'error' }, ...privateSentinels,
      } },
    } });

    const events = readEvents();
    const sessions = events.filter((event) => event.type === 'session');
    const observedStatus = sessions.find((event) => event.status === 'running');
    assert.ok(observedStatus);
    assert.equal(sessions.length, 2);
    assert.equal(sessions[1].status, undefined, 'session.updated must not emit its stale status');
    const runs = summarize(events);
    assert.equal(runs.length, 1);
    const [run] = runs;
    assert.equal(run.sessionID, 'legacy-child-regression');
    assert.equal(run.parentSessionID, 'legacy-parent-regression');
    assert.equal(run.agent, 'worker-verify');
    assert.equal(run.status, 'running');
    assert.equal(run.statusTs, observedStatus.ts);
    assert.doesNotMatch(JSON.stringify({ events, run }), /evt_legacy_running_regression|evt_legacy_updated_regression|legacy-info-id-decoy|LEGACY PRIVATE (?:TASK TITLE|PROMPT|OUTPUT|REASONING) SENTINEL/);
  });

  it('does not create session records from updated events without a session ID or identity metadata', async () => {
    await api.event({ event: { id: 'evt_only', type: 'session.updated', data: { info: { parentID: 'parent-only', agent: 'worker-code' } } } });
    await api.event({ event: { id: 'evt_no_metadata', type: 'session.updated', data: { sessionID: 'child-no-metadata' } } });
    assert.deepEqual(readEvents(), []);
  });

  it('does not use an assistant message parentID as a parent session ID', async () => {
    await api.event({ event: { type: 'message.updated', properties: { info: {
      role: 'assistant', agent: 'guarana-advisor', sessionID: 'advisor-unmapped-proof',
      time: { completed: 125 }, parentID: 'parent-message', providerID: 'openai', modelID: 'gpt-proof',
    } } } });
    const event = readEvents().find((row) => row.type === 'advisor-execution');
    assert.equal(event.parentSessionID, undefined);
  });

  it('does not infer an omitted Advisor runtime variant', async () => {
    await api.event({ event: { type: 'message.updated', properties: { info: { role: 'assistant', agent: 'guarana-advisor', sessionID: 'advisor-no-variant-proof', time: { completed: 124 }, providerID: 'openai', modelID: 'gpt-proof' } } } });
    const event = readEvents().find((row) => row.type === 'advisor-execution');
    assert.equal(event.variant, undefined);
  });

  it('records only safe native Advisor Task dispatch metadata and observed session status', async () => {
    const before = { tool: 'task', sessionID: 'root-session', callID: 'advisor-call-1' };
    await api['tool.execute.before'](before, { args: { subagent_type: 'guarana-advisor', prompt: 'PRIVATE PROMPT', description: 'Compare failed retry options' } });
    await api['tool.execute.after'](before, {
      metadata: { sessionID: 'advisor-child' },
      error: 'PRIVATE ERROR',
      output: 'PRIVATE OUTPUT',
    });
    await api.event({ event: { type: 'session.created', properties: { info: { id: 'root-session', agent: 'primary', parentID: null } } } });
    await api.event({ event: { type: 'session.status', properties: { info: { id: 'root-session', status: { type: 'busy' } } } } });
    const events = readEvents();
    const dispatch = events.filter((event) => event.type === 'advisor-dispatch');
    assert.deepEqual(dispatch.map(({ status }) => status), ['dispatched', 'error']);
    assert.deepEqual(dispatch.map(({ reason }) => reason), ['Compare failed retry options', 'Compare failed retry options']);
    assert.equal(dispatch[0].parentSessionID, 'root-session');
    assert.equal(dispatch[1].callID, 'advisor-call-1');
    assert.equal(dispatch[1].childSessionID, 'advisor-child');
    assert.equal(events.find((event) => event.type === 'session' && event.status === 'busy').sessionID, 'root-session');
    assert.doesNotMatch(JSON.stringify(events), /PRIVATE|prompt|description|output/i);
  });

  it('omits secret-shaped Advisor Task descriptions', async () => {
    const descriptions = [
      'Inspect sk-privatevalue now',
      'Review ghp_privatevalue issue',
      'Check api_key=privatevalue now',
      'Check bearer privatevalue now',
    ];
    for (const [index, description] of descriptions.entries()) {
      const input = { tool: 'task', sessionID: 'root-session', callID: `advisor-secret-call-${index}` };
      await api['tool.execute.before'](input, { args: { subagent_type: 'guarana-advisor', prompt: 'PRIVATE PROMPT', description } });
    }
    const events = readEvents().filter((event) => event.type === 'advisor-dispatch');
    assert.equal(events.length, descriptions.length);
    assert.ok(events.every((event) => event.reason === undefined));
    assert.doesNotMatch(JSON.stringify(events), /privatevalue|PRIVATE PROMPT|prompt/i);
  });

  it('writes each session event only to the events.jsonl of that session project', async () => {
    const projectA = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-project-a-'));
    const projectB = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-project-b-'));
    try {
      const directories = new Map([['session-a', projectA], ['session-b', projectB]]);
      const routed = await GuaranaTelemetry({
        directory: tmpDir, sdkVersion: 'v2', session: sessionApi((id) => directories.get(id)),
      });
      await routed['tool.execute.after']({ tool: 'bash', sessionID: 'session-a' }, { output: 'ok' });
      await routed['tool.execute.after']({ tool: 'grep', sessionID: 'session-b' }, { output: 'ok' });
      await routed['message.part.updated']({ properties: { part: { tokens: 7, sessionID: 'session-b' } } });

      const eventsIn = (dir) => {
        try {
          return fs.readFileSync(path.join(dir, '.specs', 'state', 'telemetry', 'events.jsonl'), 'utf8')
            .trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
        } catch {
          return [];
        }
      };
      const eventsA = eventsIn(projectA);
      const eventsB = eventsIn(projectB);
      // Each tool.execute.after writes a 'tool' and a 'tool-execution' record.
      assert.deepEqual(eventsA.map(({ type, sessionID }) => [type, sessionID]), [['tool', 'session-a'], ['tool-execution', 'session-a']]);
      assert.deepEqual(eventsB.map(({ type, sessionID }) => [type, sessionID]), [['tool', 'session-b'], ['tool-execution', 'session-b'], ['tokens', 'session-b']]);
      assert.equal(eventsA[0].project, path.basename(projectA));
      assert.equal(eventsB[0].project, path.basename(projectB));
      assert.deepEqual(readEvents(), [], 'setup project must not receive session events');
    } finally {
      fs.rmSync(projectA, { recursive: true, force: true });
      fs.rmSync(projectB, { recursive: true, force: true });
    }
  });

  it('writes nothing to the setup project for a session whose directory does not resolve', async () => {
    const directories = new Map([['relative-session', 'relative/dir']]);
    const sessions = sessionApi((id) => directories.get(id));
    const unresolved = await GuaranaTelemetry({ directory: tmpDir, sdkVersion: 'v2', session: sessions });
    await unresolved['tool.execute.after']({ tool: 'bash', sessionID: 'ghost-session' }, { output: 'ok' });
    await unresolved.event({ event: { type: 'session.idle', properties: { info: { id: 'ghost-session' } } } });
    await unresolved['tool.execute.after']({ tool: 'bash', sessionID: 'relative-session' }, { output: 'ok' });
    assert.deepEqual(readEvents(), []);

    // A failed lookup is not cached: once the session resolves, its events are written.
    const projectC = fs.mkdtempSync(path.join(os.tmpdir(), 'guarana-project-c-'));
    try {
      directories.set('ghost-session', projectC);
      await unresolved['tool.execute.after']({ tool: 'bash', sessionID: 'ghost-session' }, { output: 'ok' });
      const written = fs.readFileSync(path.join(projectC, '.specs', 'state', 'telemetry', 'events.jsonl'), 'utf8')
        .trim().split('\n').map((line) => JSON.parse(line));
      assert.deepEqual(written.map(({ type, sessionID }) => [type, sessionID]), [['tool', 'ghost-session'], ['tool-execution', 'ghost-session']]);
      assert.deepEqual(readEvents(), []);
    } finally {
      fs.rmSync(projectC, { recursive: true, force: true });
    }
  });

  describe('tool result error detection', () => {
    it('flags object { error } results as ok:false without recording the message', async () => {
      await api['tool.execute.after'](
        { tool: 'memory_save_decision', sessionID: 'e1' },
        { error: 'memory engine not available' }
      );
      const ev = readEvents()[0];
      assert.equal(ev.ok, false);
      assert.equal(ev.error, undefined);
    });

    it('flags JSON-string { error } results (custom tool boundary) as ok:false', async () => {
      await api['tool.execute.after'](
        { tool: 'memory_save_decision', sessionID: 'e2' },
        { output: JSON.stringify({ error: 'memory engine not available' }) }
      );
      const ev = readEvents()[0];
      assert.equal(ev.ok, false);
      assert.equal(ev.error, undefined);
    });

    it('treats a non-error JSON-string result as ok:true', async () => {
      await api['tool.execute.after'](
        { tool: 'memory_save_decision', sessionID: 'e3' },
        { output: JSON.stringify({ id: 'mem-x', status: 'confirmed' }) }
      );
      const ev = readEvents()[0];
      assert.equal(ev.ok, true);
      assert.equal(ev.error, undefined);
    });

    it('treats a plain string result as ok:true', async () => {
      await api['tool.execute.after']({ tool: 'bash', sessionID: 'e4' }, { output: 'all good' });
      const ev = readEvents()[0];
      assert.equal(ev.ok, true);
      assert.equal(ev.error, undefined);
    });
  });
});
