// guarana orchestrator plugin (Component C)
// Thin opencode adapter over the host-independent orchestrator core
// (orchestrator/state.js + decide.js + prompt.js). Decides which guarana skill
// should fire each turn, advances the persisted state machine, retrieves
// relevant memory, and injects a small always-on
// orchestration prompt. Never throws. No external deps.
//
// Markers: '// guarana orchestrator plugin'.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createParallelTools } from '../orchestrator/parallel-tools.js';
import { createSpecsRecordTool } from '../orchestrator/specs-record-tool.js';
import { createSessionRecall } from '../orchestrator/session-recall.js';
import specsValidator from '../orchestrator/specs-validator.cjs';
import {
  claimMemoryReferences, contextForReferences, getSessionInjectionState, memoryNodeKey,
  referencesForContext, resetPersistentMemoryReferences, storeSessionInjectionState,
} from '../orchestrator/preference-injection.js';

const pluginDir = path.dirname(fileURLToPath(import.meta.url));
const ORCHESTRATOR_INJECTION_MARKER = '<!-- guarana orchestrator injection -->';
const ADVISOR_OPT_IN_MARKER = '<!-- guarana-advisor-opt-in -->';
const PROJECT_PREFERENCE_CATEGORIES = new Set(['agent_behavior', 'workflow', 'communication']);
const WORKER_AGENT_NAMES = new Set(['worker-code', 'worker-verify', 'worker-debug', 'worker-specs', 'worker-research', 'guarana-advisor']);
// File-editing tools the primary may not call directly; only worker sessions may.
const PRIMARY_REFUSED_EDIT_TOOLS = new Set(['write', 'edit', 'apply_patch']);
// Shell commands a primary session may run. Every &&, ;, |, & or newline segment must start with one of these.
const PRIMARY_SHELL_ALLOWLIST = [
  'ls', 'cat', 'head', 'tail', 'wc', 'grep', 'rg', 'find', 'pwd', 'cd',
  'git status', 'git log', 'git diff', 'git show', 'git branch --show-current',
  'node --test', 'node bin/guarana.js specs validate', 'npm test', 'npm run check-cli',
];
// Substrings that make a command a write, install, or redirection even when a segment starts with an allowed prefix.
const PRIMARY_SHELL_DENIED = [
  '>', '| tee', 'sed -i', 'mv ', 'cp ', 'rm ', 'mkdir ', 'touch ', 'git add', 'git commit', 'git push',
  'npm install', 'npm ci', '$(', '`', '-delete', '-exec',
];

// Output options (-o, --output, --output=..., unambiguous long-option prefixes) make git diff and similar commands write files.
const PRIMARY_SHELL_OUTPUT_OPTION = /(?:^|[\s'"])(?:-o|--(?:o|ou|out|outp|outpu|output))(?=$|[\s='"])/;

function isAllowedPrimaryShellCommand(command) {
  const text = String(command || '').trim();
  if (!text || PRIMARY_SHELL_DENIED.some((token) => text.includes(token))) return false;
  if (PRIMARY_SHELL_OUTPUT_OPTION.test(text)) return false;
  return text.split(/&&|[&;|\n]/).every((segment) => {
    const s = segment.trim();
    return PRIMARY_SHELL_ALLOWLIST.some((prefix) => s === prefix || s.startsWith(`${prefix} `));
  });
}
const VERIFIER_RETURN_NOTICE = 'worker-verify has returned for the active task. Record the verdict now: call workflow_tick with verify_pass if the verdict is PASS, or verify_fail with the verdict if FAIL, before any other action.';
const WORKFLOW_MESSAGE_CACHE_SYMBOL = Symbol.for('guarana.orchestrator.workflow-message-cache');
const processedWorkflowMessages = globalThis[WORKFLOW_MESSAGE_CACHE_SYMBOL] || new Map();
globalThis[WORKFLOW_MESSAGE_CACHE_SYMBOL] = processedWorkflowMessages;
const ADVISOR_DISPATCH_GUARD_SYMBOL = Symbol.for('guarana.orchestrator.advisor-dispatch-guard');
const advisorDispatchesBySession = globalThis[ADVISOR_DISPATCH_GUARD_SYMBOL] || new Map();
globalThis[ADVISOR_DISPATCH_GUARD_SYMBOL] = advisorDispatchesBySession;
const ADVISOR_DISPATCH_HOOK_INPUTS_SYMBOL = Symbol.for('guarana.orchestrator.advisor-dispatch-hook-inputs');
const advisorDispatchHookInputs = globalThis[ADVISOR_DISPATCH_HOOK_INPUTS_SYMBOL] || new WeakSet();
globalThis[ADVISOR_DISPATCH_HOOK_INPUTS_SYMBOL] = advisorDispatchHookInputs;
const ADVISOR_ARTIFACT_MARKER = '<!-- guarana-managed-advisor-artifact -->';
function readJson(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; }
}

function effectiveAdvisorSettings(directory) {
  const globalRoot = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  const globalSettings = readJson(path.join(globalRoot, 'guarana', 'advisor.json'));
  const projectSettings = readJson(path.join(directory, '.guarana', 'advisor.json'));
  const section = (name) => ({ ...(globalSettings[name] || {}), ...(projectSettings[name] || {}) });
  return { primary: section('primary'), advisor: section('advisor') };
}

function hasManagedPrimaryProfile(directory) {
  const globalRoot = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  const targets = [path.join(directory, '.opencode', 'agents', 'guarana.md'), path.join(globalRoot, 'opencode', 'agents', 'guarana.md')];
  return targets.some((file) => {
    try { return fs.readFileSync(file, 'utf8').includes(ADVISOR_ARTIFACT_MARKER); } catch { return false; }
  });
}

function claimWorkflowMessage(directory, sessionID, messageID) {
  if (!sessionID || !messageID) return true;
  const key = `${path.resolve(directory)}::${sessionID}::${messageID}`;
  if (processedWorkflowMessages.has(key)) return false;
  processedWorkflowMessages.set(key, Date.now());
  while (processedWorkflowMessages.size > 512) {
    processedWorkflowMessages.delete(processedWorkflowMessages.keys().next().value);
  }
  return true;
}

function advisorSessionKey(directory, sessionID) {
  return `${path.resolve(directory)}::${sessionID}`;
}

function advisorContextKey(args) {
  const description = typeof args?.description === 'string' ? args.description : '';
  const prompt = typeof args?.prompt === 'string' ? args.prompt : '';
  const normalized = (prompt || description).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(normalized).digest('hex');
}

function claimAdvisorDispatch(sessionKey, contextKey, input, limit) {
  let state = advisorDispatchesBySession.get(sessionKey);
  const callID = typeof input?.callID === 'string' ? input.callID : '';
  if ((callID && state?.callIDs.has(callID)) || (input && advisorDispatchHookInputs.has(input))) return true;
  if (state?.contexts.has(contextKey)) return false;
  if ((state?.contexts.size || 0) >= limit) return false;
  if (!state) {
    state = { contexts: new Set(), callIDs: new Set() };
    advisorDispatchesBySession.set(sessionKey, state);
  }
  state.contexts.add(contextKey);
  if (callID) state.callIDs.add(callID);
  if (input && typeof input === 'object') advisorDispatchHookInputs.add(input);
  while (advisorDispatchesBySession.size > 512) {
    advisorDispatchesBySession.delete(advisorDispatchesBySession.keys().next().value);
  }
  return true;
}

function sessionIdFrom(event) {
  const data = event?.data || {};
  const properties = event?.properties || {};
  const dataInfo = data.info || data.session;
  const info = dataInfo || properties.info || properties.session || event?.info || event?.session;
  return data.sessionID || info?.id || properties.id || properties.sessionID || event?.sessionID || null;
}

function sessionInfoFrom(event) {
  const data = event?.data;
  const props = event?.properties || event || {};
  const info = data?.info || data?.session || props.info || props.session;
  return info || (data && Object.keys(data).length ? data : props);
}

function sessionDirectoryFrom(info) {
  return info?.location?.directory ?? info?.directory;
}

function sessionFingerprint(sessionID) {
  return createHash('sha256').update(String(sessionID)).digest('hex').slice(0, 12);
}

const EVENT_RECONNECT_BASE_MS = 100;
const EVENT_RECONNECT_MAX_MS = 30_000;

function abortableWait(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    let timer;
    const finish = () => {
      if (timer !== undefined) clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      resolve();
    };
    timer = setTimeout(finish, ms);
    signal?.addEventListener('abort', finish, { once: true });
    if (signal?.aborted) finish();
  });
}

