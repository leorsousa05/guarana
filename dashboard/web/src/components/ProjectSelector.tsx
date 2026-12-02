const PROJECT_ACTION_CLASS = 'min-h-8 border border-[color:var(--hairline)] bg-transparent text-ink px-[0.45rem] py-[0.2rem] font-display font-medium text-[0.63rem] leading-[normal] uppercase tracking-[0.035em] cursor-pointer enabled:hover:bg-hover enabled:hover:border-ink disabled:cursor-not-allowed disabled:opacity-50';

interface ProjectOption {
  id: string;
  name: string;
  registered?: boolean;
}

interface ProjectNotice {
  type: 'error' | 'status';
  text: string;
}

interface ProjectSelectorProps {
  projects?: ProjectOption[];
  selectedProjectId?: string | null;
  notice?: ProjectNotice | null;
  busy?: boolean;
  onSelect: (projectId: string) => void;
  onAdd: () => void;
  onRemove: () => void;
}

export function ProjectSelector({
  projects = [], selectedProjectId, notice, busy = false,
  onSelect, onAdd, onRemove,
}: ProjectSelectorProps) {
  const selected = projects.find((project) => project.id === selectedProjectId);
  return (
    <div className="flex flex-wrap items-center gap-[0.35rem_0.55rem] min-w-0 max-w-full [@media(max-width:560px)]:flex-[1_1_100%]" aria-label="Project selection">
      <label className="flex items-center gap-[0.4rem] min-w-0 text-[0.66rem] tracking-[0.04em] uppercase [@media(max-width:560px)]:flex-[1_1_100%] [@media(max-width:560px)]:justify-between [&_select]:w-[min(18rem,42vw)] [&_select]:min-w-0 [&_select]:min-h-8 [&_select]:border [&_select]:border-[color:var(--rule)] [&_select]:border-b-2 [&_select]:border-b-ink [&_select]:bg-[color:var(--paper)] [&_select]:text-ink [&_select]:px-[0.4rem] [&_select]:py-[0.2rem] [&_select]:font-mono [&_select]:text-[0.72rem] [&_select]:leading-[normal] [&_select]:normal-case [&_select]:tracking-normal [@media(max-width:560px)]:[&_select]:w-[min(70vw,22rem)]" htmlFor="dashboard-project">
        <span>Project</span>
        <select
          id="dashboard-project"
          aria-label="Project"
          value={selectedProjectId || ''}
          onChange={(event) => onSelect(event.currentTarget.value)}
          disabled={busy || !projects.length}
        >
          {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </label>
      <div className="flex flex-wrap gap-[0.3rem_0.45rem]">
        <button type="button" className={PROJECT_ACTION_CLASS} disabled={busy} onClick={onAdd}>Add this project</button>
        <button type="button" className={PROJECT_ACTION_CLASS} disabled={busy || !selected?.registered} onClick={onRemove}>Remove selected project</button>
      </div>
      {notice && <p className="m-0 flex-[1_0_100%] text-[0.66rem] text-right [overflow-wrap:anywhere] [&[role=alert]]:text-[color:var(--guarana)] [@media(max-width:560px)]:text-left" role={notice.type === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
    </div>
  );
}
