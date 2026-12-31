import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Item, Recipe } from '@/lib/traders';
import { useCatalog, useItems, useRead, useTraderSession } from './session';
import { ReadState } from './GameData';

function matches(recipe: Recipe, item: string) {
  // Kit recipes expose the carrier as result and the specific definition as recipe name.
  const carrier = /^(objectkit.*|clothingitem|constructionitem|plantitem)$/i.test(recipe.result);
  const output = carrier ? recipe.definition : recipe.result;
  return output === item;
}

function alternatives(part: Recipe['ingredients'][number], items: Map<string, Item>) {
  return part.groupOnly ? [...items.values()].filter(item => item.group === part.id).map(item => item.id) : [part.id];
}

export function RecipePrices({ itemName, variant, file }: { itemName: string; variant: number; file?: string }) {
  const { t, i18n } = useTranslation();
  const { url } = useTraderSession();
  const key = 'rwm.traders.includeSystem.' + url;
  const [includeSystem, setIncludeSystem] = useState(() => {
    try { return localStorage.getItem(key) === 'true'; } catch { return false; }
  });
  const catalog = useCatalog('getAllRecipes');
  const { items, query } = useItems();
  const candidates = (catalog.data ?? []).filter(recipe => matches(recipe, itemName));
  const exact = candidates.filter(recipe => (recipe.texture ?? 0) === variant);
  // A variant family can also contain individual recipes with different ingredients.
  const recipes = exact.length ? exact : candidates.filter(recipe => recipe.hasVariants);
  const names = [...new Set(recipes.flatMap(recipe =>
    recipe.ingredients.flatMap(part => alternatives(part, items))))].sort();
  const prices = useRead('getIngredientPrices', { items: names, includeSystem }, names.length > 0 && !!query.data);
  const format = new Intl.NumberFormat(i18n.language, { maximumSignificantDigits: 15 });
  return <section className="col-span-full min-w-0 space-y-3 border-t pt-3 text-sm">
    <div className="flex flex-wrap justify-between gap-2">
      <h4 className="font-medium">{t('traders.recipePrices')}</h4>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={includeSystem} onChange={event => {
          const checked = event.target.checked;
          setIncludeSystem(checked);
          try { localStorage.setItem(key, String(checked)); } catch { /* Session-only when storage is disabled. */ }
        }} />
        {t('traders.includeSystem')}
      </label>
    </div>
    <ReadState query={catalog} />
    {catalog.data && !recipes.length && <p className="text-muted-foreground">{t('traders.noRecipe')}</p>}
    {!!recipes.length && <>
      <p className="text-muted-foreground">{t('traders.priceScope')}</p>
      <ReadState query={prices} />
      {recipes.map(recipe => <article key={recipe.id} className="rounded-md border p-3 break-words">
        <h5 className="font-medium">#{recipe.id} · {t('traders.output')} {recipe.amount} × {items.get(itemName)?.name ?? itemName}</h5>
        {!!recipe.stations.length && <p className="text-muted-foreground">{recipe.stations.join(', ')}</p>}
        <dl className="divide-y">
          {recipe.ingredients.map((part, index) => {
            const ids = alternatives(part, items);
            const hits = prices.data?.prices.filter(row => row.file !== file && ids.includes(row.itemName) &&
              (part.texture == null || part.texture < 0 || part.texture === row.itemVariant));
            return <div key={index} className="grid gap-1 py-2 md:grid-cols-3">
              <dt>{part.count} × {part.name}{part.consume === false && ' · ' + t('traders.notConsumed')}</dt>
              <dd className="md:col-span-2 space-y-1">
                {hits?.map((row, i) => <div key={i} className="flex flex-wrap justify-between gap-x-3">
                  <span>{row.itemName}.{row.itemVariant} · {row.file}</span>
                  <span className="font-medium tabular-nums">{format.format(row.basePrice)} {row.currency}</span>
                </div>)}
                {query.data && !prices.isError && (!ids.length || hits?.length === 0) &&
                  <span className="text-muted-foreground">{t('traders.noPrice')}</span>}
              </dd>
            </div>;
          })}
        </dl>
      </article>)}
    </>}
  </section>;
}