function returnIterator(iterator) {
  try {
    Promise.resolve(iterator?.return?.()).catch(() => {});
  } catch {
    // Iterator cleanup is best-effort and must not prevent abort or reconnect.
  }
}

function valueOrAbort(value, signal) {
  const pending = Promise.resolve(value);
  if (!signal) return pending.then((resolved) => ({ value: resolved }));
  if (signal.aborted) {
    pending.catch(() => {});
    return Promise.resolve({ aborted: true });
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, result) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      callback(result);
    };
    const onAbort = () => finish(resolve, { aborted: true });
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    pending.then(
      (resolved) => finish(resolve, { value: resolved }),
      (error) => finish(reject, error),
    );
  });
}

function nextOrAbort(iterator, signal) {
  if (signal?.aborted) {
    returnIterator(iterator);
    return Promise.resolve({ aborted: true });
  }
  const next = Promise.resolve().then(() => iterator.next());
  if (!signal) return next.then((value) => ({ value }));
  return new Promise((resolve, reject) => {
    let settled = false;
    const onAbort = () => {
      if (settled) return;
      settled = true;
      returnIterator(iterator);
      resolve({ aborted: true });
    };
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      callback(value);
    };
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    next.then(
      (value) => finish(resolve, { value }),
      (error) => finish(reject, error),
    );
  });
}

export async function consumeEventStreamWithReconnect({
  subscribe,
  onEvent,
  signal,
  onFailure = () => {},
  sleep = abortableWait,
}) {
  let backoff = EVENT_RECONNECT_BASE_MS;
  let attempt = 0;
  while (!signal?.aborted) {
    let iterator;
    let failure = null;
    try {
      const subscribed = await valueOrAbort(subscribe({ signal }), signal);
      if (subscribed.aborted || signal?.aborted) break;
      const stream = subscribed.value;
      iterator = stream?.[Symbol.asyncIterator]?.();
      if (!iterator || typeof iterator.next !== 'function') throw new TypeError('Event stream is not async iterable');
      let ended = false;
      while (!signal?.aborted) {
        const next = await nextOrAbort(iterator, signal);
        if (next.aborted || signal?.aborted) break;
        if (next.value.done) {
          ended = true;
          break;
        }
        backoff = EVENT_RECONNECT_BASE_MS;
        attempt = 0;
        const handled = await valueOrAbort(onEvent(next.value.value), signal);
        if (handled.aborted || signal?.aborted) break;
      }
      if (signal?.aborted) break;
      if (ended) failure = 'terminated';
    } catch {
      if (signal?.aborted) break;
      failure = 'thrown';
      returnIterator(iterator);
    }
    if (signal?.aborted) break;
    const delayMs = backoff;
    if (failure) {
      attempt += 1;
      try { onFailure({ failure, attempt, delayMs, action: 'reconnect' }); } catch { /* diagnostics are best-effort */ }
    }
    await sleep(delayMs, signal);
    backoff = Math.min(EVENT_RECONNECT_MAX_MS, backoff * 2);
  }
}

// Load the core engine from repo (plugin/ -> ../orchestrator) or bundle
// (cli/plugin/ -> ../orchestrator). Same relative path covers both; ../../orchestrator
// is a fallback for running the bundle in-repo.
async function loadCore() {
  const candidates = [
    path.join(pluginDir, '..', 'orchestrator'),
    path.join(pluginDir, '..', '..', 'orchestrator'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'state.js'))) {
      const [state, decide, prompt, workflowSettings] = await Promise.all([
        import(pathToFileURL(path.join(dir, 'state.js')).href),
        import(pathToFileURL(path.join(dir, 'decide.js')).href),
        import(pathToFileURL(path.join(dir, 'prompt.js')).href),
        import(pathToFileURL(path.join(dir, 'workflow-settings.js')).href),
      ]);
      return { state, decide, prompt, workflowSettings };
    }
  }
  return null;
}

async function loadMemoryEngine() {
  const candidates = [
    path.join(pluginDir, '..', 'memory'),
    path.join(pluginDir, '..', '..', 'memory'),
  ];
  for (const dir of candidates) {
    if (!fs.existsSync(path.join(dir, 'vault.js')) || !fs.existsSync(path.join(dir, 'tools.js'))) continue;
    const [vault, tools, provider, vectorStore] = await Promise.all([
      import(pathToFileURL(path.join(dir, 'vault.js')).href),
      import(pathToFileURL(path.join(dir, 'tools.js')).href),
      import(pathToFileURL(path.join(dir, 'embedding-provider.js')).href),
      import(pathToFileURL(path.join(dir, 'vector-store.js')).href),
    ]);
    return { vault, tools, provider, vectorStore };
  }
  return null;
}

