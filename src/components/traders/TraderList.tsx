import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import type { Cycle, Details, Trader } from '@/lib/traders';
import { useRead, useTraderSession } from './session';
import { ReadState, selectClass } from './GameData';
import { StockPanel, ClothingPanel, GeneralPanel } from './TraderPanels';

type Position = Pick<Trader, 'x' | 'z'>;

function time(value: number, language: string) {
  return value > 0 ? new Date(value).toLocaleString(language) : '—';
}

function Summary({ trader }: { trader: Trader }) {
  const { t, i18n } = useTranslation();
  return <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
    <div><dt className="text-muted-foreground">{t('traders.file')}</dt><dd className="break-all">{trader.file}</dd></div>
    <div><dt className="text-muted-foreground">{t('traders.balance')}</dt>
      <dd>{trader.balance?.toLocaleString(i18n.language) ?? '—'} {trader.currency}</dd>
    </div>
    <div><dt className="text-muted-foreground">{t('traders.offers')}</dt><dd>{trader.offerCount}</dd></div>
    <div><dt className="text-muted-foreground">{t('traders.nextCycle')}</dt><dd>{time(trader.nextCycleAt, i18n.language)}</dd></div>
  </dl>;
}

export function TraderList({ onMap }: { onMap?: (position: Position) => void }) {
  const { t, i18n } = useTranslation();
  const { request } = useTraderSession();
  const query = useRead('getTraderList');
  const [selected, setSelected] = useState('');
  const [search, setSearch] = useState('');
  const [file, setFile] = useState('');
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const rows = query.data?.traders ?? [];
  const visible = rows.filter(row => (!file || row.file === file)
    && [row.id, row.name, row.file].join(' ').toLowerCase().includes(search.toLowerCase()));
  const run = async (id?: string) => {
    if (!window.confirm(t(id ? 'traders.confirmCycle' : 'traders.confirmAll'))) return;
    setCycles([]);
    try {
      const result = id ? await request('triggerTraderCycle', { id }) : await request('triggerAllTraderCycle', {});
      setCycles(result.results);
    } catch { /* The session displays the failure and refreshes the confirmed state. */ }
  };
  return <div className="space-y-4">
    {cycles.length > 0 && <div role="status" className="rounded-md border p-3 space-y-2 break-words">
      <h3 className="font-medium">{t('traders.cycleResults')}</h3>
      {cycles.map(row => <p key={row.id} className={row.error ? 'text-destructive' : ''}>
        {rows.find(trader => trader.id === row.id)?.name ?? row.id} ·
        {' '}{row.error ? t('traders.failed') + ' ' + row.error : time(row.completedAt, i18n.language)}
        {' · '}{t('traders.nextCycle')} {time(row.nextCycleAt, i18n.language)}
      </p>)}
    </div>}
    {selected ? <TraderDetail id={selected} onBack={() => setSelected('')} onMap={onMap} onCycle={run} /> : <>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Input aria-label={t('traders.searchTraders')} placeholder={t('traders.searchTraders')}
          value={search} onChange={event => setSearch(event.target.value)} />
        <select className={selectClass} value={file} onChange={event => setFile(event.target.value)}
          aria-label={t('traders.file')}>
          <option value="">{t('traders.allFiles')}</option>
          {[...new Set(rows.map(row => row.file))].sort().map(key => <option key={key}>{key}</option>)}
        </select>
        <Button variant="outline" disabled={!rows.some(row => !row.faction)} onClick={() => run()}>{t('traders.runAll')}</Button>
      </div>
      <ReadState query={query} />
      {query.data && !visible.length && <p>{t('traders.empty')}</p>}
      {visible.map(row => <article key={row.id} className="rounded-md border p-4 space-y-3">
        <div className="flex items-center flex-wrap gap-2">
          <h3 className="font-semibold grow break-words">{row.name}</h3>
          {row.faction ? <span>{t('traders.readOnly')}</span> :
            <Button variant="outline" onClick={() => run(row.id)}>{t('traders.run')}</Button>}
          <Button onClick={() => setSelected(row.id)}>{t('traders.details')}</Button>
        </div>
        <Summary trader={row} />
      </article>)}
    </>}
  </div>;
}

function TraderDetail({ id, onBack, onMap, onCycle }: {
  id: string;
  onBack: () => void;
  onMap?: (position: Position) => void;
  onCycle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { dirty } = useTraderSession();
  const query = useRead('getTraderDetails', { id });
  const [panel, setPanel] = useState('general');
  const [editing, setEditing] = useState<Details>();
  const trader = query.data?.trader;
  const draft = editing ?? trader;
  const switchPanel = (next: string) => {
    if (editing && !window.confirm(t('traders.unsaved'))) return;
    dirty(false);
    setEditing(undefined);
    if (next) setPanel(next);
    else onBack();
  };
  const editor = {
    begin: () => { dirty(true); setEditing(draft); },
    discard: () => { dirty(false); setEditing(undefined); },
    stale: !!editing && editing.revision !== trader?.revision,
  };
  return <div className="space-y-4">
    <Button variant="outline" onClick={() => switchPanel('')}>{t('back')}</Button>
    <ReadState query={query} />
    {draft && <>
      <h3 className="font-semibold break-words">{draft.name} · {draft.id}</h3>
      {editor.stale && <p role="alert" className="text-destructive">{t('traders.conflict')}</p>}
      {draft.faction && <p>{t('traders.readOnly')}</p>}
      <Tabs activationMode="manual" value={panel} onValueChange={switchPanel}>
        <TabsList className="max-w-full overflow-x-auto justify-start h-auto">
          {['general', 'stock', 'economy', 'clothing'].map(key =>
            <TabsTrigger key={key} value={key} className="min-h-10">{t('traders.' + key)}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="general">
          <GeneralPanel trader={draft} editor={editor} onMap={onMap} />
        </TabsContent>
        <TabsContent value="stock"><StockPanel trader={draft} editor={editor} /></TabsContent>
        <TabsContent value="economy" className="space-y-4">
          <Summary trader={draft} />
          {!draft.faction && <Button onClick={() => onCycle(id)}>{t('traders.run')}</Button>}
        </TabsContent>
        <TabsContent value="clothing"><ClothingPanel trader={draft} editor={editor} /></TabsContent>
      </Tabs>
    </>}
  </div>;
}
