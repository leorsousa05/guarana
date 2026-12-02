import { MemoryInjections } from '../MemoryInjections.tsx';

export function SessionMemoryHistory({ sessionID, open = false }: { sessionID: string; open?: boolean }) {
  return <div id="selected-memory-history" className="activity-memory-detail" data-session-id={sessionID} hidden={!open}>
    {open && <MemoryInjections sessionID={sessionID} />}
  </div>;
}
