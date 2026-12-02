export const TYPE_LABEL: Record<string, string> = { decision: 'decision', bug: 'bug', solution: 'solution', refactor: 'refactor', preference: 'preference', supernode: 'supernode', atom: 'atom' };
export const RECALL_TRIGGERS: ReadonlySet<string> = new Set(['taskStart', 'taskResume', 'fileAccess', 'toolError', 'workflowTransition', 'workerDispatch', 'implementationFailure', 'verificationFailure', 'contextCompaction']);
export const RECALL_DISCARD_REASONS: ReadonlySet<string> = new Set(['max_memories_per_event', 'token_budget', 'superseded', 'insufficient_relevance', 'low_relevance', 'lexical_gate']);

export const WORKSPACES: ReadonlyArray<readonly [string, string, string]> = [
  ['project', 'Project knowledge', 'Selected-project records, graph, drafts, and legacy history'],
  ['preferences', 'User preferences', 'Read-only global preference library and history'],
];

export const PROJECT_TABS: ReadonlyArray<readonly [string, string]> = [
  ['overview', 'Overview'],
  ['search', 'Search'],
  ['graph', 'Graph'],
  ['drafts', 'Drafts'],
  ['approvals', 'Approvals'],
  ['legacy-injections', 'Legacy injections'],
];

export const MEMORY_DRAFT_DISCARD_WARNING = 'Discard this draft and its edges? They will be deleted permanently and cannot be restored.';
export const MEMORY_PROJECT_TYPES = ['decision', 'bug', 'solution', 'refactor'];
