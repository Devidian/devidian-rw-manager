import { useEffect, useState } from 'react';
import { fetchGallery, serverGalleryUrl, type GalleryImage, type GalleryPage } from '@/lib/gallery';

export function useServerGallery(baseUrl?: string, serverId?: string) {
  const endpoint = baseUrl && serverId ? serverGalleryUrl(baseUrl, serverId) : undefined;
  const [capability, setCapability] = useState<{ endpoint: string; page: GalleryPage | null }>();

  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    const check = () => {
      void fetchGallery(endpoint, 0, 1, controller.signal).catch(() => null).then((page) => {
        if (!controller.signal.aborted) setCapability({ endpoint, page });
      });
    };
    check();
    const timer = window.setInterval(check, 30_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [endpoint]);

  return {
    endpoint,
    available: capability?.endpoint === endpoint && capability?.page?.available === true,
    mapLayerAvailable: capability?.endpoint === endpoint
      && capability?.page?.available === true && capability.page.mapLayerAvailable,
  };
}

export function useGalleryMapImages(endpoint: string | undefined, worldKey: string) {
  const identity = JSON.stringify([endpoint, worldKey]);
  const [result, setResult] = useState<{ identity: string; images: GalleryImage[]; ready: boolean; unavailable: boolean }>();
  useEffect(() => {
    if (!endpoint) return;
    const controller = new AbortController();
    async function readAll() {
      if (!endpoint) return;
      const images = new Map<string, GalleryImage>();
      let offset: number | null = 0;
      while (offset !== null && !controller.signal.aborted) {
        const page = await fetchGallery(endpoint, offset, 100, controller.signal);
        if (!page.available || !page.mapLayerAvailable) throw new Error('Gallery map layer unavailable');
        for (const image of page.items) images.set(image.id, image);
        offset = page.nextOffset;
      }
      if (!controller.signal.aborted) {
        setResult({ identity, images: [...images.values()], ready: true, unavailable: false });
      }
    }
    function refresh() {
      void readAll().catch(() => {
        if (!controller.signal.aborted) setResult({ identity, images: [], ready: true, unavailable: true });
      }).finally(() => {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 60_000);
      });
    }
    let timer: number | undefined;
    refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [endpoint, identity]);

  return result?.identity === identity ? result : undefined;
}
