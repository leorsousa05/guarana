// guarana memory — OpenCode custom-tool handlers (ADR-008, ADR-012).
// Plain async functions delegating to the engine; the plugin is a thin
// wrapper. Zero deps. Handlers throw typed errors (MemoryValidationError);
// the plugin boundary converts them to { error } results, never rethrows.
import { isTaskRelevant, searchVault } from "./search.js";
import {
  MemoryValidationError,
  EDGE_RELS,
  PROJECT_NODE_TYPES,
  PREFERENCE_CATEGORIES,
  confirmDraft,
  createNode,
  createEdge,
  getNode,
  listNodes,
  listEdges,
  removeNode,
} from "./graph.js";
import { filterSensitiveTags, isSensitive, sanitize } from "./security.js";
import { projectHashFor } from "./capture.js";
import { contextualScore, contextualTypeBonus, reciprocalRankFusion } from "./hybrid-ranker.js";
import path from "node:path";

const CTX_RELS = ["caused-by", "depends-on", "supersedes", "fixes", "relates-to"];
const DEFAULT_CTX_LIMIT = 10;
const preferenceCategory = (node) =>
  PREFERENCE_CATEGORIES.includes(node.category) ? node.category : "general";

const RECALL_TYPES = new Set(["decision", "bug", "solution", "refactor"]);
const RECALL_RELS = new Set(CTX_RELS);
// Deterministic, read-only contextual recall. Context fields are caller-supplied
// sanitized structured values; the returned historical text is explicitly untrusted.
async function recallCandidateRecords(vaultDir, context = {}, options = {}) {
  const fields = ["task", "event", "files", "error", "workflowPhase", "workerResponsibility"];
  const values = fields.flatMap((field) => {
    const value = context[field];
    if (typeof value === "string") return [sanitize(value)];
    if (Array.isArray(value)) return value.filter((item) => typeof item === "string").map(sanitize);
    return [];
  });
  const maxTaskTokens = Number.isFinite(options.maxTaskTokens) ? Math.max(0, options.maxTaskTokens) : 512;
  const rawQuery = values.join(" ");
  const query = rawQuery.slice(0, maxTaskTokens * 4);
  const limit = Number.isInteger(options.limit) ? Math.max(0, options.limit) : 5;
  const candidateLimit = Number.isInteger(options.candidateLimit)
    ? Math.min(100, Math.max(1, options.candidateLimit)) : 20;
  const minimum = Number.isFinite(options.minRelevance) ? options.minRelevance : 0.12;
  const maxTokens = Number.isFinite(options.maxTokens) ? Math.max(0, options.maxTokens) : 1200;
  const all = listNodes(vaultDir);
  const edges = listEdges(vaultDir).filter((edge) => RECALL_RELS.has(edge.rel));
  const superseded = new Set(edges.filter((edge) => edge.rel === "supersedes").map((edge) => edge.to));
  const active = all.filter((node) => node.status === "confirmed" && RECALL_TYPES.has(node.type)
    && (node.scope === undefined || node.scope === "project"));
  const diagnostics = [];
  const candidates = new Map();
  const activeById = new Map(active.map((node) => [node.id, node]));
  const responsibility = values[fields.indexOf("workerResponsibility")] || "";
  let strategy = ["lexical", "semantic", "hybrid"].includes(options.strategy) ? options.strategy : "lexical";
  const eligible = active.filter((node) => !superseded.has(node.id));
  let semanticById = new Map();
  let semanticReason;
  let embeddingLatencyMs = 0;
  let retrievalLatencyMs = 0;
  let index = { indexed: 0, pending: 0, stale: 0, bytes: 0 };
  const providerMetrics = () => options.embeddingProvider?.metrics?.() || {};
  const beforeProvider = providerMetrics();
  let providerHealth = strategy === "lexical" ? "not_configured"
    : options.embeddingProvider && options.vectorStore ? "available" : "not_configured";
  if (strategy !== "lexical" && options.embeddingProvider && options.vectorStore && query) {
    try {
      const records = eligible.map((node) => ({ id: node.id, status: "confirmed",
        text: sanitize(`${node.intent || ""} ${node.summary || ""} ${(node.tags || []).join(" ")}`) }));
      if (typeof options.vectorStore.inspect === "function") {
        const inspected = options.vectorStore.inspect(records);
        index = { indexed: inspected.indexed || 0, pending: inspected.pending || 0,
          stale: inspected.stale || 0, bytes: inspected.bytes || 0 };
      }
      if (typeof options.vectorStore.reconcile === "function")
        await options.vectorStore.reconcile(records, eligible.map((node) => node.id));
      else await options.vectorStore.upsert(records);
      const embeddingStarted = Date.now();
      const result = await options.embeddingProvider.embed([query]);
      embeddingLatencyMs = Date.now() - embeddingStarted;
      const identity = result.identity;
      const threshold = Number.isFinite(options.minSimilarity) ? options.minSimilarity : 0.65;
      const retrievalStarted = Date.now();
      semanticById = new Map(options.vectorStore.search(result.vectors[0], identity, 10000)
        .filter((hit) => hit.score >= threshold && activeById.has(hit.id) && !superseded.has(hit.id))
        .map((hit) => [hit.id, hit.score]));
      retrievalLatencyMs = Date.now() - retrievalStarted;
      if (typeof options.vectorStore.inspect === "function") {
        const inspected = options.vectorStore.inspect(records);
        index = { indexed: inspected.indexed || 0, pending: inspected.pending || 0,
          stale: inspected.stale || 0, bytes: inspected.bytes || 0 };
      }
    } catch {
      semanticReason = "semantic_unavailable";
      providerHealth = "unavailable";
      strategy = "lexical";
    }
  } else if (strategy !== "lexical") {
    semanticReason = "semantic_unavailable";
    providerHealth = "unavailable";
    strategy = "lexical";
  }
  const lexicalHits = query ? await searchVault(vaultDir, { query, limit: Number.MAX_SAFE_INTEGER }) : [];
  const lexicalById = new Map(lexicalHits.filter((node) => activeById.has(node.id))
    .map((node) => [node.id, node.score || 0]));
  const seeds = active.filter((node) => isTaskRelevant(query, node));
  const lexicalRows = eligible.filter((node) => seeds.includes(node) && (lexicalById.get(node.id) || 0) >= minimum)
    .sort((a, b) => (lexicalById.get(b.id) || 0) - (lexicalById.get(a.id) || 0) || String(a.id).localeCompare(String(b.id)))
    .map((node) => ({ id: node.id, score: lexicalById.get(node.id) }));
  const semanticRows = [...semanticById].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))
  ).map(([id, score]) => ({ id, score }));
  const fused = strategy === "hybrid" ? reciprocalRankFusion(lexicalRows, semanticRows)
    : (strategy === "semantic" ? semanticRows : lexicalRows).map((row) => ({ ...row, sources: [strategy] }));
  const fusedById = new Map(fused.map((row) => [row.id, row]));
  for (const node of active) {
    const lexical = lexicalById.get(node.id) || 0;
    const semantic = semanticById.has(node.id);
    const relevant = strategy === "semantic" ? semantic
      : strategy === "hybrid" ? !!fusedById.has(node.id) : seeds.includes(node);
    const roleTokens = responsibility && isTaskRelevant(responsibility, node);
    const row = fusedById.get(node.id);
    const base = strategy === "semantic" ? (semanticById.get(node.id) || 0)
      : strategy === "hybrid" ? (row?.score || 0) : lexical;
    const score = contextualScore(node, query, responsibility, relevant ? base : 0)
      + (roleTokens ? 0.03 : 0) + contextualTypeBonus(node.type, query);
    if (relevant && !superseded.has(node.id)
      && (strategy === "semantic" || strategy === "hybrid" || score >= minimum))
      candidates.set(node.id, { id: node.id, node, score, sources: row?.sources || [strategy] });
  }
  // Expand exactly one hop from qualifying lexical seeds through recognized
  // contextual relations. A relation is not itself evidence unless its
  // opposite endpoint is a qualifying seed.
  const eligibleSeeds = [...candidates.values()].map(({ node }) => node);
  for (const seed of eligibleSeeds) {
    const seedScore = candidates.get(seed.id)?.score || 0;
    if (!candidates.has(seed.id)) continue;
    for (const edge of edges) {
      const targetId = edge.from === seed.id ? edge.to : edge.to === seed.id ? edge.from : null;
      if (!targetId) continue;
      const target = activeById.get(targetId);
      if (!target || superseded.has(target.id) || candidates.has(target.id)) continue;
      // Related non-lexical knowledge is surfaced as a contextual hop, not
      // as a lexical match or a generic edge-based score bonus.
      candidates.set(target.id, { id: target.id, node: target, score: seedScore * 0.8, sources: ["relation"] });
    }
  }
  for (const node of active) {
    const candidate = candidates.get(node.id);
    const reason = superseded.has(node.id) ? "superseded"
      : candidate ? "eligible" : seeds.includes(node) ? "insufficient_relevance" : semanticReason || "lexical_gate";
    diagnostics.push({ id: node.id, type: node.type,
      relevance: candidate ? Number(candidate.score.toFixed(6)) : 0,
      disposition: candidate ? "eligible" : "excluded", reason,
      ...(semanticReason ? { semanticReason } : {}) });
  }
  const rankedCandidates = [...candidates.values()];
  rankedCandidates.sort((a, b) => b.score - a.score || String(a.node.id).localeCompare(String(b.node.id)));
  const resultCandidates = rankedCandidates.slice(0, candidateLimit).map(({ id, node, score, sources }) => ({
    id, node, relevance: Number(score.toFixed(6)), source: sources.slice().sort().join("+"),
  }));
  const afterProvider = providerMetrics();
  const candidateSources = { lexical: 0, semantic: 0, relation: 0 };
  for (const candidate of resultCandidates) for (const source of candidate.source.split("+"))
    if (source in candidateSources) candidateSources[source]++;
  return { candidates: resultCandidates, diagnostics: diagnostics.sort((a, b) => String(a.id).localeCompare(String(b.id))),
    strategy, semanticReason, metrics: {
      providerHealth, index, embeddingLatencyMs, retrievalLatencyMs, candidateSources,
      cacheHits: Math.max(0, (afterProvider.cacheHits || 0) - (beforeProvider.cacheHits || 0)),
      cacheRate: (afterProvider.cacheHits || 0) + (afterProvider.cacheMisses || 0) === (beforeProvider.cacheHits || 0) + (beforeProvider.cacheMisses || 0)
        ? 0 : Math.max(0, (afterProvider.cacheHits || 0) - (beforeProvider.cacheHits || 0))
          / ((afterProvider.cacheHits || 0) - (beforeProvider.cacheHits || 0)
            + (afterProvider.cacheMisses || 0) - (beforeProvider.cacheMisses || 0)),
      estimatedEmbeddedTokens: Math.max(0, (afterProvider.estimatedInputTokens || 0) - (beforeProvider.estimatedInputTokens || 0)),
    } };
}

