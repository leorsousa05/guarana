import { fmtTs } from '../../lib/format.ts';
import { Stamp } from '../common.tsx';
import { EVENT_LABELS } from './constants.ts';
import type { OpenCodeWorker } from './types.ts';

export function OpenCodeWorkerDetail({ worker }: { worker: OpenCodeWorker }) {
  const events = worker.activity;
  return <section id="activity-opencode-worker-detail" className="activity-session-detail activity-opencode-worker-detail" aria-labelledby="activity-opencode-detail-title">
    <header className="activity-area-head">
      <h3 id="activity-opencode-detail-title">Selected OpenCode worker</h3>
      <Stamp word={worker.status} />
    </header>
    <dl className="activity-meta-grid activity-detail-meta">
      <div><dt>agent</dt><dd>{worker.agent}</dd></div>
      <div><dt>status</dt><dd>{worker.status}</dd></div>
      <div><dt>created</dt><dd>{fmtTs(worker.createdAt)}</dd></div>
      <div><dt>updated</dt><dd>{fmtTs(worker.updatedAt)}</dd></div>
    </dl>
    <section className="activity-session-timeline" aria-label={`Observed activity for ${worker.agent}`}>
      <h4>Observed timeline</h4>
      {!events.length && <p role="status">No matching telemetry activity observed for this worker.</p>}
      {events.length > 0 && <ol className="activity-event-list">
        {events.map((event, index) => <li key={`${event.ts}-${index}`}>
          <span className="activity-event-name">{EVENT_LABELS[event.type]}{event.tool && <> · <code>{event.tool}</code></>}</span>
          <span className={`activity-status activity-status--${event.status}`}>{event.status}</span>
          <time dateTime={new Date(event.ts).toISOString()}>{fmtTs(event.ts)}</time>
        </li>)}
      </ol>}
    </section>
  </section>;
}
