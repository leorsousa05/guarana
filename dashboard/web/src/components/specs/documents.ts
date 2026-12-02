import { isSpecPath } from '../../lib/markdown.tsx';
import type { DocumentGroups } from './types.ts';

export const isDocPath = (rel: string) => isSpecPath(rel);

export const flattenDocumentPaths = (groups: DocumentGroups): string[] => groups.flatMap((group) => [
  ...group.items,
  ...flattenDocumentPaths(group.children),
]);

export function fallbackTitle(rel: string) {
  return (rel.split('/').pop() ?? '').replace(/\.md$/i, '');
}
