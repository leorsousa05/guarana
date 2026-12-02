import { useState } from 'react';
import { usePoll } from '../hooks/usePoll.ts';
import { useProjectFetch } from '../lib/projectApi.ts';
import { EmptyState, ErrorBanner, handleTabKeyDown } from './common.tsx';
import { SpecsMarkdownModal } from './SpecsMarkdownModal.tsx';

type SkillScope = 'global' | 'project';

interface SkillSummary {
  name: string;
  description?: string;
  category?: string;
  scope?: SkillScope;
}

interface SkillDocument {
  name: string;
  content: string;
}

interface SkillReadResponse extends SkillDocument {
  error?: string;
}

interface SkillsData {
  global?: SkillSummary[];
  project?: SkillSummary[];
  error?: string;
}

interface SkillsPayload {
  global: SkillSummary[];
  project: SkillSummary[];
}

interface SkillsResponse {
  data: SkillsData | null;
  error: string | null;
}

const TABS: ReadonlyArray<readonly [SkillScope, string]> = [
  ['global', 'Global'],
  ['project', 'Project'],
];

const SCOPE_CONTEXT: Record<SkillScope, string> = {
  global: 'Available across projects.',
  project: 'Generated for this project.',
};

const CATEGORY_LABELS: Record<string, string> = {
  development: 'Development',
  automation: 'Automation',
  research: 'Research',
  integrations: 'Integrations',
  memory: 'Memory',
  general: 'General',
};

const isSkillScope = (id: string): id is SkillScope => TABS.some(([tab]) => tab === id);

// Utilities are layered, while tailwind.css base rules are not. Overrides of unlayered
// base rules (`*` border-radius) therefore use `!`.
const TAB_CLASS = 'border-0 border-b-2 bg-transparent text-ink min-h-[2.65rem] px-[0.1rem] py-[0.5rem] font-display font-semibold text-[0.75rem] leading-[normal] uppercase tracking-[0.07em] cursor-pointer hover:border-b-ink';
const KICKER_CLASS = 'm-0 mb-[0.12rem] text-ink font-display font-medium text-[0.64rem] leading-[normal] tracking-[0.1em] uppercase opacity-[0.65]';
const PANEL_KICKER_CLASS = 'm-0 text-ink font-display font-bold text-[0.78rem] leading-[normal] tracking-[0.1em] uppercase opacity-100';
const SKILL_ENTRY_CLASS = 'grid grid-cols-[minmax(0,0.7fr)_auto_minmax(0,1.4fr)_auto] items-baseline gap-[0.7rem_1rem] w-full min-h-[2.8rem] px-[0.3rem] py-[0.65rem] border-0 text-ink text-left cursor-pointer hover:bg-hover [@media(max-width:540px)]:grid-cols-[minmax(0,1fr)_auto] [@media(max-width:540px)]:gap-[0.3rem_0.8rem]';

function successfulSkillsData(response: SkillsResponse): SkillsPayload | null {
  const data = response?.data;
  if (
    response?.error ||
    !data ||
    data.error ||
    !Array.isArray(data.global) ||
    !Array.isArray(data.project)
  ) return null;
  return { global: data.global, project: data.project };
}

export function filterSkills(skills: SkillSummary[], query: string): SkillSummary[] {
  const term = query.trim().toLowerCase();
  if (!term) return skills;
  return skills.filter((skill) => `${skill.name}\n${skill.category || 'general'}\n${skill.description}`.toLowerCase().includes(term));
}

interface SkillScopeTabsProps {
  response: SkillsResponse;
  scope: SkillScope;
  onScopeChange: (scope: SkillScope) => void;
}