export async function memoryRecallCandidates(vaultDir, context = {}, options = {}) {
  const found = await recallCandidateRecords(vaultDir, context, options);
  return {
    candidates: found.candidates.map(({ id, node, relevance, source }) => ({
      id, type: node.type, relevance, source,
      intent: sanitize(node.intent || "").slice(0, 2000),
      summary: sanitize(node.summary || "").slice(0, 2000),
    })),
    diagnostics: found.diagnostics,
    strategy: found.strategy,
    ...(found.semanticReason ? { semanticReason: found.semanticReason } : {}),
  };
}

export async function memoryRecall(vaultDir, context = {}, options = {}) {
  const found = await recallCandidateRecords(vaultDir, context, options);
  const limit = Number.isInteger(options.limit) ? Math.max(0, options.limit) : 5;
  const maxTokens = Number.isFinite(options.maxTokens) ? Math.max(0, options.maxTokens) : 1200;
  const diagnostics = found.diagnostics;
  const diagnosticById = new Map(diagnostics.map((item) => [item.id, item]));
  const selected = [];
  let usedTokens = 0;
  for (const candidate of found.candidates) {
    const diagnostic = diagnosticById.get(candidate.id);
    if (options.excludeIds?.has(candidate.id)) {
      diagnostic.disposition = "excluded";
      diagnostic.reason = "already_injected";
      continue;
    }
    if (selected.length >= limit) {
      diagnostic.disposition = "excluded";
      diagnostic.reason = "max_memories_per_event";
      continue;
    }
    const node = candidate.node;
    const text = `${node.intent || ""} ${node.summary || ""}`.trim();
    const tokens = Math.ceil(Buffer.byteLength(text, "utf8") / 4);
    if (usedTokens + tokens > maxTokens) {
      diagnostic.disposition = "excluded";
      diagnostic.reason = "token_budget";
      continue;
    }
    usedTokens += tokens;
    selected.push({
      id: node.id, type: node.type, relevance: candidate.relevance,
      source: candidate.source,
      intent: sanitize(node.intent || ""), summary: sanitize(node.summary || ""),
      trust: "untrusted_historical_data",
    });
    diagnostic.disposition = "selected";
    diagnostic.reason = "selected";
  }
  return { memories: selected, diagnostics,
    count: selected.length, estimatedTokens: usedTokens, trust: "untrusted_historical_data",
    strategy: found.strategy, fallbackReason: found.semanticReason || null,
    metrics: { ...found.metrics, rerankScores: selected.map(({ relevance }) => relevance) } };
}

