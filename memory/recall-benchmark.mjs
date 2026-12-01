import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { initVault } from "./vault.js";
import { createNode } from "./graph.js";
import { memoryRecallCandidates } from "./tools.js";

const FIXTURES = [
  { id: "synthetic-oauth", intent: "OAuth token renewal", summary: "Rotate access credentials safely.", concept: 0 },
  { id: "synthetic-cache", intent: "Cache invalidation", summary: "Refresh stale cached entries.", concept: 1 },
  { id: "synthetic-index", intent: "Database index rebuild", summary: "Repair a damaged search index.", concept: 2 },
  { id: "synthetic-queue", intent: "Background job retries", summary: "Retry transient queue failures.", concept: 3 },
];
const QUERIES = [
  { text: "OAuth token renewal", concept: 0, relevant: ["synthetic-oauth"] },
  { text: "refresh cached entries", concept: 1, relevant: ["synthetic-cache"] },
  { text: "repair search index", concept: 2, relevant: ["synthetic-index"] },
  { text: "retry queue failures", concept: 3, relevant: ["synthetic-queue"] },
];
const STRATEGIES = ["lexical", "semantic", "hybrid"];
const K = 3;

export function rankingMetrics(rankedIds, relevantIds, k = K) {
  const relevant = new Set(relevantIds);
  const top = rankedIds.slice(0, k);
  let reciprocalRank = 0;
  let dcg = 0;
  for (let index = 0; index < top.length; index++) {
    if (relevant.has(top[index])) {
      if (!reciprocalRank) reciprocalRank = 1 / (index + 1);
      dcg += 1 / Math.log2(index + 2);
    }
  }
  const idealCount = Math.min(k, relevant.size);
  const idealDcg = Array.from({ length: idealCount }, (_, index) => 1 / Math.log2(index + 2))
    .reduce((sum, score) => sum + score, 0);
  return {
    precisionAtK: top.filter((id) => relevant.has(id)).length / k,
    recallAtK: relevant.size ? top.filter((id) => relevant.has(id)).length / relevant.size : 0,
    mrr: reciprocalRank,
    nDCG: idealDcg ? dcg / idealDcg : 0,
  };
}

function deterministicProvider() {
  return {
    async embed(texts) {
      return {
        identity: { provider: "fixture", model: "deterministic-v1", dimension: 4 },
        vectors: texts.map((text) => {
          const query = QUERIES.find((fixture) => fixture.text === text);
          const record = FIXTURES.find((fixture) => text.includes(fixture.intent));
          const vector = [0, 0, 0, 0];
          vector[(query || record)?.concept ?? 0] = 1;
          return vector;
        }),
      };
    },
  };
}

export async function runRecallBenchmark() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "guarana-recall-benchmark-"));
  try {
    const vault = initVault(root);
    for (const fixture of FIXTURES) createNode(vault, {
      id: fixture.id, type: "decision", status: "confirmed", scope: "project", ts: 1,
      intent: fixture.intent, summary: fixture.summary,
    });
    const vectorEntries = new Map(FIXTURES.map((fixture) => [fixture.id, fixture.concept]));
    const vectorStore = {
      async reconcile() {},
      search(vector) {
        const concept = vector.findIndex((value) => value === 1);
        return [...vectorEntries].map(([id, entry]) => ({ id, score: entry === concept ? 1 : 0 }));
      },
    };
    const provider = deterministicProvider();
    const report = {};
    for (const strategy of STRATEGIES) {
      const totals = { precisionAtK: 0, recallAtK: 0, mrr: 0, nDCG: 0 };
      let latencyMs = 0;
      for (const query of QUERIES) {
        const started = performance.now();
        const result = await memoryRecallCandidates(vault, { task: query.text }, {
          strategy, embeddingProvider: provider, vectorStore, minSimilarity: 0.5, candidateLimit: 20,
        });
        latencyMs += performance.now() - started;
        const metrics = rankingMetrics(result.candidates.map(({ id }) => id), query.relevant, K);
        for (const key of Object.keys(totals)) totals[key] += metrics[key] / QUERIES.length;
      }
      report[strategy] = {
        precisionAtK: totals.precisionAtK,
        recallAtK: totals.recallAtK,
        mrr: totals.mrr,
        nDCG: totals.nDCG,
        latencyMs: Number(latencyMs.toFixed(3)),
      };
    }
    return { benchmark: "synthetic-memory-recall-v1", queries: QUERIES.length, k: K, strategies: report };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  console.log(JSON.stringify(await runRecallBenchmark(), null, 2));
}
