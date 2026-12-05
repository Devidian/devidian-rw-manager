import { DefinitionMultiSelect } from '@/components/DefinitionMultiSelect';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { authHeaders } from '@/lib/authApi';
import { fetchGameDefinitions, type GameDefinition } from '@/lib/gameDefinitions';
import { DefinitionSelect } from '@/components/DefinitionSelect';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';

type Kind = 'boss' | 'loot' | 'names';
type Value = Record<string, unknown>;
type Group = { id: string; name: string };
type Usage = { bossId: string; bossName: string; field: string };
type Result = { revision?: string; groups?: Group[]; value?: Value; usage?: Usage[]; error?: string; details?: unknown };

type Props = { baseUrl: string; serverId: string; available?: boolean; nameGroupsAvailable?: boolean; onDirtyChange: (dirty: boolean) => void };

function isRecord(value: unknown): value is Value {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function isUsage(value: unknown): value is Usage {
  return isRecord(value) && typeof value.bossId === 'string' && typeof value.bossName === 'string' && typeof value.field === 'string';
}
function hasRevision(value: Result): boolean {
  return typeof value.revision === 'string' && value.revision.length > 0;
}
const entryNumberFields = ['weight', 'minStack', 'maxStack', 'minSpawnLevel'];

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'unknown';
}

