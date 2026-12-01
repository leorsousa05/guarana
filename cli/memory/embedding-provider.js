import crypto from "node:crypto";
const DEFAULT_MODEL = "bge-m3";
const DEFAULT_TIMEOUT_MS = 500;
const MAX_TEXT_CHARS = 16_000;
const MAX_BATCH_SIZE = 32;

function validateVector(vector) {
  if (!Array.isArray(vector) || vector.length === 0
      || !vector.every((value) => typeof value === "number" && Number.isFinite(value))) {
    throw new Error("embedding provider returned an invalid vector");
  }
  return vector;
}

export function createEmbeddingProvider(options = {}) {
  const kind = options.kind || "ollama";
  const model = options.model || DEFAULT_MODEL;
  const baseUrl = (options.baseUrl || (kind === "ollama" ? "http://127.0.0.1:11434" : "")).replace(/\/+$/, "");
  const timeoutMs = Math.min(Math.max(Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS, 100), 60_000);
  if (!model || !baseUrl || !["ollama", "openai-compatible"].includes(kind))
    throw new Error("invalid embedding provider configuration");
  if (kind === "openai-compatible" && !options.authorized)
    throw new Error("remote embeddings require explicit caller authorization");
  const identity = { provider: kind, model };
  const batchSize = Math.min(32, Math.max(1, Math.floor(Number(options.batchSize) || MAX_BATCH_SIZE)));
  const cache = new Map();
  const metrics = { requestCount: 0, lastLatencyMs: 0, totalLatencyMs: 0, failures: 0, cacheHits: 0, cacheMisses: 0, estimatedInputTokens: 0 };
  const fingerprint = (text) => crypto.createHash("sha256").update(`${kind}\0${model}\0${text}`).digest("hex");

  async function request(texts) {
    if (!Array.isArray(texts) || !texts.length
        || texts.some((text) => typeof text !== "string" || !text.length || text.length > MAX_TEXT_CHARS))
      throw new Error("invalid embedding input batch");
    const results = new Array(texts.length);
    const missing = [];
    const positions = new Map();
    texts.forEach((text, index) => {
      const key = fingerprint(text);
      if (cache.has(key)) {
        metrics.cacheHits++;
        results[index] = cache.get(key);
      } else {
        metrics.cacheMisses++;
        if (!positions.has(key)) {
          positions.set(key, missing.length);
          missing.push({ key, text });
        }
        if (!positions.get(`${key}:positions`)) positions.set(`${key}:positions`, []);
        positions.get(`${key}:positions`).push(index);
      }
    });
    for (let offset = 0; offset < missing.length; offset += batchSize) {
      const chunk = missing.slice(offset, offset + batchSize);
      const started = Date.now();
      metrics.requestCount++;
      metrics.estimatedInputTokens += chunk.reduce((sum, item) => sum + Math.ceil(item.text.length / 4), 0);
      try {
        const response = await requestRemote(chunk.map((item) => item.text));
        metrics.lastLatencyMs = Date.now() - started;
        metrics.totalLatencyMs += metrics.lastLatencyMs;
        chunk.forEach((item, index) => {
          const vector = response.vectors[index];
          cache.set(item.key, vector);
          while (cache.size > 256) cache.delete(cache.keys().next().value);
          for (const position of positions.get(`${item.key}:positions`)) results[position] = vector;
        });
        var resultIdentity = response.identity;
      } catch (error) {
        metrics.failures++;
        metrics.lastLatencyMs = Date.now() - started;
        metrics.totalLatencyMs += metrics.lastLatencyMs;
        throw error;
      }
    }
    const dimension = results[0]?.length;
    return { identity: resultIdentity || { ...identity, dimension }, vectors: results };
  }

  async function requestRemote(texts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = { "content-type": "application/json" };
      if (kind === "openai-compatible" && options.apiKey) headers.authorization = `Bearer ${options.apiKey}`;
      const response = await fetch(
        `${baseUrl}${kind === "ollama" ? "/api/embed" : "/embeddings"}`,
        {
          method: "POST", headers, signal: controller.signal,
          body: JSON.stringify(kind === "ollama"
            ? { model, input: texts }
            : { model, input: texts }),
        },
      );
      if (!response.ok) throw new Error(`embedding provider HTTP ${response.status}`);
      const payload = await response.json();
      const vectors = kind === "ollama"
        ? payload.embeddings
        : payload.data?.slice().sort((a, b) => a.index - b.index).map((entry) => entry.embedding);
      if (!Array.isArray(vectors) || vectors.length !== texts.length)
        throw new Error("embedding provider returned an invalid response");
      const valid = vectors.map(validateVector);
      const dimension = valid[0].length;
      if (valid.some((vector) => vector.length !== dimension))
        throw new Error("embedding provider returned inconsistent dimensions");
      return { identity: { ...identity, dimension }, vectors: valid };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ...identity,
    // Remote use is never authorized here; callers must enforce global/environment policy.
    async health() {
      try {
        const result = await request(["health check"]);
        return { available: true, identity: result.identity };
      } catch {
        return { available: false, identity: { ...identity } };
      }
    },
    embed: request,
    metrics() { return { ...metrics }; },
  };
}
