import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ItemLabel, ItemPicker, ReadState, selectClass } from './GameData';

import { RecipePrices } from './RecipePrices';
import type { Offer } from './offers';
import { useItems, useRead } from './session';

const decimals = ['basePrice', 'minPriceMultiplier', 'maxPriceMultiplier', 'spreadPercent', 'drainPercent'];
const groupClass = 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3 rounded-md border p-4 min-w-0';
const legendClass = 'px-2 font-semibold';
const supplyModes = ['STATIC', 'PLAYER_SUPPLIED', 'LOOT', 'SYSTEM_SUPPLIED', 'HYBRID'];

export function VisualEditor({ file, offers, editable, errors, onChange }: {
  file?: string;
  offers: Offer[];
  editable: boolean;
  errors: string[];
  onChange: (rows: Offer[]) => void;
}) {
  const { t } = useTranslation();
  const { query, items } = useItems();
  const [selected, setSelected] = useState(0);
  const [search, setSearch] = useState('');
  const row = offers[selected];
  const itemName = String(row?.itemName ?? '');
  const item = items.get(itemName);
  const variant = Number(row?.itemVariant ?? 0);
  const currencyList = useRead('previewTraderOffer', { content: '[]' });
  const currency = String(row?.currency ?? '');
  const currencies = currencyList.data?.currencies ?? [];
  const content = row?.id && itemName && Number(row.amount) > 0 &&
    (row.basePrice != null || row.price != null) ? JSON.stringify([row]) : '';
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(content), 350);
    return () => window.clearTimeout(timer);
  }, [content]);
  const preview = useRead('previewTraderOffer', { content, ...(file ? { file } : {}) },
    !!content && content === settled);
  const prices = content && content === settled && !preview.isError && !preview.isFetching
    ? preview.data?.prices : undefined;
  const matches = offers.map((offer, index) => ({ index, name: String(offer.itemName ?? ''), id: String(offer.id ?? '') }))
    .filter(({ id, name }) => [id, name, items.get(name)?.name].join(' ').toLowerCase().includes(search.toLowerCase()));
  const enabled = row?.isEnabled ?? row?.enabled ?? (row?.buyEnabled === true || row?.sellEnabled === true);
  const update = (key: string, value: unknown) => {
    const next = { ...row, [key]: value };
    if (value === undefined) delete next[key];
    onChange(offers.map((offer, index) => index === selected ? next : offer));
  };
  const errorFor = (key: string) => errors.find(error => error.includes('[' + selected + '].' + key));
  const field = (key: string, text = false) => {
    const error = errorFor(key);
    return <label key={key} className="space-y-1 min-w-0">
      <span className="text-sm break-words">{t('traders.' + (key === 'stock' ? 'initialStock' : key))}</span>
      <Input disabled={!editable} value={String(row[key] ?? '')} type={text ? 'text' : 'number'} min={text ? undefined : 0}
        step={decimals.includes(key) ? 'any' : 1} aria-invalid={!!error}
        onChange={event => {
          const value = event.target.value;
          update(key, value === '' ? undefined : text ? value : Number(value));
        }} />
      {error && <span className="text-destructive text-xs break-words">{error}</span>}
    </label>;
  };
  return <div className="space-y-3">
    <ReadState query={query} />
    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
      <Input aria-label={t('traders.searchItems')} placeholder={t('traders.searchItems')}
        value={search} onChange={event => setSearch(event.target.value)} />
      <select className={selectClass} value={row ? selected : ''} aria-label={t('traders.offers')}
        onChange={event => setSelected(Number(event.target.value))}>
        {!row && <option value="">{t('traders.empty')}</option>}
        {row && !matches.some(match => match.index === selected) && <option value={selected}>{itemName}</option>}
        {matches.map(({ index, id, name }) => <option key={index} value={index}>
          {index + 1} · {items.get(name)?.name ?? name} · {id}
        </option>)}
      </select>
      {editable && <Button onClick={() => {
        setSearch('');
        setSelected(offers.length);
        onChange([...offers, { id: '', itemName: '', itemVariant: 0, amount: 1, basePrice: 10, isEnabled: true,
          stockMode: 'HYBRID', stock: 0, targetStock: 10, stockLimit: 100, minPriceMultiplier: 0.25,
          maxPriceMultiplier: 4, spreadPercent: 25, drainPercent: 50, drainMax: 5, restockMax: 1,
          perPlayerDailySellLimit: 0, globalDailySellLimit: 0 }]);
      }}>{t('traders.add')}</Button>}
    </div>
    {row && <>
      <div className="flex items-center flex-wrap gap-2">
        <ItemLabel item={item} id={itemName} />
        {editable && <Button variant="destructive" onClick={() => {
          if (!window.confirm(t('traders.confirmRemove'))) return;
          onChange(offers.filter((_, index) => index !== selected));
          setSelected(Math.max(0, selected - 1));
        }}>{t('traders.remove')}</Button>}
      </div>
      <div className="space-y-4 min-w-0">
        {editable && <ItemPicker value={itemName} onChange={next => {
          const nextVariant = next.variants[0] ?? 0;
          const id = !row.id || row.id === itemName + '.' + variant ? next.id + '.' + nextVariant : row.id;
          onChange(offers.map((offer, index) => index === selected
            ? { ...offer, id, itemName: next.id, itemVariant: nextVariant } : offer));
        }} />}
        <fieldset disabled={!editable} className={groupClass}>
          <legend className={legendClass}>{t('traders.general')}</legend>
          {field('id', true)}
          <label className="space-y-1 min-w-0">
            <span className="text-sm">{t('traders.itemVariant')}</span>
            <select className={selectClass} value={variant} aria-invalid={!!errorFor('itemVariant')}
              onChange={event => update('itemVariant', Number(event.target.value))}>
              {[...new Set([variant, ...(item?.variants ?? [])])].map(value => <option key={value}>{value}</option>)}
            </select>
            {errorFor('itemVariant') && <span className="text-xs text-destructive">{errorFor('itemVariant')}</span>}
          </label>
          <label className="flex gap-2 items-center text-sm">
            <input type="checkbox" checked={enabled === true}
              onChange={event => update('isEnabled', event.target.checked)} />
            {t('traders.isEnabled')}
          </label>
          {field('amount')}
          <label className="space-y-1 min-w-0">
            <span className="text-sm">{t('traders.currency')}</span>
            <select className={selectClass} value={currency} aria-invalid={!!errorFor('currency')}
              disabled={!currencyList.data} onChange={event => update('currency', event.target.value || undefined)}>
              <option value="">{t('traders.inheritCurrency')}</option>
              {currency && !currencies.includes(currency) && <option value={currency} disabled>{currency}</option>}
              {currencies.map(code => <option key={code}>{code}</option>)}
            </select>
            {errorFor('currency') && <span className="text-xs text-destructive">{errorFor('currency')}</span>}
          </label>
          <ReadState query={currencyList} />
        </fieldset>
        <fieldset disabled={!editable} className={groupClass}>
          <legend className={legendClass}>{t('traders.stock')}</legend>
          <label className="space-y-1 min-w-0">
            <span className="text-sm">{t('traders.stockMode')}</span>
            <select className={selectClass} value={String(row.stockMode ?? 'STATIC')}
              onChange={event => update('stockMode', event.target.value)}>
              {supplyModes.map(mode => <option key={mode}>{mode}</option>)}
            </select>
          </label>
          {['stock', 'targetStock', 'stockLimit'].map(key => field(key))}
          <p className="text-sm text-muted-foreground col-span-full">{t('traders.stockHint')}</p>
        </fieldset>
        <fieldset className={groupClass}>
          <legend className={legendClass}>{t('traders.economy')}</legend>
          {['basePrice', 'minPriceMultiplier', 'maxPriceMultiplier', 'spreadPercent'].map(key => field(key))}
          <div className="col-span-full space-y-2">
            <h4 className="font-medium">{t('traders.preview')}</h4>
            {content && content !== settled && <p role="status">{t('traders.loading')}</p>}
            {content && content === settled && <ReadState query={preview} />}
            {!content && <p className="text-muted-foreground text-sm">{t('traders.previewHint')}</p>}
            {prices?.map((price, index) => <dl key={price.id ?? index}
              className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 rounded-md bg-muted/40 p-3 text-sm break-words">
              <div>
                <dt className="text-muted-foreground">{t('traders.traders')}</dt>
                <dd>{price.name ?? price.id ?? t('traders.unassigned')}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t(price.id ? 'traders.currentStock' : 'traders.initialStock')}</dt>
                <dd>{price.stock}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('traders.playerBuyPrice')}</dt>
                <dd>{price.playerBuyPrice} {price.currency}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('traders.playerSellPrice')}</dt>
                <dd>{price.playerSellPrice} {price.currency}</dd>
              </div>
            </dl>)}
          </div>
          {itemName && <RecipePrices itemName={itemName} variant={variant} file={file} />}
        </fieldset>
        <fieldset disabled={!editable} className={groupClass}>
          <legend className={legendClass}>{t('traders.lifecycle')}</legend>
          {['drainPercent', 'drainMax', 'restockMax', 'perPlayerDailySellLimit', 'globalDailySellLimit'].map(key => field(key))}
        </fieldset>
      </div>
    </>}
  </div>;
}
