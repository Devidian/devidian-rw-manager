import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import type { GameDefinition } from '@/lib/gameDefinitions';

interface Props {
  value: string;
  onChange: (value: string) => void;
  definitions: GameDefinition[];
  disabled?: boolean;
  id?: string;
  label?: string;
}

/** A searchable game-definition input that also retains identifiers missing from a cached catalog. */
export function DefinitionSelect({ value, onChange, definitions, disabled, id, label }: Props) {
  const listId = useId();
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage?.split('-')[0] ?? 'en';
  return <>
    <Input id={id} aria-label={label} list={listId} value={value} onChange={event => onChange(event.target.value)} disabled={disabled} />
    <datalist id={listId}>
      {definitions.map(definition => <option key={definition.id} value={definition.id}>{definition.localizedNames?.[language] || definition.name}</option>)}
    </datalist>
  </>;
}
