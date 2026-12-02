import type { buildGroups } from '../Documents.tsx';

export type DocumentGroups = ReturnType<typeof buildGroups>;
export type OpenText = (title: string, text: string) => void;
export type RequestFn = (input: string, init?: RequestInit) => Promise<Response>;
export type DecisionOutcome = 'accepted' | 'rejected';
export type ResolveDecision = (file: string, statement: string, outcome: DecisionOutcome) => Promise<void>;
export type TabView = 'overview' | 'documents';

export interface DecisionRecord {
  file: string;
  statement: string;
}

export interface PendingDecisionsResponse {
  decisions: DecisionRecord[];
}

export interface Resolution {
  type: 'success' | 'error';
  text: string;
}

export interface TrackerRow {
  skill?: string;
  status?: string | null;
  proof?: string;
  change?: string;
}

export interface SpecsTracker {
  schema?: string;
  message?: string;
  rows?: TrackerRow[];
  BLOCKED?: string[];
  NEXT?: string[];
  DONE?: string[];
}

export interface SpecsState {
  projectState?: string;
  knownIssues?: string;
}

export interface ReaderState {
  title: string;
  text?: string;
  path?: string;
}
