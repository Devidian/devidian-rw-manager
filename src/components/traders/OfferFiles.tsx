import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import type { Document, OfferFile } from '@/lib/traders';
import { useRead, useTraderSession } from './session';
import { ReadState } from './GameData';
import { VisualEditor } from './VisualEditor';
import { parseOffers } from './offers';

const maxBytes = 3 * 1024 * 1024;
type Selection = { mode: 'create' } | { mode: 'duplicate' | 'open'; file: string }
  | { mode: 'import'; file: string; content: string };

export function OfferFiles() {
  const { t } = useTranslation();
  const { dirty } = useTraderSession();
  const { user, showSystemOfferFiles, savingOfferFileVisibility, updateOfferFileVisibility } = useAuth();
  const listing = useRead('getOfferFileList');
  const files = listing.data?.files.filter(row => showSystemOfferFiles || row.editable === true);
  const [visibilityError, setVisibilityError] = useState<string>();
  const [selection, select] = useState<Selection>();
  const [importError, setImportError] = useState(false);
  const [reading, setReading] = useState(false);
  const [editing, setEditing] = useState(false);
  const back = () => {
    if (editing && !window.confirm(t('traders.unsaved'))) return;
    dirty(false);
    setEditing(false);
    select(undefined);
  };
  const importFile = async (file?: File) => {
    if (!file) return;
    setReading(true);
    setImportError(false);
    try {
      if (file.size > maxBytes) throw new Error('size');
      const content = await file.text();
      select({ mode: 'import', file: file.name, content });
      dirty(true);
      setEditing(true);
    } catch {
      setImportError(true);
    } finally {
      setReading(false);
    }
  };
  const onDirty = (value: boolean) => { setEditing(value); dirty(value); };
  if (selection) return <div className="space-y-4">
    <Button variant="outline" onClick={back}>{t('back')}</Button>
    {selection.mode === 'open' ? <ExistingDocument file={selection.file} onDirty={onDirty} /> :
      <FileEditor selection={selection} onDirty={onDirty} onCreated={file => {
        onDirty(false);
        select({ mode: 'open', file });
      }} />}
  </div>;
  return <div className="space-y-4">
    <div className="flex flex-wrap gap-2 items-center">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={showSystemOfferFiles} disabled={!user || savingOfferFileVisibility}
          onChange={event => {
            setVisibilityError(undefined);
            void updateOfferFileVisibility(event.target.checked).catch(() => setVisibilityError(user?.id));
          }} />
        {t('traders.showSystemFiles')}
      </label>
      <Button disabled={reading} onClick={() => select({ mode: 'create' })}>{t('traders.create')}</Button>
      <label className="flex items-center flex-wrap gap-2">
        {t('traders.import')}
        <Input disabled={reading} type="file" accept=".json,application/json" className="w-full sm:w-72"
          onChange={event => {
            void importFile(event.target.files?.[0]);
            event.target.value = '';
          }} />
      </label>
    </div>
    {user && visibilityError === user.id && <p role="alert" className="text-destructive">{t('traders.visibilityError')}</p>}
    {importError && <p role="alert" className="text-destructive">{t('traders.importError')}</p>}
    <ReadState query={listing} />
    {files?.length === 0 && <p>{t('traders.empty')}</p>}
    {files?.map(row => <article key={row.file} className="rounded-md border p-4 space-y-3 break-words">
      <h3 className="font-semibold">{row.file}</h3>
      <p className="text-sm">{t(row.editable ? 'traders.custom' : 'traders.readOnly')} · {t('traders.offers')} {row.offerCount}</p>
      <p className="text-sm">{t('traders.assigned')} {assigned(row)}</p>
      <p className="text-xs text-muted-foreground break-all">{t('traders.revision')} {row.revision}</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => select({ mode: 'open', file: row.file })}>{t(row.editable ? 'traders.edit' : 'traders.view')}</Button>
        <Button variant="outline" disabled={reading} onClick={() => select({ mode: 'duplicate', file: row.file })}>
          {t('traders.duplicate')}
        </Button>
      </div>
    </article>)}
  </div>;
}

function assigned(row: Pick<OfferFile, 'traders'>) {
  return row.traders.map(trader => trader.name + ' (' + trader.id + ')').join(', ') || '—';
}

function ExistingDocument({ file, onDirty }: { file: string; onDirty: (dirty: boolean) => void }) {
  const query = useRead('getOfferFileContent', { file });
  return <>
    <ReadState query={query} />
    {query.data && <FileEditor selection={{ mode: 'open', file }} document={query.data} onDirty={onDirty} />}
  </>;
}