// Extract the user text from a chat.message event (parts carry text).
function userText(parts) {
  if (!Array.isArray(parts)) return '';
  return parts
    .map((p) => {
      if (p && typeof p.text === 'string') return p.text;
      if (p && typeof p.content === 'string') return p.content;
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

// Minimal failure extraction from a tool result (string or object).
function resultText(output) {
  if (output == null) return '';
  if (typeof output === 'string') return output;
  if (typeof output === 'object') {
    if (output.error != null) return String(output.error);
    if (output.output != null) return resultText(output.output);
    if (output.result != null) return resultText(output.result);
    return '';
  }
  return '';
}

// One isolated orchestrator per project directory. All mutable state (latest,
// memory, verifier returns, child sessions, dispatch contexts) lives in this
// closure, so it is never shared across projects. See GuaranaOrchestrator below.
// Reads session metadata; throws on SDK failure. Shared by the router and each
// directory instance so one session is looked up once.
async function readSessionInfo({ client, session, sdkVersion, directory, sessionID }) {
  let response;
  if (sdkVersion === 'v2') {
    if (typeof session?.get !== 'function') return null;
    response = await session.get({ sessionID, directory });
  } else {
    if (typeof client?.session?.get !== 'function') return null;
    response = await client.session.get({ path: { id: sessionID }, query: { directory } });
  }
  const directResponse = sdkVersion === 'v2' && response?.id === sessionID;
  const info = sdkVersion === 'v2' ? (directResponse ? response : response?.data) : response?.data;
  if (!info || typeof info !== 'object') return null;
  if (sdkVersion === 'v2' && info.id !== sessionID) return null;
  return info;
}

// Warning used when the router itself cannot act for a session. It goes to stderr
// only: nothing is persisted to the setup project. Never throws.
function writePluginWarning(obj) {
  try {
    process.stderr.write(JSON.stringify({ project: 'guarana', ...obj }) + '\n');
  } catch (_) {
    /* swallow: a warning must never throw */
  }
}

const SPECS_GATE_SKIPPED_NOTE = 'specs gate skipped: no .specs/ directory';

// A project has specs when .specs/ holds anything besides state/. The plugin
// itself writes .specs/state/ (telemetry, workflow.json), so that alone must
// not turn a project without specs into one that is validated.
function hasSpecsDirectory(directory) {
  const specsDir = path.join(directory, '.specs');
  try {
    return fs.statSync(specsDir).isDirectory()
      && fs.readdirSync(specsDir).some((name) => name !== 'state');
  } catch {
    return false;
  }
}

function specsValidationErrors(directory) {
  const result = specsValidator.validateSpecs(directory);
  return result.issues
    .filter((issue) => issue.severity === 'error')
    .map((issue) => `${issue.file}: ${issue.message}`);
}

const createDirectoryOrchestrator = ({ directory, client, session, sdkVersion = 'v1', lookupSessionInfo = null }) => {
  const telemetryDir = path.join(directory, '.specs', 'state', 'telemetry');
  const eventsFile = path.join(telemetryDir, 'events.jsonl');
  const project = path.basename(directory);

  const append = (obj) => {
    try {
      fs.mkdirSync(telemetryDir, { recursive: true });
      fs.appendFileSync(
        eventsFile,
        JSON.stringify({ project, ...obj }) + '\n',
        'utf8'
      );
    } catch (_) {
      /* swallow: telemetry must never throw */
    }
  };

  const appendWorkflowEvent = ({ source, sessionID, agent, event, from, to, skill }) => append({
    ts: Date.now(),
    type: 'workflow',
    source,
    sessionID: typeof sessionID === 'string' ? sessionID : null,
    agent: typeof agent === 'string' ? agent : null,
    event,
    from,
    to,
    skill,
  });

  let corePromise = null;
  let coreFailed = false;
  const core = async () => {
    if (coreFailed) return null;
    if (!corePromise) {
      corePromise = loadCore().catch((err) => {
        coreFailed = true;
        append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
        return null;
      });
    }
    const c = await corePromise;
    if (!c && !coreFailed) {
      coreFailed = true;
      append({ ts: Date.now(), type: 'orchestrator-error', error: 'orchestrator core not found' });
    }
    return c;
  };

  let workflowSettingsErrorReported = false;
  const workflowPreferences = (c) => {
    try {
      const settings = c.workflowSettings.readWorkflowSettings({ directory });
      workflowSettingsErrorReported = false;
      return settings.effective;
    } catch (err) {
      if (!workflowSettingsErrorReported) {
        append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
        workflowSettingsErrorReported = true;
      }
      return { specs: { enabled: true }, verify: { enabled: true }, memory: { autoInject: true } };
    }
  };

  // Latest workflow, recomputed on chat.message / workflow_tick, used to build
  // the injection on the next system transform.
  const dispatchedWorkerContexts = new Map();
  let latest = null;
  let pendingWorkflowTransitionNotice = null;
  let memoryContext = null;
  let memoryPromise = null;
  let activeSessionID = null;
  const { stage: stageRecall, clearHistory: clearRecallHistory, inject: injectRecall } = createSessionRecall({
    directory,
    loadMemoryEngine,
    readPreferences: async () => {
      const engine = await core();
      return engine ? workflowPreferences(engine) : null;
    },
    append,
  });
  // In-memory, per primary session: set when a worker-verify Task has returned.
  // Cleared whenever the workflow enters 'verifying' (a new code_complete).
  const verifierReturnedSessions = new Set();
  const clearVerifierReturnsOnEnter = (from, to) => {
    if (to?.state === 'verifying' && from?.state !== 'verifying') verifierReturnedSessions.clear();
  };
  const childSessions = new Set();
  const sessionRoleCache = new Map();
  const markChildSession = (sessionID) => {
    if (!sessionID) return;
    childSessions.delete(sessionID);
    childSessions.add(sessionID);
    while (childSessions.size > 256) childSessions.delete(childSessions.values().next().value);
  };
  const isWorkerContext = (sessionID, agent) => childSessions.has(sessionID) || WORKER_AGENT_NAMES.has(agent);
  const isMetadataChildSession = async (sessionID) => {
    if (!sessionID) return false;
    if (sessionRoleCache.has(sessionID)) return sessionRoleCache.get(sessionID);
    try {
      const info = lookupSessionInfo
        ? await lookupSessionInfo(sessionID)
        : await readSessionInfo({ client, session, sdkVersion, directory, sessionID });
      if (!info) return false;
      const isChild = Boolean(info.parentID) || WORKER_AGENT_NAMES.has(info.agent);
      sessionRoleCache.set(sessionID, isChild);
      while (sessionRoleCache.size > 256) sessionRoleCache.delete(sessionRoleCache.keys().next().value);
      if (isChild) markChildSession(sessionID);
      return isChild;
    } catch {
      // Session metadata is best-effort; never expose prompt or tool data on lookup failure.
      return false;
    }
  };
  const { tools: parallelTools, transitionRejection: parallelTransitionRejection } = createParallelTools({
    directory,
    readWorkflow: async () => {
      const workflowCore = await core();
      if (!workflowCore) throw new Error('orchestrator core not available');
      return workflowCore.state.load(directory);
    },
    isChildSession: (sessionID, agent) => isWorkerContext(sessionID, agent) || isMetadataChildSession(sessionID),
  });
  const sessionCacheKey = (sessionID) => `${path.resolve(directory)}::${sessionID}`;

  const handleSessionCreated = async (event) => {
    const sessionID = sessionIdFrom(event);
    if (!sessionID) return;
    const info = sessionInfoFrom(event);
    if (info?.parentID || WORKER_AGENT_NAMES.has(info?.agent)) {
      markChildSession(sessionID);
      const dispatched = dispatchedWorkerContexts.get(info?.parentID);
      stageRecall(sessionID, dispatched || { workerResponsibility: String(info?.agent || 'worker') }, 'workerDispatch');
      if (info?.parentID) dispatchedWorkerContexts.delete(info.parentID);
      return;
    }
    stageRecall(sessionID, { task: info?.title || '' }, 'taskResume');
    storeSessionInjectionState(sessionCacheKey(sessionID), { seen: new Set(), nextReason: 'session-start' });
    try {
      await resetPersistentMemoryReferences(directory, sessionID, 'session-start');
    } catch (err) {
      append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
    }
  };

  const handleSessionCompacted = async (event) => {
    const eventSessionID = sessionIdFrom(event);
    const sessionID = eventSessionID || activeSessionID || 'unknown';
    const sessionIDSource = eventSessionID ? 'event' : 'fallback';
    clearRecallHistory(sessionID);
    stageRecall(sessionID, { event: 'context compaction' }, 'contextCompaction');
    const compactedDiagnostic = (outcome) => append({
      ts: Date.now(),
      type: 'session-compacted',
      outcome,
      sessionFingerprint: sessionFingerprint(sessionID),
      sessionIDSource,
    });
    compactedDiagnostic('received');
    if (childSessions.has(sessionID)) {
      compactedDiagnostic('skipped-child');
      return;
    }
    storeSessionInjectionState(sessionCacheKey(sessionID), { seen: new Set(), nextReason: 'compacted' });
    let reset;
    try {
      reset = await resetPersistentMemoryReferences(directory, sessionID, 'compacted');
    } catch {
      compactedDiagnostic('reset-error');
      return;
    }
    compactedDiagnostic(reset ? 'reset-success' : 'reset-timeout');
    try {
      const c = await core();
      if (!c) return;
      const wf = c.state.load(directory);
      memoryContext = await loadContext(wf.goal || wf.activeTask || '');
      latest = wf;
    } catch {
      append({ ts: Date.now(), type: 'orchestrator-error', operation: 'session-compacted-refresh', failure: 'thrown' });
    }
  };

  const loadContext = async (task) => {
    if (!memoryPromise) {
      memoryPromise = loadMemoryEngine().catch((err) => {
        append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
        return null;
      });
    }
    const e = await memoryPromise;
    if (!e) return null;
    try {
      const settingsCore = await core();
      const autoInject = !settingsCore || workflowPreferences(settingsCore).memory?.autoInject !== false;
      // Preserve task-start initialization while avoiding writes for read-only
      // turns; automatic project preferences come only from this directory's vault.
      const projectVault = task ? e.vault.initVault(directory) : e.vault.projectVaultDir(directory);
      const [projectPreferences, globalPreferences] = await Promise.all([
        e.tools.memoryGetProjectPreferences(projectVault),
        e.tools.memoryGetGlobalPreferences(e.vault.userVaultDir(), { complete: true }),
      ]);
      return {
        project_preferences: autoInject ? projectPreferences.preferences || [] : [],
        global_preferences: autoInject ? globalPreferences.preferences : [],
        related_global_preferences: autoInject ? globalPreferences.relatedPreferences || [] : [],
        superseded_global_preferences: autoInject ? globalPreferences.relatedSuperseded || [] : [],
        count: (projectPreferences.preferences || []).length
          + (globalPreferences.preferences || []).length
          + (globalPreferences.relatedPreferences || []).length
          + (globalPreferences.relatedSuperseded || []).length,
      };
    } catch (err) {
      append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
      return null;
    }
  };

  const syncDecision = async (userText, sessionID, agent) => {
    if (sessionID) activeSessionID = sessionID;
    const c = await core();
    if (!c) return;
    try {
      const wf = c.state.load(directory);
      const d = c.decide.decide({ userText, workflow: wf });
      if (sessionID && d.event === 'new_task') stageRecall(sessionID, { task: d.goal || userText }, 'taskStart');
      let next = wf;
      if (d.event) {
        const applied = c.state.apply(wf, d.event, {
          skill: d.skill,
          goal: d.goal != null ? d.goal : wf.goal,
          activeTask: d.goal != null ? d.goal : wf.activeTask,
          note: d.note,
        });
        if (applied) {
          if (sessionID) stageRecall(sessionID, { task: applied.goal || applied.activeTask || userText }, 'workflowTransition');
          const rejected = await parallelTransitionRejection(wf, applied);
          if (rejected) {
            latest = wf;
            pendingWorkflowTransitionNotice = rejected.error;
            return;
          }
          pendingWorkflowTransitionNotice = null;
          next = applied;
          clearVerifierReturnsOnEnter(wf, next);
          c.state.save(directory, next);
          appendWorkflowEvent({
            source: 'chat.message',
            sessionID,
            agent,
            event: d.event,
            from: wf.state,
            to: next.state,
            skill: d.skill,
          });
        }
      }
      const contextTask = next.goal || next.activeTask || (next.state !== 'idle' && next.state !== 'completed' ? userText.trim() : '');
      if (sessionID && !d.event && contextTask) stageRecall(sessionID, { task: contextTask }, 'taskResume');
      memoryContext = await loadContext(contextTask);
      latest = next;
    } catch (err) {
      append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
    }
  };

  const runTool = (handler) => async (args) => {
    try {
      const c = await core();
      if (!c) return JSON.stringify({ error: 'orchestrator core not available' });
      return JSON.stringify(await handler(c, args || {}));
    } catch (err) {
      append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
      return JSON.stringify({ error: String(err && err.message ? err.message : err) });
    }
  };

  const specsRecordTool = createSpecsRecordTool({
    directory,
    isChildSession: (sessionID) => childSessions.has(sessionID) || isMetadataChildSession(sessionID),
  });

  const workflowTools = {
    workflow_get: {
      description:
        'Read the current guarana workflow state (state machine: idle/planning/building/coding/verifying/debugging/completed), active task, goal, and recent history. Always available; use to confirm where the engineering loop is.',
      args: {},
      execute: runTool(async (c) => {
        const wf = c.state.load(directory);
        return {
          state: wf.state,
          skill: wf.skill,
          activeTask: wf.activeTask,
          goal: wf.goal,
          condition: wf.condition,
          updatedAt: wf.updatedAt,
          history: wf.history.slice(-10),
        };
      }),
    },
    workflow_tick: {
      description:
        'Advance the guarana workflow state machine. Actions: new_task (start/re-plan), plan_complete, run_start, start_task, code_complete, verify_pass, verify_fail, verify_skip, fix_start, debug_complete, abort, force (with skill). Use start_task only after guarana:plan discovery is closed and any required worker-specs record write is reported; provide explicit nonempty goal and condition. It atomically performs new_task -> plan_complete -> run_start. Do not skip planning or ask the user to accept a shortcut. Individual transitions remain available for genuinely open planning and other stage changes.',
      args: {
        action: {
          type: 'string',
          enum: [
            'new_task', 'plan_complete', 'run_start', 'start_task', 'code_complete',
            'verify_pass', 'verify_fail', 'verify_skip', 'fix_start', 'debug_complete',
            'abort', 'force',
          ],
          description: 'the transition to apply',
        },
        goal: { type: 'string', description: 'goal text (new_task / re-plan); required and nonempty for start_task' },
        condition: { type: 'string', description: 'verifiable condition for the task; required and nonempty for start_task' },
        skill: { type: 'string', description: 'skill name when action=force' },
        note: { type: 'string', description: 'optional human note' },
        verification: {
          type: 'object',
          description: 'Structured worker-verify result for verify_pass or verify_fail',
          properties: {
            verdict: { type: 'string', enum: ['PASS', 'FAIL'] },
            criteria: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  condition: { type: 'string' },
                  verdict: { type: 'string', enum: ['PASS', 'FAIL'] },
                  evidence: { type: 'string' },
                },
                required: ['condition', 'verdict', 'evidence'],
                additionalProperties: false,
              },
            },
          },
          required: ['verdict', 'criteria'],
          additionalProperties: false,
        },
      },
      execute: async (args, context = {}) => {
        if (typeof context?.sessionID !== 'string' || !context.sessionID.trim()
          || typeof context?.agent !== 'string' || !context.agent.trim()) {
          return JSON.stringify({ ok: false, error: 'workflow_tick requires nonempty sessionID and agent caller identity.' });
        }
        if (isWorkerContext(context.sessionID, context.agent)) {
          return JSON.stringify({ ok: false, error: 'Task workers cannot advance the parent workflow; return the worker contract to the primary context.' });
        }
        return runTool(async (c, args) => {
          const action = args.action;
          if (!action || !c.state.isEvent(action)) {
            return { ok: false, error: `unknown action: ${action}`, state: c.state.load(directory).state };
          }
          const wf = c.state.load(directory);
          if (args.verification !== undefined) {
            const { verdict, criteria } = args.verification ?? {};
            const validCriteria = Array.isArray(criteria) && criteria.length > 0
              && criteria.every((entry) => ['PASS', 'FAIL'].includes(entry?.verdict)
                && typeof entry.condition === 'string' && entry.condition.trim()
                && typeof entry.evidence === 'string' && entry.evidence.trim());
            const expectedVerdict = validCriteria && criteria.every((entry) => entry.verdict === 'PASS')
              ? 'PASS' : 'FAIL';
            const expectedAction = expectedVerdict === 'PASS' ? 'verify_pass' : 'verify_fail';
            if (!validCriteria || verdict !== expectedVerdict || action !== expectedAction) {
              return { ok: false, error: 'Verification criteria, verdict, and action must agree and include evidence.', state: wf.state };
            }
          }
          if (action === 'start_task'
            && (typeof args.goal !== 'string' || !args.goal.trim()
              || typeof args.condition !== 'string' || !args.condition.trim())) {
            return { ok: false, error: 'start_task requires explicit nonempty goal and condition', state: wf.state };
          }
          const transitionOptions = (note) => ({
            skill: args.skill || undefined,
            goal: args.goal != null ? args.goal : wf.goal,
            condition: args.condition != null ? args.condition : action === 'new_task' ? undefined : wf.condition,
            activeTask: args.goal != null ? args.goal : wf.activeTask,
            note,
          });
          let applied = c.state.apply(wf, action, transitionOptions(args.note || ''));
          if (!applied) {
            return { ok: false, error: `illegal transition ${action} from ${wf.state}`, state: wf.state };
          }
          if (action === 'verify_pass' || action === 'verify_fail') {
            if (!hasSpecsDirectory(directory)) {
              const note = [args.note, SPECS_GATE_SKIPPED_NOTE].filter((part) => typeof part === 'string' && part.trim()).join(' ');
              applied = c.state.apply(wf, action, transitionOptions(note));
            } else if (action === 'verify_pass') {
              const errors = specsValidationErrors(directory);
              if (errors.length > 0) {
                return {
                  ok: false,
                  error: `verify_pass refused: .specs validation failed: ${errors.join('; ')}`,
                  state: wf.state,
                  specsErrors: errors,
                };
              }
            }
          }
          const rejected = await parallelTransitionRejection(wf, applied);
          if (rejected) {
            latest = wf;
            pendingWorkflowTransitionNotice = rejected.error;
            return rejected;
          }
          pendingWorkflowTransitionNotice = null;
          clearVerifierReturnsOnEnter(wf, applied);
          c.state.save(directory, applied);
          latest = applied;
          stageRecall(context.sessionID, { task: applied.goal || applied.activeTask || '' }, 'workflowTransition');
          memoryContext = await loadContext(applied.goal || applied.activeTask || '');
          const history = action === 'start_task' ? applied.history.slice(-3) : [applied.history.at(-1)];
          for (const entry of history) {
            appendWorkflowEvent({
              source: 'workflow_tick',
              sessionID: context.sessionID,
              agent: context.agent,
              event: entry.event,
              from: entry.from,
              to: entry.to,
              skill: c.state.skillForState(entry.to),
            });
          }
          return { ok: true, state: applied.state, skill: applied.skill, goal: applied.goal };
        })(args);
      },
    },
  };

  return {
    config: async (cfg) => {
      try {
        const settings = effectiveAdvisorSettings(directory);
        if (!settings.primary.provider || !settings.primary.model || !hasManagedPrimaryProfile(directory)) return;
        if (cfg.default_agent == null || cfg.default_agent === '' || cfg.default_agent === 'build') cfg.default_agent = 'guarana';
      } catch { /* Runtime configuration must remain non-fatal. */ }
    },
    tool: { ...workflowTools, ...parallelTools, guarana_specs_record: specsRecordTool },

    // Session lifecycle arrives through OpenCode's generic event hook.
    event: async ({ event } = {}) => {
      if (event?.type === 'session.created') await handleSessionCreated(event);
      if (event?.type === 'session.compacted') await handleSessionCompacted(event);
      if (event?.type === 'session.compaction.ended') await handleSessionCompacted(event);
    },

    eventStreamFailure: ({ failure, attempt, delayMs }) => {
      if ((failure !== 'thrown' && failure !== 'terminated')
        || !Number.isSafeInteger(attempt) || attempt < 1
        || !Number.isSafeInteger(delayMs) || delayMs < 0) return;
      append({ ts: Date.now(), type: 'orchestrator-error', operation: 'event-stream', failure, action: 'reconnect', attempt, delayMs });
    },

    // Observe every user prompt: restore the persisted workflow, decide the
    // next skill/transition, persist, and stage the directive for injection.
    'chat.message': async (input, output) => {
      try {
        const sessionID = input?.sessionID || output?.sessionID;
        const agent = input?.agent || output?.message?.agent;
        if (WORKER_AGENT_NAMES.has(agent)) markChildSession(sessionID);
        if (isWorkerContext(sessionID, agent)) return;
        if (!agent && sessionID && await isMetadataChildSession(sessionID)) return;
        const messageID = input?.messageID || output?.message?.id;
        if (!claimWorkflowMessage(directory, sessionID, messageID)) return;
        const text = userText((output && output.parts) || (input && input.parts));
        if (sessionID && text.includes(ADVISOR_OPT_IN_MARKER)) {
          const prefix = `${advisorSessionKey(directory, sessionID)}::`;
          for (const key of advisorDispatchesBySession.keys()) {
            if (key === advisorSessionKey(directory, sessionID) || key.startsWith(prefix)) advisorDispatchesBySession.delete(key);
          }
        }
        await syncDecision(text, sessionID, agent);
      } catch (err) {
        append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
      }
    },

    // Inject the always-on orchestration prompt + the active skill's full body.
    'experimental.chat.system.transform': async (input, output) => {
      try {
        const sessionID = input?.sessionID || sessionIdFrom(input) || activeSessionID || 'unknown';
        await injectRecall(sessionID, output);
        const transitionNotice = pendingWorkflowTransitionNotice;
        if (isWorkerContext(sessionID, input?.agent)) return;
        const cacheKey = sessionCacheKey(sessionID);
        let sessionMemory = getSessionInjectionState(cacheKey);
        if (!sessionMemory) {
          sessionMemory = { seen: new Set(), nextReason: 'session-start' };
          storeSessionInjectionState(cacheKey, sessionMemory);
        }
        const seen = sessionMemory.seen;
        if (Array.isArray(output.system) && output.system.some((item) => String(item).includes(ORCHESTRATOR_INJECTION_MARKER))) {
          return;
        }
        const c = await core();
        if (!c) return;
        const wf = latest ? latest : c.state.load(directory);
        const memoryReferences = referencesForContext(memoryContext);
        const preferences = workflowPreferences(c);
        const configuredBudget = preferences.memory?.preferenceInjectionBudgetTokens;
        const modelContext = input?.model?.limit?.context;
        const usableConfigured = Number.isSafeInteger(configuredBudget) && configuredBudget > 0 ? configuredBudget : null;
        const usableModelContext = Number.isSafeInteger(modelContext) && modelContext > 0 ? modelContext : null;
        const effectiveBudget = usableConfigured != null && usableModelContext != null
          ? Math.min(usableConfigured, usableModelContext)
          : usableConfigured ?? usableModelContext;
        let memoryNotice;
        let claim = { memories: [], eligible: [], reason: sessionMemory.nextReason };
        let pendingMemoryContext = null;
        const noInjectionRepair = 'Tell the user that no saved preference text was injected, and do not imply that saved preferences were applied. To enable injection, set or raise `memory.preferenceInjectionBudgetTokens` with `guarana workflow set memory.preferenceInjectionBudgetTokens <positive-integer>`; add `--project` for a project override.';
        const raiseBudgetAdvice = 'To include more complete records, raise `memory.preferenceInjectionBudgetTokens` with `guarana workflow set memory.preferenceInjectionBudgetTokens <positive-integer>`; add `--project` for a project override.';
        if (preferences.memory?.autoInject === false) {
          memoryNotice = 'Automatic memory preference injection is disabled for this scope. No saved preference text was included. On-demand memory search remains available.';
        } else if (memoryReferences.length) {
          let fittedMemoryContext = null;
          claim = await claimMemoryReferences(
            directory,
            sessionID,
            memoryReferences,
            sessionMemory.nextReason,
            (eligible) => {
              if (effectiveBudget == null) return [];
              const fit = c.prompt.fitMemoryPayload(
                contextForReferences(memoryContext, eligible), effectiveBudget,
              );
              fittedMemoryContext = fit.context;
              return referencesForContext(fit.context);
            },
            [...seen],
          ) || { memories: [], eligible: [], reason: sessionMemory.nextReason };
          pendingMemoryContext = contextForReferences(fittedMemoryContext || memoryContext, claim.memories);
          const injectedCount = claim.memories.length;
          const eligibleCount = claim.eligible.length;
          const omittedCount = eligibleCount - injectedCount;
          if (eligibleCount && effectiveBudget == null) {
            memoryNotice = `Project and Global preferences were not injected because no usable configured token budget or model context limit is available. Injected: 0; omitted: ${eligibleCount} eligible unseen records. No preference text was included. ${noInjectionRepair}`;
          } else if (eligibleCount && injectedCount === 0) {
            memoryNotice = `No preferences were injected: none of the ${eligibleCount} eligible unseen records fit the ${effectiveBudget}-token estimated budget. Injected: 0; omitted: ${omittedCount}. UTF-8 serialized bytes are only an estimate, not exact tokenization or remaining conversation capacity. No preference text was included. ${noInjectionRepair}`;
          } else if (eligibleCount) {
            memoryNotice = `Project and Global preference injection counts: injected ${injectedCount}; omitted ${omittedCount} of ${eligibleCount} eligible unseen records. Complete records that do not fit are skipped without truncation. UTF-8 serialized bytes are only an estimate, not exact tokenization or remaining conversation capacity.${omittedCount ? ` ${raiseBudgetAdvice}` : ''}`;
          }
        }
        if (claim.eligible.length) {
          append({
            ts: Date.now(), type: 'memory-preference-context',
            injected: claim.memories.length, omitted: claim.eligible.length - claim.memories.length,
            estimatedTokens: Math.ceil(Buffer.byteLength(c.prompt.renderMemoryContext(pendingMemoryContext), 'utf8') / 4),
          });
        }
        const pendingMemory = { memories: claim.memories, context: pendingMemoryContext };
        const advisorSettings = effectiveAdvisorSettings(directory).advisor;
        const advisorAvailable = advisorSettings.enabled === true && advisorSettings.provider && advisorSettings.model;
        const advisorPolicy = !advisorAvailable
          ? '\n\n## Advisor consultation policy\nAdvisor is disabled or unconfigured. Do not consult or encourage consultation.'
          : preferences.advisor?.consultationPolicy === 'manual'
            ? '\n\n## Advisor consultation policy\nAdvisor consultation is manual: do not proactively encourage or initiate consultation. An explicit user request to consult the Advisor remains possible, subject to advisor.enabled, configuration, and runtime limits.'
            : '\n\n## Advisor consultation policy\nAdvisor consultation is recommended when it would materially help on substantial or ambiguous work; retain judgment, do not consult unconditionally, and respect advisor.enabled, configuration, and runtime limits.';
        // Verdict reminder: the plugin only adds this prompt text; it never advances or saves state.
        // Shown only in 'verifying' AND after a worker-verify Task has returned (in-memory marker).
        const verifierNotice = wf.state === 'verifying' && verifierReturnedSessions.has(sessionID)
          ? `\n\n## Verification verdict required\n${VERIFIER_RETURN_NOTICE}`
          : '';
        const injection = `${ORCHESTRATOR_INJECTION_MARKER}\n${c.prompt.buildInjection(wf, {
          memoryContext: pendingMemory.context,
          memoryNotice,
          workflowTransitionNotice: transitionNotice,
          directory,
          preferences,
        })}${advisorPolicy}${verifierNotice}`;
        if (!Array.isArray(output.system)) output.system = [];
        if (output.system.length > 0) {
          output.system[output.system.length - 1] += '\n\n' + injection;
        } else {
          output.system.push(injection);
        }
        if (pendingMemory.memories.length) {
          for (const node of pendingMemory.memories) seen.add(memoryNodeKey(node));
          append({
            ts: Date.now(),
            type: 'memory-injected',
            sessionID,
            workflowState: wf.state,
            reason: claim.reason,
            memories: pendingMemory.memories,
          });
          sessionMemory.nextReason = 'new-memories';
        }
        if (transitionNotice && pendingWorkflowTransitionNotice === transitionNotice) {
          pendingWorkflowTransitionNotice = null;
        }
      } catch (err) {
        append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
      }
    },

    'session.created': async (event) => {
      await handleSessionCreated(event);
    },

    'session.compacted': async (event) => {
      await handleSessionCompacted(event);
    },

    'session.compaction.ended': async (event) => {
      await handleSessionCompacted(event);
    },

    // Enforce advisor consultation limits at native Task dispatch, not only in
    // the primary profile prompt. Other Task subagents and tools are untouched.
    'tool.execute.before': async (input, output) => {
      if (String(input?.tool || '').toLowerCase() === 'task') {
        const args = output?.args || input?.args || {};
        if (WORKER_AGENT_NAMES.has(args.subagent_type) && typeof args.prompt === 'string') {
          append({
            ts: Date.now(), type: 'worker-handoff-context',
            worker: args.subagent_type,
            estimatedTokens: Math.ceil(Buffer.byteLength(args.prompt, 'utf8') / 4),
          });
        }
        const child = args.sessionID || args.session_id;
        if (child && args.subagent_type && args.prompt) {
          markChildSession(child);
          stageRecall(child, { task: String(args.prompt).slice(0, 4000), workerResponsibility: String(args.subagent_type) }, 'workerDispatch');
        } else if (input?.sessionID && args.subagent_type && args.prompt) {
          dispatchedWorkerContexts.set(input.sessionID, {
            task: String(args.prompt).slice(0, 4000),
            workerResponsibility: String(args.subagent_type),
          });
          while (dispatchedWorkerContexts.size > 128) dispatchedWorkerContexts.delete(dispatchedWorkerContexts.keys().next().value);
        }
      }
      // Refuse direct file edits and non-allowlisted shell commands from the primary session; workers are released.
      // Other tools are untouched. Unresolved sessions never reach here.
      const toolName = String(input?.tool || '').toLowerCase();
      if ((PRIMARY_REFUSED_EDIT_TOOLS.has(toolName) || toolName === 'shell') && input?.sessionID
        && !isWorkerContext(input.sessionID, input?.agent) && !(await isMetadataChildSession(input.sessionID))) {
        if (PRIMARY_REFUSED_EDIT_TOOLS.has(toolName)) throw new Error('primary may not edit files directly; dispatch worker-code');
        const command = String((input?.args || output?.args || {}).command || '');
        if (!isAllowedPrimaryShellCommand(command)) {
          throw new Error(`primary shell command not allowed: ${command}; dispatch worker-code for file changes`);
        }
      }
      if (toolName !== 'task') return;
      const args = output?.args || input?.args || {};
      // Gate worker-code dispatch on an active coding workflow with a condition.
      // Fail open only when the agent field is absent from the Task input.
      if (args.subagent_type === 'worker-code') {
        const c = await core();
        const wf = c?.state.load(directory);
        if (!wf || wf.state !== 'coding' || typeof wf.condition !== 'string' || !wf.condition.trim()) {
          throw new Error('worker-code dispatch blocked: call workflow_tick start_task with goal and condition first');
        }
      }
      if (args.subagent_type !== 'guarana-advisor') return;
      const settings = effectiveAdvisorSettings(directory);
      if (settings.advisor.enabled !== true) throw new Error('Guarana Advisor consultation is disabled. Enable it with `guarana advisor set advisor.enabled true`.');
      if (!settings.advisor.provider || !settings.advisor.model) throw new Error('Guarana Advisor is not configured. Set advisor.provider and advisor.model before dispatching guarana-advisor.');
      const sessionID = input?.sessionID;
      const contextKey = advisorContextKey(args);
      if (!sessionID || !contextKey) return;
      const c = await core();
      const taskWorkflow = c?.state.load(directory);
      const boundary = [...(taskWorkflow?.history || [])].reverse().find((entry) => entry.event === 'new_task');
      const taskIdentity = boundary ? `${boundary.ts}:${taskWorkflow?.goal || ''}` : 'session-task';
      const sessionKey = `${advisorSessionKey(directory, sessionID)}::${taskIdentity}`;
      const preferences = c ? workflowPreferences(c) : {};
      const limit = preferences.advisor?.maxConsultationsPerTask ?? 3;
      if (!claimAdvisorDispatch(sessionKey, contextKey, input, limit)) {
        const state = advisorDispatchesBySession.get(sessionKey);
        const reason = state?.contexts.has(contextKey)
          ? 'this unchanged blocker has already used its advisor consultation'
          : `the per-task limit of ${limit} consultations has been reached`;
        throw new Error(`Guarana advisor consultation refused: ${reason}. Add materially new evidence or begin a new workflow task.`);
      }
    },

    // Retain tool failures as recall evidence. The primary records the verifier verdict.
    'tool.execute.after': async (input, output) => {
      try {
        const sessionID = input?.sessionID;
        if (sessionID) {
          if (String(input?.tool || '').toLowerCase() === 'task') {
            const taskArgs = input?.args || output?.args || {};
            if (taskArgs.subagent_type === 'worker-verify') verifierReturnedSessions.add(sessionID);
          }
          const result = resultText(output && (output.output != null ? output.output : output));
          if (result && /error|fail/i.test(result.slice(0, 512))) {
            const c = await core();
            const wf = c?.state.load(directory);
            const toolName = String(input?.tool || '');
            const command = String((input?.args || output?.args || {}).command || '');
            const verification = wf?.state === 'verifying' || /test|verify|lint|check|typecheck/i.test(`${toolName} ${command}`);
            const trigger = verification ? 'verificationFailure' : 'implementationFailure';
            const metadata = { error: result.slice(0, 500), event: toolName };
            stageRecall(sessionID, metadata, trigger);
            stageRecall(sessionID, metadata, 'toolError');
          } else if (/read|glob|grep/i.test(String(input?.tool || ''))) {
            const args = output?.args || input?.args || {};
            const files = [args.filePath, args.path, args.pattern].filter((item) => typeof item === 'string');
            if (files.length) stageRecall(sessionID, { files }, 'fileAccess');
          }
        }
      } catch (err) {
        append({ ts: Date.now(), type: 'orchestrator-error', error: String(err && err.message ? err.message : err) });
      }
    },
  };
};

