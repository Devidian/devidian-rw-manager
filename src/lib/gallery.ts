import { z } from 'zod';

const galleryImage = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]+$/).max(128),
  title: z.string(),
  description: z.string(),
  capturedAtMs: z.number().finite().max(8.64e15).min(0),
  x: z.number().finite(),
  y: z.number().finite(),
  z: z.number().finite(),
});
const galleryPage = z.object({
  available: z.boolean(),
  mapLayerAvailable: z.boolean(),
  items: z.array(galleryImage).max(100),
  nextOffset: z.number().int().nonnegative().safe().nullable(),
});

// This checkout compiles with strictNullChecks disabled. Keep required Zod fields required in TypeScript.
export type GalleryImage = Required<z.infer<typeof galleryImage>>;
export type GalleryPage = Required<Omit<z.infer<typeof galleryPage>, 'items'>> & { items: GalleryImage[] };

export function serverGalleryUrl(baseUrl: string, serverId: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/api/data/server/${encodeURIComponent(serverId)}/gallery`;
}

export function galleryImageUrl(endpoint: string, id: string, variant: 'main' | 'thumbnail'): string {
  return `${endpoint}/${encodeURIComponent(id)}/${variant}`;
}

export async function fetchGallery(endpoint: string, offset: number, limit: number, signal: AbortSignal): Promise<GalleryPage> {
  const response = await fetch(`${endpoint}?offset=${offset}&limit=${limit}`, {
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  if (!response.ok) throw new Error('Gallery unavailable');
  const page = galleryPage.parse(await response.json()) as GalleryPage;
  if (page.nextOffset !== null && page.nextOffset <= offset) throw new Error('Invalid gallery offset');
  return page;
}

export function mergeGalleryItems(current: GalleryImage[], incoming: GalleryImage[]): GalleryImage[] {
  return Array.from(new Map([...current, ...incoming].map((image) => [image.id, image])).values());
}

const sample = z.object({
  serverId: z.string().min(1),
  serverName: z.string().min(1),
  image: galleryImage,
  mapLayerAvailable: z.boolean().optional(),
});
export type GallerySample = { serverId: string; serverName: string; mapLayerAvailable?: boolean; image: GalleryImage };

export async function fetchSamples(baseUrl: string, previous: GallerySample[], signal: AbortSignal) {
  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/data/gallery/random`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ previous: previous.map(({ serverId, image }) => ({ serverId, imageId: image.id })) }),
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  if (!response.ok) throw new Error('Gallery unavailable');
  const { items } = z.object({ items: z.array(z.unknown()) }).parse(await response.json());
  const samples = new Map<string, GallerySample>();
  for (const item of items) {
    const parsed = sample.safeParse(item);
    if (parsed.success) samples.set(parsed.data.serverId, parsed.data as GallerySample);
  }
  return [...samples.values()];
}
