import { latLng, point } from 'leaflet';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GalleryViewer, ServerGallery } from '@/components/ServerGallery';
import { fetchGallery, serverGalleryUrl } from '@/lib/gallery';
import { groupMapMarkers } from '@/lib/mapMarkerGroups';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { resolvedLanguage: 'en' } }),
}));

const endpoint = serverGalleryUrl('https://manager.test/manager/', 'server1');
const first = {
  id: 'one', title: 'First bridge', description: '<b>Plain description</b>',
  capturedAtMs: 1800000000000, x: -40, y: 30, z: 10,
};
const second = { ...first, id: 'two', title: 'Second bridge', description: 'Second photo' };
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('server gallery', () => {
  it('uses the public Manager endpoint and keeps only the public fields', async () => {
    const fetch = vi.fn(async () => Response.json({
      available: true, mapLayerAvailable: true, nextOffset: null,
      items: [{ ...first, creator: 'private', imageUrl: 'https://other.invalid/private' }],
    }));
    vi.stubGlobal('fetch', fetch);

    const data = await fetchGallery(endpoint, 0, 24, new AbortController().signal);
    expect(fetch).toHaveBeenCalledWith(
      'https://manager.test/manager/api/data/server/server1/gallery?offset=0&limit=24',
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(data.items).toEqual([first]);
  });

  it('loads the main image only when opened and keeps user text literal', async () => {
    const fetch = vi.fn(async (url: string) => url.endsWith('/thumbnail')
      ? new Response('thumbnail', { headers: { 'content-type': 'image/jpeg' } })
      : Response.json({
        available: true, mapLayerAvailable: true,
        items: url.includes('offset=24') ? [second] : [first],
        nextOffset: url.includes('offset=24') ? null : 24,
      }));
    const browserUrl = URL;
    vi.stubGlobal('URL', class extends browserUrl {
      static createObjectURL() { return 'blob:thumbnail'; }
      static revokeObjectURL() { }
    });
    vi.stubGlobal('fetch', fetch);
    const onShowOnMap = vi.fn();
    render(<ServerGallery endpoint={endpoint} onShowOnMap={onShowOnMap} />);
    const tile = await screen.findByRole('button', { name: /First bridge/ });
    await waitFor(() => expect(tile.querySelector('img')).toHaveAttribute('src', 'blob:thumbnail'));
    expect(fetch).toHaveBeenCalledWith(`${endpoint}/one/thumbnail`, expect.objectContaining({ cache: 'no-store' }));
    expect(document.querySelector('img[src$="/main"]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'gallery.loadMore' }));
    expect(await screen.findByRole('button', { name: /Second bridge/ })).toBeVisible();
    fireEvent.click(tile);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', `${endpoint}/one/main`);
    expect(within(dialog).getByText('<b>Plain description</b>')).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'gallery.showOnMap' }));
    expect(onShowOnMap).toHaveBeenCalledWith(first);
  });

  it('limits concurrent thumbnails and cancels queued and running requests on unmount', async () => {
    const incoming = [first, second, { ...first, id: 'three' }, { ...first, id: 'four' }];
    const signals: AbortSignal[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, options: RequestInit) => {
      if (!url.endsWith('/thumbnail')) {
        return Response.json({ available: true, mapLayerAvailable: true, items: incoming, nextOffset: null });
      }
      const signal = options.signal;
      signals.push(signal);
      return new Promise<Response>((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    }));
    const { unmount } = render(<ServerGallery endpoint={endpoint} />);
    await waitFor(() => expect(signals).toHaveLength(2));
    unmount();
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(signals).toHaveLength(2);
  });

  it('keeps screenshots at identical coordinates accessible in the shared viewer', () => {
    const groups = groupMapMarkers([first, second], (image) => image,
      { project: (coordinates) => {
        const { lat, lng } = latLng(coordinates);
        return point(lng, lat);
      } },
      0, 1, 22);
    expect(groups).toHaveLength(1);
    expect(groups[0].members).toEqual([first, second]);

    render(<GalleryViewer endpoint={endpoint} images={groups[0].members} onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: second.title }));
    expect(screen.getByRole('img', { name: second.title })).toHaveAttribute('src', `${endpoint}/two/main`);
    expect(screen.getByText(second.description)).toBeVisible();
    expect(document.querySelector('img[src$="/one/main"]')).toBeNull();
  });
});