// Routes every hook to the orchestrator of the session's own directory.
// Session metadata and event hints identify the directory. Unknown sessions
// skip dispatch; sessionless hooks use the setup instance.
const ROUTED_HOOKS = [
  'chat.message',
  'experimental.chat.system.transform',
  'tool.execute.before',
  'tool.execute.after',
  'session.created',
  'session.compacted',
  'session.compaction.ended',
];
const SESSION_DIRECTORY_CACHE_LIMIT = 1024;

export const GuaranaOrchestrator = async (options = {}) => {
  const { client, session, sdkVersion = 'v1' } = options;
  const setupDirectory = path.resolve(options.directory || process.cwd());
  const instances = new Map();
  const sessionDirectories = new Map();
  const sessionInfos = new Map();

  // Metadata is looked up once per session and shared by the router and every
  // directory instance. Successes are cached. Concurrent callers share the pending
  // promise only while it is in flight; a failed lookup (resolved as null) is not
  // cached, so the next hook call retries it.
  const lookupSessionInfo = (sessionID) => {
    if (sessionInfos.has(sessionID)) return sessionInfos.get(sessionID);
    const pending = readSessionInfo({ client, session, sdkVersion, directory: setupDirectory, sessionID })
      .catch(() => null)
      .then((info) => {
        if (!info && sessionInfos.get(sessionID) === pending) sessionInfos.delete(sessionID);
        return info;
      });
    sessionInfos.set(sessionID, pending);
    while (sessionInfos.size > SESSION_DIRECTORY_CACHE_LIMIT) sessionInfos.delete(sessionInfos.keys().next().value);
    return pending;
  };

  const instanceFor = (directory) => {
    const key = path.resolve(directory);
    if (!instances.has(key)) {
      instances.set(key, createDirectoryOrchestrator({ ...options, directory: key, lookupSessionInfo }));
    }
    return instances.get(key);
  };

  const rememberSessionDirectory = (sessionID, directory) => {
    sessionDirectories.delete(sessionID);
    sessionDirectories.set(sessionID, directory);
    while (sessionDirectories.size > SESSION_DIRECTORY_CACHE_LIMIT) {
      sessionDirectories.delete(sessionDirectories.keys().next().value);
    }
  };

  const canLookupSessions = () => (sdkVersion === 'v2'
    ? typeof session?.get === 'function'
    : typeof client?.session?.get === 'function');

  // Resolves a session's project directory. A lookup that fails, finds no session,
  // or finds a session without a valid absolute `directory` resolves to null: the
  // session is unknown, so it is never applied to the setup project. Nothing is
  // remembered for it, so a later hook retries.
  const discoverSessionDirectory = async (sessionID) => {
    const info = await lookupSessionInfo(sessionID);
    const directory = sessionDirectoryFrom(info);
    const found = typeof directory === 'string' && path.isAbsolute(directory)
      ? path.resolve(directory)
      : null;
    if (!found) {
      writePluginWarning({
        ts: Date.now(),
        type: 'orchestrator-warning',
        sessionID,
        reason: 'session-directory-unresolved',
      });
      return null;
    }
    rememberSessionDirectory(sessionID, found);
    return found;
  };

  // Returns the directory (or null when unresolved) synchronously when it is
  // already known, so hook timing matches a single-directory orchestrator;
  // otherwise a Promise of it.
  const directoryFor = (sessionID, hint) => {
    if (typeof hint === 'string' && path.isAbsolute(hint)) {
      if (sessionID) rememberSessionDirectory(sessionID, path.resolve(hint));
      return path.resolve(hint);
    }
    if (!sessionID) return setupDirectory;
    if (sessionDirectories.has(sessionID)) return sessionDirectories.get(sessionID);
    // SDK without session.get: the session's directory cannot be read, so the
    // session is unresolved (null) and never applied to the setup project.
    if (!canLookupSessions()) return null;
    return discoverSessionDirectory(sessionID);
  };

  // `unresolvedResult` is what an unresolved session gets: undefined for hooks
  // (no-op), so nothing is injected, transitioned, or written for that session.
  // A function is invoked for an unresolved session instead of returned as-is.
  const withDirectory = (sessionID, hint, run, unresolvedResult = undefined) => {
    const directory = directoryFor(sessionID, hint);
    const dispatch = (resolved) => (resolved
      ? run(instanceFor(resolved))
      : (typeof unresolvedResult === 'function' ? unresolvedResult() : unresolvedResult));
    return typeof directory === 'string' || directory === null
      ? dispatch(directory)
      : directory.then(dispatch);
  };

  const setupHooks = instanceFor(setupDirectory);
  // An unresolved session is otherwise a no-op, but a worker-code dispatch must
  // stay closed: it can never be released without a resolved workflow.
  const blockUnresolvedWorkerDispatch = async (input, output) => {
    if (String(input?.tool || '').toLowerCase() !== 'task') return;
    const args = output?.args || input?.args || {};
    if (args.subagent_type === 'worker-code') {
      throw new Error('worker-code dispatch blocked: call workflow_tick start_task with goal and condition first');
    }
  };
  const routed = {};
  for (const name of ROUTED_HOOKS) {
    routed[name] = (input, output) => {
      const payload = input?.event ?? input;
      return withDirectory(input?.sessionID || sessionIdFrom(payload), sessionDirectoryFrom(sessionInfoFrom(payload)),
        (hooks) => hooks[name](input, output),
        name === 'tool.execute.before' ? () => blockUnresolvedWorkerDispatch(input, output) : undefined);
    };
  }

  const tool = {};
  for (const [name, definition] of Object.entries(setupHooks.tool)) {
    tool[name] = {
      ...definition,
      execute: (args, context) => withDirectory(context?.sessionID, undefined,
        (hooks) => hooks.tool[name].execute(args, context),
        { content: JSON.stringify({ ok: false, error: 'session directory is unknown; no workflow action applied' }) }),
    };
  }

  return {
    ...setupHooks,
    ...routed,
    tool,
    event: ({ event } = {}) => withDirectory(sessionIdFrom(event), sessionDirectoryFrom(sessionInfoFrom(event)),
      (hooks) => hooks.event({ event })),
  };
};

