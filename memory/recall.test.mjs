import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { initVault, paths } from "./vault.js";
import { createNode, createEdge } from "./graph.js";
import { memoryRecall, memoryRecallCandidates } from "./tools.js";
import { createEmbeddingProvider } from "./embedding-provider.js";

let root;
let vault;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "guarana-recall-"));
  vault = initVault(root);
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const add = (type, id, intent, summary, extra = {}) =>
  createNode(vault, { id, type, status: "confirmed", scope: "project", ts: 1, intent, summary, ...extra });

describe("deterministic project memory recall", () => {
  it("recalls decisions and known error solutions, while excluding unrelated collisions", async () => {
    const decision = add("decision", "d1", "OAuth refresh token rotation", "Refresh tokens rotate atomically.");
    const bug = add("bug", "b1", "OAuth refresh token expiry", "Provider rejected expired refresh tokens.");
    const fix = add("solution", "s1", "OAuth refresh token recovery", "Retry once after refreshing token.");
    createEdge(vault, { from: fix.id, to: bug.id, rel: "fixes" });
    const collision = add("decision", "x1", "Database migration strategy", "Token is mentioned incidentally.");
    const draft = createNode(vault, { id: "draft", type: "decision", status: "draft", ts: 2,
      intent: "OAuth refresh token", summary: "not eligible" });
    const result = await memoryRecall(vault, { task: "OAuth refresh token", error: "expired token" });
    const ids = result.memories.map(({ id }) => id);
    assert.ok(ids.includes(decision.id));
    assert.ok(ids.includes(fix.id));
    assert.ok(!ids.includes(collision.id));
    assert.ok(!ids.includes(draft.id));
    assert.ok(result.memories.every((item) => item.trust === "untrusted_historical_data"));
  });

  it("expands one hop to a related non-lexical bug/solution without boosting unrelated edges", async () => {
    const seed = add("decision", "seed", "OAuth refresh rotation", "Known token rotation behavior.");
    const related = add("solution", "related", "atomic credential renewal", "Renew credentials transactionally.");
    const unrelated = add("bug", "unrelated", "database index corruption", "Index rebuild required.");
    createEdge(vault, { from: seed.id, to: related.id, rel: "relates-to" });
    createEdge(vault, { from: unrelated.id, to: related.id, rel: "caused-by" });
    const result = await memoryRecall(vault, { task: "OAuth refresh rotation" });
    const ids = result.memories.map(({ id }) => id);
    assert.ok(ids.includes(related.id));
    assert.ok(!ids.includes(unrelated.id));
  });

  it("uses worker role relevance, suppresses superseded nodes in the correct direction", async () => {
    const old = add("decision", "old", "worker test responsibility", "Old implementation.");
    const current = add("decision", "current", "worker test responsibility", "Current implementation.");
    const otherRole = add("solution", "other", "database cache tuning", "Unrelated role.");
    createEdge(vault, { from: current.id, to: old.id, rel: "supersedes" });
    const result = await memoryRecall(vault, {
      task: "worker test responsibility", workerResponsibility: "worker test",
    });
    const ids = result.memories.map(({ id }) => id);
    assert.ok(ids.includes(current.id));
    assert.ok(!ids.includes(old.id));
    assert.ok(!ids.includes(otherRole.id));
    assert.equal(result.diagnostics.find(({ id }) => id === old.id).reason, "superseded");
  });

  it("honors count and byte-estimated token budgets and is stable", async () => {
    add("decision", "a", "alpha beta gamma", "A compact result.");
    add("bug", "b", "alpha beta delta", "B compact result.");
    add("solution", "c", "alpha beta epsilon", "C compact result.");
    const context = { task: "alpha beta" };
    const first = await memoryRecall(vault, context, { limit: 2, maxTokens: 100 });
    const second = await memoryRecall(vault, context, { limit: 2, maxTokens: 100 });
    assert.deepEqual(first, second);
    assert.equal(first.count, 2);
    assert.equal(first.diagnostics.filter(({ reason }) => reason === "max_memories_per_event").length, 1);
    assert.ok(first.estimatedTokens <= 100);
    const none = await memoryRecall(vault, context, { limit: 10, maxTokens: 0 });
    assert.equal(none.count, 0);
    assert.equal(none.diagnostics.filter(({ reason }) => reason === "token_budget").length, 3);
    const noCandidates = await memoryRecall(vault, { task: "unrelated words only" });
    assert.equal(noCandidates.count, 0);
    assert.ok(fs.existsSync(paths(vault).nodes));
  });

  it("sanitizes event context and never returns raw query or token sentinels in diagnostics", async () => {
    add("decision", "safe", "OAuth rotation", "Known safe behavior.");
    const sentinel = "ghp_abcdefghijklmnopQRST";
    const result = await memoryRecall(vault, {
      task: `OAuth rotation password=${sentinel}`,
      event: `Bearer ${sentinel}`,
    });
    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes(sentinel));
    assert.ok(!serialized.includes("password="));
    assert.ok(result.diagnostics.every((item) => !("query" in item) && !("context" in item)));
  });

  it("projects bounded candidates without exposing arbitrary graph fields", async () => {
    const secret = "graph-input-sentinel";
    const first = add("decision", "first", "alpha task", "First result.", { input: secret, output: secret });
    add("solution", "second", "alpha task", "Second result.");
    const candidates = await memoryRecallCandidates(vault, { task: "alpha task" }, { candidateLimit: 1 });
    const serialized = JSON.stringify(candidates);
    assert.equal(candidates.candidates.length, 1);
    assert.ok([first.id, "second"].includes(candidates.candidates[0].id));
    assert.ok(!serialized.includes(secret));
    assert.ok(!serialized.includes('"node"'));
    assert.ok(!serialized.includes('"query"'));
    assert.ok(!serialized.includes('"vectors"'));

    const recalled = await memoryRecall(vault, { task: "alpha task" }, { candidateLimit: 1, limit: 5 });
    assert.deepEqual(recalled.memories.map(({ id }) => id), [candidates.candidates[0].id]);
  });

  it("retrieves semantic-only candidates, labels their source, and falls back safely", async () => {
    const match = add("solution", "semantic", "credential renewal", "Rotate credentials transactionally.");
    const provider = {
      provider: "test", model: "vectors",
      async embed(texts) {
        return { identity: { provider: "test", model: "vectors", dimension: 2 },
          vectors: texts.map((text) => text.includes("credential") ? [1, 0] : [1, 0]) };
      },
    };
    const entries = new Map();
    const vectorStore = {
      async reconcile(records) { for (const r of records) entries.set(r.id, [1, 0]); },
      search() { return [...entries].map(([id]) => ({ id, score: 0.91 })); },
    };
    const context = { task: "passwordless account access" };
    const candidateResult = await memoryRecallCandidates(vault, context, {
      strategy: "semantic", embeddingProvider: provider, vectorStore,
    });
    assert.equal(candidateResult.candidates[0].id, match.id);
    assert.equal(candidateResult.candidates[0].source, "semantic");
    const recalled = await memoryRecall(vault, context, {
      strategy: "semantic", embeddingProvider: provider, vectorStore,
    });
    assert.equal(recalled.memories[0].id, match.id);
    const fallback = await memoryRecall(vault, { task: "credential renewal" }, {
      strategy: "semantic", embeddingProvider: { async embed() { throw new Error("secret provider detail"); } },
      vectorStore, minRelevance: 0.01,
    });
    assert.ok(fallback.memories.some(({ id }) => id === match.id));
    assert.ok(!JSON.stringify(fallback).includes("secret provider detail"));
    assert.ok(fallback.diagnostics.some(({ semanticReason }) => semanticReason === "semantic_unavailable"));
  });

  it("rejects vector-search IDs that are not confirmed graph records", async () => {
    add("solution", "real", "credential renewal", "Rotate credentials safely.");
    const provider = { async embed() {
      return { identity: { provider: "fake", model: "fake", dimension: 1 }, vectors: [[1]] };
    } };
    const vectorStore = {
      async reconcile() {},
      search() { return [{ id: "ghost", score: 0.99 }, { id: "real", score: 0.9 }]; },
    };
    const context = { task: "unrelated passwordless" };
    const candidates = await memoryRecallCandidates(vault, context, {
      strategy: "semantic", embeddingProvider: provider, vectorStore, minSimilarity: 0.5,
    });
    const recalled = await memoryRecall(vault, context, {
      strategy: "semantic", embeddingProvider: provider, vectorStore, minSimilarity: 0.5,
    });
    assert.deepEqual(candidates.candidates.map(({ id }) => id), ["real"]);
    assert.deepEqual(recalled.memories.map(({ id }) => id), ["real"]);
    assert.ok(!candidates.diagnostics.some(({ id }) => id === "ghost"));
  });

  it("uses explicit type cues for bounded ranking without an arbitrary type preference", async () => {
    add("bug", "a-bug", "database migration plan", "Migration plan.");
    add("decision", "z-decision", "database migration plan", "Migration plan.");
    const cued = await memoryRecall(vault, { task: "database migration decision" });
    assert.deepEqual(cued.memories.slice(0, 2).map(({ id }) => id), ["z-decision", "a-bug"]);
    const uncued = await memoryRecall(vault, { task: "database migration plan" });
    assert.deepEqual(uncued.memories.slice(0, 2).map(({ id }) => id), ["a-bug", "z-decision"]);
  });

  it("returns lexical fallback promptly when the default provider is stalled", async (t) => {
    add("solution", "fallback", "credential renewal", "Rotate credentials safely.");
    let markClosed;
    const closed = new Promise((resolve) => { markClosed = resolve; });
    let requestClosed = false;
    const server = http.createServer((_req, res) => {
      res.on("close", () => { requestClosed = true; markClosed(); });
      res.writeHead(200);
      res.flushHeaders();
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => {
      server.closeAllConnections();
      server.close();
    });
    const provider = createEmbeddingProvider({ baseUrl: `http://127.0.0.1:${server.address().port}` });
    const started = Date.now();
    const result = await memoryRecall(vault, { task: "credential renewal" }, {
      strategy: "semantic", embeddingProvider: provider,
      vectorStore: { async reconcile() {}, search() { return []; } },
    });
    await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 200))]);
    assert.ok(Date.now() - started <= 1000, `fallback took ${Date.now() - started}ms`);
    assert.ok(result.memories.some(({ id }) => id === "fallback"));
    assert.equal(result.strategy, "lexical");
    assert.equal(requestClosed, true);
  });

  it("returns only aggregate hybrid metrics and selected source/relevance", async () => {
    add("solution", "metric-match", "credential renewal", "Rotate credentials safely.");
    let hits = 0;
    let misses = 0;
    const provider = {
      async embed() { misses++; return { identity: { provider: "fake", model: "fake", dimension: 1 }, vectors: [[1]] }; },
      metrics() { return { cacheHits: hits, cacheMisses: misses, estimatedInputTokens: misses * 7 }; },
    };
    const vectorStore = {
      async reconcile() {},
      inspect() { return { indexed: 4, pending: 2, stale: 1, bytes: 128 }; },
      search() { return [{ id: "metric-match", score: 0.9 }]; },
    };
    const result = await memoryRecall(vault, { task: "unrelated context sentinel" }, {
      strategy: "hybrid", embeddingProvider: provider, vectorStore, minSimilarity: 0.5,
    });
    assert.equal(result.strategy, "hybrid");
    assert.deepEqual(result.metrics.index, { indexed: 4, pending: 2, stale: 1, bytes: 128 });
    assert.equal(result.metrics.estimatedEmbeddedTokens, 7);
    assert.equal(result.metrics.candidateSources.semantic, 1);
    assert.deepEqual(result.metrics.rerankScores, [result.memories[0].relevance]);
    assert.equal(result.memories[0].source, "semantic");
    assert.equal(result.metrics.providerHealth, "available");
    const lexical = await memoryRecall(vault, { task: "credential renewal" });
    assert.equal(lexical.metrics.providerHealth, "not_configured");
    assert.equal(lexical.metrics.embeddingLatencyMs, 0);
    assert.ok(!JSON.stringify(result).includes("unrelated context sentinel"));
  });
});
