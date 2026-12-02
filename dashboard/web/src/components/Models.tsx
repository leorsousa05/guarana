import { useEffect, useRef, useState } from 'react';
import { useProjectFetch } from '../lib/projectApi.ts';
import { emptyProject, projectValues, settingsPayload, effectiveFieldValue } from './models/settings.ts';
import { catalogStateFromResponse, retryModelCatalog } from './models/catalog.ts';
import { createVariantLoader, fetchVariantSuggestions, loadConfiguredProjectVariants } from './models/variants.ts';
import { ModelsForm } from './models/ModelsForm.tsx';
import { MODELS_TITLE_CLASS } from './models/constants.ts';
import type { CatalogState, ChangeHandler, ModelsSettings, Project, Role, RoleSettings, SettingsBody, VariantMap } from './models/types.ts';

export { settingsPayload, effectiveFieldValue, fieldSource, providerModelMismatch, hasProviderModelMismatch, handleModelsSubmit, advisorCanEnable } from './models/settings.ts';
export { applyCatalogSelection, applyProviderSelection, commitProviderSearchSelection, commitCatalogModelSelection, commitManualModelId } from './models/selection.ts';
export { updateCatalogSearch, comboboxKeyAction } from './models/combobox.ts';
export { filterCatalogModels, filterCatalogProviders, catalogStateFromResponse, retryModelCatalog } from './models/catalog.ts';
export { loadConfiguredProjectVariants, fetchVariantSuggestions, createVariantLoader } from './models/variants.ts';
export { ModelsForm } from './models/ModelsForm.tsx';

export function Models() {
  const projectFetch = useProjectFetch();
  const [settings, setSettings] = useState<SettingsBody & { effective: ModelsSettings; global: ModelsSettings } | null>(null);
  const [project, setProject] = useState<Project>(emptyProject);
  const [catalog, setCatalog] = useState<CatalogState>({ status: 'loading', models: [] });
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [variants, setVariants] = useState<VariantMap>({});
  const variantLoader = useRef<ReturnType<typeof createVariantLoader> | null>(null);
  if (!variantLoader.current) variantLoader.current = createVariantLoader(setVariants, (provider, model) => fetchVariantSuggestions(provider, model, projectFetch));
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    projectFetch('/api/models')
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || `${response.status} ${response.statusText}`);
        if (!cancelled) {
          setSettings(body);
          setProject(projectValues(body.project));
        }
      })
      .catch((cause: Error) => {
        if (!cancelled) setLoadingError(cause.message);
      });

    return () => { cancelled = true; };
  }, [projectFetch]);

  useEffect(() => {
    let cancelled = false;
    projectFetch('/api/models/catalog')
      .then(async (response) => {
        const body = await response.json();
        return catalogStateFromResponse(response, body);
      })
      .catch((): CatalogState => ({ status: 'error', models: [], error: '' }))
      .then((result) => {
        if (!cancelled) setCatalog(result);
      });
    return () => { cancelled = true; };
  }, [projectFetch, catalogAttempt]);

  const loadVariants = variantLoader.current!;
  useEffect(() => {
    if (settings) loadConfiguredProjectVariants(settings.effective, loadVariants);
  }, [settings, loadVariants]);

  const change: ChangeHandler = (role, field, value) => {
    setProject((current) => ({ ...current, [role]: { ...current[role], [field]: value } as RoleSettings }));
    setError(null);
    setNotice(null);
  };

  const selectModel = (role: Role, value: string) => {
    if (!value) return;
    try {
      const [provider, model]: unknown[] = JSON.parse(value);
      if (typeof provider === 'string' && typeof model === 'string') loadVariants(role, provider, model);
    } catch { /* malformed selection does not affect manual settings */ }
  };

  const submit = async (event: { preventDefault(): void }) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await projectFetch('/api/models', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settingsPayload(project)),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || `${response.status} ${response.statusText}`);
      setSettings(body);
      setProject(projectValues(body.project));
       setNotice('Project model settings saved and managed profiles refreshed. Existing OpenCode session selections are unchanged.');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (loadingError) {
    return (
      <section id="models" className="min-w-0 max-w-full [overflow-wrap:anywhere] [&_*]:min-w-0 [&_fieldset:disabled]:opacity-[0.72] [&_fieldset:disabled_button]:cursor-wait" aria-label="Models">
        <h2 className={MODELS_TITLE_CLASS}>Models</h2>
        <p className="my-[0.5rem] [overflow-wrap:anywhere] text-[0.82rem] text-[color:var(--guarana)]" role="alert">Unable to load model settings: {loadingError}</p>
      </section>
    );
  }
  if (!settings) return <p className="opacity-60" role="status">loading model settings…</p>;
  return (
    <ModelsForm
      project={project}
      globalSettings={settings.global}
      effective={settings.effective}
      onChange={change}
      onSubmit={submit}
      saving={saving}
      error={error}
      notice={notice}
      catalog={catalog}
      variants={variants}
      onSelectModel={selectModel}
       onRequestVariants={(role) => loadVariants(role, effectiveFieldValue(project, settings.global, role, 'provider'), effectiveFieldValue(project, settings.global, role, 'model'))}
      onRetryCatalog={() => retryModelCatalog(setCatalog, setCatalogAttempt)}
    />
  );
}
