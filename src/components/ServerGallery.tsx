import { useEffect, useRef, useState } from 'react';
import { ImageOff, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGalleryThumbnail } from '@/hooks/useGalleryThumbnail';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fetchGallery, galleryImageUrl, mergeGalleryItems, type GalleryImage } from '@/lib/gallery';

export function ServerGallery({ endpoint, onShowOnMap }: {
  endpoint: string;
  onShowOnMap?: (image: GalleryImage) => void;
}) {
  const { t } = useTranslation();
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  useEffect(() => {
    const controller = new AbortController();
    void fetchGallery(endpoint, offset, 24, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setImages((current) => !page.available ? [] : mergeGalleryItems(offset === 0 ? [] : current, page.items));
        setNextOffset(page.nextOffset);
        setState(page.available ? 'ready' : 'unavailable');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setImages([]);
        setState('unavailable');
      });
    return () => controller.abort();
  }, [endpoint, offset]);

  if (state === 'unavailable') return <p role="status">{t('gallery.unavailable')}</p>;
  const selected = images.find((image) => image.id === selectedId);
  return (
    <section className="space-y-4">
      {!images.length && state === 'ready' && <p role="status">{t('gallery.empty')}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {images.map((image) => (
          <GalleryCard key={image.id} endpoint={endpoint} image={image} onOpen={() => setSelectedId(image.id)} />
        ))}
      </div>
      {state === 'loading' && <p role="status">{t('gallery.loading')}</p>}
      {state === 'ready' && nextOffset !== null && (
        <Button type="button" variant="outline" onClick={() => { setState('loading'); setOffset(nextOffset); }}>
          {t('gallery.loadMore')}
        </Button>
      )}
      {selected && (
        <GalleryViewer key={selected.id} endpoint={endpoint} images={[selected]} onClose={() => setSelectedId(undefined)} onShowOnMap={onShowOnMap} />
      )}
    </section>
  );
}

export function GalleryCard({ endpoint, image, onOpen }: {
  endpoint: string;
  image: GalleryImage;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button type="button" className="overflow-hidden rounded-lg border bg-card text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      onClick={onOpen}>
      <GalleryPicture endpoint={endpoint} image={image} variant="thumbnail" />
      <div className="space-y-1 p-3">
        <p className="truncate font-medium">{image.title || t('gallery.untitled')}</p>
        <p className="text-sm text-muted-foreground"><GalleryDate image={image} /></p>
      </div>
    </button>
  );
}

export function GalleryViewer({ origin, endpoint, images, onClose, portalContainer, onShowOnMap }: {
  endpoint: string;
  origin?: React.ReactNode;
  images: GalleryImage[];
  onClose: () => void;
  portalContainer?: HTMLElement | null;
  onShowOnMap?: (image: GalleryImage) => void;
}) {
  const { t, i18n } = useTranslation();
  const [activeId, setActiveId] = useState(images[0]?.id);
  const active = images.find(({ id }) => id === activeId) ?? images[0];
  if (!active) return null;
  const coordinates = [active.x, active.y, active.z].map((value) =>
    value.toLocaleString(i18n.resolvedLanguage, { maximumFractionDigits: 2 }));
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent portalContainer={portalContainer} className="text-foreground max-h-[94dvh] w-[96vw] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="break-words pr-6">{active.title || t('gallery.untitled')}</DialogTitle>
          {origin}
          <DialogDescription>
            <GalleryDate image={active} />
            {' · '}{t('gallery.coordinates', { x: coordinates[0], y: coordinates[1], z: coordinates[2] })}
          </DialogDescription>
        </DialogHeader>
        <GalleryPicture key={active.id} endpoint={endpoint} image={active} variant="main" />
        {active.description && <p className="whitespace-pre-wrap break-words">{active.description}</p>}
        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto py-1">
            {images.map((image) => (
              <button key={image.id} type="button" aria-pressed={image.id === active.id}
                aria-label={image.title || t('gallery.untitled')}
                className="w-24 shrink-0 overflow-hidden rounded border aria-pressed:border-primary"
                onClick={() => setActiveId(image.id)}>
                <GalleryPicture endpoint={endpoint} image={image} variant="thumbnail" />
              </button>
            ))}
          </div>
        )}
        {onShowOnMap && (
          <Button type="button" variant="outline" className="min-h-11 w-fit max-w-full whitespace-normal gap-2" onClick={() => onShowOnMap(active)}>
            <MapPin className="size-4" /> {t('gallery.showOnMap')}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function GalleryDate({ image }: { image: GalleryImage }) {
  const { i18n } = useTranslation();
  const date = new Date(image.capturedAtMs);
  return <time dateTime={date.toISOString()}>{date.toLocaleString(i18n.resolvedLanguage)}</time>;
}

function GalleryPicture({ endpoint, image, variant }: {
  endpoint: string;
  image: GalleryImage;
  variant: 'main' | 'thumbnail';
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const thumbnail = variant === 'thumbnail';
  const url = galleryImageUrl(endpoint, image.id, variant);
  const thumbnailRef = useRef<HTMLDivElement>(null);
  const preview = useGalleryThumbnail(thumbnailRef, thumbnail ? url : undefined);
  if (thumbnail) {
    return (
      <div ref={thumbnailRef} className="grid aspect-video place-items-center bg-muted text-muted-foreground">
        {preview.src && !failed && <img src={preview.src} alt="" className="aspect-video w-full object-cover" onError={() => setFailed(true)} />}
        {(preview.failed || failed) && <ImageOff className="size-4" aria-hidden />}
      </div>
    );
  }
  if (failed) {
    return (
      <div role="status" className="grid aspect-video place-items-center bg-muted text-sm text-muted-foreground">
        {t('gallery.imageUnavailable')}
      </div>
    );
  }
  return <img src={url} alt={image.title || t('gallery.untitled')} onError={() => setFailed(true)}
    className="max-h-[64dvh] w-full rounded-md bg-muted object-contain" />;
}
