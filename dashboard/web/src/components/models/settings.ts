import { FIELDS, ROLES } from './constants.ts';
import type { ModelsSettings, Project, Role, RoleSettings, Source, Field } from './types.ts';

export function emptyProject(): Project {
  return { primary: {}, advisor: {} };
}

export function projectValues(settings: ModelsSettings | undefined): Project {
  const values = Object.fromEntries(ROLES.map(([role]) => [
    role,
    Object.fromEntries(FIELDS.map(([field]) => [field, settings?.[role]?.[field] || ''])),
  ])) as unknown as Project;
  if (Object.hasOwn(settings?.advisor || {}, 'enabled')) values.advisor.enabled = settings?.advisor?.enabled;
  return values;
}

export function settingsPayload(project: Partial<Project>) {
  const settings: ModelsSettings = {};
  for (const [role, values] of Object.entries(project) as [Role, RoleSettings][]) {
    const section = Object.fromEntries(Object.entries(values).filter(([field, value]) => field === 'enabled'
      ? typeof value === 'boolean'
      : typeof value === 'string' && value !== ''));
    if (Object.keys(section).length) settings[role] = section;
  }
  return { settings };
}

export function effectiveFieldValue(project: Partial<Project> | undefined, effective: ModelsSettings | undefined, role: Role, field: Field): string {
  const draft = project?.[role]?.[field];
  return typeof draft === 'string' && draft !== '' ? draft : effective?.[role]?.[field] || '';
}

export function fieldSource(project: Partial<Project> | undefined, globalSettings: ModelsSettings | undefined, role: Role, field: Field): Source {
  if (typeof project?.[role]?.[field] === 'string' && project[role][field] !== '') return 'project';
  return Object.hasOwn(globalSettings?.[role] || {}, field) ? 'global' : 'unset';
}

export function providerModelMismatch(project: Partial<Project> | undefined, globalSettings: ModelsSettings | undefined, role: Role): boolean {
  const projectProvider = project?.[role]?.provider;
  const globalProvider = globalSettings?.[role]?.provider || '';
  const globalModel = globalSettings?.[role]?.model || '';
  const projectModel = project?.[role]?.model;
  return Boolean(projectProvider
    && projectProvider !== globalProvider
    && globalModel
    && !(typeof projectModel === 'string' && projectModel !== ''));
}

export function hasProviderModelMismatch(project: Partial<Project> | undefined, globalSettings: ModelsSettings | undefined): boolean {
  return ROLES.some(([role]) => providerModelMismatch(project, globalSettings, role));
}

export function handleModelsSubmit(event: { preventDefault(): void }, project: Partial<Project> | undefined, globalSettings: ModelsSettings | undefined, onSubmit: (event: { preventDefault(): void }) => void): boolean {
  if (hasProviderModelMismatch(project, globalSettings)) {
    event.preventDefault();
    return false;
  }
  onSubmit(event);
  return true;
}

export function advisorCanEnable(project: Partial<Project> | undefined, effective: ModelsSettings | undefined): boolean {
  return Boolean(effectiveFieldValue(project, effective, 'advisor', 'provider')
    && effectiveFieldValue(project, effective, 'advisor', 'model'));
}

export function sourceLabel(source: Source) {
  return source === 'project' ? 'Project' : source === 'global' ? 'Global' : 'Not set';
}

