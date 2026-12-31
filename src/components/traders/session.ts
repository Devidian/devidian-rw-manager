import { createContext, useContext, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { gameData, traderRequest, type Mutation, type Read, type Status } from '@/lib/traders';

interface Session {
  url: string;
  enabled: boolean;
  pending: boolean;
  request: <K extends Mutation>(operation: K, args: Record<string, unknown>) => ReturnType<typeof traderRequest<K>>;
  revoke: () => void;
  suspend: (status: Status) => void;
  dirty: (dirty: boolean) => void;
}
export const TraderContext = createContext<Session | null>(null);

export function useTraderSession() {
  const session = useContext(TraderContext);
  if (!session) throw new Error('Missing trader session');
  return session;
}

export function useRead<K extends Read>(operation: K, args: Record<string, unknown> = {}, active = true) {
  const { url, enabled, revoke, suspend } = useTraderSession();
  return useQuery({
    queryKey: [operation, args],
    gcTime: operation === 'validateOfferFile' || operation === 'previewTraderOffer' ? 0 : undefined,
    enabled: active && enabled,
    queryFn: async ({ signal }) => {
      try {
        return await traderRequest(url, operation, args, AbortSignal.any([signal, AbortSignal.timeout(30000)]));
      } catch (error) {
        if (!signal.aborted && error instanceof Error && error.message === 'denied') revoke();
        if (!signal.aborted && error instanceof Error && (error.message === 'disabled' || error.message === 'unavailable')) suspend(error.message);
        throw error;
      }
    },
  });
}

export function useCatalog<K extends 'getAllItems' | 'getAllRecipes'>(operation: K) {
  const { url, enabled, revoke, suspend } = useTraderSession();
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage?.startsWith('de') ? 'de' : 'en';
  return useQuery({
    queryKey: [operation, language],
    enabled,
    queryFn: async ({ signal }) => {
      try {
        return await gameData(url, operation, language, AbortSignal.any([signal, AbortSignal.timeout(90000)]));
      } catch (error) {
        if (!signal.aborted && error instanceof Error && error.message === 'denied') revoke();
        if (!signal.aborted && error instanceof Error && (error.message === 'disabled' || error.message === 'unavailable')) suspend(error.message);
        throw error;
      }
    },
  });
}

export function useItems() {
  const query = useCatalog('getAllItems');
  const items = useMemo(() => new Map(query.data?.map(item => [item.id, item])), [query.data]);
  return { query, items };
}
