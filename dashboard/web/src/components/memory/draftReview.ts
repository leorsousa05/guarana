import type { DraftAction, ProjectFetch } from './memoryTypes.ts';
import { MEMORY_DRAFT_DISCARD_WARNING, MEMORY_PROJECT_TYPES } from './memoryConstants.ts';

export async function reviewMemoryDraft(id: string, action: DraftAction, projectFetch: ProjectFetch, targetType: string | undefined, confirmDiscard: (message: string) => boolean = (message) => globalThis.confirm(message)): Promise<boolean> {
  if (!id || !['confirm', 'discard'].includes(action)) throw new Error('Invalid memory draft review action');
  if (action === 'confirm' && !MEMORY_PROJECT_TYPES.includes(targetType as string))
    throw new Error('An explicit project memory type is required before confirming this draft');
  if (action === 'discard' && !confirmDiscard(MEMORY_DRAFT_DISCARD_WARNING)) return false;

  const response = await projectFetch('/api/memory/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, action, ...(action === 'confirm' ? { edits: { type: targetType } } : {}) }),
  });
  const result = await response.json();
  if (!response.ok || result?.error) throw new Error(result?.error || `${response.status} ${response.statusText}`);
  return true;
}
