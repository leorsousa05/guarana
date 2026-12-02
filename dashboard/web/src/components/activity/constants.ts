export const EVENT_LABELS: Record<string, string> = {
  tool: 'Tool call', session: 'Session', workflow: 'Workflow', todo: 'Todo',
  'advisor-dispatch': 'Advisor dispatch', 'advisor-execution': 'Advisor execution',
  'memory-injected': 'Memory injected', 'memory-session': 'Memory session',
  tokens: 'Token usage', 'telemetry-error': 'Telemetry error',
  'memory-error': 'Memory error', 'orchestrator-error': 'Orchestrator error',
  error: 'Error',
};

export const RUNNING_STATUSES = new Set(['busy', 'running']);
export const TERMINAL_STATUSES = new Set(['completed', 'idle', 'error', 'failed', 'cancelled']);
