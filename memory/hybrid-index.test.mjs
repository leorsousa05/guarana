import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createVectorStore } from "./vector-store.js";

let root;
afterEach(() => { if (root) fs.rmSync(root, { recursive: true, force: true }); root = null; });

describe("vector index inspection", () => {
  it("reports aggregate pending and stale counts without exposing indexed content", async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "guarana-index-inspect-"));
    const filePath = path.join(root, "index.json");
    let calls = 0;
    const provider = {
      provider: "ollama", model: "test",
      async embed(texts) {
        calls++;
        return { identity: { provider: "ollama", model: "test", dimension: 2 }, vectors: texts.map(() => [1, 0]) };
      },
    };
    const store = createVectorStore({ filePath, provider });
    const graph = [{ id: "safe", status: "confirmed", text: "private memory text" }];
    assert.deepEqual(store.inspect(graph), { indexed: 0, pending: 1, stale: 0, integrity: "new", bytes: 0 });
    assert.equal(calls, 0);
    await store.upsert(graph);
    const inspected = store.inspect([{ id: "safe", status: "confirmed", text: "changed text" }]);
    assert.deepEqual({ indexed: inspected.indexed, pending: inspected.pending, stale: inspected.stale }, {
      indexed: 1, pending: 1, stale: 1,
    });
    assert.equal(JSON.stringify(inspected).includes("private memory text"), false);
  });

  it("reports corrupt indexes as recovered and replaces them only on explicit rebuild", async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "guarana-index-corrupt-"));
    const filePath = path.join(root, "index.json");
    fs.writeFileSync(filePath, "{ broken");
    const provider = {
      provider: "ollama", model: "test",
      async embed(texts) {
        return { identity: { provider: "ollama", model: "test", dimension: 1 }, vectors: texts.map(() => [1]) };
      },
    };
    const store = createVectorStore({ filePath, provider });
    assert.equal(store.inspect([]).integrity, "recovered-corrupt-index");
    assert.equal(fs.readFileSync(filePath, "utf8"), "{ broken");
    await store.rebuild([]);
    assert.deepEqual(JSON.parse(fs.readFileSync(filePath, "utf8")), { version: 1, entries: {} });
  });
});