export function SkillScopeTabs({ response, scope, onScopeChange }: SkillScopeTabsProps) {
  const skillsByScope = successfulSkillsData(response);

  return (
    <div
      className="flex gap-[1.1rem] m-0 mb-[0.8rem] border-b border-ink"
      role="tablist"
      aria-label="Skill scope"
      onKeyDown={(event) => handleTabKeyDown(event, TABS.map(([id]) => id), (id) => {
        if (isSkillScope(id)) onScopeChange(id);
      })}
    >
      {TABS.map(([id, label]) => {
        const count = skillsByScope ? ` (${skillsByScope[id].length})` : '';

        return (
          <button
            key={id}
            type="button"
            role="tab"
            id={`skills-tab-${id}`}
            data-tab-id={id}
            aria-controls={`skills-panel-${id}`}
            aria-selected={scope === id}
            tabIndex={scope === id ? 0 : -1}
            className={`${TAB_CLASS} ${scope === id ? 'border-b-[color:var(--guarana)]' : 'border-b-transparent'}`}
            onClick={() => onScopeChange(id)}
          >
            {label}{count}
          </button>
        );
      })}
    </div>
  );
}

interface SelectedSkillProps {
  skill: SkillSummary | null;
  scope: SkillScope;
  onRead: (skill: SkillSummary) => void;
}

export function SelectedSkill({ skill, scope, onRead }: SelectedSkillProps) {
  if (!skill) return null;
  const resolvedScope = skill.scope || scope;
  return (
    <aside className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-[0.35rem_1rem] mt-[1rem] border-t-2 border-ink bg-canvas px-[0.75rem] py-[0.65rem] [@media(max-width:520px)]:grid-cols-[minmax(0,1fr)]" aria-label="Selected skill">
      <p className="col-span-full m-0 text-[color:var(--leaf)] font-mono text-[0.61rem] leading-[normal] uppercase">{resolvedScope} scope · {CATEGORY_LABELS[skill.category ?? 'general'] || CATEGORY_LABELS.general}</p>
      <h3 className="min-w-0 m-0 font-mono font-semibold text-[0.92rem] leading-[normal] [overflow-wrap:anywhere]">{skill.name}</h3>
      <p className="col-start-1 m-0 text-[0.72rem] [overflow-wrap:anywhere]">{skill.description}</p>
      <button type="button" className="col-start-2 row-[2/span_2] min-h-[2.25rem] border border-ink bg-transparent text-ink px-[0.6rem] py-[0.3rem] font-display font-semibold text-[0.68rem] leading-[normal] cursor-pointer hover:bg-hover [@media(max-width:520px)]:col-start-1 [@media(max-width:520px)]:row-auto [@media(max-width:520px)]:justify-self-start" onClick={() => onRead(skill)}>Read full skill</button>
    </aside>
  );
}

interface ScopePanelProps {
  response: SkillsResponse;
  data: SkillsPayload | null;
  scope: SkillScope;
  active: boolean;
  search: string;
  onSearch: (search: string) => void;
  onRead: (skill: SkillSummary) => void;
  selectedSkill: SkillSummary | null;
  onSelectSkill: (skill: SkillSummary) => void;
}

