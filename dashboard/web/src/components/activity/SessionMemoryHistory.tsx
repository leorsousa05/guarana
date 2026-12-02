import { MemoryInjections } from '../MemoryInjections.tsx';

export function SessionMemoryHistory({ sessionID, open = false }: { sessionID: string; open?: boolean }) {
  return <div id="selected-memory-history" className="min-w-0 mt-[0.75rem] border-t border-[color:var(--hairline)] pt-[0.75rem]" data-session-id={sessionID} hidden={!open}>
    {open && <MemoryInjections sessionID={sessionID} />}
  </div>;
}
