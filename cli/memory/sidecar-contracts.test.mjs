import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createNode, listNodes } from "./graph.js";
import { initVault } from "./vault.js";
import { evaluateSidecarRecall, projectSidecarNotification, projectSidecarObservation, projectSidecarRecall } from "./sidecar-contracts.js";

let root;
let vault;
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), "sidecar-contract-")); vault = initVault(root); });
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("read-only sidecar projections", () => {
  it("allowlists aggregate observation fields and bounds counters", () => {
    assert.deepEqual(projectSidecarObservation({ health: "available", recallCount: 2_000_000, secret: "sentinel", index: { indexed: 3, pending: -1, stale: 2, bytes: 999 } }),
      { health: "available", recallCount: 1_000_000, indexed: 3, pending: 0, stale: 2 });
  });
  it("projects bounded candidates, strips private graph metadata, and leaves graph unchanged", async () => {
    createNode(vault, { id: "visible", type: "decision", status: "confirmed", scope: "project", ts: 1, intent: "alpha recall", summary: "safe", privateMetadata: "PRIVACY_SENTINEL" });
    const before = fs.readFileSync(path.join(vault, "nodes.jsonl"), "utf8");
    const a = await projectSidecarRecall(vault, { task: "alpha recall", injected: "PRIVACY_SENTINEL" }, { limit: 1 });
    const b = await projectSidecarRecall(vault, { task: "alpha recall" }, { limit: 1 });
    assert.deepEqual(a, b);
    assert.equal(a.candidates.length, 1);
    assert.ok(!JSON.stringify(a).includes("PRIVACY_SENTINEL"));
    assert.equal(fs.readFileSync(path.join(vault, "nodes.jsonl"), "utf8"), before);
    assert.equal(listNodes(vault).length, 1);
    assert.equal((await projectSidecarRecall(vault, {}, { limit: 101 })).candidates.length <= 100, true);
  });
  it("returns deterministic bounded ranking metrics and rejects oversized contracts", () => {
    const input = { expected: ["a", "b"], retrieved: ["x", "b", "a"], k: 2 };
    assert.deepEqual(evaluateSidecarRecall(input), evaluateSidecarRecall(input));
    assert.deepEqual(evaluateSidecarRecall(input), { precisionAtK: 0.5, recallAtK: 0.5, mrr: 0.5, ndcgAtK: 0.38685280723454163 });
    assert.throws(() => evaluateSidecarRecall({ k: 101 }), RangeError);
  });
  it("allows only enumerated metadata notifications", () => {
    const projected = projectSidecarNotification({ event: "recall.completed", timestamp: "2026-01-01T00:00:00Z", metadata: { count: 4, health: "available", payload: "sentinel" } });
    assert.deepEqual(projected, { event: "recall.completed", timestamp: "2026-01-01T00:00:00.000Z", metadata: { count: 4, health: "available" } });
    assert.throws(() => projectSidecarNotification({ event: "execute", timestamp: "2026-01-01" }), TypeError);
  });
});
