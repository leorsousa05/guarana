import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

const MEMORY_CONTEXT_GROUPS = [
  'project_preferences',
  'global_preferences',
  'related_global_preferences',
  'superseded_global_preferences',
];
const INJECTION_CACHE_SYMBOL = Symbol.for('guarana.orchestrator.memory-injection-cache');
const injectedMemoryBySession = globalThis[INJECTION_CACHE_SYMBOL] || new Map();
globalThis[INJECTION_CACHE_SYMBOL] = injectedMemoryBySession;

export const memoryNodeKey = (node) => `${node.scope === 'global' ? 'global' : 'project'}:${node.id}`;

export const getSessionInjectionState = (key) => injectedMemoryBySession.get(key);

export function storeSessionInjectionState(key, value) {
  injectedMemoryBySession.delete(key);
  injectedMemoryBySession.set(key, value);
  while (injectedMemoryBySession.size > 128) {
    injectedMemoryBySession.delete(injectedMemoryBySession.keys().next().value);
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function pendingMemoryResetFile(directory, sessionID, token = '') {
  const fingerprint = createHash('sha256').update(String(sessionID)).digest('hex');
  const prefix = `memory-injection-reset-${fingerprint}`;
  return {
    file: path.join(directory, '.specs', 'state', 'telemetry', `${prefix}${token ? `-${token}` : ''}.json`),
    prefix,
    fingerprint,
  };
}

function readPendingMemoryResets(directory, sessionID) {
  const pending = pendingMemoryResetFile(directory, sessionID);
  let names;
  try {
    names = fs.readdirSync(path.dirname(pending.file))
      .filter((name) => name.startsWith(pending.prefix) && name.endsWith('.json'));
  } catch {
    return [];
  }
  const markers = [];
  for (const name of names) {
    const file = path.join(path.dirname(pending.file), name);
    let descriptor;
    try {
      descriptor = fs.openSync(file,
        fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
      const openedStat = fs.fstatSync(descriptor);
      if (!openedStat.isFile() || openedStat.size > 1024) continue;
      const buffer = Buffer.alloc(1025);
      const bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, 0);
      const finalStat = fs.fstatSync(descriptor);
      if (bytesRead !== openedStat.size || bytesRead > 1024
        || finalStat.size !== openedStat.size || finalStat.mtimeMs !== openedStat.mtimeMs)
        continue;
      const marker = JSON.parse(buffer.subarray(0, bytesRead).toString('utf8'));
      if (marker.fingerprint === pending.fingerprint && ['session-start', 'compacted'].includes(marker.reason)) {
        markers.push({ file, reason: marker.reason, updatedAt: Number.isSafeInteger(marker.updatedAt) ? marker.updatedAt : 0 });
      }
    } catch { /* absent or invalid markers are ignored */ }
    finally {
      if (descriptor !== undefined) {
        try { fs.closeSync(descriptor); } catch { /* marker was only best-effort */ }
      }
    }
  }
  return markers;
}

function strongestMemoryResetReason(...reasons) {
  if (reasons.includes('compacted')) return 'compacted';
  if (reasons.includes('session-start')) return 'session-start';
  return null;
}

function writePendingMemoryReset(directory, sessionID, reason) {
  if (!['session-start', 'compacted'].includes(reason)) throw new TypeError('invalid pending memory reset reason');
  const token = `${String(Date.now()).padStart(16, '0')}-${process.pid}-${randomUUID()}`;
  const pending = pendingMemoryResetFile(directory, sessionID, token);
  fs.mkdirSync(path.dirname(pending.file), { recursive: true });
  const tempFile = `${pending.file}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    fs.writeFileSync(tempFile, JSON.stringify({ fingerprint: pending.fingerprint, reason, updatedAt: Date.now() }), {
      encoding: 'utf8', mode: 0o600, flag: 'wx',
    });
    fs.renameSync(tempFile, pending.file);
  } finally {
    try { fs.rmSync(tempFile, { force: true }); } catch { /* preserve marker result */ }
  }
  return pending.file;
}

async function withPersistentInjectionState(directory, update, shouldPersist = () => true, afterPersist = () => {}, onLockTimeout = () => {}) {
  const telemetryDir = path.join(directory, '.specs', 'state', 'telemetry');
  const stateFile = path.join(telemetryDir, 'memory-injection-state.json');
  const lockFile = path.join(telemetryDir, 'memory-injection-state.lock');
  fs.mkdirSync(telemetryDir, { recursive: true });

  let lock;
  const deadline = Date.now() + 2000;
  while (lock == null && Date.now() < deadline) {
    try {
      lock = fs.openSync(lockFile, 'wx');
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      try {
        if (Date.now() - fs.statSync(lockFile).mtimeMs > 10000) fs.unlinkSync(lockFile);
      } catch {
        // The owner may have released the lock between stat and unlink.
      }
      await wait(5);
    }
  }
  if (lock == null) {
    onLockTimeout();
    return null;
  }

  try {
    let state;
    try {
      state = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    } catch {
      state = { sessions: {} };
    }
    if (!state.sessions || typeof state.sessions !== 'object') state.sessions = {};
    const result = update(state);
    if (shouldPersist(result)) {
      const tempFile = `${stateFile}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
      fs.writeFileSync(tempFile, JSON.stringify(state), 'utf8');
      fs.renameSync(tempFile, stateFile);
      afterPersist(result);
    }
    return result;
  } finally {
    try { fs.closeSync(lock); } catch {}
    try { fs.unlinkSync(lockFile); } catch {}
  }
}