function ScopePanel({ response, data, scope, active, search, onSearch, onRead, selectedSkill, onSelectSkill }: ScopePanelProps) {
  const label = TABS.find(([id]) => id === scope)?.[1] ?? scope;
  const skills = data?.[scope] || [];
  const visibleSkills = filterSkills(skills, search);
  const error = response.error
    || response.data?.error
    || (response.data && !data ? 'Invalid skills data.' : null);

  return (
    <div
      id={`skills-panel-${scope}`}
      role="tabpanel"
      aria-labelledby={`skills-tab-${scope}`}
      tabIndex={0}
      hidden={!active}
      className="min-w-0"
    >
      <header className="flex items-baseline justify-between gap-[0.5rem_1rem] border-b border-[color:var(--hairline)] pb-[0.5rem] mb-[0.65rem] [@media(max-width:540px)]:flex-col [@media(max-width:540px)]:items-start [@media(max-width:540px)]:gap-[0.2rem]">
        <div>
          <p className={PANEL_KICKER_CLASS}>{label} scope</p>
          <p className="m-0 mt-[0.12rem] text-ink text-[0.7rem] opacity-[0.68]">Generated by Guarana · {SCOPE_CONTEXT[scope]}</p>
        </div>
        {data && <span className="flex-none text-ink font-mono text-[0.68rem] leading-[normal] tabular-nums opacity-[0.68]">{skills.length} generated</span>}
      </header>

      {error ? <ErrorBanner text={`Unable to load ${label} skills: ${error}`} /> : null}
      {!error && !data && (
        <p className="opacity-60" role="status">Loading {label.toLowerCase()} skills…</p>
      )}
      {!error && data && skills.length === 0 && (
        <EmptyState copy={`No generated ${label} skills yet. Reusable procedures will appear here when Guarana creates them.`} />
      )}

      {!error && data && skills.length > 0 && (
        <>
          {active && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[0.3rem_0.8rem] m-0 mb-[0.7rem] [@media(max-width:540px)]:grid-cols-[minmax(0,1fr)]">
              <label htmlFor={`skills-search-${scope}`} className="font-display font-medium text-[0.72rem] leading-[normal] tracking-[0.02em]">Find a skill</label>
              <input
                id={`skills-search-${scope}`}
                type="search"
                className="col-span-full w-full min-h-[2.5rem] border border-[color:var(--hairline)] bg-transparent text-ink px-[0.55rem] py-[0.45rem] font-mono text-[0.8rem] leading-[normal] placeholder:text-ink placeholder:opacity-[0.48]"
                value={search}
                onChange={(event) => onSearch(event.target.value)}
                placeholder="Name, category, or description"
              />
              <p className="col-span-full m-0 flex-none text-ink font-mono text-[0.68rem] leading-[normal] tabular-nums opacity-[0.68]" aria-live="polite">
                Showing {visibleSkills.length} of {skills.length}
              </p>
            </div>
          )}

          {visibleSkills.length > 0 ? (
            <ul className="list-none m-0 p-0 border-t border-ink" aria-label={`${label} generated skills`}>
              {visibleSkills.map((skill) => (
                <li key={`${skill.scope || scope}:${skill.name}`} className="border-b border-[color:var(--hairline)]">
                  <button
                    type="button"
                    className={`${SKILL_ENTRY_CLASS} ${selectedSkill?.name === skill.name ? 'bg-hover [box-shadow:inset_3px_0_var(--guarana)]' : 'bg-transparent'}`}
                    aria-pressed={selectedSkill?.name === skill.name}
                    onClick={() => {
                      onSelectSkill({ ...skill, scope: skill.scope || scope });
                      onRead(skill);
                    }}
                  >
                    <span className="font-mono font-semibold text-[0.84rem] leading-[1.45] [overflow-wrap:anywhere]">{skill.name}</span>
                    <span className="justify-self-start border border-[color:var(--hairline)] !rounded-[999px] px-[0.45rem] py-[0.12rem] text-[color:var(--muted)] font-display text-[0.63rem] leading-[1.45] whitespace-nowrap [@media(max-width:540px)]:col-start-1 [@media(max-width:540px)]:row-start-2">{CATEGORY_LABELS[skill.category ?? 'general'] || CATEGORY_LABELS.general}</span>
                    <span className="text-ink font-mono text-[0.77rem] leading-[1.55] [overflow-wrap:anywhere] [@media(max-width:540px)]:col-span-full [@media(max-width:540px)]:row-start-3">{skill.description}</span>
                    <span className="text-[color:var(--guarana)] font-display font-semibold text-[0.72rem] leading-[normal] underline underline-offset-[0.15em] whitespace-nowrap">Read</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 border-t border-[color:var(--hairline)] py-[0.8rem] text-[0.78rem]" role="status">No skills match “{search}”.</p>
          )}
          {active && <SelectedSkill skill={selectedSkill} scope={scope} onRead={onRead} />}
        </>
      )}
    </div>
  );
}

interface SkillsRegistryProps {
  response: SkillsResponse;
  scope?: SkillScope;
  onScopeChange?: (scope: SkillScope) => void;
  reading?: SkillDocument | null;
  onRead?: (skill: SkillSummary) => void;
  onClose?: () => void;
}

export function SkillsRegistry({
  response,
  scope = 'global',
  onScopeChange = () => {},
  reading = null,
  onRead = () => {},
  onClose = () => {},
}: SkillsRegistryProps) {
  const [search, setSearch] = useState('');
  const [selectedSkill, setSelectedSkill] = useState<SkillSummary | null>(null);
  const data = successfulSkillsData(response);
  const changeScope = (nextScope: SkillScope) => {
    setSearch('');
    setSelectedSkill(null);
    onScopeChange(nextScope);
  };

  return (
    <section id="skills" className="min-w-0 [&_*]:min-w-0 motion-reduce:![scroll-behavior:auto] motion-reduce:[&_*]:![scroll-behavior:auto] motion-reduce:![transition-duration:0.01ms] motion-reduce:[&_*]:![transition-duration:0.01ms] motion-reduce:![animation-duration:0.01ms] motion-reduce:[&_*]:![animation-duration:0.01ms]" aria-label="Skills">
      <header className="flex [align-items:end] justify-between gap-[0.6rem_1.5rem] m-0 mb-[1rem] pb-[0.65rem] border-b border-[color:var(--hairline)] [@media(max-width:700px)]:flex-col [@media(max-width:700px)]:items-start">
        <div>
          <p className={KICKER_CLASS}>Generated skill library</p>
          <h2 className="m-0 border-0 p-0 font-display font-bold uppercase [font-size:clamp(1.2rem,2.5vw,1.55rem)] tracking-[0.015em]">Skills</h2>
        </div>
        <p className="max-w-[48ch] m-0 text-ink text-[0.76rem] leading-[1.5] opacity-[0.74]">
          Reusable procedures created by Guarana. Global skills are available across projects; Project skills belong to this workspace.
        </p>
      </header>

      <SkillScopeTabs response={response} scope={scope} onScopeChange={changeScope} />

      <div className="min-w-0">
        {TABS.map(([id]) => (
          <ScopePanel
            key={id}
            response={response}
            data={data}
            scope={id}
            active={scope === id}
            search={search}
            onSearch={setSearch}
            onRead={onRead}
            selectedSkill={selectedSkill?.scope === id ? selectedSkill : null}
            onSelectSkill={setSelectedSkill}
          />
        ))}
      </div>

      {reading && (
        // SpecsMarkdownModal is untyped JS, so TypeScript infers its props as required; these are the optional ones this view leaves unset.
        <SpecsMarkdownModal
          title={reading.name}
          text={reading.content}
          path={undefined}
          onOpenFile={undefined}
          canOpen={undefined}
          onClose={onClose}
        />
      )}
    </section>
  );
}

export function Skills() {
  const response = usePoll<SkillsData>('/api/skills', 5000);
  const projectFetch = useProjectFetch();
  const [scope, setScope] = useState<SkillScope>('global');
  const [reading, setReading] = useState<SkillDocument | null>(null);
  const [readError, setReadError] = useState<string | null>(null);

  const readSkill = async (skill: SkillSummary) => {
    setReadError(null);
    try {
      const selectedScope = skill.scope || scope;
      const result = await projectFetch(`/api/skills/${encodeURIComponent(selectedScope)}/${encodeURIComponent(skill.name)}`);
      const data: SkillReadResponse = await result.json();
      if (!result.ok || data.error) throw new Error(data.error || 'Unable to read skill.');
      setReading(data);
    } catch (error) {
      setReadError((error instanceof Error && error.message) || 'Unable to read skill.');
    }
  };

  return (
    <>
      {readError && <ErrorBanner text={`Unable to read skill: ${readError}`} />}
      <SkillsRegistry
        response={response}
        scope={scope}
        onScopeChange={setScope}
        reading={reading}
        onRead={readSkill}
        onClose={() => setReading(null)}
      />
    </>
  );
}
