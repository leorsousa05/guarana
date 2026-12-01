import { execFile as nodeExecFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import express from 'express';
import path from 'node:path';
import { readJsonl } from '../lib/telemetry.js';
import { EVENTS_FILE, SPECS_DIR, TELEMETRY_DIR_SEGMENTS } from '../lib/constants.js';

const COMMAND_TIMEOUT_MS = 2500;
const COMMAND_MAX_BUFFER = 4 * 1024 * 1024;
const MAX_PUBLIC_SESSIONS = 100;
const MAX_WORKER_ACTIVITY = 20;
const MAX_OPERATIONAL_EVENTS = 24;
const SAFE_AGENT = /^[A-Za-z0-9_-]{1,48}$/;
const SAFE_SESSION_STATUSES = new Set(['busy', 'running', 'idle', 'retry', 'error', 'failed', 'cancelled', 'completed', 'succeeded', 'interrupted']);
const SECRET_LIKE = /sk-[A-Za-z0-9]|gh[pousr]_[A-Za-z0-9]+|api[_-]?key|token|password|secret|bearer/i;
const SAFE_TOOL = /^[A-Za-z0-9_][A-Za-z0-9_.:-]*$/;
const SAFE_SKILL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const SAFE_MODEL_FIELD = /^[A-Za-z0-9][A-Za-z0-9._:/+@~-]{0,127}$/;
const EXECUTION_OUTCOMES = new Set(['succeeded', 'failed', 'interrupted']);
const EXECUTION_LIFECYCLE_STATUSES = new Set(['started', ...EXECUTION_OUTCOMES]);
const ROLE_LABELS = new Map([
  ['worker-code', 'Code'], ['code', 'Code'],
  ['worker-debug', 'Debug'], ['debug', 'Debug'],
  ['worker-research', 'Research'], ['research', 'Research'],
  ['worker-specs', 'Specs'], ['specs', 'Specs'],
  ['worker-verify', 'Verify'], ['verify_worker', 'Verify'], ['verify', 'Verify'],
  ['worker-build', 'Build'], ['build', 'Build'],
  ['worker-plan', 'Plan'], ['plan', 'Plan'],
  ['general', 'Manager'], ['primary', 'Manager'],
]);
const SAFE_EVENT_TYPES = new Set([
  'tool', 'tool-execution', 'skill-execution', 'session-execution', 'session', 'workflow', 'todo', 'advisor-dispatch', 'advisor-execution',
  'memory-injected', 'memory-session', 'tokens', 'telemetry-error', 'memory-error',
  'orchestrator-error', 'error',
]);
const SAFE_EVENT_STATUSES = new Set(['busy', 'running', 'idle', 'retry', 'error', 'completed', 'used', 'started', 'succeeded', 'failed', 'interrupted', 'dispatched', 'ok', 'observed']);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function unwrapData(value) {
  return isRecord(value) && Object.hasOwn(value, 'data') ? value.data : value;
}

function parseOutput(output) {
  if (typeof output !== 'string') return null;
  try {
    return JSON.parse(output);
  } catch {
    return null;
  }
}

export function projectActiveSubagentCount(activePayload, sessionsPayload) {
  const active = unwrapData(activePayload);
  const sessions = unwrapData(sessionsPayload);
  if (!isRecord(active) || !Array.isArray(sessions)) return null;

  const activeIDs = new Set();
  for (const session of sessions) {
    if (!isRecord(session)) continue;
    const { id, parentID, agent } = session;
    if (typeof id !== 'string' || id.trim().length === 0
      || typeof parentID !== 'string' || parentID.trim().length === 0
      || typeof agent !== 'string' || agent.trim().length === 0) continue;

    const status = active[id];
    if (isRecord(status) && (status.type === 'busy' || status.type === 'running')) {
      activeIDs.add(id);
    }
  }
  return activeIDs.size;
}

function safeTimestamp(value) {
  if (typeof value === 'string' && /^\d+$/.test(value)) return null;
  const parsed = typeof value === 'string' ? Date.parse(value) : value;
  return Number.isFinite(parsed) && Number.isFinite(new Date(parsed).getTime()) ? parsed : null;
}

function safeModel(model) {
  if (!isRecord(model)) return null;
  const projected = {};
  for (const [source, target] of [['id', 'id'], ['providerID', 'providerID'], ['variant', 'variant']]) {
    const value = model[source];
    if (typeof value === 'string' && value.length <= 128 && SAFE_MODEL_FIELD.test(value) && !SECRET_LIKE.test(value)) {
      projected[target] = value;
    }
  }
  return Object.keys(projected).length ? projected : null;
}

function sessionOutcome(session) {
  const value = session?.outcome;
  if (typeof value === 'string' && EXECUTION_OUTCOMES.has(value)) return value;
  if (!isRecord(value)) return null;
  const outcomes = [...EXECUTION_OUTCOMES].filter((outcome) => value[outcome] === true);
  return outcomes.length === 1 ? outcomes[0] : null;
}

function lifecycleForSession(events, sessionID) {
  return (Array.isArray(events) ? events : [])
    .filter((event) => isRecord(event)
      && event.type === 'session-execution'
      && event.sessionID === sessionID
      && EXECUTION_LIFECYCLE_STATUSES.has(event.status)
      && safeTimestamp(event.ts) !== null)
    .map(({ ts, status }) => ({ ts, status }))
    .sort((a, b) => a.ts - b.ts);
}

function hasInvalidTerminalTimestamp(events, sessionID) {
  return (Array.isArray(events) ? events : []).some((event) => isRecord(event)
    && event.type === 'session-execution'
    && event.sessionID === sessionID
    && EXECUTION_OUTCOMES.has(event.status)
    && Object.hasOwn(event, 'ts')
    && event.ts !== null
    && event.ts !== undefined
    && safeTimestamp(event.ts) === null);
}

function terminalExecution(session, lifecycle) {
  const lastLifecycle = lifecycle.at(-1);
  if (lastLifecycle?.status === 'started') return null;
  const terminalEvent = lastLifecycle && EXECUTION_OUTCOMES.has(lastLifecycle.status)
    ? lastLifecycle
    : null;
  const outcome = terminalEvent?.status || sessionOutcome(session);
  if (!outcome) return null;

  const terminalIndex = terminalEvent ? lifecycle.indexOf(terminalEvent) : -1;
  const previousTerminalIndex = lifecycle.findLastIndex((event, index) =>
    index < (terminalIndex < 0 ? lifecycle.length : terminalIndex)
      && EXECUTION_OUTCOMES.has(event.status));
  const executionEvents = lifecycle.slice(
    previousTerminalIndex + 1,
    terminalIndex < 0 ? undefined : terminalIndex,
  );
  const startedAt = [...executionEvents].reverse().find((event) => event.status === 'started')?.ts ?? null;
  const endedAt = terminalEvent?.ts ?? null;
  const durationMs = startedAt !== null && endedAt !== null && endedAt >= startedAt
    ? endedAt - startedAt
    : null;
  return { outcome, startedAt, endedAt, durationMs };
}

function safeProjectName(projectRoot) {
  const name = path.basename(projectRoot).normalize('NFKC')
    .replace(/[\p{C}<>:"|?*]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  return name || 'Project';
}

function safeToolName(value) {
  return typeof value === 'string' && value.length <= 40 && SAFE_TOOL.test(value) && !SECRET_LIKE.test(value)
    ? value
    : null;
}

function safeSkillName(value) {
  return typeof value === 'string' && SAFE_SKILL.test(value) && !SECRET_LIKE.test(value)
    ? value
    : null;
}

function safeCallID(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,200}$/.test(value) && !SECRET_LIKE.test(value)
    ? value
    : null;
}

function projectWorkerActivity(events, sessionID) {
  const matchedEvents = (Array.isArray(events) ? events : [])
    .filter((event) => isRecord(event)
      && event.sessionID === sessionID
      && SAFE_EVENT_TYPES.has(event.type)
      && safeTimestamp(event.ts) !== null
      && (event.type !== 'tool-execution' || safeToolName(event.tool))
      && (event.type !== 'skill-execution' || safeSkillName(event.skill)));
  const executionKey = (event) => {
    const callID = safeCallID(event.callID);
    return callID ? `call:${callID}` : `tool:${safeToolName(event.tool)}`;
  };
  const latestExecutions = new Map();
  for (const event of matchedEvents) {
    if (event.type !== 'tool-execution') continue;
    if (!['running', 'completed', 'error'].includes(event.status)) continue;
    const key = executionKey(event);
    const previous = latestExecutions.get(key);
    if (!previous || event.ts >= previous.ts) latestExecutions.set(key, event);
  }
  return matchedEvents
    .filter((event) => event.type !== 'tool-execution'
      || latestExecutions.get(executionKey(event)) === event)
    .map((event) => {
      const observedStatus = event.type === 'tool-execution'
        ? ['running', 'error'].includes(event.status) ? event.status : 'used'
        : typeof event.status === 'string' && SAFE_EVENT_STATUSES.has(event.status)
        ? event.status
        : null;
      const row = {
        ts: event.ts,
        type: event.type,
        status: observedStatus || (event.type === 'tool' && typeof event.ok === 'boolean'
          ? (event.ok ? 'ok' : 'error')
          : 'observed'),
      };
      if (event.type === 'tool' || event.type === 'tool-execution') {
        const tool = safeToolName(event.tool);
        if (tool) row.tool = tool;
      }
      if (event.type === 'skill-execution') {
        const skill = safeSkillName(event.skill);
        if (skill) row.skill = skill;
      }
      if (event.type === 'session-execution' && EXECUTION_LIFECYCLE_STATUSES.has(event.status)) {
        row.status = event.status;
      }
      if (event.type !== 'tool-execution' && typeof event.ok === 'boolean') row.ok = event.ok;
      return row;
    })
    .sort((a, b) => b.ts - a.ts)
    .slice(0, MAX_WORKER_ACTIVITY);
}

function projectActiveSubagentWorkers(activePayload, sessionsPayload, events, selectionKeys, managerKeys, keyFactory = randomUUID, projectName = 'Project') {
  const active = unwrapData(activePayload);
  const sessions = unwrapData(sessionsPayload);
  if (!isRecord(active) || !Array.isArray(sessions)) return null;

  const workers = [];
  const terminalByRole = new Map();
  const projectedIDs = new Set();
  const observedIDs = new Set();
  const parentIDs = new Set();
  const parentByWorkerID = new Map();
  const workerIDsByKey = new Map();
  const contexts = [];
  const sessionRows = sessions.slice(0, MAX_PUBLIC_SESSIONS);
  const sessionByID = new Map(sessionRows.filter((session) =>
    isRecord(session) && typeof session.id === 'string' && session.id.trim().length > 0,
  ).map((session) => [session.id, session]));

  for (const [index, session] of sessionRows.entries()) {
    if (!isRecord(session)) continue;
    const { id, parentID, agent } = session;
    if (typeof id !== 'string' || id.trim().length === 0
      || typeof agent !== 'string' || !SAFE_AGENT.test(agent) || SECRET_LIKE.test(agent)) continue;
    observedIDs.add(id);
    const activeEntry = active[id];
    if (projectedIDs.has(id)) continue;
    const lifecycle = lifecycleForSession(events, id);
    if (isRecord(activeEntry) && (activeEntry.type === 'busy' || activeEntry.type === 'running')) {
      if (typeof parentID !== 'string' || parentID.trim().length === 0) continue;

      projectedIDs.add(id);
      let key = selectionKeys.get(id);
      if (!key) {
        key = keyFactory();
        selectionKeys.set(id, key);
      }
      const time = isRecord(session.time) ? session.time : {};
      const lastLifecycle = lifecycle.at(-1);
      const startedAt = lastLifecycle?.status === 'started' ? lastLifecycle.ts : null;
      const activity = projectWorkerActivity(events, id);
      workers.push({
        key,
        agent,
        status: activeEntry.type,
        createdAt: safeTimestamp(time.created),
        startedAt,
        updatedAt: safeTimestamp(time.updated),
        activity,
      });
      contexts.push({
        agent,
        parentID,
        hasParent: typeof parentID === 'string' && parentID.trim().length > 0 && parentID !== id,
        startedAt,
        activity,
      });
      workerIDsByKey.set(key, id);
      if (parentID !== id) {
        parentIDs.add(parentID);
        parentByWorkerID.set(id, parentID);
      }
      continue;
    }

    const terminal = terminalExecution(session, lifecycle);
    const role = ROLE_LABELS.get(agent);
    if (!terminal || !['Code', 'Debug', 'Research', 'Specs', 'Verify'].includes(role)) continue;
    if (typeof parentID === 'string' && parentID.trim().length > 0 && parentID !== id) parentIDs.add(parentID);
    const rank = terminal.endedAt ?? -Infinity;
    const previous = terminalByRole.get(role);
    if (previous && (previous.rank > rank || (previous.rank === rank && previous.index < index))) continue;
    let key = selectionKeys.get(id);
    if (!key) {
      key = keyFactory();
      selectionKeys.set(id, key);
    }
    const activity = projectWorkerActivity(events, id);
    const recentRun = {
      key,
      agent,
      status: terminal.outcome,
      startedAt: terminal.startedAt,
      endedAt: terminal.endedAt,
      updatedAt: safeTimestamp(isRecord(session.time) ? session.time.updated : null),
      ...(hasInvalidTerminalTimestamp(events, id) ? { terminalTimestampInvalid: true } : {}),
      durationMs: terminal.durationMs,
      activity,
    };
    terminalByRole.set(role, { rank, index, recentRun, sessionID: id });
    contexts.push({
      agent,
      parentID,
      hasParent: typeof parentID === 'string' && parentID.trim().length > 0 && parentID !== id,
      startedAt: terminal.startedAt,
      activity,
    });
  }

  const recentRuns = [...terminalByRole.values()].map(({ recentRun }) => recentRun);
  const retainedIDs = new Set([...projectedIDs, ...[...terminalByRole.values()].map(({ sessionID }) => sessionID)]);
  for (const sessionID of selectionKeys.keys()) {
    if (!observedIDs.has(sessionID) || (!projectedIDs.has(sessionID) && !retainedIDs.has(sessionID))) selectionKeys.delete(sessionID);
  }
  const managers = [...parentIDs].map((parentID) => {
    let key = managerKeys.get(parentID);
    if (!key) {
      key = keyFactory();
      managerKeys.set(parentID, key);
    }
    const status = active[parentID];
    const managerSession = sessionByID.get(parentID);
    return {
      key,
      status: isRecord(status) && SAFE_SESSION_STATUSES.has(status.type) ? status.type : 'unavailable',
      model: safeModel(managerSession?.model),
    };
  });
  const managerKeyByID = new Map([...parentIDs].map((parentID, index) => [parentID, managers[index].key]));
  for (const parentID of managerKeys.keys()) {
    if (!parentIDs.has(parentID)) managerKeys.delete(parentID);
  }
  const managerEdges = workers.flatMap((worker) => {
    const workerID = workerIDsByKey.get(worker.key);
    const managerKey = managerKeyByID.get(parentByWorkerID.get(workerID));
    return managerKey ? [{ from: managerKey, to: worker.key }] : [];
  });
  const operationalEvents = contexts.flatMap(({ agent, hasParent, startedAt, activity }) => {
    const role = ROLE_LABELS.get(agent);
    if (!role || role === 'Manager') return [];
    const rows = [];
    if (hasParent && startedAt !== null) {
      rows.push({ ts: startedAt, type: 'dispatch', role, status: 'observed' });
    }
    for (const event of activity) {
      if (event.type === 'tool-execution' && event.tool) {
        rows.push({ ts: event.ts, type: 'tool', role, tool: event.tool, status: event.status });
      } else if (event.type === 'skill-execution' && event.skill) {
        rows.push({ ts: event.ts, type: 'skill', role, skill: event.skill, status: event.status });
      } else if (event.type === 'session-execution' && EXECUTION_LIFECYCLE_STATUSES.has(event.status)) {
        rows.push({ ts: event.ts, type: 'execution', role, status: event.status });
      }
    }
    return rows;
  }).filter((event) => safeTimestamp(event.ts) !== null)
    .sort((a, b) => a.ts - b.ts)
    .slice(-MAX_OPERATIONAL_EVENTS);
  return {
    workers,
    recentRuns,
    managers,
    managerEdges,
    projectName,
    flow: operationalEvents,
    logs: [...operationalEvents].reverse(),
  };
}

export function createOpenCodeRouter({ root, execFileImpl = nodeExecFile }) {
  const router = express.Router();
  const selectionKeysByRoot = new Map();
  const managerKeysByRoot = new Map();

  router.get('/active-subagents', async (req, res) => {
    const selectedRoot = req.projectRoot || root;
    let selectionKeys = selectionKeysByRoot.get(selectedRoot);
    if (!selectionKeys) {
      selectionKeys = new Map();
      selectionKeysByRoot.set(selectedRoot, selectionKeys);
    }
    let managerKeys = managerKeysByRoot.get(selectedRoot);
    if (!managerKeys) {
      managerKeys = new Map();
      managerKeysByRoot.set(selectedRoot, managerKeys);
    }
    const telemetryFile = path.join(selectedRoot, SPECS_DIR, ...TELEMETRY_DIR_SEGMENTS, EVENTS_FILE);
    const executable = process.env.OPENCODE_BIN || 'opencode';
    const run = (args) => new Promise((resolve, reject) => {
      execFileImpl(executable, args, {
        cwd: selectedRoot,
        shell: false,
        timeout: COMMAND_TIMEOUT_MS,
        maxBuffer: COMMAND_MAX_BUFFER,
        encoding: 'utf8',
      }, (error, stdout) => {
        if (error) reject(error);
        else resolve(stdout);
      });
    });

    try {
      const [activeOutput, sessionsOutput] = await Promise.all([
        run(['api', 'get', '/api/session/active']),
        run(['api', 'get', '/api/session?limit=100&order=desc']),
      ]);
      const active = parseOutput(activeOutput);
      const sessions = parseOutput(sessionsOutput);
      if (active === null || sessions === null) return res.json({ available: false, runningCount: 0 });

      const runningCount = projectActiveSubagentCount(active, sessions);
      if (runningCount === null) return res.json({ available: false, runningCount: 0 });
      const projection = projectActiveSubagentWorkers(
        active,
        sessions,
        readJsonl(telemetryFile),
        selectionKeys,
        managerKeys,
        undefined,
        safeProjectName(selectedRoot),
      );
      if (projection === null) return res.json({ available: false, runningCount: 0 });
      return res.json({ available: true, runningCount, ...projection });
    } catch {
      return res.json({ available: false, runningCount: 0 });
    }
  });

  return router;
}
