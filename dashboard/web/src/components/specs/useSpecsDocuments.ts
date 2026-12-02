import { useEffect, useMemo, useState } from 'react';
import { buildGroups } from '../Documents.tsx';
import { fallbackTitle, flattenDocumentPaths } from './documents.ts';
import type { RequestFn } from './types.ts';

// Loads the document tree and each document's title (first Markdown heading, else its file name).
export function useSpecsDocuments(projectFetch: RequestFn) {
  const [tree, setTree] = useState<string[] | null>(null);
  const [treeError, setTreeError] = useState<string | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    projectFetch('/api/specs/tree')
      .then((response) => {
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        return response.json();
      })
      .then((json) => {
        if (!cancelled) {
          setTree(json.files || []);
          setTreeError(null);
        }
      }).catch((error) => {
        if (!cancelled) setTreeError(`Unable to load documents: ${error.message || error}`);
      });
    return () => { cancelled = true; };
  }, [projectFetch]);

  const docPaths = useMemo(() => flattenDocumentPaths(buildGroups(tree)), [tree]);
  useEffect(() => {
    let cancelled = false;
    const need = docPaths.filter((path) => !(path in titles));
    if (need.length === 0) return undefined;
    Promise.all(need.map(async (path): Promise<[string, string]> => {
      try {
        const response = await projectFetch(`/api/specs/file?path=${encodeURIComponent(path)}`);
        const text = response.ok ? await response.text() : '';
        const match = text.match(/^\s*#\s+(.+)$/m);
        return [path, match ? match[1].trim() : fallbackTitle(path)];
      } catch {
        return [path, fallbackTitle(path)];
      }
    })).then((entries) => {
      if (!cancelled) setTitles((current) => ({ ...current, ...Object.fromEntries(entries) }));
    });
    return () => { cancelled = true; };
  }, [docPaths, titles, projectFetch]);

  return { tree, treeError, titles };
}
