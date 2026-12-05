import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import type { GameDefinition } from '@/lib/gameDefinitions';

interface Props {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  definitions: GameDefinition[] | null;
}

export function DefinitionMultiSelect({ label, values, onChange, definitions }: Props) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const language = i18n.resolvedLanguage?.split('-')[0] ?? 'en';
  const candidates = (definitions ?? []).filter(item => !values.includes(item.id) &&
    `${item.id} ${item.name} ${item.localizedNames?.[language] ?? ''}`.toLowerCase().includes(query.toLowerCase())).slice(0, 30);
  const add = (value: string) => {
    onChange([...values, value]);
    setQuery(''); setActive(0); setOpen(false);
  };
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-1">{values.map((value, index) => {
      const definition = definitions?.find(item => item.id === value);
      return <Badge key={`${value}-${index}`} variant={definition ? 'secondary' : 'outline'} className="gap-1">
        {definition?.localizedNames?.[language] || definition?.name || value}
        <button type="button" disabled={definitions === null} aria-label={t('bossEditor.removeValue', { value })} className="ml-1 disabled:opacity-50" onClick={() => onChange(values.filter((_, i) => i !== index))}>×</button>
      </Badge>;
    })}</div>
    <div className="relative">
      <Input aria-label={label} role="combobox" aria-autocomplete="list" aria-expanded={open && candidates.length > 0}
        aria-controls={`${id}-list`} aria-activedescendant={open && candidates[active] ? `${id}-${active}` : undefined}
        value={query} disabled={definitions === null} placeholder={t('bossEditor.searchDefinitions')}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}
        onChange={event => { setQuery(event.target.value); setActive(0); setOpen(true); }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown' && candidates.length) { event.preventDefault(); setOpen(true); setActive(index => Math.min(index + 1, candidates.length - 1)); }
          if (event.key === 'ArrowUp' && candidates.length) { event.preventDefault(); setOpen(true); setActive(index => Math.max(index - 1, 0)); }
          if (event.key === 'Enter' && open && candidates[active]) { event.preventDefault(); add(candidates[active].id); }
          if (event.key === 'Escape') setOpen(false);
        }} />
      {open && candidates.length > 0 && <ul id={`${id}-list`} role="listbox" className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
        {candidates.map((item, index) => <li id={`${id}-${index}`} key={item.id} role="option" aria-selected={index === active}
          className={`cursor-pointer rounded px-2 py-1 text-sm ${index === active ? 'bg-accent' : ''}`}
          onMouseDown={event => event.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => add(item.id)}>
          {item.localizedNames?.[language] || item.name} <span className="text-muted-foreground">({item.id})</span>
        </li>)}
      </ul>}
    </div>
  </div>;
}
