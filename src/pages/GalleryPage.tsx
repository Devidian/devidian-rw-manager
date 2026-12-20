import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import { RichText } from '@/components/RichText';
import { GalleryCard, GalleryViewer } from '@/components/ServerGallery';
import { Button } from '@/components/ui/button';
import { useStorageMode } from '@/context/StorageModeContext';
import { fetchSamples, serverGalleryUrl, type GallerySample } from '@/lib/gallery';
import './gallery.css';

function Origin({ sample }: { sample: GallerySample }) {
  const { t } = useTranslation();
  return (
    <Link className="flex min-h-11 items-center px-3 text-primary underline [overflow-wrap:anywhere]"
      to={`/server/${encodeURIComponent(sample.serverId)}?tab=gallery`}>
      <RichText className="min-w-0" text={t('gallery.origin', { server: sample.serverName })} />
    </Link>
  );
}

export default function GalleryPage() {
  const navigate = useNavigate();
  const { fixedBackendUrl } = useStorageMode();
  const { t } = useTranslation();
  const [items, setItems] = useState<GallerySample[]>([]);
  const [selected, setSelected] = useState<GallerySample>();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [request, setRequest] = useState<{ previous: GallerySample[] }>({ previous: [] });

  useEffect(() => {
    if (!fixedBackendUrl) return;
    const controller = new AbortController();
    void fetchSamples(fixedBackendUrl, request.previous, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setItems(result);
      setState('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setState('error');
    });
    return () => controller.abort();
  }, [fixedBackendUrl, request]);

  if (!fixedBackendUrl) return <p role="alert">{t('gallery.unavailable')}</p>;
  const busy = state === 'loading';
  return (
    <section className="gallery-surface -m-6 min-h-[calc(100%+3rem)] space-y-5 bg-background p-4 text-foreground sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">{t('gallery.label')}</h1>
        <Button className="min-h-11 gap-2" variant="outline" disabled={busy}
          onClick={() => { setState('loading'); setRequest({ previous: items }); }}>
          <RefreshCw className={busy ? 'motion-safe:animate-spin' : ''} />{t('gallery.refresh')}
        </Button>
      </header>
      {busy && <p role="status">{t(items.length ? 'gallery.refreshing' : 'gallery.loading')}</p>}
      {state === 'error' && <p role="alert">{t('gallery.unavailable')}</p>}
      {state === 'ready' && !items.length && <p role="status">{t('gallery.empty')}</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {items.map(sample => (
          <article className="grid min-w-0 content-start rounded-lg border bg-card" key={sample.serverId}>
            <GalleryCard key={sample.image.id} endpoint={serverGalleryUrl(fixedBackendUrl, sample.serverId)}
              image={sample.image} onOpen={() => setSelected(sample)} />
            <Origin sample={sample} />
          </article>
        ))}
      </div>
      {selected && <GalleryViewer endpoint={serverGalleryUrl(fixedBackendUrl, selected.serverId)}
        onShowOnMap={selected.mapLayerAvailable ? image => navigate(
          `/server/${encodeURIComponent(selected.serverId)}?tab=gallery&focus=${encodeURIComponent(image.id)}`,
        ) : undefined}
        images={[selected.image]} origin={<Origin sample={selected} />} onClose={() => setSelected(undefined)} />}
    </section>
  );
}