async function setupGuaranaOrchestrator(ctx) {
  const hooks = await GuaranaOrchestrator({ directory: ctx.location.directory, session: ctx.session, sdkVersion: 'v2' });
  const directory = ctx.location.directory;

  await ctx.agent.transform((editor) => {
    try {
      const settings = effectiveAdvisorSettings(directory);
      if (settings.primary.provider && settings.primary.model && hasManagedPrimaryProfile(directory)) {
        editor.default('guarana');
      }
    } catch {
      // Runtime configuration must remain non-fatal.
    }
  });

  await ctx.tool.transform((editor) => {
    for (const [name, definition] of Object.entries(hooks.tool)) {
      editor.add({
        name,
        description: definition.description,
        input: {
          type: 'object',
          properties: definition.args,
          additionalProperties: false,
        },
        execute: async (input, context) => {
          const result = await definition.execute(input, context);
          return typeof result === 'string' ? { content: result } : result;
        },
      });
    }
  });

  await ctx.session.hook('prompt', async (event) => {
    await hooks['chat.message'](
      {
        sessionID: event.sessionID,
        messageID: event.messageID,
        agent: event.agent,
      },
      {
        message: { id: event.messageID, agent: event.agent },
        parts: [{ type: 'text', text: event.prompt?.text || '' }],
      },
    );
  });

  await ctx.session.hook('context', async (event) => {
    event.system ??= [];
    const textItems = event.system
      .map((item, index) => ({ item, index, text: typeof item === 'string' ? item : item?.text }))
      .filter(({ text }) => typeof text === 'string');
    const output = { system: textItems.map(({ text }) => text) };
    await hooks['experimental.chat.system.transform'](
      { sessionID: event.sessionID, agent: event.agent, model: event.model },
      output,
    );
    for (let i = 0; i < output.system.length; i++) {
      const existing = textItems[i];
      if (existing) {
        if (typeof existing.item === 'string') event.system[existing.index] = output.system[i];
        else existing.item.text = output.system[i];
      } else {
        event.system.push({ type: 'text', text: output.system[i] });
      }
    }
  });

  const toolInput = (event) => ({
    tool: event.tool,
    sessionID: event.sessionID,
    callID: event.callID,
    agent: event.agent,
    args: event.input,
  });
  await ctx.tool.hook('execute.before', async (event) => {
    await hooks['tool.execute.before'](toolInput(event), { args: event.input });
  });
  await ctx.tool.hook('execute.after', async (event) => {
    await hooks['tool.execute.after'](toolInput(event), event.output);
  });

  const controller = new AbortController();
  void consumeEventStreamWithReconnect({
    subscribe: ({ signal }) => ctx.event.subscribe({ signal }),
    onEvent: (event) => hooks.event({ event }),
    signal: controller.signal,
    onFailure: (diagnostic) => hooks.eventStreamFailure(diagnostic),
  });
  return () => controller.abort();
}

export default {
  id: 'guarana.orchestrator',
  setup: setupGuaranaOrchestrator,
  // V1 calls server(ctx); V2 calls setup(ctx).
  server: async (ctx = {}) => GuaranaOrchestrator({ directory: ctx.directory || process.cwd() }),
};
