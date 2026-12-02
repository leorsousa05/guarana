import { fmtTs } from '../../lib/format.ts';
import { Stamp } from '../common.tsx';
import { EVENT_LABELS } from './constants.ts';
import { ACTIVITY_STATUS_TEXT_CLASS, EVENT_LIST_CLASS, EVENT_NAME_CLASS, EVENT_ROW_CLASS, EVENT_TIME_CLASS } from './ActivityEvents.tsx';
import { AREA_HEAD_CLASS, AREA_TITLE_CLASS, META_CELL_CLASS, META_GRID_CLASS, META_LABEL_CLASS, META_VALUE_CLASS } from './SessionDetail.tsx';
import { TIMELINE_HEADING_CLASS, TIMELINE_SECTION_CLASS } from './SessionTimeline.tsx';
import type { OpenCodeWorker } from './types.ts';

export function OpenCodeWorkerDetail({ worker }: { worker: OpenCodeWorker }) {
  const events = worker.activity;
  return <section id="activity-opencode-worker-detail" className="min-w-0" aria-labelledby="activity-opencode-detail-title">
    <header className={AREA_HEAD_CLASS}>
      <h3 id="activity-opencode-detail-title" className={AREA_TITLE_CLASS}>Selected OpenCode worker</h3>
      <Stamp word={worker.status} />
    </header>
    <dl className={META_GRID_CLASS}>
      <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>agent</dt><dd className={META_VALUE_CLASS}>{worker.agent}</dd></div>
      <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>status</dt><dd className={META_VALUE_CLASS}>{worker.status}</dd></div>
      <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>created</dt><dd className={META_VALUE_CLASS}>{fmtTs(worker.createdAt)}</dd></div>
      <div className={META_CELL_CLASS}><dt className={META_LABEL_CLASS}>updated</dt><dd className={META_VALUE_CLASS}>{fmtTs(worker.updatedAt)}</dd></div>
    </dl>
    <section className={TIMELINE_SECTION_CLASS} aria-label={`Observed activity for ${worker.agent}`}>
      <h4 className={TIMELINE_HEADING_CLASS}>Observed timeline</h4>
      {!events.length && <p role="status">No matching telemetry activity observed for this worker.</p>}
      {events.length > 0 && <ol className={EVENT_LIST_CLASS}>
        {events.map((event, index) => <li key={`${event.ts}-${index}`} className={EVENT_ROW_CLASS}>
          <span className={EVENT_NAME_CLASS}>{EVENT_LABELS[event.type]}{event.tool && <> · <code>{event.tool}</code></>}</span>
          <span className={`activity-status--${event.status} ${ACTIVITY_STATUS_TEXT_CLASS}`}>{event.status}</span>
          <time className={EVENT_TIME_CLASS} dateTime={new Date(event.ts).toISOString()}>{fmtTs(event.ts)}</time>
        </li>)}
      </ol>}
    </section>
  </section>;
}