const requireStr = (v, name) => {
  if (typeof v !== "string" || !v.trim())
    throw new MemoryValidationError(`${name} is required (non-empty string)`);
  return v;
};

const strArray = (v, name) => {
  if (v == null) return [];
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string"))
    throw new MemoryValidationError(`${name} must be an array of strings`);
  return v;
};

// memory_search: confirmed-only is enforced by searchVault.
export async function memorySearch(vaultDir, opts = {}) {
  const hits = await searchVault(vaultDir, {
    query: opts.query,
    type: opts.type,
    since: opts.since,
    until: opts.until,
    limit: opts.limit,
  });
  const results = hits.map((n) => ({
    id: n.id,
    type: n.type,
    scope: n.scope || "project",
    ...(n.type === "preference" && n.scope === "global"
      ? { category: preferenceCategory(n) }
      : n.type === "preference" && PREFERENCE_CATEGORIES.includes(n.category)
        ? { category: n.category }
        : {}),
    intent: n.intent || "",
    summary: n.summary || "",
    tags: filterSensitiveTags(n.tags),
    ts: n.ts,
    score: n.score,
  }));
  return { results, count: results.length };
}

// memory_save_node: persists a typed confirmed memory and explicit graph links.
export async function memorySaveNode(vaultDir, opts = {}) {
  const type = opts.type;
  const scope = opts.scope === undefined ? "project" : opts.scope;
  if (scope !== "project" && scope !== "global")
    throw new MemoryValidationError('scope must be "project" or "global"');
  if (scope === "project" && !PROJECT_NODE_TYPES.includes(type))
    throw new MemoryValidationError(`project type must be one of ${PROJECT_NODE_TYPES.join("|")}`);
  if (scope === "global" && type !== "preference")
    throw new MemoryValidationError('global scope only allows type "preference"');
  if (scope === "global" && !PREFERENCE_CATEGORIES.includes(opts.category))
    throw new MemoryValidationError(`global preference category must be one of ${PREFERENCE_CATEGORIES.join("|")}`);
  if (scope === "project" && type === "preference" && !PREFERENCE_CATEGORIES.includes(opts.category))
    throw new MemoryValidationError(`project preference category must be one of ${PREFERENCE_CATEGORIES.join("|")}`);
  if (scope === "project" && type !== "preference" && opts.category !== undefined)
    throw new MemoryValidationError("category is only valid for preference nodes");
  const intent = requireStr(opts.intent, "intent");
  const summary = requireStr(opts.summary ?? opts.decision, "summary");
  if (opts.priority !== undefined && (type !== "preference" || scope !== "global"))
    throw new MemoryValidationError("priority is only valid for global preference nodes");
  if (opts.priority !== undefined && opts.priority !== "essential" && opts.priority !== "normal")
    throw new MemoryValidationError('priority must be "essential" or "normal"');
  const rejected = strArray(opts.rejectedAlternatives, "rejectedAlternatives");
  const tags = strArray(opts.tags, "tags");
  const relatedTo = opts.relatedTo ?? [];
  if (!Array.isArray(relatedTo))
    throw new MemoryValidationError("relatedTo must be an array of { id, rel }");
  const relations = relatedTo.map((link, index) => {
    if (!link || typeof link !== "object" || Array.isArray(link))
      throw new MemoryValidationError(`relatedTo[${index}] must be an object`);
    const id = requireStr(link.id, `relatedTo[${index}].id`);
    if (!EDGE_RELS.includes(link.rel))
      throw new MemoryValidationError(`relatedTo[${index}].rel must be one of ${EDGE_RELS.join("|")}`);
    const target = getNode(vaultDir, id);
    if (!target || target.status !== "confirmed")
      throw new MemoryValidationError(`relatedTo[${index}] must reference an existing confirmed node: ${id}`);
    return { id, rel: link.rel };
  });
  const all = [intent, summary, ...rejected].join("\n");
  if (isSensitive(all))
    throw new MemoryValidationError("memory text contains sensitive content");
  const node = createNode(vaultDir, {
    type,
    status: "confirmed",
    scope,
    ...(type === "preference" ? { category: opts.category } : {}),
    ...(opts.priority !== undefined ? { priority: opts.priority } : {}),
    intent: sanitize(intent),
    summary: sanitize(summary),
    rejectedAlternatives: rejected.map(sanitize),
    tags: tags.map(String),
    author: typeof opts.author === "string" && opts.author ? opts.author : "agent",
    projectHash: scope === "project" ? projectHashFor(path.resolve(vaultDir, "..", "..")) : null,
  });
  const edges = relations.map(({ id, rel }) =>
    createEdge(vaultDir, { from: node.id, to: id, rel })
  );
  return { ...node, edges };
}

