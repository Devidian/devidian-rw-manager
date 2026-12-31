import { useEffect, useRef, useState } from 'react';
import type { ServerWithStatus } from '@/types/server';

const REFRESH_INTERVAL_MS = 30_000;

function needsNames(server: ServerWithStatus, useExport: boolean) {
  if (server.masterOnly || server.blocked || server.status === 'offline') return false;
  const count = server.publicPlayerCount ?? server.queryData?.playercount;
  const exported = useExport && server.publicPlayerCount === undefined ? server.onlinePlayers?.length ?? 0 : 0;
  return count === undefined ? server.status === 'online' : count > exported;
}

/** Only visible player lists need public names missing from the consent-filtered export. */
export function usePublicOnlinePlayers(
  backendUrl: string | null, servers: ServerWithStatus[], enabled: boolean, useExport = true,
) {
  const base = enabled ? backendUrl?.replace(/\/+$/, '') : null;
  const idsKey = !base ? '[]' : JSON.stringify([...new Set(servers.filter(server => needsNames(server, useExport))
    .map(server => server.id))].sort());
  const [snapshot, setSnapshot] = useState<{ base: string; names: Record<string, string[]> }>();
  const update = useRef<(ids: string[]) => void>();

  useEffect(() => {
    if (!base) return;
    const controller = new AbortController();
    const names = new Map<string, string[]>();
    const pending = new Set<string>();
    let active = new Set<string>();
    let running = false;
    const publish = () => setSnapshot({ base, names: Object.fromEntries(names) });

    // Live server changes must not restart requests for every other server.
    const drain = async () => {
      if (running || document.hidden) return;
      running = true;
      while (!controller.signal.aborted && !document.hidden && pending.size) {
        const id = pending.values().next().value!;
        pending.delete(id);
        let result: string[] | undefined;
        try {
          const response = await fetch(`${base}/api/storage/server/${encodeURIComponent(id)}/guest-online-players`, {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
          });
          if (response.ok && response.status !== 204) {
            const payload = await response.json();
            if (Array.isArray(payload?.names)) {
              result = payload.names.filter((name: unknown): name is string => typeof name === 'string');
            }
          }
        } catch {
          // A slow or unavailable server must not block the rest of the list.
        }
        if (!controller.signal.aborted && active.has(id) && !pending.has(id)) {
          if (result) names.set(id, result);
          else names.delete(id);
          publish();
        }
      }
      running = false;
    };

    update.current = ids => {
      const next = new Set(ids);
      for (const id of active) {
        if (!next.has(id)) {
          pending.delete(id);
          names.delete(id);
        }
      }
      for (const id of next) if (!active.has(id)) pending.add(id);
      active = next;
      publish();
      void drain();
    };
    const refresh = () => {
      if (running || document.hidden) return;
      for (const id of active) pending.add(id);
      void drain();
    };
    const timer = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      update.current = undefined;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [base]);

  useEffect(() => { update.current?.(JSON.parse(idsKey)); }, [base, idsKey]);
  return base && snapshot?.base === base ? snapshot.names : {};
}
