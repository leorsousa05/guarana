import { useState } from 'react';
import { FIELDS, MODELS_TITLE_CLASS, ROLES } from './constants.ts';
import { validCatalogModels, filterCatalogProviders, filterCatalogModels, catalogMessage, modelChoiceValue } from './catalog.ts';
import { updateCatalogSearch, comboboxKeyAction, optionId } from './combobox.ts';
import { commitProviderSearchSelection, commitCatalogModelSelection, commitManualModelId } from './selection.ts';
import { effectiveFieldValue, fieldSource, providerModelMismatch, hasProviderModelMismatch, handleModelsSubmit, advisorCanEnable, sourceLabel } from './settings.ts';
import type { CatalogState, ChangeHandler, Field, ModelsSettings, Project, Role, SettingField, SettingValue, VariantMap, VariantState } from './types.ts';

const MODEL_INPUT_CLASS = 'w-full min-w-0 max-w-full min-h-[2.85rem] border border-[color:var(--hairline)] border-b-2 border-b-ink bg-[color:var(--aril)] text-ink px-[0.65rem] py-[0.6rem] font-mono text-[0.85rem] leading-[normal] placeholder:text-ink placeholder:opacity-[0.55]';
const FIELD_LABEL_CLASS = 'font-display font-semibold text-[0.82rem] leading-[normal]';
const CATALOG_FIELD_CLASS = 'flex flex-col min-w-0 gap-[0.25rem] mb-[0.6rem] [&>small]:min-h-0 [&>small]:text-[0.64rem] [&>small]:opacity-[0.75] [&>small]:[overflow-wrap:anywhere]';
const MODEL_FIELD_CLASS = 'flex flex-col min-w-0 gap-[0.35rem]';
const OPTION_LIST_CLASS = 'relative z-2 list-none m-0 mt-[-0.35rem] p-0 max-h-[12rem] overflow-auto border border-ink bg-[color:var(--aril)] [&_small]:[overflow-wrap:anywhere] [&_small]:font-mono [&_small]:text-[0.7rem] [&_small]:leading-[normal] [&_small]:opacity-[0.75]';
const OPTION_BUTTON_CLASS = 'flex flex-col items-start gap-[0.1rem] w-full border-0 border-b border-[color:var(--hairline)] bg-transparent text-ink text-left py-[0.55rem] px-[0.6rem] font-display font-medium text-[0.82rem] leading-[normal] cursor-pointer [overflow-wrap:anywhere] hover:bg-hover hover:shadow-[inset_3px_0_var(--guarana)] aria-selected:bg-hover aria-selected:shadow-[inset_3px_0_var(--guarana)]';
const INHERIT_BASE_CLASS = 'self-start border-0 border-b border-ink bg-transparent py-[0.15rem] px-0 font-display text-[0.72rem] leading-[normal] text-left cursor-pointer hover:text-[color:var(--guarana)] hover:border-b-[color:var(--guarana)] focus-visible:outline-offset-[3px]!';
const LOOKUP_CLASS = 'w-auto min-w-0 max-w-full self-start border-0 border-b border-ink bg-transparent text-ink py-[0.15rem] px-0 font-display font-semibold text-[0.72rem] leading-[normal] cursor-pointer enabled:hover:text-[color:var(--guarana)] enabled:hover:border-b-[color:var(--guarana)] disabled:cursor-not-allowed disabled:opacity-50';
const SPINNER_CLASS = 'flex-[0_0_0.8rem] w-[0.8rem] h-[0.8rem] border-2 border-[color:var(--hairline)] border-t-[color:var(--guarana)] !rounded-[50%] animate-[models-variant-spin_0.8s_linear_infinite] motion-reduce:animate-none';
const SOURCE_LABEL_CLASS = 'pl-[0.38rem] border-l border-[color:var(--hairline)] text-ink opacity-[0.68] font-mono font-semibold text-[0.57rem] leading-[normal] tracking-[0.04em] uppercase';
const ROLE_KIND_CLASS = 'pl-[0.55rem] border-l border-[color:var(--hairline)] text-ink opacity-[0.68] font-mono font-semibold text-[0.58rem] leading-[normal] tracking-[0.04em] uppercase';
const READOUT_CLASS = 'grid grid-cols-[repeat(3,minmax(0,1fr))] gap-[0.35rem] mt-0 mb-[0.65rem] border-t border-b border-[color:var(--hairline)] py-[0.4rem] [@media(max-width:375px)]:grid-cols-[minmax(0,1fr)] [&>div]:min-w-0 [&_dt]:text-ink [&_dt]:font-mono [&_dt]:text-[0.56rem] [&_dt]:leading-[normal] [&_dt]:uppercase [&_dt]:opacity-[0.68] [&_dd]:grid [&_dd]:gap-[0.1rem] [&_dd]:mt-[0.12rem] [&_dd]:mb-0 [&_dd]:mx-0 [&_dd]:font-mono [&_dd]:text-[0.68rem] [&_dd]:font-semibold [&_dd]:leading-[1.35] [&_dd]:[overflow-wrap:anywhere] [&_dd_span]:font-mono [&_dd_span]:text-[0.56rem] [&_dd_span]:leading-[normal] [&_dd_span]:uppercase';
const DISCOVERY_CLASS = 'grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-[0.65rem] items-start [@media(max-width:600px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:600px)]:gap-[0.4rem]';
const FIELDS_CLASS = 'grid grid-cols-[minmax(0,1fr)] gap-[0.65rem] border-t border-[color:var(--hairline)] pt-[0.75rem]';
const FEEDBACK_CLASS = 'my-[0.5rem] [overflow-wrap:anywhere] text-[0.82rem]';
const FEEDBACK_TONE: Record<string, string> = {
  error: 'text-[color:var(--guarana)]',
  success: 'text-[color:var(--leaf)]',
};