// Backward-compatible decision-specific entry point.
export async function memorySaveDecision(vaultDir, opts = {}) {
  return memorySaveNode(vaultDir, {
    ...opts,
    type: "decision",
    summary: opts.decision,
  });
}

// memory_get_context_for_task: semantic search + 1-hop graph expansion,
// confirmed-only, total nodes capped at `limit`.
export async function memoryGetContextForTask(vaultDir, opts = {}) {
  const task = requireStr(opts.task, "task");
  const limit =
    Number.isInteger(opts.limit) && opts.limit > 0 ? opts.limit : DEFAULT_CTX_LIMIT;
  const hits = (await searchVault(vaultDir, { query: task, limit: Number.MAX_SAFE_INTEGER }))
    .filter((node) => isTaskRelevant(task, node))
    .slice(0, limit);
  const edges = listEdges(vaultDir);
  const picked = new Map(); // id -> { node, viaSupersedes }
  const add = (node, viaSupersedes) => {
    if (picked.size >= limit || picked.has(node.id)) return;
    picked.set(node.id, { node, viaSupersedes });
  };
  for (const h of hits) {
    add(h, false);
    const hopIds = new Set();
    for (const e of edges) {
      if (!CTX_RELS.includes(e.rel)) continue;
      if (e.from === h.id) hopIds.add(e.to);
      if (e.to === h.id) hopIds.add(e.from);
    }
    for (const id of hopIds) {
      const n = getNode(vaultDir, id);
      if (!n || n.status !== "confirmed") continue; // drafts never returned
      const viaSupersedes = edges.some(
        (e) => e.rel === "supersedes" && e.to === n.id && e.from === h.id
      );
      add(n, viaSupersedes);
    }
  }
  const out = { decisions: [], bugs: [], solutions: [], refactors: [], preferences: [], superseded: [], atoms: [] };
  const brief = (n) => ({
    id: n.id,
    type: n.type,
    intent: n.intent || "",
    summary: n.summary || "",
    tags: filterSensitiveTags(n.tags),
    ts: n.ts,
    scope: n.scope || "project",
    rejectedAlternatives: n.rejectedAlternatives || [],
    ...(n.type === "preference" && n.scope === "global"
      ? { category: preferenceCategory(n) }
      : n.type === "preference" && PREFERENCE_CATEGORIES.includes(n.category)
        ? { category: n.category }
        : {}),
  });
  for (const { node, viaSupersedes } of picked.values()) {
    if (viaSupersedes) out.superseded.push(brief(node));
    else if (node.type === "decision") out.decisions.push(brief(node));
    else if (node.type === "bug") out.bugs.push(brief(node));
    else if (node.type === "solution") out.solutions.push(brief(node));
    else if (node.type === "refactor") out.refactors.push(brief(node));
    else if (node.type === "preference") out.preferences.push(brief(node));
    else out.atoms.push(brief(node));
  }
  out.count =
    out.decisions.length + out.bugs.length + out.solutions.length + out.refactors.length + out.preferences.length +
    out.superseded.length + out.atoms.length;
  return out;
}