export function BossesTab({ baseUrl, serverId, available = true, nameGroupsAvailable = false, onDirtyChange }: Props) {
  const { t } = useTranslation();
  const [groups, setGroups] = useState<Record<Kind, Group[]>>({ boss: [], loot: [], names: [] });
  const [expanded, setExpanded] = useState<Record<Kind, boolean>>({ boss: true, loot: false, names: false });
  const [selection, setSelection] = useState<{ kind: Kind; id: string } | null>(null);
  const [revision, setRevision] = useState('');
  const [draft, setDraft] = useState<Value | null>(null);
  const [original, setOriginal] = useState('');
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errorDetails, setErrorDetails] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [usage, setUsage] = useState<Usage[]>([]);
  const [definitions, setDefinitions] = useState<Record<'items' | 'npcs' | 'clothing', GameDefinition[] | null>>({ items: null, npcs: null, clothing: null });
  const [definitionError, setDefinitionError] = useState(false);
  const dirty = draft !== null && JSON.stringify(draft) !== original;
  const endpoint = `${baseUrl.replace(/\/$/, '')}/api/storage/server/${encodeURIComponent(serverId)}/bosses/request`;
  useEffect(() => { onDirtyChange(dirty); return () => onDirtyChange(false); }, [dirty, onDirtyChange]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const checkLink = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (target && !window.confirm(t('bossEditor.unsaved'))) { event.preventDefault(); event.stopPropagation(); }
    };
    const currentUrl = window.location.href;
    const currentState = window.history.state;
    const checkHistory = (event: PopStateEvent) => {
      if (!window.confirm(t('bossEditor.unsaved'))) {
        event.stopImmediatePropagation();
        window.history.pushState(currentState, '', currentUrl);
      }
    };
    window.addEventListener('popstate', checkHistory, true);
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', checkLink, true);
    return () => { window.removeEventListener('popstate', checkHistory, true); window.removeEventListener('beforeunload', warn); document.removeEventListener('click', checkLink, true); };
  }, [dirty, t]);

  const request = useCallback(async (body: Value): Promise<Result> => {
    let response: Response;
    try {
      response = await fetch(endpoint, { method: 'POST', headers: authHeaders(), body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    } catch (failure) {
      if (['create', 'update', 'delete'].includes(String(body.action))) throw new Error('outcome_uncertain');
      throw failure;
    }
    const mutation = ['create', 'update', 'delete'].includes(String(body.action));
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      if (mutation && response.status >= 500) throw new Error('outcome_uncertain');
      throw new Error(isRecord(data) && typeof data.error === 'string' ? data.error : `HTTP ${response.status}`);
    }
    if (!isRecord(data) || (data.error !== undefined && typeof data.error !== 'string')) throw new Error(mutation ? 'outcome_uncertain' : 'invalid_response');
    const result = data as Result;
    if (!result.error) {
      const validRevision = hasRevision(result);
      const value = result.value;
      const validValue = isRecord(value) && (body.kind === 'names' ? true : body.kind === 'loot'
        ? Array.isArray(value.entries) && value.entries.every(isRecord)
        : (body.action === 'get' || typeof value.key === 'string') && (value.weapons == null || Array.isArray(value.weapons) && value.weapons.every(item => typeof item === 'string'))
          && (value.outfits == null || Array.isArray(value.outfits) && value.outfits.every(row => Array.isArray(row) && row.every(item => typeof item === 'string'))));
      const validUsage = result.usage === undefined || Array.isArray(result.usage) && result.usage.every(isUsage);
      const validGroups = Array.isArray(result.groups) && result.groups.every(group => isRecord(group) && typeof group.id === 'string' && typeof group.name === 'string');
      const valid = validRevision && validUsage && (body.action === 'list' ? validGroups : body.action === 'delete' ? true : validValue);
      if (!valid) throw new Error(mutation ? 'outcome_uncertain' : 'invalid_response');
    }
    return result;
  }, [endpoint]);
  const refreshLists = useCallback(async () => {
    const [boss, loot, names] = await Promise.all(['boss', 'loot', ...(nameGroupsAvailable ? ['names'] : [])].map(kind => request({ action: 'list', kind })));
    if (boss.error || loot.error || names?.error) throw new Error(boss.error || loot.error || names?.error);
    setGroups(previous => ({ boss: boss.groups ?? [], loot: loot.groups ?? [], names: names?.groups ?? previous.names }));
    if (boss.revision) setRevision(current => current || boss.revision!);
    return boss.revision ?? '';
  }, [request, nameGroupsAvailable]);
  useEffect(() => { void refreshLists().catch(e => setError(errorText(e))); }, [refreshLists]);
  useEffect(() => {
    let mounted = true;
    Promise.allSettled((['items', 'npcs', 'clothing'] as const).map(category => fetchGameDefinitions(baseUrl, serverId, category))).then(results => {
      if (!mounted) return;
      setDefinitions({ items: results[0].status === 'fulfilled' ? results[0].value : null, npcs: results[1].status === 'fulfilled' ? results[1].value : null, clothing: results[2].status === 'fulfilled' ? results[2].value : null });
      setDefinitionError(results.some(result => result.status === 'rejected'));
    });
    return () => { mounted = false; };
  }, [baseUrl, serverId]);
  const confirmDiscard = () => !dirty || window.confirm(t('bossEditor.unsaved'));
  const select = async (kind: Kind, id: string) => {
    if (!confirmDiscard()) return;
    setBusy(true); setError('');
    try {
      const result = await request({ action: 'get', kind, id });
      if (result.error || !result.value) throw new Error(result.error || 'not_found');
      setSelection({ kind, id }); setDraft(result.value); setOriginal(JSON.stringify(result.value));
      setRevision(result.revision ?? ''); setUsage(result.usage ?? []); setCreating(false); setUncertain(false); setErrorDetails('');
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const create = (kind: Kind, source?: Value) => {
    if (!confirmDiscard()) return;
    const ids = new Set(groups[kind].map(group => group.id));
    let id = kind === 'boss' ? 'new_boss' : kind === 'loot' ? 'new_loot' : 'new_names';
    if (source && selection) id = `${selection.id}_copy`;
    const base = id; let suffix = 2;
    while (ids.has(id)) id = `${base}_${suffix++}`;
    const value = source ? structuredClone(source) : kind === 'boss' ? { key: id, name: '', npc: '', spawnEnvironment: 'LAND', weight: 1 } : kind === 'loot' ? { name: id, entries: [] } : {};
    if (kind === 'boss') value.key = id;
    setSelection({ kind, id }); setDraft(value); setOriginal(''); setCreating(true); setUsage([]); setError('');
  };
  const update = (key: string, value: unknown) => setDraft(current => {
    if (!current) return current;
    const next = { ...current };
    if (value === undefined) delete next[key]; else next[key] = value;
    return next;
  });
  const save = async () => {
    if (!selection || !draft || !available || (selection.kind === 'names' && !nameGroupsAvailable)) return;
    if (!selection.id.trim() || (selection.kind === 'boss' && (!String(draft.name || '').trim() || !String(draft.npc || '').trim()))) { setError('required_fields'); return; }
    setBusy(true); setError('');
    try {
      const value: Value = selection.kind === 'boss' ? { ...draft, key: selection.id } : { ...draft };
      const result = await request({ action: creating ? 'create' : 'update', kind: selection.kind, id: selection.id, revision, value });
      if (result.error) { setUsage(Array.isArray(result.details) ? result.details.filter(isUsage) : Array.isArray(result.usage) ? result.usage.filter(isUsage) : []); setErrorDetails(result.details && !Array.isArray(result.details) ? JSON.stringify(result.details) : ''); throw new Error(result.error); }
      const saved = result.value!;
      setDraft(saved); setOriginal(JSON.stringify(saved)); setRevision(result.revision!); setCreating(false);
      await refreshLists();
    } catch (e) { const message = errorText(e); setError(message === 'The operation timed out.' || message === 'outcome_uncertain' ? 'outcome_uncertain' : message); if (message === 'The operation timed out.' || message === 'outcome_uncertain') setUncertain(true); } finally { setBusy(false); }
  };
  const reconcile = async () => {
    if (!selection || !confirmDiscard()) return;
    setBusy(true);
    try {
      const result = await request({ action: 'get', kind: selection.kind, id: selection.id });
      if (result.error === 'not_found') {
        const currentRevision = await refreshLists();
        if (creating) setRevision(currentRevision);
        if (!creating) { setDraft(null); setSelection(null); }
        setUncertain(false); setError(''); return;
      }
      if (result.error || !result.value) throw new Error(result.error || 'not_found');
      setDraft(result.value); setOriginal(JSON.stringify(result.value)); setRevision(result.revision ?? '');
      setUsage(result.usage ?? []); setCreating(false); setUncertain(false); setError('');
      await refreshLists();
    } catch (failure) { setError(errorText(failure)); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!selection || !available || (selection.kind === 'names' && !nameGroupsAvailable) || !confirmDiscard() || !window.confirm(t('bossEditor.confirmDelete', { name: selection.id }))) return;
    setBusy(true); setError('');
    try {
      const result = await request({ action: 'delete', kind: selection.kind, id: selection.id, revision });
      if (result.error) { setUsage(Array.isArray(result.details) ? result.details.filter(isUsage) : Array.isArray(result.usage) ? result.usage.filter(isUsage) : []); setErrorDetails(result.details && !Array.isArray(result.details) ? JSON.stringify(result.details) : ''); throw new Error(result.error); }
      setSelection(null); setDraft(null); setUsage([]); setRevision(result.revision!); await refreshLists();
    } catch (e) { const message = errorText(e); setError(message === 'The operation timed out.' || message === 'outcome_uncertain' ? 'outcome_uncertain' : message); if (message === 'The operation timed out.' || message === 'outcome_uncertain') setUncertain(true); } finally { setBusy(false); }
  };
  const entries = useMemo(() => Array.isArray(draft?.entries) ? draft.entries as Value[] : [], [draft]);
  const updateEntry = (index: number, key: string, value: unknown) => update('entries', entries.map((entry, i) => {
    if (i !== index) return entry;
    const next = { ...entry };
    if (value === undefined) delete next[key]; else next[key] = value;
    return next;
  }));
  const field = (key: string, type = 'text') => <label key={key} className="space-y-1 text-sm"><span>{t(`bossEditor.fields.${key}`)}</span><Input type={type} value={String(draft?.[key] ?? '')} onChange={event => update(key, type === 'number' ? (event.target.value === '' ? undefined : Number(event.target.value)) : event.target.value)} /></label>;
  return <div className="grid gap-4 md:grid-cols-[15rem_minmax(0,1fr)]">
    <Card><CardContent className="space-y-5 p-4">{(['boss', 'loot', ...(nameGroupsAvailable || selection?.kind === 'names' ? ['names'] : [])] as Kind[]).map(kind => <section key={kind} className="space-y-2">
      <button type="button" className="flex w-full items-center justify-between font-semibold" aria-expanded={expanded[kind]} onClick={() => setExpanded(current => ({ ...current, [kind]: !current[kind] }))}><span>{t(`bossEditor.${kind}Groups`)}</span><span aria-hidden="true">{expanded[kind] ? '−' : '+'}</span></button>
      {expanded[kind] && <><Button size="sm" variant="outline" disabled={busy || (kind === 'names' && !nameGroupsAvailable)} onClick={() => create(kind)}>{t('bossEditor.create')}</Button>
      <div className="flex flex-col gap-1">{groups[kind].map(group => <Button key={group.id} variant={selection?.kind === kind && selection.id === group.id && !creating ? 'secondary' : 'ghost'} className="justify-start truncate" onClick={() => void select(kind, group.id)} disabled={busy || (kind === 'names' && !nameGroupsAvailable)}>{group.name || group.id}</Button>)}</div></>}
    </section>)}</CardContent></Card>
    <Card><CardContent className="space-y-4 p-4">
      {error && <div role="alert" className="text-sm text-destructive">{t(`bossEditor.errors.${error}`, { defaultValue: t('bossEditor.errors.generic', { error }) })}{errorDetails && <pre className="whitespace-pre-wrap">{errorDetails}</pre>}</div>}
      {(!available || (selection?.kind === 'names' && !nameGroupsAvailable)) && <p role="status" className="text-sm text-destructive">{t('bossEditor.capabilityUnavailable')}</p>}
      {definitionError && <p className="text-sm text-muted-foreground">{t('bossEditor.definitionsUnavailable')}</p>}
      {!draft || !selection ? <p className="text-muted-foreground">{t('bossEditor.selectGroup')}</p> : <>
        <div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto text-lg font-semibold">{selection.id}</h2>
          <Button variant="outline" disabled={busy || (selection.kind === 'names' && !nameGroupsAvailable)} onClick={() => create(selection.kind, draft)}>{t('bossEditor.duplicate')}</Button>
          {(!creating || uncertain || error === 'conflict') && <Button variant="outline" disabled={busy || (selection.kind === 'names' && !nameGroupsAvailable)} onClick={() => void reconcile()}>{t('bossEditor.reload')}</Button>}
          {!creating && <Button variant="destructive" disabled={busy || uncertain || !available || (selection.kind === 'names' && (!nameGroupsAvailable || usage.length > 0))} onClick={() => void remove()}>{t('bossEditor.delete')}</Button>}
          <Button variant="outline" disabled={busy || !dirty} onClick={() => { if (creating) { setDraft(null); setSelection(null); } else if (confirmDiscard()) setDraft(JSON.parse(original)); setError(''); }}>{t('bossEditor.discard')}</Button>
          <Button disabled={busy || !dirty || uncertain || !available || (selection.kind === 'names' && !nameGroupsAvailable)} onClick={() => void save()}>{t('bossEditor.save')}</Button>
        </div>
        {creating && <label className="block space-y-1 text-sm"><span>{t('bossEditor.fields.key')}</span><Input value={selection.id} onChange={event => { setSelection({ ...selection, id: event.target.value }); if (selection.kind === 'boss') update('key', event.target.value); }} /></label>}
        {selection.kind === 'boss' ? <div className="space-y-5">
          <section className="space-y-3"><h3 className="font-semibold">{t('bossEditor.commonSettings')}</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {field('name')}
              {nameGroupsAvailable ? <label className="space-y-1 text-sm"><span>{t('bossEditor.fields.nameType')}</span><select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={String(draft.nameType ?? '')} onChange={event => update('nameType', event.target.value || undefined)}><option value="">{t('bossEditor.automatic')}</option>{draft.nameType && !groups.names.some(group => group.id === draft.nameType) && <option value={String(draft.nameType)}>{String(draft.nameType)}</option>}{groups.names.map(group => <option key={group.id} value={group.id}>{group.name || group.id}</option>)}</select></label> : field('nameType')}
              <label className="space-y-1 text-sm"><span>{t('bossEditor.fields.spawnEnvironment')}</span><select className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={String(draft.spawnEnvironment ?? 'LAND')} onChange={event => update('spawnEnvironment', event.target.value)}><option value="LAND">{t('bossEditor.land')}</option><option value="WATER">{t('bossEditor.water')}</option></select></label>
              {field('weight', 'number')}{field('minSpawnDistance', 'number')}
              <label className="space-y-1 text-sm"><span>{t('bossEditor.fields.lootTable')}</span><Input list="loot-common" value={String(draft.lootTable ?? '')} onChange={event => update('lootTable', event.target.value)} /><datalist id="loot-common">{groups.loot.map(group => <option key={group.id} value={group.id} />)}</datalist></label>
              <div className="space-y-1 text-sm sm:col-span-2"><span>{t('bossEditor.fields.weapons')}</span><DefinitionMultiSelect label={t('bossEditor.fields.weapons')} values={Array.isArray(draft.weapons) ? draft.weapons as string[] : []} definitions={definitions.items} onChange={values => update('weapons', values)} /></div>
              <div className="space-y-2 text-sm sm:col-span-2"><span>{t('bossEditor.fields.outfits')}</span>{(Array.isArray(draft.outfits) ? draft.outfits as string[][] : []).map((row, index) => <div key={index} className="space-y-2 rounded border p-3"><DefinitionMultiSelect label={`${t('bossEditor.outfit')} ${index + 1}`} values={row} definitions={definitions.clothing} onChange={values => update('outfits', (draft.outfits as string[][]).map((outfit, i) => i === index ? values : outfit))} /><Button variant="outline" size="sm" disabled={definitions.clothing === null} onClick={() => update('outfits', (draft.outfits as string[][]).filter((_, i) => i !== index))}>{t('bossEditor.removeOutfit')}</Button></div>)}<Button variant="outline" size="sm" disabled={definitions.clothing === null} onClick={() => update('outfits', [...(Array.isArray(draft.outfits) ? draft.outfits : []), []])}>{t('bossEditor.addOutfit')}</Button></div>
            </div>
          </section>
          <div className="grid gap-4 sm:grid-cols-2">{(['boss', 'follower'] as const).map(role => <section key={role} className="space-y-3 rounded border p-3"><h3 className="font-semibold">{t(`bossEditor.${role}`)}</h3>
            <label htmlFor={`boss-editor-${role}-npc`} className="block space-y-1 text-sm"><span>{t(`bossEditor.fields.${role === 'boss' ? 'npc' : 'followerNpc'}`)}</span><DefinitionSelect label={t(`bossEditor.fields.${role === 'boss' ? 'npc' : 'followerNpc'}`)} id={`boss-editor-${role}-npc`} value={String(draft[role === 'boss' ? 'npc' : 'followerNpc'] ?? '')} onChange={value => update(role === 'boss' ? 'npc' : 'followerNpc', value)} definitions={definitions.npcs ?? []} /></label>
            {field(`${role}BaseHealth`, 'number')}{field(`${role}HealthPerLevel`, 'number')}
            <label className="block space-y-1 text-sm"><span>{t(`bossEditor.fields.${role}LootTable`)}</span><Input list={`loot-${role}`} value={String(draft[`${role}LootTable`] ?? '')} onChange={event => update(`${role}LootTable`, event.target.value)} /><datalist id={`loot-${role}`}>{groups.loot.map(group => <option key={group.id} value={group.id} />)}</datalist></label>
            {role === 'follower' && <>{field('followerLootChance', 'number')}{field('followerLootMaxRolls', 'number')}</>}
          </section>)}</div>
        </div> : selection.kind === 'names' ? <div className="space-y-4">
          {usage.length > 0 && <div><h3 className="font-semibold">{t('bossEditor.usage')}</h3><ul className="list-disc pl-5 text-sm">{usage.map((item, index) => <li key={`${item.bossId}-${index}`}>{item.bossName || item.bossId} ({item.field})</li>)}</ul></div>}
          {(['male', 'female', 'any'] as const).map(gender => <section key={gender} className="space-y-3"><h3 className="font-semibold">{t(`bossEditor.gender.${gender}`)}</h3><div className="grid gap-4 sm:grid-cols-2">{(['boss', 'follower'] as const).map(role => <div key={role} className="space-y-2"><h4 className="font-medium">{t(`bossEditor.${role}`)}</h4>{(['names', 'prefixes'] as const).map(key => {
            const genderValue = isRecord(draft[gender]) ? draft[gender] as Value : {};
            const roleValue = isRecord(genderValue[role]) ? genderValue[role] as Value : {};
            const list = Array.isArray(roleValue[key]) ? roleValue[key] as string[] : [];
            return <label key={key} className="block space-y-1 text-sm"><span>{t(`bossEditor.nameLists.${key}`)}</span><textarea aria-label={`${t(`bossEditor.gender.${gender}`)} ${t(`bossEditor.${role}`)} ${t(`bossEditor.nameLists.${key}`)}`} className="min-h-24 w-full rounded-md border border-input bg-background p-2" value={list.join('\n')} onChange={event => update(gender, { ...genderValue, [role]: { ...roleValue, [key]: event.target.value.split('\n') } })} onBlur={() => { if (Array.isArray(roleValue[key])) update(gender, { ...genderValue, [role]: { ...roleValue, [key]: list.map(value => value.trim()).filter(Boolean) } }); }} /></label>;
          })}</div>)}</div></section>)}
        </div> : <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{t('bossEditor.lootScaling')}</p>
          {field('name')}
          {usage.length > 0 && <div><h3 className="font-semibold">{t('bossEditor.usage')}</h3><ul className="list-disc pl-5 text-sm">{usage.map((item, index) => <li key={`${item.bossId}-${item.field}-${index}`}>{item.bossName || item.bossId} ({item.field})</li>)}</ul></div>}
          {entries.map((entry, index) => <div key={index} className="grid gap-3 rounded border border-border p-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-sm"><span>{t('bossEditor.fields.item')}</span><DefinitionSelect value={String(entry.item ?? '')} onChange={value => updateEntry(index, 'item', value)} definitions={definitions.items ?? []} /></label>
            {entryNumberFields.map(key => <label key={key} className="space-y-1 text-sm"><span>{t(`bossEditor.fields.${key}`)}</span><Input type="number" value={String(entry[key] ?? '')} onChange={event => updateEntry(index, key, event.target.value === '' ? undefined : Number(event.target.value))} /></label>)}
            <Button className="self-end" variant="outline" onClick={() => update('entries', entries.filter((_, i) => i !== index))}>{t('bossEditor.removeEntry')}</Button>
          </div>)}
          <Button variant="outline" onClick={() => update('entries', [...entries, { item: '', weight: 1, minStack: 1, maxStack: 1 }])}>{t('bossEditor.addEntry')}</Button>
        </div>}
      </>}
    </CardContent></Card>
  </div>;
}
