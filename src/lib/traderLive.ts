import { isStatus, type Status } from './traders';

type Message = { type: 'status'; status: Status } | { type: 'denied' | 'connected' | 'disconnected' }
  | { type: 'changed'; change: string; traderId?: string };
type Listener = (message: Message) => void;

let socket: WebSocket | undefined;
const watchers = new Map<string, Set<Listener>>();

function send(serverId: string, action: 'subscribe' | 'unsubscribe') {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: 'traders.' + action, schemaVersion: 1, serverId }));
  }
}

export function bindTraderSocket(next?: WebSocket) {
  socket = next;
  for (const [serverId, listeners] of watchers) {
    if (next) send(serverId, 'subscribe');
    listeners.forEach(callback => callback({ type: next ? 'connected' : 'disconnected' }));
  }
}

export function watchTraders(serverId: string, listener: Listener) {
  const listeners = watchers.get(serverId) ?? new Set<Listener>();
  watchers.set(serverId, listeners);
  listeners.add(listener);
  if (listeners.size === 1) send(serverId, 'subscribe');
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      watchers.delete(serverId);
      send(serverId, 'unsubscribe');
    }
  };
}

export function dispatchTraderMessage(value: unknown) {
  if (!value || typeof value !== 'object') return;
  const { serverId, schemaVersion, type, status, change, traderId } = value as Record<string, unknown>;
  if (schemaVersion !== 1 || typeof serverId !== 'string') return;
  const listeners = watchers.get(serverId);
  if (!listeners) return;
  let message: Message;
  if (type === 'traders.status' && isStatus(status)) message = { type: 'status', status };
  else if (type === 'traders.denied') message = { type: 'denied' };
  else if (type === 'traders.changed' && typeof change === 'string') {
    message = { type: 'changed', change, traderId: typeof traderId === 'string' ? traderId : undefined };
  } else return;
  listeners.forEach(callback => callback(message));
}
