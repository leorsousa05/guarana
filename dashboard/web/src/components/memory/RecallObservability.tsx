import type { RecallPayload } from './memoryTypes.ts';
import { RECALL_DISCARD_REASONS, RECALL_TRIGGERS } from './memoryConstants.ts';

export function RecallObservability({ data }: { data: RecallPayload | null | undefined }) {
  const events = Array.isArray(data?.recalls) ? data.recalls : [];
  if (!events.length) return <p>No recall events recorded.</p>;
  const relevanceText = (relevance: number | number[] | null | undefined) => Array.isArray(relevance)
    ? relevance.length ? relevance.map((score) => typeof score === 'number' && Number.isFinite(score) ? score.toFixed(3) : '—').join(', ') : '—'
    : relevance ?? '—';
  return <section aria-label="Recall observability">
    <h4>Contextual recall activity</h4>
    <ul>{events.map((event, index) => <li key={`${event.ts}-${index}`}>
       <strong>{RECALL_TRIGGERS.has(event.event) ? event.event : 'unknown'}</strong>: {event.selected} selected, {event.injected} injected, {event.discarded} discarded
      {' · '}relevance scores <span aria-label={`Relevance scores: ${relevanceText(event.relevance)}`}>{relevanceText(event.relevance)}</span> · {event.estimatedTokens ?? '—'} estimated tokens
      {' · '}dedup {event.dedup} · {event.latencyMs ?? '—'} ms
      {' · '}provider health {['available', 'unavailable', 'not_configured'].includes(event.providerHealth) ? event.providerHealth : 'not_configured'}
      {' · '}strategy {['lexical', 'semantic', 'hybrid'].includes(event.strategy) ? event.strategy : 'lexical'}
      {' · '}index {event.index?.indexed ?? 0} indexed, {event.index?.pending ?? 0} pending, {event.index?.bytes ?? 0} bytes
      {' · '}embedding {event.embeddingLatencyMs ?? 0} ms, retrieval {event.retrievalLatencyMs ?? 0} ms
      {' · '}cache {event.cacheHits ?? 0} hits ({event.cacheRate ?? 0} rate)
      {' · '}candidates lexical {event.candidateSources?.lexical ?? 0}, semantic {event.candidateSources?.semantic ?? 0}, relation {event.candidateSources?.relation ?? 0}
      {' · '}reranking scores {relevanceText(event.rerankScores)}
      {' · '}fallback {['provider_cooldown', 'remote_not_authorized', 'provider_configuration', 'provider_unavailable', 'semantic_unavailable'].includes(event.fallbackReason) ? event.fallbackReason : 'none'}
      {' · '}{event.estimatedEmbeddedTokens ?? 0} estimated embedded tokens
      {Object.entries(event.discardReasons || {}).filter(([reason]) => RECALL_DISCARD_REASONS.has(reason)).length > 0 && <span> · discard reasons: {Object.entries(event.discardReasons || {}).filter(([reason]) => RECALL_DISCARD_REASONS.has(reason)).map(([reason, count]) => `${reason} (${count})`).join(', ')}</span>}
    </li>)}</ul>
  </section>;
}