function inheritButtonClass(manual = false, extra = '') {
  const tone = manual ? 'text-[color:var(--guarana)] font-bold' : 'text-ink font-medium';
  return `${INHERIT_BASE_CLASS} ${tone}${extra ? ` ${extra}` : ''}`;
}

const SOURCE_BASE_CLASS = 'flex flex-wrap items-baseline gap-[0.2rem_0.4rem] min-h-[1em] text-[0.65rem] [overflow-wrap:anywhere] [&_code]:[overflow-wrap:anywhere] [&_code]:font-mono [&_code]:text-[0.68rem]';

function sourceClass(source: string) {
  return `${SOURCE_BASE_CLASS} ${source === 'unset' ? 'opacity-[0.68]' : 'opacity-[0.82]'}`;
}

const CATALOG_STATUS_BASE_CLASS = 'flex-[1_1_24rem] m-0 border-t border-b border-[color:var(--hairline)] py-[0.5rem] text-[0.75rem] [overflow-wrap:anywhere]';

function catalogStatusClass(loading: boolean) {
  return loading
    ? `${CATALOG_STATUS_BASE_CLASS} flex items-center gap-[0.45rem] text-[color:var(--amber)] font-semibold`
    : `${CATALOG_STATUS_BASE_CLASS} text-[color:var(--leaf)]`;
}

function variantStatusClass(loading: boolean) {
  return `text-[0.7rem] [overflow-wrap:anywhere]${loading ? ' flex items-center gap-[0.45rem] text-[color:var(--amber)] font-semibold' : ''}`;
}

const MODELS_SECTION_BASE_CLASS = 'm-0 mb-[0.9rem] min-w-0 pt-[0.65rem] pb-0 pr-0 [&_legend]:flex [&_legend]:items-baseline [&_legend]:flex-wrap [&_legend]:gap-[0.3rem_0.65rem] [&_legend]:py-0 [&_legend]:pl-0 [&_legend]:pr-[0.6rem] [&_legend]:font-display [&_legend]:font-bold [&_legend]:text-[1.15rem] [&_legend]:leading-[normal] [&_legend]:tracking-[-0.025em]';

