import { useCallback, useEffect, useRef, useState } from 'react';
import { watchTraders } from '@/lib/traderLive';
import { capability, endpoint, type Status } from '@/lib/traders';

interface Access {
  scope: string;
  status: Status;
  generation: number;
}

/** Only an authenticated capability response opens the tab. A prior session cannot reopen it. */
export function useTraderAccess(baseUrl?: string, serverId?: string, identity?: string) {
  const url = baseUrl && serverId && identity ? endpoint(baseUrl, serverId) : '';
  const scope = url ? JSON.stringify([url, identity]) : '';
  const [access, setAccess] = useState<Access>();
  const [attempt, setAttempt] = useState(0);
  const controller = useRef<AbortController>();
  const current = access?.scope === scope ? access : undefined;
  const revoke = useCallback(() => {
    controller.current?.abort();
    setAccess(undefined);
  }, []);
  const suspend = useCallback((status: Status) => {
    controller.current?.abort();
    setAccess(previous => previous?.scope === scope
      ? { scope, status, generation: previous.generation + 1 } : previous);
  }, [scope]);
  const refresh = useCallback(() => setAttempt(value => value + 1), []);

  useEffect(() => {
    if (!url) return;
    const request = new AbortController();
    controller.current = request;
    capability(url, AbortSignal.any([request.signal, AbortSignal.timeout(10000)]))
      .then(status => {
        if (request.signal.aborted) return;
        setAccess(previous => status ? { scope, status, generation: (previous?.generation ?? 0) + 1 } : undefined);
      })
      .catch(() => {
        if (!request.signal.aborted) setAccess(previous => previous?.scope === scope
          ? { ...previous, status: 'unavailable' } : undefined);
      });
    return () => request.abort();
  }, [scope, url, attempt]);

  const authorized = !!current;
  useEffect(() => {
    if (!authorized || !serverId) return;
    return watchTraders(serverId, message => {
      if (message.type === 'denied') revoke();
      if (message.type === 'connected') refresh();
      if (message.type === 'status' || message.type === 'disconnected') {
        suspend(message.type === 'status' ? message.status : 'unavailable');
      }
    });
  }, [authorized, serverId, scope, refresh, revoke, suspend]);

  const supported = current?.status === 'enabled' || current?.status === 'disabled';
  return { url, scope, supported, status: current?.status, generation: current?.generation, refresh, revoke, suspend };
}
