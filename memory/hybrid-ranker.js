// Rank fusion keeps lexical and cosine scores on separate scales.
export function reciprocalRankFusion(lexical, semantic, { k = 60 } = {}) {
  const fused = new Map();
  for (const [source, rows] of [["lexical", lexical], ["semantic", semantic]]) {
    rows.forEach((row, index) => {
      const entry = fused.get(row.id) || { id: row.id, score: 0, sources: [] };
      entry.score += 1 / (k + index + 1);
      entry.sources.push(source);
      fused.set(row.id, entry);
    });
  }
  return [...fused.values()].sort((a, b) => b.score - a.score || String(a.id).localeCompare(String(b.id)));
}

export function contextualScore(node, query, responsibility, baseScore) {
  const words = (value) => new Set(String(value || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  const q = words(query);
  const text = words(`${node.intent || ""} ${node.summary || ""} ${(node.tags || []).join(" ")}`);
  let overlap = 0;
  for (const word of q) if (text.has(word)) overlap++;
  const context = q.size ? overlap / q.size : 0;
  const role = responsibility && [...words(responsibility)].some((word) => text.has(word)) ? 0.03 : 0;
  const recency = Number.isFinite(node.ts) ? Math.max(0, Math.min(1, node.ts / Date.now())) * 0.01 : 0;
  return baseScore + context * 0.04 + role + recency;
}

const TYPE_CUES = {
  decision: ["decision", "decide", "choice", "tradeoff", "decisão", "decidir", "escolha"],
  bug: ["bug", "error", "failure", "regression", "erro", "falha", "regressão"],
  solution: ["fix", "solution", "resolve", "corrigir", "correção", "solução"],
  refactor: ["refactor", "refactoring", "refatorar", "refatoração"],
};

export function contextualTypeBonus(type, query) {
  const words = new Set(String(query || "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || []);
  return (TYPE_CUES[type] || []).some((cue) => words.has(cue)) ? 0.05 : 0;
}
