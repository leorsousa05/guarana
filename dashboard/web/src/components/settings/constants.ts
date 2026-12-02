import type { RecallFieldSpec, SettingsDocument, WebField, WorkflowToggle } from './types.ts';

export const SETTINGS_TABS: Array<[string, string]> = [
  ['models', 'Models'],
  ['automation', 'Automation'],
  ['dashboard', 'Dashboard'],
];
export const WEB_DEFAULTS: SettingsDocument = {
  appearance: { theme: 'light', startPage: 'overview' },
  refresh: { intervalSeconds: 5 },
  server: { port: 4200, open: true },
};
export const WEB_FIELDS: WebField[] = [
  { section: 'appearance', field: 'theme', label: 'Theme', kind: 'select', options: [['light', 'Light'], ['dark', 'Dark']] },
  { section: 'appearance', field: 'startPage', label: 'Start page', kind: 'select', options: [['overview', 'Overview'], ['now', 'Activity'], ['runs', 'Runs'], ['knowledge', 'Knowledge'], ['specs', 'Specs'], ['workflow', 'Workflow'], ['agent-memory', 'Agent + Memory'], ['memory', 'Memory'], ['skills', 'Skills'], ['settings', 'Settings']] },
  { section: 'refresh', field: 'intervalSeconds', label: 'Live refresh interval', kind: 'select', options: [[5, '5 seconds'], [15, '15 seconds'], [30, '30 seconds']] },
  { section: 'server', field: 'port', label: 'Server port', kind: 'number' },
  { section: 'server', field: 'open', label: 'Open dashboard on start', kind: 'checkbox' },
];
export const WORKFLOW_FIELDS: WorkflowToggle[] = [
  { name: 'specs', label: 'Specs + worker-specs' },
  { name: 'verify', label: 'Independent verification' },
];
export const PREFERENCE_BUDGET_FIELD = 'preferenceInjectionBudgetTokens';
export const MEMORY_AUTO_INJECT_FIELD = 'autoInject';
export const MEMORY_RECALL_FIELDS: RecallFieldSpec[] = [
  ['enabled', 'Automatically find saved information', 'checkbox', true],
  ['maxMemoriesPerEvent', 'Results per event', 'number', 5],
  ['maxTokensPerInjection', 'Content limit per event', 'number', 1500],
  ['maxTokensPerTask', 'Content limit per task', 'number', 4000],
  ['minRelevance', 'Minimum relevance', 'number', 0.12],
  ['strategy', 'Search method', 'select', 'lexical', [['lexical', 'By words'], ['semantic', 'By meaning'], ['hybrid', 'Combined']]],
  ['embeddingProvider', 'Meaning search provider', 'select', 'ollama', [['ollama', 'On this computer'], ['openai-compatible', 'External service']]],
  ['embeddingModel', 'Meaning search model', 'text', 'bge-m3'],
  ['candidateLimit', 'Candidates to compare', 'number', 20],
  ['minSimilarity', 'Minimum match score', 'decimal', 0.65],
  ['fusion', 'Result ranking method', 'select', 'rrf', [['rrf', 'Rank by position']]],
  ['timeoutMs', 'Search time limit (milliseconds)', 'number', 500],
  ['batchSize', 'Items per batch', 'number', 8],
  ['concurrency', 'Concurrent searches', 'number', 1],
];
export const MEMORY_RECALL_TRIGGERS = [
  'taskStart', 'taskResume', 'fileAccess', 'toolError', 'workflowTransition',
  'workerDispatch', 'implementationFailure', 'verificationFailure', 'contextCompaction',
];
export const MEMORY_RECALL_TRIGGER_LABELS: Record<string, string> = {
  taskStart: 'At task start',
  taskResume: 'When a task resumes',
  fileAccess: 'When a file is read',
  toolError: 'After a tool error',
  workflowTransition: 'When a workflow step changes',
  workerDispatch: 'When a worker is assigned',
  implementationFailure: 'After an implementation failure',
  verificationFailure: 'After a verification failure',
  contextCompaction: 'When conversation history is shortened',
};
export const LEARNING_REVIEW_AUTO_ACCEPT_FIELD = 'autoAccept';
export const PREFERENCE_BUDGET_PRESETS: Array<[number | '', string]> = [
  ['', 'Automatic (unset)'],
  [8192, 'Less (8192)'],
  [32768, 'Medium (32768)'],
  [65536, 'More (65536)'],
];
