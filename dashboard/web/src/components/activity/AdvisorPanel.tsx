import type { PollState } from '../../hooks/usePoll.ts';
import { fmtTs } from '../../lib/format.ts';
import { Stamp } from '../common.tsx';
import { advisorComparisons } from './advisor.ts';
import type { AdvisorConfig, AdvisorEntry, AdvisorHistoryPayload } from './types.ts';
import { AREA_HEAD_CLASS, AREA_TITLE_CLASS, META_CELL_CLASS, META_GRID_CLASS, META_LABEL_CLASS, META_VALUE_CLASS } from './classes.ts';
import { HISTORY_BUTTON_CLASS } from './SessionDetail.tsx';

const ADVISOR_SECTION_CLASS = 'min-w-0 [overflow-wrap:anywhere] border-l border-[color:var(--hairline)] pl-[clamp(1rem,2.5vw,1.8rem)] [@media(max-width:700px)]:border-l-0 [@media(max-width:700px)]:border-t [@media(max-width:700px)]:border-[color:var(--hairline)] [@media(max-width:700px)]:pt-4 [@media(max-width:700px)]:pr-0 [@media(max-width:700px)]:pb-0 [@media(max-width:700px)]:pl-0';

export interface AdvisorPanelProps {
  latestAdvisor: AdvisorEntry | null;
  advisorStatus: string;
  configured: AdvisorConfig;
  history: PollState<AdvisorHistoryPayload>;
  onShowHistory: () => void;
}

export function AdvisorPanel({ latestAdvisor, advisorStatus, configured, history, onShowHistory }: AdvisorPanelProps) {
  return (
    <section className={ADVISOR_SECTION_CLASS} aria-labelledby="activity-advisor-title">
      <header className={AREA_HEAD_CLASS}>
        <h3 id="activity-advisor-title" className={AREA_TITLE_CLASS}>Advisor</h3>
        <Stamp word={advisorStatus || 'loading'} />
      </header>
      <dl className={`${META_GRID_CLASS} my-[0.75rem]`}>
        <div className={`${META_CELL_CLASS} col-[1/-1] border-b border-[color:var(--hairline)] pb-[0.65rem]`}><dt className={META_LABEL_CLASS}>Why Advisor was called</dt><dd className={`${META_VALUE_CLASS} text-[0.86rem] leading-[1.5]`}>{latestAdvisor?.reason || 'Reason not recorded'}</dd></div>
        <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>configured</dt><dd className={META_VALUE_CLASS}>{[configured.provider, configured.model, configured.variant || (configured.model ? 'default' : null)].filter(Boolean).join(' / ') || 'not configured'}</dd></div>
        {latestAdvisor && <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>observed</dt><dd className={META_VALUE_CLASS}>{[latestAdvisor.providerID, latestAdvisor.modelID, latestAdvisor.variant].filter(Boolean).join(' / ') || 'model metadata not reported'}</dd></div>}
      </dl>
      {advisorComparisons(latestAdvisor, configured).map((comparison) => <p className="my-[0.15rem] text-[0.72rem]" key={comparison}>{comparison}</p>)}
      {history.error && <p className="text-[color:var(--guarana)]" role="alert">Advisor telemetry unavailable.</p>}
      {!history.data && !history.error && <p role="status">Loading Advisor telemetry…</p>}
      {history.data && !latestAdvisor && <p role="status">Advisor has not been called in this root session.</p>}
      {latestAdvisor?.status === 'dispatched' && <p>Advisor dispatched; completion not observed.</p>}
      {latestAdvisor?.status === 'running' && <p>Advisor running based on observed session status.</p>}
      {latestAdvisor && <p className="m-0 mb-[1.1rem] text-[0.72rem] opacity-75 tabular-nums">Last call · {fmtTs(latestAdvisor.ts)}</p>}
      <button type="button" className={HISTORY_BUTTON_CLASS} onClick={onShowHistory}>Advisor history</button>
    </section>
  );
}
