import { useState } from 'react';
import { Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Item } from '@/lib/traders';
import { useCatalog, useItems } from './session';

export const selectClass = 'w-full min-w-0 h-10 rounded-md border border-input bg-background px-2 text-sm';

export function ReadState({ query }: { query: { isError: boolean; isFetching: boolean; refetch: () => unknown } }) {
  const { t } = useTranslation();
  if (query.isError) return <div role="alert" className="flex items-center gap-2 text-destructive">
    {t('traders.failed')}
    <Button variant="outline" onClick={() => query.refetch()}>{t('refresh')}</Button>
  </div>;
  return query.isFetching ? <p role="status">{t('traders.loading')}</p> : null;
}

export function ItemLabel({ item, id }: { item?: Item; id: string }) {
  return <span className="inline-flex items-center gap-2 min-w-0 break-words">
    <Package className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    {item?.name ?? id}
  </span>;
}

export function ItemPicker({ value, onChange, slot }: {
  value: string;
  onChange: (item: Item) => void;
  slot?: string;
}) {
  const { t } = useTranslation();
  const { query, items } = useItems();
  const [search, setSearch] = useState('');
  const results = [...items.values()].filter(item =>
    (!slot || item.slots?.some(type => type.toLowerCase() === slot.toLowerCase())) &&
    (item.name + ' ' + item.id).toLowerCase().includes(search.trim().toLowerCase()));
  const selected = items.get(value);
  return <div className="space-y-2 min-w-0">
    <ReadState query={query} />
    <Input aria-label={t('traders.searchItems')} placeholder={t('traders.searchItems')}
      value={search} onChange={event => setSearch(event.target.value)} />
    <select aria-label={t('traders.item')} className={selectClass} value={value}
      onChange={event => {
        const item = items.get(event.target.value);
        if (item) onChange(item);
      }}>
      <option value="" disabled>{t('traders.choose')}</option>
      {value && !results.some(item => item.id === value) && <option value={value}>{selected?.name ?? value}</option>}
      {results.map(item => <option key={item.id} value={item.id}>{item.name} · {item.id}</option>)}
    </select>
    {value && <ItemLabel item={selected} id={value} />}
    {!results.length && query.data && <p className="text-sm text-muted-foreground">{t('traders.empty')}</p>}
  </div>;
}

function Filter({ label, options, value, onChange }: {
  label: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return <select className={selectClass} aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    <option value="">{label}</option>
    {[...new Set(options)].sort().map(key => <option key={key} value={key}>{key}</option>)}
  </select>;
}

export function GameData() {
  const { t } = useTranslation();
  const [recipes, setRecipes] = useState(false);
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2">
      <Button variant={recipes ? 'outline' : 'default'} aria-pressed={!recipes} onClick={() => setRecipes(false)}>
        {t('traders.items')}
      </Button>
      <Button variant={recipes ? 'default' : 'outline'} aria-pressed={recipes} onClick={() => setRecipes(true)}>
        {t('traders.recipes')}
      </Button>
    </div>
    {recipes ? <Recipes /> : <Items />}
  </div>;
}

function Items() {
  const { t } = useTranslation();
  const { query } = useItems();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [category, setCategory] = useState('');
  const rows = query.data ?? [];
  const matches = rows.filter(item => (!type || item.type === type) && (!category || item.category === category)
    && (item.name + ' ' + item.id).toLowerCase().includes(search.toLowerCase()));
  return <>
    <div className="grid gap-2 sm:grid-cols-3">
      <Input aria-label={t('traders.searchItems')} placeholder={t('traders.searchItems')}
        value={search} onChange={event => setSearch(event.target.value)} />
      <Filter label={t('traders.type')} options={rows.map(item => item.type)} value={type} onChange={setType} />
      <Filter label={t('traders.category')} options={rows.map(item => item.category)} value={category} onChange={setCategory} />
    </div>
    <ReadState query={query} />
    {query.data && <Results key={JSON.stringify([search, type, category])} count={matches.length}>
      {index => {
        const item = matches[index];
        return <article key={item.id} className="space-y-1 rounded-md border p-3 break-words">
          <h4 className="font-medium"><ItemLabel item={item} id={item.id} /></h4>
          <p className="text-sm text-muted-foreground">{item.id} · {item.type} · {item.category}</p>
          <p>{t('traders.stackSize')} {item.stackSize} · {t('traders.variants')} {item.variants.join(', ')}</p>
          {!!item.slots?.length && <p>{item.slots.join(', ')}</p>}
        </article>;
      }}
    </Results>}
  </>;
}

function Recipes() {
  const { t } = useTranslation();
  const query = useCatalog('getAllRecipes');
  const [search, setSearch] = useState('');
  const matches = (query.data ?? []).filter(recipe =>
    [recipe.name, recipe.result, recipe.id, ...recipe.stations, ...recipe.ingredients.map(part => part.name)]
      .join(' ').toLowerCase().includes(search.toLowerCase()));
  return <>
    <Input aria-label={t('traders.searchRecipes')} placeholder={t('traders.searchRecipes')}
      value={search} onChange={event => setSearch(event.target.value)} />
    <ReadState query={query} />
    {query.data && <Results key={search} count={matches.length}>
      {index => {
        const recipe = matches[index];
        return <article key={recipe.id} className="space-y-1 rounded-md border p-3 break-words">
          <h4 className="font-medium">{recipe.amount} × {recipe.name}</h4>
          <p className="text-sm text-muted-foreground">{recipe.id} · {recipe.result}</p>
          <p>{t('traders.ingredients')} {recipe.ingredients.map(part => part.count + ' × ' + part.name).join(', ')}</p>
          {!!recipe.stations.length && <p>{t('traders.stations')} {recipe.stations.join(', ')}</p>}
        </article>;
      }}
    </Results>}
  </>;
}

function Results({ count, children }: { count: number; children: (index: number) => React.ReactNode }) {
  const { t } = useTranslation();
  const [limit, setLimit] = useState(40);
  if (!count) return <p>{t('traders.empty')}</p>;
  return <>
    <div className="grid gap-2 lg:grid-cols-2">{Array.from({ length: Math.min(count, limit) }, (_, index) => children(index))}</div>
    {count > limit && <Button variant="outline" onClick={() => setLimit(limit + 40)}>{t('traders.more')} ({count - limit})</Button>}
  </>;
}