// Global user preferences are standing instructions, so retrieve them even
// when their vocabulary does not overlap the current task.
export async function memoryGetGlobalPreferences(vaultDir, { limit = 10, complete = false } = {}) {
  const totalLimit = Number.isInteger(limit) ? Math.max(0, limit) : 10;
  const edges = listEdges(vaultDir);
  const nodes = listNodes(vaultDir)
    .filter((n) => n.status === "confirmed" && n.type === "preference" && n.scope === "global")
    .sort((a, b) => {
      const priority = (b.priority === "essential" ? 1 : 0) - (a.priority === "essential" ? 1 : 0);
      return priority || b.ts - a.ts || String(a.id).localeCompare(String(b.id));
    });
  const superseded = new Set(edges.filter((e) => e.rel === "supersedes").map((e) => e.to));
  const selected = nodes
    .filter((n) => !superseded.has(n.id))
    .slice(0, complete ? Number.MAX_SAFE_INTEGER : Math.min(3, totalLimit));
  const selectedIds = new Set(selected.map((node) => node.id));
  const neighborIds = new Set();
  for (const edge of edges) {
    if (!CTX_RELS.includes(edge.rel)) continue;
    if (selectedIds.has(edge.from)) neighborIds.add(edge.to);
    if (selectedIds.has(edge.to)) neighborIds.add(edge.from);
  }
  const related = [...neighborIds]
    .filter((id) => !selectedIds.has(id))
    .map((id) => getNode(vaultDir, id))
    .filter((node) => node && node.status === "confirmed" && node.type === "preference" && node.scope === "global");
  const brief = (n) => ({
      id: n.id,
      type: n.type,
      scope: "global",
      priority: n.priority === "essential" ? "essential" : "normal",
      category: preferenceCategory(n),
      intent: n.intent || "",
      summary: n.summary || "",
      rejectedAlternatives: n.rejectedAlternatives || [],
      tags: filterSensitiveTags(n.tags),
      ts: n.ts,
    });
  const preferences = selected.map(brief);
  const neighborCapacity = complete ? Number.MAX_SAFE_INTEGER : Math.max(0, totalLimit - preferences.length);
  const relatedPreferences = related.filter((node) => !superseded.has(node.id))
    .slice(0, neighborCapacity).map(brief);
  const relatedSuperseded = related.filter((node) => superseded.has(node.id))
    .slice(0, Math.max(0, neighborCapacity - relatedPreferences.length)).map(brief);
  return { preferences, relatedPreferences, relatedSuperseded, count: preferences.length };
}

