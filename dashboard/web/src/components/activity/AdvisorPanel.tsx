import type { PollState } from '../../hooks/usePoll.ts';
import { fmtTs } from '../../lib/format.ts';
import { Stamp } from '../common.tsx';
import { advisorComparisons } from './advisor.ts';
import type { AdvisorConfig, AdvisorEntry, AdvisorHistoryPayload } from './types.ts';

export interface AdvisorPanelProps {
  latestAdvisor: AdvisorEntry | null;
  advisorStatus: string;
  configured: AdvisorConfig;
  history: PollState<AdvisorHistoryPayload>;
  onShowHistory: () => void;
}

export function AdvisorPanel({ latestAdvisor, advisorStatus, configured, history, onShowHistory }: AdvisorPanelProps) {
  return (
    <section className="activity-advisor" aria-labelledby="activity-advisor-title">
      <header className="activity-area-head">
        <h3 id="activity-advisor-title">Advisor</h3>
        <Stamp word={advisorStatus || 'loading'} />
      </header>
      <dl className="activity-meta-grid activity-advisor-meta">
        <div className="activity-advisor-reason"><dt>Why Advisor was called</dt><dd>{latestAdvisor?.reason || 'Reason not recorded'}</dd></div>
        <div><dt>configured</dt><dd>{[configured.provider, configured.model, configured.variant || (configured.model ? 'default' : null)].filter(Boolean).join(' / ') || 'not configured'}</dd></div>
        {latestAdvisor && <div><dt>observed</dt><dd>{[latestAdvisor.providerID, latestAdvisor.modelID, latestAdvisor.variant].filter(Boolean).join(' / ') || 'model metadata not reported'}</dd></div>}
      </dl>
      {advisorComparisons(latestAdvisor, configured).map((comparison) => <p className="activity-comparison" key={comparison}>{comparison}</p>)}
      {history.error && <p className="activity-error" role="alert">Advisor telemetry unavailable.</p>}
      {!history.data && !history.error && <p role="status">Loading Advisor telemetry…</p>}
      {history.data && !latestAdvisor && <p role="status">Advisor has not been called in this root session.</p>}
      {latestAdvisor?.status === 'dispatched' && <p>Advisor dispatched; completion not observed.</p>}
      {latestAdvisor?.status === 'running' && <p>Advisor running based on observed session status.</p>}
      {latestAdvisor && <p className="activity-observed-at">Last call · {fmtTs(latestAdvisor.ts)}</p>}
      <button type="button" className="activity-history-button" onClick={onShowHistory}>Advisor history</button>
    </section>
  );
}
