import { ArrowDown, ArrowUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

interface CatalogSortProps<Key extends string> {
  value: Key;
  direction: 'asc' | 'desc';
  labels: Record<Key, string>;
  onSort: (key: Key) => void;
}

export function CatalogSort<Key extends string>({ value, direction, labels, onSort }: CatalogSortProps<Key>) {
  const { t } = useTranslation();
  return (
    <div className="catalog-sort">
      <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-muted-foreground">
        {t('sortBy')}
        <select className="h-11 min-w-0 flex-1 rounded-md border border-input bg-card px-2 text-foreground"
          value={value} onChange={event => onSort(event.target.value as Key)}>
          {(Object.keys(labels) as Key[]).map(key => <option key={key} value={key}>{labels[key]}</option>)}
        </select>
      </label>
      <Button variant="outline" className="h-11 w-11 p-0" onClick={() => onSort(value)}
        aria-label={t(direction === 'asc' ? 'sortDescending' : 'sortAscending')}>
        {direction === 'asc' ? <ArrowUp /> : <ArrowDown />}
      </Button>
    </div>
  );
}
