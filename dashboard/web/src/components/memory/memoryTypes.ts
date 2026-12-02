import type { Timestamp } from '../../lib/format.ts';

export type ProjectFetch = (input: string, init?: RequestInit) => Promise<Response>;
export type DraftAction = 'confirm' | 'discard';

export interface MemoryDraft { id: string; intent?: string; type?: string; ts?: Timestamp; tags?: unknown[] }
export interface MemorySearchResult { id: string; type: string; score?: number; ts?: Timestamp; intent?: string; summary?: string }
export interface MemorySearchPayload { error?: string; results?: MemorySearchResult[] }
export interface MemorySummaryData { nodes?: { total?: number; confirmed?: number; draft?: number; byScope?: { project?: number } }; supernodes?: number; edges?: number }
export interface RecallEvent { ts: number | string; event: string; selected: number; injected: number; discarded: number; relevance?: number | number[] | null; estimatedTokens?: number; dedup: number | string; latencyMs?: number; providerHealth: string; strategy: string; index?: { indexed?: number; pending?: number; bytes?: number }; embeddingLatencyMs?: number; retrievalLatencyMs?: number; cacheHits?: number; cacheRate?: number; candidateSources?: { lexical?: number; semantic?: number; relation?: number }; rerankScores?: number | number[] | null; fallbackReason: string; estimatedEmbeddedTokens?: number; discardReasons?: Record<string, number> }
export interface RecallPayload { recalls?: RecallEvent[] }
export interface GraphPayload { nodes: unknown[]; edges: unknown[] }
export type LearningProposal =
  | { action: 'save_memory'; reason: string; memory: { type: string; intent: string; summary: string } }
  | { action: 'create_skill' | 'update_skill'; reason: string; skill: { name: string; description?: string; content?: string } };
export interface LearningProposalEntry { id: string; proposal: LearningProposal }
