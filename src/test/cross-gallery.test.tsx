import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import GalleryPage from '@/pages/GalleryPage';

vi.mock('@/context/StorageModeContext', () => ({ useStorageMode: () => ({ fixedBackendUrl: 'https://test/' }) }));
vi.mock('@/hooks/useGalleryThumbnail', () => ({ useGalleryThumbnail: () => ({}) }));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, args?: { server: string }) => args?.server ?? key, i18n: { resolvedLanguage: 'en' } }),
}));

const image = { id: 'one', title: 'Bridge', description: 'Lake', capturedAtMs: 42, x: 1, y: 2, z: 3 };
const sample = { serverId: 'west', serverName: 'West', image };
afterEach(() => vi.unstubAllGlobals());

it('shows a single card per origin, tolerates invalid peers and serializes refreshes', async () => {
  let resolve!: (response: Response) => void;
  const next = new Promise<Response>(done => { resolve = done; });
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ items: [sample, sample, {}, { ...sample, serverId: 'east', serverName: 'East' }] }))
    .mockReturnValueOnce(next);
  vi.stubGlobal('fetch', fetch);
  render(<MemoryRouter><GalleryPage /></MemoryRouter>);
  expect(screen.getByRole('status')).toHaveTextContent('gallery.loading');
  expect(await screen.findAllByText('Bridge')).toHaveLength(2);
  expect(screen.getByRole('link', { name: 'West' })).toHaveAttribute('href', '/server/west?tab=gallery');
  fireEvent.click(screen.getAllByText('Bridge')[0]);
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByRole('link')).toHaveAttribute('href', '/server/west?tab=gallery');
  fireEvent.click(dialog.getByText('Close'));
  const button = screen.getByText('gallery.refresh');
  fireEvent.click(button);
  fireEvent.click(button);
  expect(button).toBeDisabled();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.parse(fetch.mock.calls[1][1].body).previous).toEqual([
    { serverId: 'west', imageId: 'one' }, { serverId: 'east', imageId: 'one' },
  ]);
  resolve(Response.json({ items: [{ ...sample, image: { ...image, id: 'two', title: 'Forest' } }] }));
  expect(await screen.findByText('Forest')).toBeInTheDocument();
  expect(screen.queryByText('East')).not.toBeInTheDocument();
});

it('allows retry after an outage and distinguishes an empty response', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValueOnce(Response.json({ items: [] })));
  render(<MemoryRouter><GalleryPage /></MemoryRouter>);
  expect(await screen.findByRole('alert')).toHaveTextContent('gallery.unavailable');
  fireEvent.click(screen.getByText('gallery.refresh'));
  expect(await screen.findByText('gallery.empty')).toBeInTheDocument();
});

it('formats the server name inside the card and viewer gallery links', async () => {
  const serverName = 'OZ - <color=orange>Development & Testing</color>';
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ items: [{ ...sample, serverName }] })));
  render(<MemoryRouter><GalleryPage /></MemoryRouter>);
  const card = await screen.findByRole('link', { name: 'OZ - Development & Testing' });
  expect(within(card).getByText('Development & Testing').style.color).toBe('orange');
  fireEvent.click(screen.getByText('Bridge'));
  const link = within(screen.getByRole('dialog')).getByRole('link', { name: 'OZ - Development & Testing' });
  expect(within(link).getByText('Development & Testing').style.color).toBe('orange');
  expect(link).toHaveAttribute('href', '/server/west?tab=gallery');
});
