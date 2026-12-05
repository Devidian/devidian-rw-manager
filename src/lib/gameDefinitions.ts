import { authHeaders } from '@/lib/authApi';

export interface GameDefinition {
  id: string;
  name: string;
  localizedNames?: Record<string, string>;
  icon?: string;
}

export async function fetchGameDefinitions(baseUrl: string, serverId: string, category: 'items' | 'npcs' | 'clothing', refresh = false): Promise<GameDefinition[]> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/storage/server/${encodeURIComponent(serverId)}/definitions/${category}${refresh ? '?refresh=true' : ''}`;
  const response = await fetch(url, { headers: authHeaders(), signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  if (!Array.isArray(data.definitions) || data.definitions.length === 0) throw new Error('invalid_definitions');
  return data.definitions;
}
