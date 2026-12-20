import { useEffect, useState, type RefObject } from 'react';

const THUMBNAIL_CONCURRENCY = 2;
const queue: Array<() => void> = [];
let running = 0;

function startNext() {
  while (running < THUMBNAIL_CONCURRENCY && queue.length > 0) queue.shift()?.();
}

function loadThumbnail(url: string, signal: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const start = () => {
      signal.removeEventListener('abort', cancelQueued);
      running += 1;
      void fetch(url, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) })
        .then((response) => {
          if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'image/jpeg') {
            throw new Error('Thumbnail unavailable');
          }
          return response.blob();
        })
        .then(resolve, reject)
        .finally(() => { running -= 1; startNext(); });
    };
    const cancelQueued = () => {
      const index = queue.indexOf(start);
      if (index >= 0) queue.splice(index, 1);
      reject(signal.reason);
    };
    if (signal.aborted) {
      reject(signal.reason);
      return;
    }
    signal.addEventListener('abort', cancelQueued, { once: true });
    queue.push(start);
    startNext();
  });
}

export function useGalleryThumbnail(ref: RefObject<HTMLDivElement>, url: string | undefined) {
  const [result, setResult] = useState<{ url: string; src?: string }>();
  useEffect(() => {
    if (!url || !ref.current) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    function load() {
      if (!url) return;
      void loadThumbnail(url, controller.signal).then((blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setResult({ url, src: objectUrl });
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ url });
      });
    }
    const observer = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer?.disconnect();
      load();
    }, { rootMargin: '150px' });
    if (observer) observer.observe(ref.current);
    else load();
    return () => {
      observer?.disconnect();
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [ref, url]);

  const current = result?.url === url ? result : undefined;
  return { src: current?.src, failed: current !== undefined && !current.src };
}
