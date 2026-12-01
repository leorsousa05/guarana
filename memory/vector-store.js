import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { isSensitive, hasSensitiveAssignment } from "./security.js";

const MAX_BATCH = 32;
const MAX_CONCURRENCY = 2;
const MAX_ENTRIES = 10_000;

const digest = (value) => crypto.createHash("sha256").update(value).digest("hex");
const stableIdentity = ({ provider, model, dimension }) => {
  if (!provider || !model || !Number.isInteger(dimension) || dimension < 1)
    throw new Error("invalid embedding identity");
  return { provider, model, dimension };
};

function compatible(left, right) {
  return left.provider === right.provider && left.model === right.model && left.dimension === right.dimension;
}

function validateVector(vector, dimension) {
  if (!Array.isArray(vector) || vector.length !== dimension
      || !vector.every((n) => typeof n === "number" && Number.isFinite(n)))
    throw new Error("invalid vector or incompatible dimension");
  return vector;
}

function readIndex(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (data.version !== 1 || !data.entries || typeof data.entries !== "object") throw new Error("invalid index");
    for (const entry of Object.values(data.entries)) {
      stableIdentity(entry);
      validateVector(entry.vector, entry.dimension);
    }
    return { entries: data.entries, integrity: "ok" };
  } catch (error) {
    if (error.code === "ENOENT") return { entries: {}, integrity: "new" };
    return { entries: {}, integrity: "recovered-corrupt-index" };
  }
}

export function createVectorStore({ filePath, provider, concurrency = MAX_CONCURRENCY, batchSize = MAX_BATCH } = {}) {
  if (!filePath || !provider?.embed) throw new Error("filePath and embedding provider are required");
  const concurrencyLimit = Math.min(Math.max(Number(concurrency) || 1, 1), MAX_CONCURRENCY);
  const batchLimit = Math.min(MAX_BATCH, Math.max(1, Math.floor(Number(batchSize) || MAX_BATCH)));
  const metrics = { searchCount: 0, lastSearchLatencyMs: 0, totalSearchLatencyMs: 0 };
  let { entries, integrity } = readIndex(filePath);

  function persist(next) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const temporary = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    try {
      fs.writeFileSync(temporary, JSON.stringify({ version: 1, entries: next }), { mode: 0o600 });
      fs.renameSync(temporary, filePath);
    } finally {
      try { fs.rmSync(temporary, { force: true }); } catch {}
    }
    entries = next;
    integrity = "ok";
  }

  function eligible(record) {
    if (!record || record.status !== "confirmed" || typeof record.id !== "string" || !record.id) return false;
    // Accept only explicitly supplied memory text; callers must pass confirmed, sanitized graph data.
    const text = record.text;
    return typeof text === "string" && !!text.trim() && !isSensitive(text) && !hasSensitiveAssignment(text)
      ? text.trim()
      : null;
  }

  async function upsert(records) {
    if (!Array.isArray(records) || records.length > MAX_ENTRIES) throw new Error("invalid record batch");
    if (Object.values(entries).some((entry) =>
      entry.provider !== provider.provider || entry.model !== provider.model))
      throw new Error("vector index provider/model mismatch; rebuild required");
    const prepared = [];
    for (const record of records) {
      const text = eligible(record);
      if (!text) continue;
      const fingerprint = digest(text);
      if (entries[record.id]?.fingerprint === fingerprint) continue;
      prepared.push({ id: record.id, text, fingerprint });
    }
    if (!prepared.length) return { indexed: 0, skipped: records.length };
    const next = { ...entries };
    for (let offset = 0; offset < prepared.length; offset += batchLimit * concurrencyLimit) {
      const group = prepared.slice(offset, offset + batchLimit * concurrencyLimit);
      const chunks = [];
      for (let i = 0; i < group.length; i += batchLimit) chunks.push(group.slice(i, i + batchLimit));
      const results = await Promise.all(chunks.map((chunk) => provider.embed(chunk.map((item) => item.text))));
      results.forEach((result, index) => {
        const chunk = chunks[index];
        const identity = stableIdentity(result.identity);
        if (!compatible(identity, { provider: provider.provider, model: provider.model, dimension: identity.dimension }))
          throw new Error("embedding provider identity mismatch");
        chunk.forEach((item, vectorIndex) => {
          const vector = validateVector(result.vectors[vectorIndex], identity.dimension);
          const existing = Object.values(next).find((entry) => !compatible(entry, identity));
          if (existing) throw new Error("vector index provider/model/dimension mismatch; rebuild required");
          next[item.id] = { ...identity, fingerprint: item.fingerprint, vector };
        });
      });
    }
    persist(next);
    return { indexed: prepared.length, skipped: records.length - prepared.length };
  }

  return {
    upsert,
    async reconcile(records, liveIds = records.map((record) => record.id)) {
      const result = await upsert(records);
      const keep = new Set(liveIds);
      const next = Object.fromEntries(Object.entries(entries).filter(([id]) => keep.has(id)));
      if (Object.keys(next).length !== Object.keys(entries).length) persist(next);
      return result;
    },
    async rebuild(records) {
      const previous = entries;
      const previousIntegrity = integrity;
      entries = {};
      try {
        const result = await upsert(records);
        if (!result.indexed) persist({});
        return result;
      } catch (error) {
        entries = previous;
        integrity = previousIntegrity;
        throw error;
      }
    },
    remove(ids) {
      const next = { ...entries };
      for (const id of ids) delete next[id];
      persist(next);
    },
    cleanup() { persist({}); },
    search(vector, identity, limit = 10) {
      const started = Date.now();
      metrics.searchCount++;
      try {
      const queryIdentity = stableIdentity(identity);
      validateVector(vector, queryIdentity.dimension);
      if (Object.values(entries).some((entry) => !compatible(entry, queryIdentity)))
        throw new Error("vector index provider/model/dimension mismatch");
      return Object.entries(entries).map(([id, entry]) => {
        const dot = vector.reduce((sum, value, index) => sum + value * entry.vector[index], 0);
        const norm = (values) => Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
        return { id, score: dot / (norm(vector) * norm(entry.vector)) };
      }).filter((item) => Number.isFinite(item.score)).sort((a, b) => b.score - a.score)
        .slice(0, Math.max(0, Math.min(100, limit)));
      } finally {
        metrics.lastSearchLatencyMs = Date.now() - started;
        metrics.totalSearchLatencyMs += metrics.lastSearchLatencyMs;
      }
    },
    status() { return { count: Object.keys(entries).length, integrity, filePath, metrics: { ...metrics } }; },
    inspect(records = []) {
      const eligibleRecords = records.filter((record) => eligible(record));
      const fingerprints = new Map(eligibleRecords.map((record) => [record.id, digest(eligible(record))]));
      const stored = Object.entries(entries);
      const pending = [...fingerprints].filter(([id, fingerprint]) => entries[id]?.fingerprint !== fingerprint).length;
      const stale = stored.filter(([id, entry]) => fingerprints.get(id) !== entry.fingerprint).length;
      let bytes = 0;
      try { bytes = fs.statSync(filePath).size; } catch (error) { if (error.code !== "ENOENT") throw error; }
      const identityMismatch = stored.some(([, entry]) =>
        entry.provider !== provider.provider || entry.model !== provider.model);
      return { indexed: stored.length, pending, stale, integrity: identityMismatch ? "identity-mismatch" : integrity, bytes };
    },
  };
}
