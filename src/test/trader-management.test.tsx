import { within, act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import i18n from '@/i18n';
import { TraderManagement } from '@/components/traders/TraderManagement';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import type { AuthUser } from '@/types/server';
import { useTraderAccess } from '@/hooks/useTraderAccess';
import { bindTraderSocket, dispatchTraderMessage, watchTraders } from '@/lib/traderLive';
import { gameData, traderRequest } from '@/lib/traders';

const url = 'https://manager.example/api/storage/server/a/traders';
const preferenceUrl = 'https://manager.example/api/auth/self/offer-files';
vi.mock('@/context/StorageModeContext', () => ({
  useStorageMode: () => ({ mode: 'fixed', fixedBackendUrl: 'https://manager.example' }),
}));
const trader = {
  id: '42', name: 'Merchant', file: 'market.json', balance: 12, currency: 'OZ', nextCycleAt: 0,
  x: 1, y: 2, z: 3, offerCount: 1, revision: 'a', clothing: [], faction: false,
  offers: [{ id: 'axe.0', itemName: 'axe', itemVariant: 0, stock: 3, stockLimit: 10, stockMode: 'HYBRID' }],
};
const file = {
  file: 'market.json', editable: true, offerCount: 1, revision: 'v1', traders: [trader],
  content: JSON.stringify([{ id: 'axe.0', itemName: 'axe', itemVariant: 0, amount: 1, basePrice: 3, _custom: 'keep' }]),
};
const item = { id: 'axe', name: 'Axe', type: 'tool', category: '', variants: [0], stackSize: 1 };
let calls: Record<string, unknown>[];
let listing: typeof file;
let profile: AuthUser;
let systemFile: typeof file | undefined;
let details: typeof trader;
let mutation: unknown;

beforeEach(async () => {
  await i18n.changeLanguage('en');
  calls = [];
  listing = file;
  profile = { id: 'user', role: 'user' };
  systemFile = undefined;
  details = trader;
  mutation = { error: 'revisionConflict' };
  localStorage.setItem('rwm_auth_token', 'abc');
  vi.stubGlobal('fetch', vi.fn(async (requestUrl: string, init: RequestInit) => {
    if (requestUrl.endsWith('/api/auth/validate')) return Response.json({ user: profile });
    if (requestUrl === preferenceUrl) {
      profile = { ...profile, ...JSON.parse(String(init.body)) };
      return Response.json({ user: profile });
    }
    if (!init.body) return Response.json({ status: 'enabled' });
    const data = JSON.parse(String(init.body));
    calls.push(data);
    switch (data.operation) {
      case 'getTraderList': return Response.json({ traders: [trader] });
      case 'previewTraderOffer': return Response.json({
        currencies: ['OZ', 'GOLD'],
        prices: data.content === '[]' ? [] : [{ id: '42', name: 'Merchant', stock: 1, currency: 'OZ',
          playerBuyPrice: 86, playerSellPrice: 42 }],
      });
      case 'getTraderDetails': return Response.json({ trader: details });
      case 'getOfferFileList': return Response.json({ files: systemFile ? [listing, systemFile] : [listing] });
      case 'getOfferFileContent': return Response.json(listing);
      case 'getAllRecipes': return Response.json({ entries: [
        { id: '12', result: 'axe', amount: 1, texture: 0, ingredients: [{ id: 'wood', name: 'Wood', count: 2, texture: 1 }], stations: [] },
        { id: '13', result: 'axe', amount: 1, texture: 2, hasVariants: true, ingredients: [{ id: 'ore', name: 'Ore', count: 1 }], stations: [] },
      ], nextOffset: null, version: 'v1' });
      case 'getIngredientPrices': {
        const price = { itemName: 'wood', itemVariant: 1, currency: 'OZ', basePrice: 3 };
        return Response.json({ prices: [
          { ...price, file: 'market.json' }, { ...price, file: 'first.json' },
          { ...price, file: 'second.json', basePrice: 4 }, { ...price, file: 'wrong.json', itemVariant: 0 },
          ...(data.includeSystem ? [{ ...price, file: 'system-offers.json' }] : []),
        ] });
      }
      case 'getAllItems': return Response.json({ entries: [item, { ...item, id: 'hat', name: 'Hat', slots: ['Head', 'Face'] }], nextOffset: null, version: 'v1' });
      case 'validateOfferFile': return Response.json({ valid: true, errors: [] });
      default: return Response.json(mutation);
    }
  }));
});

afterEach(() => {
  cleanup();
  bindTraderSocket();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.removeItem('rwm_auth_token');
  localStorage.removeItem('rwm.traders.includeSystem.' + url);
});

function Management({ serverId = 'a' }: { serverId?: string }) {
  return <AuthProvider backendServices={['auth']}><ServerManagement serverId={serverId} /></AuthProvider>;
}

function ServerManagement({ serverId }: { serverId: string }) {
  const { user } = useAuth();
  const access = useTraderAccess('https://manager.example', serverId, user?.id);
  return access.status ? <TraderManagement access={access} serverId={serverId} onDirtyChange={vi.fn()} /> : null;
}

function notify(change: Record<string, unknown>) {
  act(() => dispatchTraderMessage({ type: 'traders.changed', schemaVersion: 1, serverId: 'a', ...change }));
}

async function click(label: string) {
  fireEvent.click(await screen.findByText(label));
}

async function tab(label: string) {
  const target = await screen.findByRole('tab', { name: label });
  fireEvent.mouseDown(target, { button: 0, ctrlKey: false });
}

describe('trader administration', () => {
  it('uses the verified session and rejects late responses after scope changes', async () => {
    let finish: (value: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const { result, rerender } = renderHook(({ server }) => useTraderAccess('https://manager.example', server, 'user'),
      { initialProps: { server: 'a' } });
    expect(fetch).toHaveBeenCalledWith(url + '/capability', expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer abc' }),
    }));
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ error: 'forbidden' }, { status: 403 }));
    rerender({ server: 'b' });
    await act(async () => finish(Response.json({ status: 'enabled' })));
    expect(result.current.status).toBeUndefined();
  });

  it('requires explicit Shop support and reacts to feature withdrawal and reconnection', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ status: 'unsupported' }));
    const { result } = renderHook(() => useTraderAccess('https://manager.example', 'a', 'user'));
    await waitFor(() => expect(result.current.status).toBe('unsupported'));
    expect(result.current.supported).toBe(false);
    notify({ type: 'traders.status', status: 'enabled' });
    expect(result.current.supported).toBe(true);
    notify({ type: 'traders.status', status: 'unavailable' });
    expect(result.current.supported).toBe(false);
    notify({ type: 'traders.status', status: 'disabled' });
    expect(result.current.supported).toBe(true);
  });

  it('subscribes only once per server and refreshes on reconnection', () => {
    const socket = { readyState: 1, send: vi.fn() } as unknown as WebSocket;
    const first = vi.fn();
    const off = watchTraders('a', first);
    const off2 = watchTraders('a', vi.fn());
    bindTraderSocket(socket);
    expect(socket.send).toHaveBeenCalledTimes(1);
    expect(first).toHaveBeenCalledWith({ type: 'connected' });
    notify({ serverId: 'b', change: 'stock' });
    expect(first).toHaveBeenCalledTimes(1);
    off();
    off2();
    expect(socket.send).toHaveBeenLastCalledWith(JSON.stringify({ type: 'traders.unsubscribe', schemaVersion: 1, serverId: 'a' }));
  });

  it('updates the affected balance without reloading the full list and closes the tab on denial', async () => {
    render(<Management />);
    await screen.findByText('12 OZ');
    details = { ...trader, balance: 15 };
    notify({ change: 'stock', traderId: trader.id });
    await screen.findByText('15 OZ');
    expect(calls.map(call => call.operation)).toEqual(['getTraderList', 'getTraderDetails']);
    notify({ type: 'traders.denied' });
    expect(screen.queryByText('Merchant')).toBeNull();
  });

  it('hides controls when disabled and refreshes when enabled again', async () => {
    render(<Management />);
    await screen.findByText('Merchant');
    notify({ type: 'traders.status', status: 'disabled' });
    expect(screen.queryByRole('button', { name: 'Run cycle' })).toBeNull();
    expect(screen.getByText('Online trader management is disabled in OZ Shop.')).toBeVisible();
    notify({ type: 'traders.status', status: 'enabled' });
    await waitFor(() => expect(calls.filter(call => call.operation === 'getTraderList')).toHaveLength(2));
  });

  it('asks only once on mouse down followed by focus and preserves new offer defaults on cancel', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Management />);
    await tab('Offer files');
    await click('Edit');
    await click('Visual editor');
    await click('Add offer');
    const target = screen.getByRole('tab', { name: 'Traders' });
    fireEvent.mouseDown(target, { button: 0, ctrlKey: false });
    fireEvent.focus(target);
    expect(confirm).toHaveBeenCalledTimes(1);
    await click('JSON');
    expect(JSON.parse((screen.getByLabelText('JSON') as HTMLTextAreaElement).value)[1]).toMatchObject({
      basePrice: 10, stockMode: 'HYBRID', minPriceMultiplier: 0.25, maxPriceMultiplier: 4, spreadPercent: 25,
      targetStock: 10, stockLimit: 100, drainPercent: 50, drainMax: 5, restockMax: 1,
      perPlayerDailySellLimit: 0, globalDailySellLimit: 0,
    });
    confirm.mockReturnValue(true);
    await tab('Traders');
    await screen.findByText('Merchant');
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('shows matching ingredient sources and remembers the system filter without dirtying the file', async () => {
    render(<Management />);
    await tab('Offer files');
    await click('Edit');
    await click('Visual editor');
    await screen.findByText('wood.1 · first.json');
    expect(screen.getByText('wood.1 · second.json')).toBeVisible();
    expect(screen.queryByText(/wood.1 · market|wrong.json|system-offers.json|1 × Ore/)).toBeNull();
    expect(calls.filter(call => call.operation === 'getIngredientPrices')).toEqual([
      expect.objectContaining({ items: ['wood'], includeSystem: false }),
    ]);
    fireEvent.click(screen.getByLabelText('Include system files'));
    await screen.findByText('wood.1 · system-offers.json');
    await click('JSON');
    await click('Visual editor');
    expect(screen.getByLabelText('Include system files')).toBeChecked();
    expect(screen.queryByText('Unsaved changes')).toBeNull();
  });

  it('sends matching multi-slot garments without a color masquerading as a variant', async () => {
    render(<Management />);
    await click('Details');
    await tab('Clothing');
    const head = (await screen.findByText('Head')).closest('article')!;
    fireEvent.click(within(head).getByText('Edit'));
    await screen.findByRole('option', { name: 'Hat · hat' });
    fireEvent.change(screen.getByLabelText('Item'), { target: { value: 'hat' } });
    expect(document.querySelector('input[type=color]')).toBeNull();
    mutation = { trader: { ...trader, revision: 'b' } };
    await click('Save');
    await waitFor(() => expect(calls.find(call => call.operation === 'updateTraderClothing')?.clothing)
      .toEqual([{ slot: 'Head', itemName: 'hat' }, { slot: 'Face', itemName: 'hat' }]));
  });

  it('keeps unsaved JSON and unknown fields across visual edits and revision conflicts', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<Management />);
    await tab('Offer files');
    await click('Edit');
    await click('Visual editor');
    const price = await screen.findByLabelText('Base price');
    fireEvent.change(price, { target: { value: '6' } });
    await click('JSON');
    const editor = screen.getByLabelText('JSON') as HTMLTextAreaElement;
    expect(JSON.parse(editor.value)[0]).toMatchObject({ basePrice: 6, _custom: 'keep' });
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await click('Validate');
    await screen.findByText('The server accepted the offer definitions.');
    await click('Save');
    await screen.findByText(/The server state changed/);
    const update = calls.find(call => call.operation === 'updateOfferFile');
    expect(update).toMatchObject({ revision: 'v1', content: editor.value });
    listing = { ...file, revision: 'v2', content: '[]' };
    notify({ change: 'files' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled());
    expect(JSON.parse(editor.value)[0]).toMatchObject({ basePrice: 6, _custom: 'keep' });
  });

  it('separates live stock from initial stock and preserves hidden legacy fields', async () => {
    const legacy = { buyEnabled: true, sellEnabled: false, price: 2, buyPrice: 3, sellPrice: 5,
      drainRate: 0.2, refillRate: 0.1, restockPercent: 4 };
    listing = { ...file, content: JSON.stringify([{ ...JSON.parse(file.content)[0], ...legacy, stock: 0 }]) };
    render(<Management />);
    await tab('Offer files');
    await click('Edit');
    await click('Visual editor');
    expect(await screen.findByText('86 OZ')).toBeVisible();
    expect(screen.getByText('42 OZ')).toBeVisible();
    notify({ change: 'stock', traderId: trader.id });
    await waitFor(() => expect(calls.filter(call =>
      call.operation === 'previewTraderOffer' && call.file === file.file)).toHaveLength(2));
    await screen.findByText('86 OZ');
    expect(screen.getByText('Current stock').nextElementSibling).toHaveTextContent('1');
    expect(screen.getByLabelText('Initial stock')).toHaveValue(0);
    expect(screen.getByLabelText('Units per trade')).toHaveValue(1);
    expect(screen.queryByLabelText(/Legacy price|Purchases enabled|Sales enabled|Drain rate|Restock \(%\)/)).toBeNull();
    expect(screen.queryByLabelText('Purchase price')).toBeNull();
    const currency = screen.getByRole('combobox', { name: 'Currency' });
    expect(currency).toHaveValue('');
    fireEvent.change(currency, { target: { value: 'GOLD' } });
    expect(screen.queryByText('86 OZ')).toBeNull();
    await waitFor(() => expect(calls.some(call => call.operation === 'previewTraderOffer' &&
      call.file === file.file && String(call.content).includes('GOLD'))).toBe(true));
    await click('JSON');
    const editor = screen.getByLabelText('JSON') as HTMLTextAreaElement;
    expect(JSON.parse(editor.value)[0]).toMatchObject({ ...legacy, currency: 'GOLD', stock: 0 });
  });

  it('filters by Shop metadata and restores the account preference across servers and sessions', async () => {
    systemFile = { ...file, editable: false, file: 'protected.json' };
    const view = render(<Management />);
    await tab('Offer files');
    await screen.findByText('market.json');
    const toggle = screen.getByLabelText('Show system files');
    expect(toggle).not.toBeChecked();
    expect(screen.queryByText('protected.json')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByText('protected.json')).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(preferenceUrl, expect.objectContaining({
      method: 'PATCH', headers: expect.objectContaining({ Authorization: 'Bearer abc' }),
      body: JSON.stringify({ showSystemOfferFiles: true }),
    }));
    await waitFor(() => expect(toggle).toBeEnabled());
    view.rerender(<Management serverId="b" />);
    await tab('Offer files');
    await screen.findByText('protected.json');
    view.unmount();
    const enabledProfile = profile;
    profile = { id: 'other', role: 'admin' };
    const otherAccount = render(<Management />);
    await tab('Offer files');
    await screen.findByText('market.json');
    expect(screen.queryByText('protected.json')).toBeNull();
    otherAccount.unmount();
    profile = enabledProfile;
    const nextSession = render(<Management />);
    await tab('Offer files');
    await screen.findByText('protected.json');
    fireEvent.click(screen.getByLabelText('Show system files'));
    expect(screen.queryByText('protected.json')).toBeNull();
    expect(screen.getByText('market.json')).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText('Show system files')).toBeEnabled());
    expect(profile.showSystemOfferFiles).toBe(false);
  });

  it('filters assignment choices and retains the current assignment', async () => {
    systemFile = { ...file, editable: false, file: 'protected.json' };
    const view = render(<Management />);
    await click('Details');
    const choices = await screen.findByRole('combobox', { name: 'Offer file' });
    await waitFor(() => expect(choices).toBeEnabled());
    expect(choices).toHaveValue('market.json');
    expect(within(choices).queryByText('protected.json')).toBeNull();
    view.unmount();
    profile.showSystemOfferFiles = true;
    render(<Management />);
    await click('Details');
    await screen.findByRole('option', { name: 'protected.json' });
  });

  it('restores the last confirmed visibility when saving fails', async () => {
    systemFile = { ...file, editable: false, file: 'protected.json' };
    render(<Management />);
    await tab('Offer files');
    await screen.findByText('market.json');
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({}, { status: 500 }));
    fireEvent.click(screen.getByLabelText('Show system files'));
    expect(screen.getByText('protected.json')).toBeVisible();
    await screen.findByText('Could not save this preference.');
    expect(screen.getByLabelText('Show system files')).not.toBeChecked();
    expect(screen.queryByText('protected.json')).toBeNull();
  });

  it('prevents saves for invalid JSON and keeps defaults read-only', async () => {
    listing = { ...file, editable: false };
    profile.showSystemOfferFiles = true;
    render(<Management />);
    await tab('Offer files');
    await click('View');
    expect(await screen.findByLabelText('JSON')).toHaveAttribute('readonly');
    expect(screen.queryByText('Save')).toBeNull();
    await click('Back');
    await click('Create file');
    fireEvent.change(screen.getByLabelText('JSON'), { target: { value: '[1' } });
    expect(screen.getByRole('button', { name: 'Validate' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Create file' })).toBeDisabled();
  });

  it('does not retry mutations with an unknown outcome and sends a request identifier', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('lost'));
    await expect(traderRequest(url, 'triggerTraderCycle', { id: '42' }, new AbortController().signal))
      .rejects.toThrow('uncertain');
    expect(fetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1].body));
    expect(body).toMatchObject({ operation: 'triggerTraderCycle', id: '42', requestId: expect.stringMatching(/^[a-f0-9-]{36}$/) });
  });

  it('sends a stock edit only to the selected trader, with its current revision', async () => {
    render(<Management />);
    await click('Details');
    await tab('Stock');
    await click('Edit stock');
    const input = screen.getByRole('spinbutton', { name: 'Stock' });
    fireEvent.change(input, { target: { value: '7' } });
    mutation = { trader: { ...trader, revision: 'b' } };
    details = { ...trader, revision: 'b', offers: [{ ...trader.offers[0], stock: 7 }] };
    await click('Save');
    await screen.findByText('Confirmed by the server.');
    await screen.findByText('7');
    expect(calls.find(call => call.operation === 'updateTraderOffer')).toEqual({
      operation: 'updateTraderOffer', id: '42', revision: 'a', offerId: 'axe.0', stock: 7, requestId: expect.any(String),
    });
    expect(calls.filter(call => call.operation === 'getTraderList')).toHaveLength(1);
  });

  it('keeps the active draft hidden after the plugin rejects a request as disabled', async () => {
    render(<Management />);
    await click('Details');
    const input = await screen.findByLabelText('Name');
    fireEvent.change(input, { target: { value: 'New name' } });
    mutation = { error: 'disabled' };
    await click('Save');
    await screen.findByText('Online trader management is disabled in OZ Shop.');
    expect(input).not.toBeVisible();
    expect(calls.filter(call => call.operation === 'updateTraderName')).toHaveLength(1);
    notify({ type: 'traders.status', status: 'enabled' });
    expect(input).toHaveValue('New name');
  });

  it('rejects mixed versions in paginated catalogs', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ version: 'v1', entries: [item], nextOffset: 1 }))
      .mockResolvedValueOnce(Response.json({ version: 'v2', entries: [], nextOffset: null }));
    await expect(gameData(url, 'getAllItems', 'de', new AbortController().signal)).rejects.toThrow('changed');
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
