import type { Timestamp } from '../../lib/format.ts';
import type { MemoryBubbleMode } from '../../lib/memoryBubbleLayout.ts';

export interface MemoryGraphNode {
  id: string;
  scope?: string;
  memoryId?: string;
  type?: string;
  intent?: string;
  summary?: string;
  decision?: string;
  rejectedAlternatives?: string[];
  tags?: string[];
  ts?: Timestamp;
}
export interface MemoryGraphEdge {
  from: string;
  to: string;
  rel: string;
  scope?: string;
  ts?: Timestamp;
  memoryFrom?: string;
  memoryTo?: string;
}
export type MemoryFilters = { query?: string; type?: string; scope?: string; rel?: string };
export type RelationshipCandidate = MemoryGraphNode & { score: number | null; intent: string; summary: string };
export type Neighbor = { other: MemoryGraphNode | undefined; rel: string; direction: 'out' | 'in'; edge: MemoryGraphEdge };
export type CameraState = { initialized: boolean; selected?: string | null; viewMode?: MemoryBubbleMode; signature?: string; width?: number; height?: number };
export type NoticeState = { kind: 'error' | 'success'; text: string } | null;