function roleSectionClass(role: Role) {
  if (role === 'primary') return `${MODELS_SECTION_BASE_CLASS} pl-0 border-x-0 border-b-0 border-t-[3px] border-t-ink`;
  return `${MODELS_SECTION_BASE_CLASS} pl-[0.9rem] border-r-0 border-b-0 border-t border-t-[color:var(--global-accent)] border-l border-l-[color:var(--hairline)] [@media(max-width:600px)]:border-t-2`;
}

const MODELS_SAVE_CLASS = 'min-h-[2.5rem] border border-[color:var(--guarana)] bg-[color:var(--guarana)] text-[color:var(--aril)] px-[0.9rem] py-[0.45rem] font-display font-semibold text-[0.82rem] leading-[normal] cursor-pointer enabled:hover:bg-ink enabled:hover:border-ink disabled:cursor-wait disabled:opacity-[0.55]';

type ModelsFormProps = {
  project: Project;
  globalSettings?: ModelsSettings;
  effective?: ModelsSettings;
  onChange: ChangeHandler;
  onSubmit: (event: { preventDefault(): void }) => void;
  saving: boolean;
  error?: string | null;
  notice?: string | null;
  catalog?: CatalogState;
  variants?: VariantMap;
  onSelectModel?: (role: Role, value: string) => void;
  onRequestVariants?: (role: Role) => void;
  onRetryCatalog?: () => void;
};

