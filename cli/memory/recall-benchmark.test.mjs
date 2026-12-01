import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { rankingMetrics, runRecallBenchmark } from "./recall-benchmark.mjs";

describe("offline hybrid recall benchmark", () => {
  it("calculates ranking metrics including missed and empty relevance cases", () => {
    assert.deepEqual(rankingMetrics(["b", "a", "c"], ["a", "b"], 2), {
      precisionAtK: 1, recallAtK: 1, mrr: 1, nDCG: 1,
    });
    assert.deepEqual(rankingMetrics(["x", "a"], ["a"], 2), {
      precisionAtK: 0.5, recallAtK: 1, mrr: 0.5, nDCG: 1 / Math.log2(3),
    });
    assert.deepEqual(rankingMetrics(["x"], [], 2), {
      precisionAtK: 0, recallAtK: 0, mrr: 0, nDCG: 0,
    });
  });

  it("reports stable metrics and shape without exposing fixture content", async () => {
    const first = await runRecallBenchmark();
    const second = await runRecallBenchmark();
    assert.deepEqual(Object.keys(first), ["benchmark", "queries", "k", "strategies"]);
    assert.equal(first.benchmark, "synthetic-memory-recall-v1");
    assert.equal(first.queries, 4);
    assert.equal(first.k, 3);
    assert.deepEqual(Object.keys(first.strategies), ["lexical", "semantic", "hybrid"]);
    for (const strategy of Object.values(first.strategies)) {
      assert.deepEqual(Object.keys(strategy), ["precisionAtK", "recallAtK", "mrr", "nDCG", "latencyMs"]);
      assert.ok(strategy.latencyMs >= 0);
    }
    const metricsOnly = (report) => Object.fromEntries(Object.entries(report.strategies)
      .map(([name, result]) => [name, { ...result, latencyMs: undefined }]));
    assert.deepEqual(metricsOnly(first), metricsOnly(second));
    assert.ok(!JSON.stringify(first).includes("OAuth"));
    assert.ok(!JSON.stringify(first).includes("synthetic-oauth"));
  });
});
