import { createContext, useCallback, useContext } from 'react';

export interface ProjectSummary {
  id: string;
  [key: string]: unknown;
}

export interface ProjectsResponse {
  projects?: ProjectSummary[];
  currentProjectId?: string | null;
}

export interface ProjectSelection {
  projectId: string | null | undefined;
  stale: boolean;
}

export const ProjectIdContext = createContext<string | null>(null);
export const PROJECT_STORAGE_KEY = 'guarana.dashboard.projectId';

export function projectApiUrl(input: string, projectId?: string | null): string {
  if (!projectId || typeof input !== 'string') return input;
  const url = new URL(input, 'http://guarana.local');
  if (!url.pathname.startsWith('/api/') || url.pathname === '/api/projects' || url.pathname.startsWith('/api/projects/')) return input;
  url.searchParams.set('projectId', projectId);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function projectFetch(input: string, projectId?: string | null, options?: RequestInit): Promise<Response> {
  return globalThis.fetch(projectApiUrl(input, projectId), options);
}

export function useProjectFetch() {
  const projectId = useContext(ProjectIdContext);
  return useCallback(
    (input: string, options?: RequestInit) => projectFetch(input, projectId, options),
    [projectId],
  );
}

export function resolveProjectSelection(
  projectsResponse: ProjectsResponse | null | undefined,
  savedId: string | null | undefined,
): ProjectSelection {
  const projects = Array.isArray(projectsResponse?.projects) ? projectsResponse.projects : [];
  const currentProjectId = projectsResponse?.currentProjectId;
  if (savedId && projects.some((project) => project.id === savedId)) {
    return { projectId: savedId, stale: false };
  }
  return {
    projectId: currentProjectId,
    stale: Boolean(savedId && savedId !== currentProjectId),
  };
}

export function readSavedProjectId(storage?: Storage | null): string | null {
  try {
    return (storage ?? globalThis.localStorage)?.getItem(PROJECT_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function saveProjectId(projectId: string, storage?: Storage | null): void {
  try {
    (storage ?? globalThis.localStorage)?.setItem(PROJECT_STORAGE_KEY, projectId);
  } catch {
    /* selection still applies for this page session */
  }
}

export async function addCurrentProject(request: typeof fetch = fetch): Promise<ProjectSummary> {
  const response = await request('/api/projects', { method: 'POST' });
  const body = (await response.json()) as { project: ProjectSummary; error?: string };
  if (!response.ok) throw new Error(body?.error || `${response.status} ${response.statusText}`);
  return body.project;
}

export async function removeRegisteredProject(
  projectId: string,
  request: typeof fetch = fetch,
): Promise<Record<string, unknown>> {
  const response = await request(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' });
  const body = (await response.json()) as Record<string, unknown> & { error?: string };
  if (!response.ok) throw new Error(body?.error || `${response.status} ${response.statusText}`);
  return body;
}
