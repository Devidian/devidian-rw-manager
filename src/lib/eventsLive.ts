import { useSyncExternalStore } from 'react';
import { bindTraderSocket, dispatchTraderMessage } from './traderLive';

export interface LiveEvent {
  playerId: number | null;
  playerName: string | null;
  message: string;
  timestamp: string;
  code: string;
  plugin: string;
  channel: string;
}

export interface ServerEvents {
  available: boolean;
  count: number;
  events: LiveEvent[];
}
interface EventsState {
  connection: 'connecting' | 'connected' | 'disconnected';
  servers: Record<string, ServerEvents>;
}
const emptyServer: ServerEvents = { available: false, count: 0, events: [] };
const initialState: EventsState = { connection: 'disconnected', servers: {} };
let state = initialState;
let session: string | undefined;
let socket: WebSocket | undefined;
const listeners = new Set<() => void>();

function update(next: EventsState) {
  state = next;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function useEventsState() {
  return useSyncExternalStore(subscribe, () => state, () => initialState);
}
export function useServerEvents(serverId: string): ServerEvents {
  const snapshot = useEventsState();
  return snapshot.servers[serverId] ?? emptyServer;
}

/** Bound to the authenticated manager session; no payload survives a session change. */
export function configureEventsSession(managerUrl?: string | null, identity?: string | null, token?: string | null) {
  const next = managerUrl && identity && token ? JSON.stringify([managerUrl, identity, token]) : undefined;
  if (session === next) return;
  session = next;
  socket = undefined;
  bindTraderSocket();
  update(initialState);
}

export function bindEventsSocket(next: WebSocket | undefined) {
  socket = next;
  if (next && session && next.readyState === WebSocket.OPEN) {
    next.send(JSON.stringify({ type: 'events.watch', schemaVersion: 1 }));
    bindTraderSocket(next);
    update({ ...state, connection: 'connected' });
  } else if (!next && state.connection !== 'disconnected') {
    bindTraderSocket();
    update({ ...state, connection: 'disconnected' });
  }
}

export function unbindEventsSocket(previous: WebSocket) {
  if (socket === previous) bindEventsSocket(undefined);
}

export function dispatchEventsMessage(value: unknown) {
  if (!session || !value || typeof value !== 'object') return;
  const message = value as Record<string, unknown>;
  if (message.schemaVersion !== 1) return;
  if (typeof message.type === 'string' && message.type.startsWith('traders.')) {
    dispatchTraderMessage(message);
    return;
  }
  if (message.type === 'events.capabilities') {
    if (!Array.isArray(message.servers) || !message.servers.every((item: unknown) => {
      if (!item || typeof item !== 'object') return false;
      const server = item as Record<string, unknown>;
      return typeof server.serverId === 'string' && !!server.serverId && typeof server.available === 'boolean';
    })) return;
    const servers: Record<string, ServerEvents> = {};
    for (const item of message.servers as { serverId: string; available: boolean }[]) {
      servers[item.serverId] = item.available
        ? { ...(state.servers[item.serverId] ?? emptyServer), available: true }
        : emptyServer;
    }
    update({ ...state, servers });
    return;
  }
  if (typeof message.serverId !== 'string' || !message.serverId) return;
  const current = state.servers[message.serverId] ?? emptyServer;
  if (message.type === 'events.capability' && typeof message.available === 'boolean') {
    const next = message.available && message.revoked !== true
      ? { ...current, available: true }
      : emptyServer;
    update({ ...state, servers: { ...state.servers, [message.serverId]: next } });
    return;
  }
  if (message.type !== 'events.event' || !current.available || !validEvent(message.event)) return;
  const event = message.event;
  const events = [...current.events, event];
  if (events.length > 2000) events.splice(0, events.length - 2000);
  update({ ...state, servers: { ...state.servers, [message.serverId]: { ...current, count: current.count + 1, events } } });
}

function validEvent(value: unknown): value is LiveEvent {
  if (!value || typeof value !== 'object') return false;
  const event = value as Record<string, unknown>;
  return (event.playerId === null || (typeof event.playerId === 'number' && Number.isSafeInteger(event.playerId) && event.playerId > 0)) &&
    (event.playerName === null || typeof event.playerName === 'string') &&
    typeof event.plugin === 'string' && typeof event.channel === 'string' && typeof event.message === 'string' &&
    typeof event.code === 'string' && typeof event.timestamp === 'string' && Number.isFinite(Date.parse(event.timestamp));
}