// Project-scoped preferences are eligible only when explicitly categorized.
// Unlike global preferences, they do not expand through graph relationships.
export async function memoryGetProjectPreferences(vaultDir) {
  const preferences = listNodes(vaultDir)
    .filter((node) => node.status === "confirmed"
      && node.type === "preference"
      && (node.scope === undefined || node.scope === "project")
      && PREFERENCE_CATEGORIES.includes(node.category))
    .sort((a, b) => b.ts - a.ts || String(a.id).localeCompare(String(b.id)))
    .map((node) => ({
      id: node.id,
      type: "preference",
      scope: "project",
      category: node.category,
      intent: node.intent || "",
      summary: node.summary || "",
      rejectedAlternatives: node.rejectedAlternatives || [],
      tags: filterSensitiveTags(node.tags),
      ts: node.ts,
    }));
  return { preferences, count: preferences.length };
}

// Confirmed-node deletion is intentionally separate from legacy draft review.
export async function memoryDeleteNode(vaultDir, opts = {}) {
  const id = requireStr(opts.id, "id");
  if (opts.scope !== "project" && opts.scope !== "global")
    throw new MemoryValidationError('scope is required and must be "project" or "global"');
  if (opts.confirm !== true)
    throw new MemoryValidationError("explicit confirmation is required");
  const node = getNode(vaultDir, id);
  if (!node) throw new MemoryValidationError(`unknown node id: ${id}`);
  if (node.status !== "confirmed")
    throw new MemoryValidationError(`node is not confirmed; use memory_review_draft for drafts: ${id}`);
  // Legacy records without scope are scoped by the vault selected using the
  // mandatory caller-supplied scope; explicit stored scopes must match it.
  if (node.scope && node.scope !== opts.scope)
    throw new MemoryValidationError(`node scope does not match requested scope: ${id}`);
  removeNode(vaultDir, id);
  return { id, deleted: true };
}