function exportJson(file: string, content: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  link.download = file;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function FileEditor({ selection, document, onDirty, onCreated }: {
  selection: Selection;
  document?: Document;
  onDirty: (dirty: boolean) => void;
  onCreated?: (file: string) => void;
}) {
  const { t } = useTranslation();
  const { request } = useTraderSession();
  const [file, setFile] = useState(selection.mode === 'import' ? selection.file : '');
  const [draft, setDraft] = useState<{ content: string; revision?: string }>();
  const [visual, setVisual] = useState(false);
  const [validated, setValidated] = useState<string>();
  const duplicate = selection.mode === 'duplicate';
  const content = draft?.content ?? document?.content ?? (selection.mode === 'import' ? selection.content : '[]');
  const offers = parseOffers(content);
  const tooLarge = new TextEncoder().encode(content).byteLength > maxBytes;
  const validation = useRead('validateOfferFile', { content }, !tooLarge && validated === content && !!offers);
  const errors = validated === content ? validation.data?.errors ?? [] : [];
  const valid = validated === content && validation.data?.valid === true && !errors.length && !validation.isFetching && !validation.isError;
  const stale = draft && document && draft.revision !== document.revision;
  const editable = document?.editable ?? true;
  const changed = !document || content !== document.content;
  const update = (value: string) => {
    setDraft(value === document?.content ? undefined : { content: value, revision: draft?.revision ?? document?.revision });
    setValidated(undefined);
    onDirty(!document || value !== document.content);
  };
  const save = async () => {
    try {
      if (document) {
        if (!window.confirm(t('traders.confirmSave', { traders: assigned(document) }))) return;
        await request('updateOfferFile', { file: document.file, revision: draft?.revision, content });
        setDraft(undefined);
        setValidated(undefined);
        onDirty(false);
      } else {
        const result = selection.mode === 'duplicate'
          ? await request('duplicateOfferFile', { source: selection.file, file })
          : await request('createNewOfferFile', { file, content });
        onCreated?.(result.file);
      }
    } catch { /* Leave the draft and revision intact for explicit reconciliation. */ }
  };
  return <div className="space-y-4">
    {document ? <div className="space-y-2 break-words">
      <h3 className="font-semibold">{document.file} · {t(editable ? 'traders.custom' : 'traders.readOnly')}</h3>
      <p>{t('traders.assigned')} {assigned(document)}</p>
      <p className="text-xs text-muted-foreground break-all">{t('traders.revision')} {draft?.revision ?? document.revision}</p>
      <Button variant="outline" onClick={() => exportJson(document.file, document.content)}>{t('traders.export')}</Button>
    </div> : <label className="block space-y-2">
      <span>{t('traders.file')} (.json)</span>
      <Input value={file} onChange={event => {
        setFile(event.target.value);
        onDirty(!!event.target.value || selection.mode === 'import' || !!draft);
      }} />
    </label>}
    {duplicate && <p>{t('traders.duplicate')} {selection.file}</p>}
    {!duplicate && <>
      <div className="flex gap-2 flex-wrap">
        <Button variant={visual ? 'default' : 'outline'} aria-pressed={visual} disabled={!offers}
          onClick={() => setVisual(true)}>{t('traders.visual')}</Button>
        <Button variant={visual ? 'outline' : 'default'} aria-pressed={!visual} onClick={() => setVisual(false)}>JSON</Button>
      </div>
      {visual && offers ? <VisualEditor file={document?.file} offers={offers} editable={editable} errors={errors}
        onChange={rows => update(JSON.stringify(rows, null, 2))} /> :
        <textarea className="block w-full min-h-72 resize-y rounded-md border bg-background p-3 font-mono text-sm"
          aria-label="JSON" value={content} spellCheck={false} readOnly={!editable}
          onChange={event => update(event.target.value)} />}
      {(!offers || tooLarge) && <p role="alert" className="text-destructive">
        {t(tooLarge ? 'traders.importError' : 'traders.invalidJson')}
      </p>}
      {validated === content && <ReadState query={validation} />}
      {valid && <p role="status">{t('traders.valid')}</p>}
      {errors.map((error, index) => <p role="alert" className="text-destructive break-words" key={index}>{error}</p>)}
    </>}
    {stale && <p role="alert" className="text-destructive">{t('traders.conflict')}</p>}
    {editable && <div className="flex flex-wrap gap-2">
      {!duplicate && <Button variant="outline" disabled={!offers || tooLarge || validation.isFetching} onClick={() => {
        if (validated === content) void validation.refetch();
        else setValidated(content);
      }}>{t('traders.validate')}</Button>}
      <Button onClick={save} disabled={!changed || !!stale || (!document && !file.endsWith('.json')) ||
        (!duplicate && !(valid || (selection.mode === 'create' && content === '[]' && !draft)))}>
        {t(document ? 'save' : 'traders.create')}
      </Button>
      {draft && <Button variant="outline" onClick={() => {
        if (window.confirm(t('traders.unsaved'))) {
          setDraft(undefined);
          setValidated(undefined);
          onDirty(!document);
        }
      }}>{t('cancel')}</Button>}
    </div>}
  </div>;
}
