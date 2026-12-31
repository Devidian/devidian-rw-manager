import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import type { Details, Garment, Stock } from '@/lib/traders';
import { useRead, useTraderSession, useItems } from './session';
import { ItemLabel, ItemPicker, ReadState, selectClass } from './GameData';

interface Editor {
  begin: () => void;
  discard: () => void;
  stale: boolean;
}
interface Props { trader: Details; editor: Editor }

function Save({ editor, submit, disabled = false }: { editor: Editor; submit: () => void; disabled?: boolean }) {
  const { t } = useTranslation();
  return <div className="flex flex-wrap gap-2">
    <Button disabled={editor.stale || disabled} onClick={submit}>{t('save')}</Button>
    <Button variant="outline" onClick={editor.discard}>{t('cancel')}</Button>
  </div>;
}

export function GeneralPanel({ trader, editor, onMap }: Props & { onMap?: (position: { x: number; z: number }) => void }) {
  const { t } = useTranslation();
  const { showSystemOfferFiles } = useAuth();
  const { request } = useTraderSession();
  const [name, setName] = useState<string>();
  const [file, setFile] = useState<string>();
  const files = useRead('getOfferFileList', {}, !trader.faction);
  const { id, revision, x, y, z } = trader;
  const reset = () => { setName(undefined); setFile(undefined); editor.discard(); };
  const save = async () => {
    try {
      if (name !== undefined) await request('updateTraderName', { id, name: name.trim(), revision });
      else if (file && window.confirm(t('traders.confirmFile', { file }))) await request('updateTraderFile', { id, file, revision });
      else return;
      reset();
    } catch { /* Keep the original revision and draft for reconciliation. */ }
  };
  return <div className="space-y-4 rounded-md border p-4">
    <div className="flex items-center flex-wrap gap-3">
      <span>{t('traders.position')} X {x} · Y {y} · Z {z}</span>
      {onMap && <Button disabled={name !== undefined || file !== undefined} variant="outline"
        onClick={() => onMap({ x, z })}>{t('traders.map')}</Button>}
    </div>
    {trader.faction ? <p>{trader.file}</p> : <>
      <label className="block space-y-1">
        <span>{t('name')}</span>
        <Input disabled={file !== undefined} maxLength={64} value={name ?? trader.name} onChange={event => {
          editor.begin();
          setName(event.target.value);
        }} />
      </label>
      <ReadState query={files} />
      <label className="block space-y-1">
        <span>{t('traders.file')}</span>
        <select className={selectClass} value={file ?? trader.file} disabled={name !== undefined || !files.data}
          onChange={event => { editor.begin(); setFile(event.target.value); }}>
          <option value={trader.file}>{trader.file}</option>
          {files.data?.files.filter(row => (showSystemOfferFiles || row.editable === true) &&
            row.file !== trader.file && !row.file.toLowerCase().startsWith('faction.'))
            .map(row => <option key={row.file}>{row.file}</option>)}
        </select>
      </label>
      {(name !== undefined || file !== undefined) && <Save editor={{ ...editor, discard: reset }} submit={save}
        disabled={name !== undefined ? !name.trim() || name.trim() === trader.name : file === trader.file} />}
    </>}
  </div>;
}

export function StockPanel({ trader, editor }: Props) {
  const { t } = useTranslation();
  const { request } = useTraderSession();
  const { query, items } = useItems();
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState('');
  const [edit, setEdit] = useState<{ offer: Stock; stock: string }>();
  const visible = trader.offers.filter(offer => (!mode || mode === offer.stockMode) &&
    [offer.id, offer.itemName, items.get(offer.itemName)?.name].join(' ').toLowerCase().includes(search.toLowerCase()));
  const reset = () => { setEdit(undefined); editor.discard(); };
  const save = async () => {
    if (!edit) return;
    try {
      await request('updateTraderOffer', {
        id: trader.id, revision: trader.revision, offerId: edit.offer.id, stock: Number(edit.stock),
      });
      reset();
    } catch { /* Keep pending input on rejected stock updates. */ }
  };
  return <div className="space-y-3">
    <ReadState query={query} />
    <div className="grid gap-2 sm:grid-cols-2">
      <Input value={search} disabled={!!edit} placeholder={t('traders.searchItems')} aria-label={t('traders.searchItems')}
        onChange={event => setSearch(event.target.value)} />
      <select className={selectClass} aria-label={t('traders.stockMode')} value={mode} disabled={!!edit}
        onChange={event => setMode(event.target.value)}>
        <option value="">{t('traders.stockMode')}</option>
        {[...new Set(trader.offers.map(offer => offer.stockMode))].map(key => <option key={key}>{key}</option>)}
      </select>
    </div>
    {!visible.length && <p>{t('traders.empty')}</p>}
    {visible.map(offer => <article key={offer.id} className="space-y-2 border rounded-md p-3 break-words">
      <h4 className="font-medium"><ItemLabel item={items.get(offer.itemName)} id={offer.itemName} /> · {offer.itemVariant}
        {' · '}{offer.amount} × · {offer.id}</h4>
      <p className="text-sm text-muted-foreground">{offer.stockMode}{!offer.enabled && ' · ' + t('traders.inactive')}</p>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 text-sm">
        {(['stock', 'targetStock', 'stockLimit', 'playerBuyPrice', 'playerSellPrice'] as const).map(key =>
          <div key={key}><dt className="text-muted-foreground">{t('traders.' + key)}</dt>
            <dd>{offer[key]} {key.endsWith('Price') && offer.currency}</dd>
          </div>)}
      </dl>
      {!trader.faction && (edit?.offer.id === offer.id ? <div className="flex flex-wrap gap-2">
        <Input className="w-36" type="number" aria-label={t('traders.stock')} min={0} step={1}
          max={offer.stockLimit || undefined} value={edit.stock} onChange={event => setEdit({ offer, stock: event.target.value })} />
        <Save editor={{ ...editor, discard: reset }} submit={save}
          disabled={!edit.stock || !Number.isSafeInteger(Number(edit.stock)) || Number(edit.stock) < 0 ||
            Number(edit.stock) === offer.stock || (offer.stockLimit > 0 && Number(edit.stock) > offer.stockLimit)} />
      </div> : <Button variant="outline" disabled={!!edit} onClick={() => {
        editor.begin();
        setEdit({ offer, stock: String(offer.stock) });
      }}>{t('traders.changeStock')}</Button>)}
    </article>)}
  </div>;
}

