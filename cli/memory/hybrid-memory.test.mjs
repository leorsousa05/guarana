import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { createEmbeddingProvider } from "./embedding-provider.js";
import { createVectorStore } from "./vector-store.js";

let root;
afterEach(() => { if (root) fs.rmSync(root, { recursive: true, force: true }); root = null; });
const tempFile = () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "guarana-vectors-"));
  return path.join(root, "index.json");
};
const fakeProvider = (model = "bge-m3") => ({
  provider: "ollama", model,
  async embed(texts) {
    return { identity: { provider: "ollama", model, dimension: 2 },
      vectors: texts.map((text) => text.includes("cat") ? [1, 0] : [0, 1]) };
  },
});

describe("embedding provider protocols", () => {
  it("calls Ollama and OpenAI-compatible endpoints and validates vectors", async (t) => {
    const requests = [];
    const server = http.createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      requests.push({ url: req.url, body: JSON.parse(body) });
      res.setHeader("content-type", "application/json");
      res.end(req.url === "/api/embed"
        ? JSON.stringify({ embeddings: [[0.25, 0.75]] })
        : JSON.stringify({ data: [{ index: 0, embedding: [0.25, 0.75] }] }));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const ollama = createEmbeddingProvider({ baseUrl });
    assert.deepEqual((await ollama.embed(["hello"])).identity, {
      provider: "ollama", model: "bge-m3", dimension: 2,
    });
    assert.throws(() => createEmbeddingProvider({
      kind: "openai-compatible", baseUrl, model: "embed",
    }), /authorization/);
    const remote = createEmbeddingProvider({ kind: "openai-compatible", baseUrl, model: "embed", authorized: true });
    await remote.embed(["hello"]);
    assert.deepEqual(requests.map((request) => request.url), ["/api/embed", "/embeddings"]);
    assert.equal(requests[0].body.model, "bge-m3");
  });

  it("deduplicates cached inputs, honors batch size, preserves order, and exposes safe metrics", async (t) => {
    const batches = [];
    const server = http.createServer(async (req, res) => {
      let body = "";
      for await (const chunk of req) body += chunk;
      const input = JSON.parse(body).input;
      batches.push(input);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ embeddings: input.map((text) => [text.length, 1]) }));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => server.close());
    const provider = createEmbeddingProvider({ baseUrl: `http://127.0.0.1:${server.address().port}`, batchSize: 1 });
    const first = await provider.embed(["private alpha", "private beta"]);
    assert.deepEqual(first.vectors, [[13, 1], [12, 1]]);
    assert.deepEqual(batches.map((batch) => batch.length), [1, 1]);
    const repeated = await provider.embed(["private alpha"]);
    assert.deepEqual(repeated.vectors[0], first.vectors[0]);
    assert.equal(batches.length, 2);
    const metrics = provider.metrics();
    assert.equal(metrics.cacheHits, 1);
    assert.equal(metrics.requestCount, 2);
    assert.equal(JSON.stringify(metrics).includes("private"), false);
  });

  it("fails closed on invalid vectors and provider unavailability", async () => {
    const server = http.createServer((_req, res) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ embeddings: [[1, "bad"]] }));
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const provider = createEmbeddingProvider({ baseUrl: `http://127.0.0.1:${server.address().port}`, timeoutMs: 300 });
    await assert.rejects(provider.embed(["text"]), /invalid vector/);
    server.close();
    const unavailable = createEmbeddingProvider({ baseUrl: "http://127.0.0.1:1", timeoutMs: 200 });
    assert.equal((await unavailable.health()).available, false);
  });

  it("aborts requests that exceed the configured timeout", async (t) => {
    const server = http.createServer(() => {});
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    t.after(() => {
      server.closeAllConnections();
      server.close();
    });
    const provider = createEmbeddingProvider({
      baseUrl: `http://127.0.0.1:${server.address().port}`, timeoutMs: 100,
    });
    await assert.rejects(provider.embed(["text"]), { name: "AbortError" });
  });

  it("bounds the default provider timeout and cancels the stalled request", async (t) => {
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
    const provider = createEmbeddingProvider({
      baseUrl: `http://127.0.0.1:${server.address().port}`,
    });
    const started = Date.now();
    await assert.rejects(provider.embed(["stalled"]), { name: "AbortError" });
    await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 200))]);
    assert.ok(Date.now() - started <= 1000, `default timeout took ${Date.now() - started}ms`);
    assert.equal(requestClosed, true);
  });
});