export function ModelsForm({
  project,
  globalSettings,
  effective,
  onChange,
  onSubmit,
  saving,
  error,
  notice,
  catalog = { status: 'empty', models: [] },
  variants = {},
  onSelectModel = () => {},
  onRequestVariants = () => {},
  onRetryCatalog = () => {},
}: ModelsFormProps) {
  const [searches, setSearches] = useState<Partial<Record<Role, string>>>({ primary: project?.primary?.model || '', advisor: project?.advisor?.model || '' });
  const [providerSearches, setProviderSearches] = useState<Partial<Record<Role, string>>>({ primary: project?.primary?.provider || '', advisor: project?.advisor?.provider || '' });
  const [active, setActive] = useState<Record<string, number | undefined>>({});
  const [variantOpen, setVariantOpen] = useState<Partial<Record<Role, boolean>>>({});
  const [variantActive, setVariantActive] = useState<Record<Role, number>>({} as Record<Role, number>);
  const models = validCatalogModels(catalog.models);
  const message = catalogMessage(catalog, models);
  const catalogLoading = catalog?.status === 'loading';
  const connectedProviders = filterCatalogProviders(models, '');
  const baseSettings = globalSettings || effective || {};
  const setFieldValue = (role: Role, field: SettingField, value: SettingValue) => onChange(role, field, value);
  const acceptProvider = (role: Role, provider: string) => commitProviderSearchSelection(
    role, provider, project, baseSettings, setFieldValue, setSearches, setProviderSearches,
  );
  const acceptModel = (role: Role, provider: string, model: string) => commitCatalogModelSelection(
    role, provider, model, project, baseSettings, setFieldValue, setProviderSearches, setSearches, onSelectModel,
  );
  const restoreGlobal = (role: Role, field: Field) => {
    setFieldValue(role, field, undefined);
    if (field === 'provider') {
      setFieldValue(role, 'model', '');
      setFieldValue(role, 'variant', '');
      setProviderSearches((state) => ({ ...state, [role]: '' }));
      setSearches((state) => ({ ...state, [role]: '' }));
    } else if (field === 'model') {
      setSearches((state) => ({ ...state, [role]: '' }));
    }
  };
  return (
    <section id="models" className="min-w-0 max-w-full [overflow-wrap:anywhere] [&_*]:min-w-0 [&_fieldset:disabled]:opacity-[0.72] [&_fieldset:disabled_button]:cursor-wait" aria-label="Models">
      <h2 className={MODELS_TITLE_CLASS}>Models</h2>
      <p className="max-w-[76ch] mt-0 mb-[0.7rem] text-[0.8rem] leading-[1.45]">Project defaults for Guarana profiles; running OpenCode sessions are unchanged. Credentials stay OpenCode-managed.</p>
      <p className="max-w-[76ch] mt-0 mb-[0.8rem] border-l-2 border-l-[color:var(--guarana)] px-[0.6rem] py-[0.35rem] text-[0.72rem] [&_strong:first-child]:text-[color:var(--guarana)] [&_strong:last-of-type]:text-[color:var(--global-accent)]"><strong>Primary</strong> sets project profile defaults. <strong>Advisor</strong> is optional and read-only. Effective values are shown separately from project edits below.</p>
      <div className="flex items-center flex-wrap gap-[0.5rem_1rem] mb-[0.9rem]">
        <p id="models-catalog-status" className={catalogStatusClass(catalogLoading)} role="status" aria-live="polite" aria-busy={catalogLoading || undefined}>
          {catalogLoading && <span className={SPINNER_CLASS} aria-hidden="true" />}
          {message}
        </p>
        {catalog?.status === 'error' && <button type="button" className={`${inheritButtonClass()} flex-none`} aria-label="Retry OpenCode model discovery" onClick={onRetryCatalog}>Retry discovery</button>}
      </div>
      <form className="max-w-[76rem] min-w-0" onSubmit={(event) => handleModelsSubmit(event, project, baseSettings, onSubmit)}>
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] items-start gap-[clamp(1rem,2.5vw,2rem)] [@media(max-width:600px)]:grid-cols-[minmax(0,1fr)] [@media(max-width:600px)]:gap-[0.25rem]">{ROLES.map(([role, title]) => {
          const provider = effectiveFieldValue(project, baseSettings, role, 'provider');
          const model = effectiveFieldValue(project, baseSettings, role, 'model');
          const providerSource = fieldSource(project, baseSettings, role, 'provider');
          const modelSource = fieldSource(project, baseSettings, role, 'model');
          const variantSource = fieldSource(project, baseSettings, role, 'variant');
          const modelMismatch = providerModelMismatch(project, baseSettings, role);
          const providerOptions = filterCatalogProviders(models, providerSearches[role] || '');
          const filteredModels = filterCatalogModels(models.filter((entry) => !provider || entry.provider.id === provider), searches[role]);
          const storedVariantState = variants[role];
          const variantState: VariantState = storedVariantState?.provider === provider && storedVariantState?.model === model
            ? storedVariantState
            : { status: 'idle', values: [] };
          const currentVariant = project?.[role]?.variant || '';
          const resolvedVariant = effectiveFieldValue(project, baseSettings, role, 'variant');
          const variantValues = [...new Set(variantState.values || [])];
          const providerOpen = active[`${role}-provider`] !== undefined;
          const modelOpen = active[`${role}-model`] !== undefined;
          const matchingVariants = variantValues.filter((value) => value.toLowerCase().includes(currentVariant.toLowerCase()));
          const variantMessage = variantState.status === 'loading'
            ? `Loading ${title} variants for ${provider}/${model}. Manual entry works; blank uses model default.`
            : variantOpen[role]
            ? `${matchingVariants.length ? `${matchingVariants.length} match${matchingVariants.length === 1 ? '' : 'es'}.` : 'No matches. Your manually typed value will be kept.'}${variantState.status === 'error' ? variantState.error ? ` Suggestions unavailable: ${variantState.error} Manual entry works; blank uses model default.` : ' Suggestions unavailable. Manual entry works; blank uses model default.' : !matchingVariants.length ? ' Blank uses model default.' : ''}`
            : variantState.status === 'error'
              ? variantState.error
                ? `Suggestions unavailable: ${variantState.error} Manual entry works; blank uses model default.`
                : 'Suggestions unavailable. Manual entry works; blank uses model default.'
              : variantState.status === 'ready'
                ? `${variantValues.length} suggestion${variantValues.length === 1 ? '' : 's'} available. Blank uses model default.`
                : 'Choose a model to load suggestions.';
          return (
            <fieldset className={roleSectionClass(role)} key={role} disabled={saving}>
              <legend><span>{title}</span><small className={ROLE_KIND_CLASS}>{role === 'primary' ? 'Project default' : 'Optional · read-only'}</small></legend>
              <p className="max-w-[38ch] mt-[-0.1rem] mb-[0.75rem] text-[0.72rem] opacity-[0.72]">{role === 'primary' ? 'Used by Guarana project profiles.' : 'A read-only second opinion.'}</p>
              <dl className={`${READOUT_CLASS} ${role === 'advisor' ? '[&_dd_span]:text-[color:var(--global-accent)]' : '[&_dd_span]:text-[color:var(--leaf)]'}`} aria-label={`${title} effective configuration`}>
                <div><dt>Effective provider</dt><dd>{provider || 'Not configured'} <span>{sourceLabel(providerSource)}</span></dd></div>
                <div><dt>Effective model</dt><dd>{model || 'Not configured'} <span>{sourceLabel(modelSource)}</span></dd></div>
                <div><dt>Effective variant</dt><dd>{resolvedVariant || 'Model default'} <span>{resolvedVariant ? sourceLabel(variantSource) : 'Blank'}</span></dd></div>
              </dl>
              <p className="mt-0 mb-[0.65rem] text-ink text-[0.65rem] leading-[1.4] opacity-[0.7]">Project edits below are explicit. Typing in search does not change a selected ID; use a catalog result or “Use this ID” to commit it.</p>
              {role === 'advisor' && (() => {
                const enabledSource = typeof project?.advisor?.enabled === 'boolean' ? 'project' : Object.hasOwn(baseSettings?.advisor || {}, 'enabled') ? 'global' : 'unset';
                const enabled = typeof project?.advisor?.enabled === 'boolean' ? project.advisor.enabled : baseSettings?.advisor?.enabled === true;
                const configured = advisorCanEnable(project, baseSettings);
                return <div className="flex items-center flex-wrap gap-[0.4rem_0.7rem] mt-0 mb-[0.65rem] pb-[0.55rem] border-b border-[color:var(--hairline)] [&_label]:inline-flex [&_label]:items-center [&_label]:gap-[0.45rem] [&_label]:font-display [&_label]:font-semibold [&_label]:text-[0.8rem] [&_label]:leading-[normal] [&_label]:cursor-pointer [&_input]:w-4 [&_input]:h-4 [&_input]:accent-[color:var(--guarana)] [&_input:focus-visible]:outline-offset-[3px]! [&_input:disabled]:cursor-not-allowed">
                  <label><input type="checkbox" aria-label="Advisor consultations" checked={enabled} disabled={!enabled && !configured} onChange={(event) => onChange('advisor', 'enabled', event.target.checked)} /> Enable Advisor</label>
                  <small className={sourceClass(enabledSource)}>{enabledSource === 'unset' ? 'Default · Off' : `${sourceLabel(enabledSource)} · ${enabled ? 'On' : 'Off'}`}</small>
                  {typeof project?.advisor?.enabled === 'boolean' && <button type="button" className={inheritButtonClass()} onClick={() => onChange('advisor', 'enabled', undefined)}>Use global setting</button>}
                </div>;
              })()}
              <div className={DISCOVERY_CLASS}>
                <div className={CATALOG_FIELD_CLASS}>
                <label className={FIELD_LABEL_CLASS} htmlFor={`model-${role}-provider-search`}>Provider</label>
                <input id={`model-${role}-provider-search`} type="search" role="combobox" aria-label={`${title} provider search`} aria-expanded={providerOpen} aria-controls={providerOpen ? `model-${role}-providers` : undefined} aria-activedescendant={(active[`${role}-provider`] ?? -1) >= 0 ? optionId(role, 'provider', active[`${role}-provider`]!) : undefined} aria-autocomplete="list" value={providerSearches[role] || ''} placeholder="Search provider name or ID" onFocus={() => setActive((a) => ({ ...a, [`${role}-provider`]: -1 }))} onChange={(event) => updateCatalogSearch(event, role, 'provider', setProviderSearches, setActive)} onKeyDown={(event) => { const action = comboboxKeyAction(event.key, active[`${role}-provider`] ?? -1, providerOptions.length); if (!action) return; event.preventDefault(); if (action.close) setActive((a) => { const next = { ...a }; delete next[`${role}-provider`]; return next; }); else if (action.select !== undefined) { acceptProvider(role, providerOptions[action.select].id); setActive((a) => ({ ...a, [`${role}-provider`]: undefined })); } else setActive((a) => ({ ...a, [`${role}-provider`]: action.activeIndex })); }} className={MODEL_INPUT_CLASS} />
                {providerOpen && <ul id={`model-${role}-providers`} className={OPTION_LIST_CLASS} role="listbox">{providerOptions.map((option, index) => <li key={option.id}><button id={optionId(role, 'provider', index)} type="button" role="option" aria-selected={active[`${role}-provider`] === index} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => { acceptProvider(role, option.id); setActive((a) => ({ ...a, [`${role}-provider`]: undefined })); }} className={OPTION_BUTTON_CLASS}>{option.name || option.id} <small>{option.id}</small></button></li>)}</ul>}
                  {providerOpen && <small className="min-h-[1.5em] text-[color:var(--leaf)]" role="status" aria-live="polite">{providerOptions.length ? `${providerOptions.length} connected provider${providerOptions.length === 1 ? '' : 's'} found.` : 'No connected match. Enter a provider ID and confirm it below.'}</small>}
                  {!providerOpen && <small className="text-ink">{connectedProviders.length} connected · Search name or ID</small>}
                  <small className={sourceClass(providerSource)}><code>{provider || 'Not configured'}</code><span className={SOURCE_LABEL_CLASS}>{sourceLabel(providerSource)}</span></small>
                  {providerSource === 'global' && <button type="button" className={inheritButtonClass()} onClick={() => { setFieldValue(role, 'provider', provider); setProviderSearches((state) => ({ ...state, [role]: provider })); }}>Override global provider</button>}
                  {project?.[role]?.provider && <button type="button" className={inheritButtonClass()} onClick={() => restoreGlobal(role, 'provider')}>{Object.hasOwn(baseSettings?.[role] || {}, 'provider') ? 'Use global provider' : 'Clear project override'}</button>}
                  {!!providerSearches[role]?.trim() && <button type="button" className={inheritButtonClass(true)} onClick={() => acceptProvider(role, providerSearches[role]!.trim())}>Use this ID</button>}
                </div>
                <div className={CATALOG_FIELD_CLASS}>
                <label className={FIELD_LABEL_CLASS} htmlFor={`model-${role}-search`}>Model</label>
                <input id={`model-${role}-search`} role="combobox" aria-label={`${title} model search`} aria-expanded={modelOpen} aria-controls={modelOpen ? `model-${role}-options` : undefined} aria-activedescendant={(active[`${role}-model`] ?? -1) >= 0 ? optionId(role, 'model', active[`${role}-model`]!) : undefined} aria-autocomplete="list" type="search" value={searches[role] || ''} placeholder="Search model name or ID" onFocus={() => setActive((a) => ({ ...a, [`${role}-model`]: -1 }))} onChange={(event) => updateCatalogSearch(event, role, 'model', setSearches, setActive)} onKeyDown={(event) => { const action = comboboxKeyAction(event.key, active[`${role}-model`] ?? -1, filteredModels.length); if (!action) return; event.preventDefault(); if (action.close) setActive((a) => { const next = { ...a }; delete next[`${role}-model`]; return next; }); else if (action.select !== undefined) { const entry = filteredModels[action.select]; acceptModel(role, entry.provider.id, entry.model.id); setActive((a) => ({ ...a, [`${role}-model`]: undefined })); } else setActive((a) => ({ ...a, [`${role}-model`]: action.activeIndex })); }} className={MODEL_INPUT_CLASS} />
                {modelOpen && <ul id={`model-${role}-options`} className={OPTION_LIST_CLASS} role="listbox">{filteredModels.map((entry, index) => <li key={modelChoiceValue(entry)}><button id={optionId(role, 'model', index)} type="button" role="option" aria-selected={active[`${role}-model`] === index} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => { acceptModel(role, entry.provider.id, entry.model.id); setActive((a) => ({ ...a, [`${role}-model`]: undefined })); }} className={OPTION_BUTTON_CLASS}>{entry.model.name || entry.model.id} <small>{entry.model.id}</small></button></li>)}</ul>}
                  {modelOpen && <small className="min-h-[1.5em] text-[color:var(--leaf)]" role="status" aria-live="polite">{filteredModels.length ? `${filteredModels.length} model${filteredModels.length === 1 ? '' : 's'} found${provider ? ` for ${provider}` : ''}.` : 'No catalog match. Enter a model ID and confirm it below.'}</small>}
                  {!modelOpen && <small className="text-ink">{provider ? `${provider} · Search model name or ID` : 'Search model name or ID'}</small>}
                  <small className={sourceClass(modelSource)}><code>{model || 'Not configured'}</code><span className={SOURCE_LABEL_CLASS}>{sourceLabel(modelSource)}</span></small>
                  {modelMismatch && <small className="text-[color:var(--amber)] text-[0.7rem] leading-[1.45] [overflow-wrap:anywhere]" role="alert">The inherited global model belongs to {baseSettings?.[role]?.provider || 'a different provider'}. Choose or enter a model for this provider before saving.</small>}
                  {modelSource === 'global' && <button type="button" className={inheritButtonClass()} onClick={() => { setFieldValue(role, 'model', model); setSearches((state) => ({ ...state, [role]: model })); }}>Override global model</button>}
                  {project?.[role]?.model && <button type="button" className={inheritButtonClass()} onClick={() => restoreGlobal(role, 'model')}>{Object.hasOwn(baseSettings?.[role] || {}, 'model') ? 'Use global model' : 'Clear project override'}</button>}
                  {!!searches[role]?.trim() && <button type="button" className={inheritButtonClass(true)} onClick={() => commitManualModelId(role, searches[role], model, setFieldValue, setSearches)}>Use this ID</button>}
                </div>
              </div>
              <div className={FIELDS_CLASS}>
                {FIELDS.map(([field]) => {
                  if (field !== 'variant') return null;
                  const id = `model-${role}-${field}`;
                  const source = variantSource;
                  return (
                    <div className={MODEL_FIELD_CLASS} key={field}>
                      <label className={FIELD_LABEL_CLASS} htmlFor={id}>Model variant</label>
                      {field === 'variant' ? <>
                      <input id={id} name={`${role}.${field}`} type="text" autoComplete="off" role="combobox" aria-expanded={!!variantOpen[role]} aria-controls={variantOpen[role] ? `${id}-suggestions` : undefined} aria-activedescendant={variantActive[role] >= 0 ? `${id}-option-${variantActive[role]}` : undefined} aria-autocomplete="list" value={currentVariant} placeholder="Search or type a variant" onFocus={() => { setVariantOpen((state) => ({ ...state, [role]: true })); setVariantActive((state) => ({ ...state, [role]: -1 })); }} onBlur={() => { setVariantOpen((state) => ({ ...state, [role]: false })); setVariantActive((state) => ({ ...state, [role]: -1 })); }} onChange={(event) => { onChange(role, 'variant', event.target.value); setVariantOpen((state) => ({ ...state, [role]: true })); setVariantActive((state) => ({ ...state, [role]: -1 })); }} onKeyDown={(event) => { const index = variantActive[role] ?? -1; let next; if (event.key === 'ArrowDown') next = matchingVariants.length ? (index + 1) % matchingVariants.length : -1; else if (event.key === 'ArrowUp') next = matchingVariants.length ? (index < 0 ? matchingVariants.length - 1 : (index - 1 + matchingVariants.length) % matchingVariants.length) : -1; else if (event.key === 'Escape') { event.preventDefault(); setVariantOpen((state) => ({ ...state, [role]: false })); setVariantActive((state) => ({ ...state, [role]: -1 })); return; } else if (event.key === 'Enter' && index >= 0 && index < matchingVariants.length) { event.preventDefault(); onChange(role, 'variant', matchingVariants[index]); setVariantOpen((state) => ({ ...state, [role]: false })); setVariantActive((state) => ({ ...state, [role]: -1 })); return; } else return; event.preventDefault(); setVariantOpen((state) => ({ ...state, [role]: true })); setVariantActive((state) => ({ ...state, [role]: next })); }} aria-label={`${title} variant`} aria-describedby={`${id}-source ${id}-status`} className={MODEL_INPUT_CLASS} />
                      {variantOpen[role] && <ul id={`${id}-suggestions`} className={`${OPTION_LIST_CLASS} mt-0!`} role="listbox">{matchingVariants.map((variant, index) => <li key={variant}><button id={`${id}-option-${index}`} type="button" role="option" aria-selected={variantActive[role] === index} tabIndex={-1} onMouseDown={(event) => event.preventDefault()} onClick={() => { onChange(role, 'variant', variant); setVariantOpen((state) => ({ ...state, [role]: false })); setVariantActive((state) => ({ ...state, [role]: -1 })); }} className={OPTION_BUTTON_CLASS}>{variant}</button></li>)}</ul>}
                      <div className="flex items-baseline flex-wrap gap-[0.4rem_0.75rem]">
                        <button type="button" className={LOOKUP_CLASS} onClick={() => onRequestVariants(role)} disabled={!provider || !model || variantState.status === 'loading'}>{variantState.status === 'ready' ? 'Refresh suggestions' : 'Load suggestions'}</button>
                        <small id={`${id}-status`} className={variantStatusClass(variantState.status === 'loading')} role="status" aria-live="polite" aria-busy={variantState.status === 'loading' || undefined}>
                          {variantState.status === 'loading' && <span className={SPINNER_CLASS} aria-hidden="true" />}
                          {variantMessage}
                        </small>
                      </div>
                      </> : <input
                        id={id}
                        name={`${role}.${field}`}
                        type="text"
                        autoComplete="off"
                        value={project?.[role]?.[field] || ''}
                        onChange={(event) => onChange(role, field, event.target.value)}
                        aria-describedby={`${id}-source`}
                        className={MODEL_INPUT_CLASS}
                      />}
                      <small id={`${id}-source`} className={sourceClass(source)}>{resolvedVariant ? <><code>{resolvedVariant}</code><span className={SOURCE_LABEL_CLASS}>{sourceLabel(source)}</span></> : 'Model default · blank'}</small>
                      {source === 'global' && resolvedVariant && <button type="button" className={inheritButtonClass()} onClick={() => onChange(role, 'variant', resolvedVariant)}>Override global variant</button>}
                      {project?.[role]?.variant && <button type="button" className={inheritButtonClass()} onClick={() => onChange(role, 'variant', undefined)}>{Object.hasOwn(baseSettings?.[role] || {}, 'variant') ? 'Use global variant' : 'Clear project override'}</button>}
                      </div>
                  );
                })}
              </div>
            </fieldset>
          );
        })}</div>
        {error && <p className={`${FEEDBACK_CLASS} ${FEEDBACK_TONE.error}`} role="alert">{error}</p>}
        {notice && <p className={`${FEEDBACK_CLASS} ${FEEDBACK_TONE.success}`} role="status">{notice}</p>}
        <p className="max-w-[70ch] mt-[0.65rem] mb-[0.45rem] pt-[0.55rem] border-t border-[color:var(--hairline)] text-[0.69rem] leading-[1.45] [overflow-wrap:anywhere]">Applies to this project’s model settings and managed profiles. Running OpenCode sessions stay unchanged.</p>
        {saving && <p className={FEEDBACK_CLASS} role="status" aria-live="polite">Saving project settings and refreshing managed profiles… Editing is paused until the save finishes.</p>}
        <button className={MODELS_SAVE_CLASS} type="submit" disabled={saving || hasProviderModelMismatch(project, baseSettings)}>
          {saving ? 'Saving…' : 'Save project models'}
        </button>
      </form>
    </section>
  );
}