const slots = ['Head', 'Face', 'Top', 'Legs', 'Feet'];
const colorString = (color: number) => '#' + color.toString(16).padStart(6, '0');

export function ClothingPanel({ trader, editor }: Props) {
  const { t } = useTranslation();
  const { request } = useTraderSession();
  const { items, query } = useItems();
  const [changes, setChanges] = useState<Record<string, Garment>>({});
  const [complete, setComplete] = useState(false);
  const [editing, setEditing] = useState('');
  const clothing = slots.map(slot => changes[slot] ?? trader.clothing.find(item => item.slot === slot)
    ?? { slot, itemName: null, color: 0 });
  const change = (garment: Garment) => {
    editor.begin();
    const next = { ...changes };
    const covered = garment.itemName ? items.get(garment.itemName)?.slots ?? [garment.slot] : [garment.slot];
    const displaced = new Set(clothing.filter(row => covered.includes(row.slot)).map(row => row.itemName));
    for (const row of clothing) {
      if (row.itemName && displaced.has(row.itemName)) next[row.slot] = { ...row, itemName: null, color: 0 };
      if (covered.includes(row.slot)) next[row.slot] = { ...garment, slot: row.slot, color: 0 };
    }
    setChanges(next);
  };
  const reset = () => {
    setChanges({});
    setEditing('');
    setComplete(false);
    editor.discard();
  };
  const save = async () => {
    try {
      await request('updateTraderClothing', {
        id: trader.id, revision: trader.revision, complete,
        clothing: (complete ? clothing : Object.values(changes)).map(({ slot, itemName }) => ({ slot, itemName })),
      });
      reset();
    } catch { /* The draft remains available for correction. */ }
  };
  return <div className="space-y-3">
    <ReadState query={query} />
    {clothing.map(garment => <article key={garment.slot} className="border rounded-md p-3 space-y-3">
      <div className="flex gap-3 items-center flex-wrap">
        <h4 className="font-medium grow">{t('traders.' + garment.slot)}</h4>
        {garment.itemName ? <ItemLabel item={items.get(garment.itemName)} id={garment.itemName} /> : t('traders.none')}
        {garment.itemName && !changes[garment.slot] && <span>{t('traders.color')} {colorString(garment.color)}</span>}
        {!trader.faction && <Button variant="outline" onClick={() => setEditing(editing === garment.slot ? '' : garment.slot)}>
          {t('traders.edit')}
        </Button>}
      </div>
      {editing === garment.slot && <>
        <ItemPicker slot={garment.slot} value={garment.itemName ?? ''} onChange={item => change({ ...garment, itemName: item.id })} />
        {garment.itemName && <div className="flex gap-2 items-center flex-wrap">
          <span className="text-sm text-muted-foreground">{t('traders.colorUnsupported')}</span>
          <Button variant="outline" onClick={() => change({ ...garment, itemName: null })}>{t('traders.remove')}</Button>
        </div>}
      </>}
    </article>)}
    {Object.keys(changes).length > 0 && <>
      <label className="flex gap-2 items-center">
        <input type="checkbox" checked={complete} onChange={event => setComplete(event.target.checked)} />
        {t('traders.complete')}
      </label>
      <Save editor={{ ...editor, discard: reset }} submit={save} />
    </>}
  </div>;
}