export async function claimMemoryReferences(directory, sessionID, references, fallbackReason, selectEligible = (eligible) => eligible, knownSeen = []) {
  let clearPendingResets = [];
  return withPersistentInjectionState(directory, (state) => {
    const pendingResets = readPendingMemoryResets(directory, sessionID);
    const pendingReason = strongestMemoryResetReason(...pendingResets.map((marker) => marker.reason));
    const previous = state.sessions[sessionID] || { seen: [], nextReason: fallbackReason || 'session-start' };
    const hadPersistentSession = Object.hasOwn(state.sessions, sessionID);
    const refreshRecency = !hadPersistentSession || Object.keys(state.sessions).at(-1) !== sessionID;
    const persistedBoundary = strongestMemoryResetReason(previous.nextReason);
    const boundaryReason = strongestMemoryResetReason(pendingReason, persistedBoundary);
    clearPendingResets = pendingResets;
    const persistedSeen = new Set(boundaryReason ? [] : previous.seen || []);
    const seen = new Set(boundaryReason ? [] : [...persistedSeen, ...knownSeen]);
    const seenChanged = seen.size !== persistedSeen.size;
    const eligible = references.filter((ref) => {
      if (!ref || typeof ref.id !== 'string') return false;
      const key = `${ref.scope === 'global' ? 'global' : 'project'}:${ref.id}`;
      if (seen.has(key)) return false;
      return true;
    });
    const selectedKeys = new Set(selectEligible(eligible).map((ref) =>
      `${ref.scope === 'global' ? 'global' : 'project'}:${ref.id}`));
    const memories = eligible.filter((ref) => {
      const key = `${ref.scope === 'global' ? 'global' : 'project'}:${ref.id}`;
      if (!selectedKeys.has(key)) return false;
      seen.add(key);
      return true;
    });
    const reason = boundaryReason || previous.nextReason || fallbackReason || 'session-start';
    delete state.sessions[sessionID];
    state.sessions[sessionID] = {
      seen: [...seen],
      nextReason: memories.length ? 'new-memories' : reason,
      updatedAt: Date.now(),
    };
    while (Object.keys(state.sessions).length > 128) {
      delete state.sessions[Object.keys(state.sessions)[0]];
    }
    return { memories, eligible, reason, refreshRecency, seenChanged };
  }, ({ memories, reason, refreshRecency, seenChanged }) => memories.length > 0
    || reason === 'compacted' || reason === 'session-start' || refreshRecency || seenChanged,
  () => {
    for (const marker of clearPendingResets) fs.rmSync(marker.file, { force: true });
  });
}

export async function resetPersistentMemoryReferences(directory, sessionID, reason) {
  const ownMarker = writePendingMemoryReset(directory, sessionID, reason);
  let clearPendingResets = [];
  const result = await withPersistentInjectionState(directory, (state) => {
    const pendingResets = readPendingMemoryResets(directory, sessionID);
    if (!pendingResets.some((marker) => marker.file === ownMarker)) return { applied: false };
    clearPendingResets = pendingResets;
    const previous = state.sessions[sessionID];
    const effectiveReason = strongestMemoryResetReason(
      reason,
      previous?.nextReason,
      ...pendingResets.map((marker) => marker.reason),
    ) || reason;
    delete state.sessions[sessionID];
    state.sessions[sessionID] = { seen: [], nextReason: effectiveReason, updatedAt: Date.now() };
    while (Object.keys(state.sessions).length > 128) {
      delete state.sessions[Object.keys(state.sessions)[0]];
    }
    return { applied: true, reason: effectiveReason };
  }, (update) => update.applied,
  () => {
    for (const marker of clearPendingResets) fs.rmSync(marker.file, { force: true });
  });
  return result !== null;
}

export function contextForReferences(context, references) {
  if (!context || !references.length) return null;
  const keys = new Set(references.map((ref) => `${ref.scope === 'global' ? 'global' : 'project'}:${ref.id}`));
  const selected = {};
  for (const group of MEMORY_CONTEXT_GROUPS) {
    selected[group] = (context[group] || []).filter((node) => keys.has(memoryNodeKey(node)));
  }
  selected.count = references.length;
  return selected;
}

export function referencesForContext(context) {
  return MEMORY_CONTEXT_GROUPS.flatMap((group) => (context?.[group] || []).map((node) => ({
    id: node.id,
    type: node.type,
    scope: node.scope,
  })));
}