describe("derived vector store", () => {
  it("honors configured batches and reports safe search/index metrics", async () => {
    const filePath = tempFile();
    const batchLengths = [];
    const provider = {
      ...fakeProvider(),
      async embed(texts) {
        batchLengths.push(texts.length);
        return { identity: { provider: "ollama", model: "bge-m3", dimension: 2 }, vectors: texts.map(() => [1, 0]) };
      },
    };
    const store = createVectorStore({ filePath, provider, batchSize: 1, concurrency: 1 });
    const records = ["alpha", "beta", "gamma"].map((text, index) => ({
      id: `m${index}`, status: "confirmed", text: `private ${text}`,
    }));
    await store.upsert(records);
    store.search([1, 0], { provider: "ollama", model: "bge-m3", dimension: 2 });
    assert.deepEqual(batchLengths, [1, 1, 1]);
    const status = store.status();
    const inspection = store.inspect(records);
    assert.equal(status.metrics.searchCount, 1);
    assert.equal(inspection.indexed, 3);
    assert.ok(inspection.bytes > 0);
    assert.equal(JSON.stringify({ status, inspection }).includes("private"), false);
  });
  it("incrementally indexes confirmed text, persists vectors only, searches and reconciles", async () => {
    const filePath = tempFile();
    const store = createVectorStore({ filePath, provider: fakeProvider() });
    const records = [
      { id: "mem1", status: "confirmed", text: "cat" },
      { id: "draft", status: "draft", text: "cat" },
      { id: "secret", status: "confirmed", text: "password=hunter2" },
    ];
    assert.equal((await store.upsert(records)).indexed, 1);
    assert.equal((await store.upsert(records)).indexed, 0);
    assert.equal(store.search([1, 0], { provider: "ollama", model: "bge-m3", dimension: 2 })[0].id, "mem1");
    assert.throws(() => store.search([1, 0], { provider: "ollama", model: "different", dimension: 2 }), /mismatch/);
    const persisted = fs.readFileSync(filePath, "utf8");
    assert.ok(!persisted.includes("cat"));
    await store.reconcile([], []);
    assert.equal(store.status().count, 0);
  });

  it("rejects provider mismatch and recovers corrupt persistence as empty derived data", async () => {
    const filePath = tempFile();
    const store = createVectorStore({ filePath, provider: fakeProvider() });
    await store.upsert([{ id: "one", status: "confirmed", text: "cat" }]);
    await assert.rejects(createVectorStore({ filePath, provider: fakeProvider("other") })
      .upsert([{ id: "two", status: "confirmed", text: "cat" }]), /mismatch/);
    fs.writeFileSync(filePath, "{ torn");
    const recovered = createVectorStore({ filePath, provider: fakeProvider() });
    assert.equal(recovered.status().integrity, "recovered-corrupt-index");
    assert.equal(recovered.status().count, 0);
  });

  it("requires rebuild when the model changes and atomically replaces vectors", async () => {
    const filePath = tempFile();
    const records = [{ id: "one", status: "confirmed", text: "cat" }];
    const original = createVectorStore({ filePath, provider: fakeProvider() });
    await original.upsert(records);
    const oldData = fs.readFileSync(filePath, "utf8");
    const changedModel = createVectorStore({ filePath, provider: fakeProvider("other") });

    await assert.rejects(changedModel.upsert(records), /rebuild required/);
    assert.deepEqual(await changedModel.rebuild(records), { indexed: 1, skipped: 0 });
    assert.equal(changedModel.search([1, 0], { provider: "ollama", model: "other", dimension: 2 })[0].id, "one");
    assert.throws(() => changedModel.search([1, 0], { provider: "ollama", model: "bge-m3", dimension: 2 }), /mismatch/);
    assert.notEqual(fs.readFileSync(filePath, "utf8"), oldData);

    const failingProvider = {
      ...fakeProvider("third"),
      async embed() { throw new Error("embedding failed"); },
    };
    const failedRebuild = createVectorStore({ filePath, provider: failingProvider });
    const beforeFailure = fs.readFileSync(filePath, "utf8");
    await assert.rejects(failedRebuild.rebuild(records), /embedding failed/);
    assert.equal(fs.readFileSync(filePath, "utf8"), beforeFailure);
    assert.equal(failedRebuild.status().count, 1);
    assert.equal(failedRebuild.search([1, 0], { provider: "ollama", model: "other", dimension: 2 })[0].id, "one");
  });
});