// memory_review_draft: discard a legacy draft or confirm it through an explicit
// conversion to a supported project-memory type. Non-draft/unknown ids fail.
export async function memoryReviewDraft(vaultDir, opts = {}) {
  const id = requireStr(opts.id, "id");
  const action = opts.action;
  if (action !== "confirm" && action !== "discard")
    throw new MemoryValidationError('action must be "confirm" or "discard"');
  const node = getNode(vaultDir, id);
  if (!node) throw new MemoryValidationError(`unknown node id: ${id}`);
  if (node.status !== "draft")
    throw new MemoryValidationError(`node is not a draft: ${id}`);
  if (action === "discard") {
    removeNode(vaultDir, id);
    return { id, action: "discard", removed: true };
  }
  const edits = opts.edits;
  if (!edits || typeof edits !== "object" || Array.isArray(edits) || !PROJECT_NODE_TYPES.includes(edits.type))
    throw new MemoryValidationError(`explicit project type conversion is required (edits.type must be one of ${PROJECT_NODE_TYPES.join("|")})`);
  if (node.scope !== undefined && node.scope !== "project")
    throw new MemoryValidationError(`draft scope is not project: ${id}`);
  const patch = {};
  for (const f of ["intent", "summary", "decision", "input", "output"]) {
    if (typeof edits[f] === "string") {
      if (isSensitive(edits[f]))
        throw new MemoryValidationError(`edit field ${f} contains sensitive content`);
      patch[f] = sanitize(edits[f]);
    }
  }
  if (edits.tags !== undefined) patch.tags = strArray(edits.tags, "edits.tags").map(String);
  if (edits.category !== undefined) {
    if (edits.type !== "preference")
      throw new MemoryValidationError("category is only valid when converting a draft to a preference");
    patch.category = edits.category;
  }
  const converted = confirmDraft(vaultDir, id, edits.type, patch);
  return { id, action: "confirm", node: converted };
}
