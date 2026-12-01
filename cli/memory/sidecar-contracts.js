import { memoryRecallCandidates } from "./tools.js";

// Future-sidecar boundary: projections only; no graph CRUD, callbacks, or agent execution.
const MAX_ITEMS = 100;
const MAX_ID_LENGTH = 128;
const EVENTS = new Set(["recall.completed", "index.health", "memory.observed"]);
const HEALTH = new Set(["available", "unavailable", "not_configured"]);
const boundedCount = (value) => Number.isSafeInteger(value) && value >= 0 ? Math.min(value, 1_000_000) : 0;
const safeId = (value) => typeof value === "string" && value.length <= MAX_ID_LENGTH ? value : null;

export function projectSidecarObservation(input = {}) {
  return {
    health: HEALTH.has(input.health) ? input.health : "not_configured",
    recallCount: boundedCount(input.recallCount),
    indexed: boundedCount(input.index?.indexed),
    pending: boundedCount(input.index?.pending),
    stale: boundedCount(input.index?.stale),
  };
}

export async function projectSidecarRecall(vaultDir, context = {}, options = {}) {
  const limit = Number.isInteger(options.limit) ? Math.max(0, Math.min(MAX_ITEMS, options.limit)) : 20;
  const result = await memoryRecallCandidates(vaultDir, context, {
    ...options, strategy: "lexical", candidateLimit: limit,
  });
  return {
    strategy: result.strategy,
    candidates: result.candidates.slice(0, limit).map((item) => ({
      id: safeId(item.id) || "",
      type: ["decision", "bug", "solution", "refactor"].includes(item.type) ? item.type : "decision",
      relevance: Number.isFinite(item.relevance) ? Math.max(0, Math.min(1, item.relevance)) : 0,
      source: ["lexical", "semantic", "relation", "lexical+relation"].includes(item.source) ? item.source : "lexical",
      intent: typeof item.intent === "string" ? item.intent.slice(0, 500) : "",
      summary: typeof item.summary === "string" ? item.summary.slice(0, 500) : "",
    })),
  };
}

export function evaluateSidecarRecall({ expected = [], retrieved = [], k = 10 } = {}) {
  if (!Array.isArray(expected) || !Array.isArray(retrieved)) throw new TypeError("expected and retrieved must be arrays");
  if (!Number.isInteger(k) || k < 1 || k > MAX_ITEMS) throw new RangeError("k must be between 1 and 100");
  if (expected.length > MAX_ITEMS || retrieved.length > MAX_ITEMS) throw new RangeError("identifier lists are limited to 100");
  if (![...expected, ...retrieved].every((id) => safeId(id) !== null)) throw new TypeError("identifiers must be bounded strings");
  const relevant = new Set(expected);
  const ranked = retrieved.slice(0, k);
  const hits = ranked.filter((id) => relevant.has(id)).length;
  let dcg = 0;
  ranked.forEach((id, index) => { if (relevant.has(id)) dcg += 1 / Math.log2(index + 2); });
  const ideal = Array.from({ length: Math.min(relevant.size, k) }, (_, index) => 1 / Math.log2(index + 2))
    .reduce((sum, value) => sum + value, 0);
  const first = ranked.findIndex((id) => relevant.has(id));
  return {
    precisionAtK: hits / k,
    recallAtK: relevant.size ? hits / relevant.size : 0,
    mrr: first < 0 ? 0 : 1 / (first + 1),
    ndcgAtK: ideal ? dcg / ideal : 0,
  };
}

export function projectSidecarNotification({ event, timestamp, metadata = {} } = {}) {
  if (!EVENTS.has(event)) throw new TypeError("unsupported sidecar event");
  if (typeof timestamp !== "string" || !Number.isFinite(Date.parse(timestamp))) throw new TypeError("timestamp must be valid");
  return {
    event, timestamp: new Date(timestamp).toISOString(),
    metadata: { count: boundedCount(metadata.count), health: HEALTH.has(metadata.health) ? metadata.health : "not_configured" },
  };
}
