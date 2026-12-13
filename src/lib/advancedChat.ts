export interface ChatIdentity {
  playerId: number;
  characterName: string;
  group: string;
  language: string;
}

export interface ChatMessage extends ChatIdentity {
  id: string;
  timestamp: string;
  content: string;
  origin: 'game' | 'web';
  originIndicator?: string;
}

export interface ChatPresence extends ChatIdentity {
  game: boolean;
  web: boolean;
}

export function advancedChatUrl(base: string): string {
  const url = new URL(`${base.replace(/\/$/, '')}/api/storage/advanced-chat`, window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function identity(value: unknown): ChatIdentity | undefined {
  const data = object(value);
  if (!data || !Number.isSafeInteger(data.playerId) || typeof data.characterName !== 'string' ||
      typeof data.group !== 'string' || typeof data.language !== 'string') return undefined;
  return { playerId: Number(data.playerId), characterName: data.characterName, group: data.group, language: data.language };
}

function message(value: unknown): ChatMessage | undefined {
  const data = object(value);
  const player = identity(value);
  if (!player || !data || typeof data.id !== 'string' || typeof data.timestamp !== 'string' ||
      !Number.isFinite(Date.parse(data.timestamp)) || typeof data.content !== 'string' ||
      (data.origin !== 'game' && data.origin !== 'web')) return undefined;
  const indicator = typeof data.originIndicator === 'string' && data.originIndicator.length <= 64 &&
    !/[\p{Cc}\p{Zl}\p{Zp}<>]/u.test(data.originIndicator) ? { originIndicator: data.originIndicator } : {};
  return { ...player, ...indicator, id: data.id, timestamp: data.timestamp, content: data.content, origin: data.origin };
}

function presence(value: unknown): ChatPresence | undefined {
  const data = object(value);
  const player = identity(value);
  if (!player || typeof data?.game !== 'boolean' || typeof data.web !== 'boolean') return undefined;
  return { ...player, game: data.game, web: data.web };
}

function list<T>(values: unknown, parse: (value: unknown) => T | undefined): T[] {
  return Array.isArray(values) ? values.flatMap((value) => parse(value) ?? []) : [];
}

export function appendChatMessage(messages: ChatMessage[], incoming: ChatMessage): ChatMessage[] {
  if (messages.some((entry) => entry.id === incoming.id)) return messages;
  return [...messages, incoming].slice(-50);
}

export function parseChatFrame(raw: string) {
  let data: Record<string, unknown> | undefined;
  try { data = object(JSON.parse(raw)); } catch { return; }
  if (data?.schemaVersion !== 1) return;
  switch (data.type) {
    case 'chat.state':
      if (typeof data.status !== 'string') return;
      return { type: data.type, status: data.status, available: data.available === true,
        connected: data.connected === true, canSend: data.canSend === true, player: identity(data.player),
        history: Array.isArray(data.history) ? list(data.history, message).slice(-50) : undefined } as const;
    case 'chat.result':
      if (typeof data.requestId !== 'string' || typeof data.status !== 'string') return;
      return { type: data.type, requestId: data.requestId, status: data.status } as const;
    case 'chat.presence':
      return { type: data.type, players: list(data.players, presence) } as const;
    case 'chat.message': {
      const entry = message(data.message);
      return entry ? { type: data.type, message: entry } as const : undefined;
    }
    case 'chat.remove':
      return Number.isSafeInteger(data.playerId) ? { type: data.type, playerId: Number(data.playerId) } as const : undefined;
  }
}
