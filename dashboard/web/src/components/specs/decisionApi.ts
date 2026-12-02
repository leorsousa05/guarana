import type { DecisionOutcome, RequestFn } from './types.ts';

export async function postDecisionResolution(
  file: string,
  statement: string,
  outcome: DecisionOutcome,
  request: RequestFn = fetch,
) {
  const response = await request('/api/decisions/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file, statement, outcome }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `${response.status} ${response.statusText}`);
  return result;
}
