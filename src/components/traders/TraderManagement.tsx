import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { watchTraders } from '@/lib/traderLive';
import { traderRequest, type Mutation, type Trader } from '@/lib/traders';
import type { useTraderAccess } from '@/hooks/useTraderAccess';
import { TraderContext } from './session';
import { TraderList } from './TraderList';
import { OfferFiles } from './OfferFiles';
import { GameData } from './GameData';

interface Props {
  access: ReturnType<typeof useTraderAccess>;
  serverId: string;
  onMap?: (position: Pick<Trader, 'x' | 'z'>) => void;
  onDirtyChange: (dirty: boolean) => void;
}

export function TraderManagement({ access, serverId, onMap, onDirtyChange }: Props) {
  const { t } = useTranslation();
  const [section, setSection] = useState('traders');
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: {
    retry: false, staleTime: Infinity, refetchOnWindowFocus: false, networkMode: 'always',
  } } }));
  const writing = useRef<AbortController>();
  const enabled = access.status === 'enabled';

  useEffect(() => {
    onDirtyChange(dirty || pending);
    return () => onDirtyChange(false);
  }, [dirty, pending, onDirtyChange]);

  useEffect(() => {
    if (!dirty && !pending) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const checkLink = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href]') &&
          (pending || !window.confirm(t('traders.unsaved')))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const url = window.location.href;
    const state = window.history.state;
    const checkHistory = (event: PopStateEvent) => {
      if (pending || !window.confirm(t('traders.unsaved'))) {
        event.stopImmediatePropagation();
        window.history.pushState(state, '', url);
      }
    };
    window.addEventListener('beforeunload', warn);
    window.addEventListener('popstate', checkHistory, true);
    document.addEventListener('click', checkLink, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('popstate', checkHistory, true);
      document.removeEventListener('click', checkLink, true);
    };
  }, [dirty, pending, t]);

  useEffect(() => () => {
    writing.current?.abort();
    client.clear();
  }, [client]);

  const lastGeneration = useRef(access.generation);
  useLayoutEffect(() => {
    if (lastGeneration.current === access.generation) return;
    lastGeneration.current = access.generation;
    void client.cancelQueries();
    if (enabled) void client.invalidateQueries();
    else writing.current?.abort();
  }, [client, access.generation, enabled]);

  const { url, revoke, suspend } = access;
  const refreshStock = useCallback((id: string) => {
    const key = ['getTraderDetails', { id }];
    const listKey = ['getTraderList', {}];
    if (!client.getQueryData(listKey) && !client.getQueryState(key)) return;
    void client.cancelQueries({ queryKey: key });
    // A purchase can change the balance as well as a single offer's stock.
    void client.fetchQuery({
      queryKey: key, staleTime: 0,
      queryFn: ({ signal }) => traderRequest(url, 'getTraderDetails', { id },
        AbortSignal.any([signal, AbortSignal.timeout(30000)])),
    }).then(result => {
      if (client.getQueryData(key) !== result) return;
      client.setQueryData<{ traders: Trader[] }>(listKey, previous => previous && ({
        traders: previous.traders.map(row => row.id === id ? result.trader : row),
      }));
    }).catch(error => {
      if (error instanceof Error && error.message === 'denied') revoke();
      if (error instanceof Error && (error.message === 'disabled' || error.message === 'unavailable')) suspend(error.message);
    });
  }, [url, revoke, suspend, client]);

  useEffect(() => watchTraders(serverId, message => {
    if (message.type !== 'changed' || !enabled) return;
    if (message.change === 'stock' && message.traderId) {
      refreshStock(message.traderId);
      void client.invalidateQueries({ queryKey: ['previewTraderOffer'], predicate: query =>
        (query.queryKey[1] as { content?: string }).content !== '[]' });
      return;
    }
    const filter = { predicate: (query: { queryKey: readonly unknown[] }) => {
      const [operation, args] = query.queryKey;
      if (operation === 'getTraderDetails') {
        return !message.traderId || (args as { id: string }).id === message.traderId;
      }
      if (operation === 'getTraderList' || operation === 'previewTraderOffer') return true;
      return (message.change === 'files' || message.change === 'traders') &&
        (operation === 'getIngredientPrices' || operation === 'getOfferFileList' || operation === 'getOfferFileContent');
    } };
    void client.cancelQueries(filter);
    void client.invalidateQueries(filter);
  }), [client, serverId, enabled, refreshStock]);

  async function request<K extends Mutation>(operation: K, args: Record<string, unknown>) {
    if (!enabled || writing.current) throw new Error('unavailable');
    const controller = new AbortController();
    writing.current = controller;
    setPending(true);
    setFeedback('');
    try {
      const result = await traderRequest(access.url, operation, args,
        AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]));
      if (controller.signal.aborted) throw new Error('uncertain');
      setFeedback('results' in result && result.results.some(row => row.error) ? 'partial' : 'saved');
      return result;
    } catch (error) {
      const code = error instanceof Error ? error.message : 'uncertain';
      if (code === 'denied' || code === 'disabled' || code === 'unavailable') {
        controller.abort();
        if (code === 'denied') access.revoke();
        else access.suspend(code);
      } else {
        setFeedback(code);
      }
      throw error;
    } finally {
      writing.current = undefined;
      setPending(false);
      // The response can race a live change. Re-read state instead of installing an older snapshot.
      if (!controller.signal.aborted && operation === 'updateTraderOffer' && typeof args.id === 'string') {
        refreshStock(args.id);
        void client.invalidateQueries({ queryKey: ['previewTraderOffer'], predicate: query =>
        (query.queryKey[1] as { content?: string }).content !== '[]' });
      } else if (!controller.signal.aborted) {
        const filter = { predicate: (query: { queryKey: readonly unknown[] }) =>
          !['getAllItems', 'getAllRecipes', 'validateOfferFile'].includes(String(query.queryKey[0])) };
        void client.cancelQueries(filter);
        void client.invalidateQueries(filter);
      }
    }
  }

  return <QueryClientProvider client={client}>
    <TraderContext.Provider value={{ url: access.url, enabled, pending, request, revoke: access.revoke, suspend: access.suspend, dirty: setDirty }}>
      <div className="space-y-4 min-w-0">
        {!enabled && <div role="status" className="flex flex-wrap gap-3 items-center">
          {t('traders.' + access.status)}
          <Button variant="outline" onClick={access.refresh}>{t('refresh')}</Button>
        </div>}
        {feedback && <p role="status" className={feedback === 'saved' ? 'text-foreground' : 'text-destructive'}>
          {t('traders.' + feedback, { defaultValue: t('traders.failed') + ' ' + feedback })}
        </p>}
        {pending && <p role="status">{t('traders.pending')}</p>}
        {dirty && <p role="status" className="text-muted-foreground">{t('traders.dirty')}</p>}
        <fieldset disabled={!enabled || pending} hidden={!enabled} className="min-w-0">
          <Tabs activationMode="manual" value={section} onValueChange={value => {
            if (pending || (dirty && !window.confirm(t('traders.unsaved')))) return;
            setDirty(false);
            setFeedback('');
            setSection(value);
          }}>
            <TabsList className="max-w-full overflow-x-auto justify-start h-auto">
              {['traders', 'files', 'gameData'].map(key =>
                <TabsTrigger key={key} value={key} className="min-h-10">{t('traders.' + key)}</TabsTrigger>)}
            </TabsList>
            <TabsContent value="traders"><TraderList onMap={onMap} /></TabsContent>
            <TabsContent value="files"><OfferFiles /></TabsContent>
            <TabsContent value="gameData"><GameData /></TabsContent>
          </Tabs>
        </fieldset>
      </div>
    </TraderContext.Provider>
  </QueryClientProvider>;
}
