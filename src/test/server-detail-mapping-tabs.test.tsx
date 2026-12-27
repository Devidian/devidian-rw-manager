import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DbPlayer, ServerWithStatus } from '@/types/server';
import { TooltipProvider } from '@/components/ui/tooltip';
import { configureEventsSession, dispatchEventsMessage } from '@/lib/eventsLive';

const state = vi.hoisted(() => ({
  mapAvailable: true,
  fixedBackendUrl: 'https://manager.example' as string | null,
  getServerStatistics: vi.fn(),
  adapter: null as unknown as { getServerStatistics: ReturnType<typeof vi.fn> },
  isAuthenticated: true,
  userSteamId: 'steam-admin',
  dbPlayers: [] as DbPlayer[],
  fetchPlayers: vi.fn(),
  useMapLayers: vi.fn(),
}));
state.adapter = { getServerStatistics: state.getServerStatistics };

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));
vi.mock('@/context/ServerContext', () => ({
  useServerContext: () => ({ updateServer: vi.fn(), setServerBlocked: vi.fn() }),
}));
vi.mock('@/context/StorageModeContext', () => ({
  useStorageMode: () => ({
    mode: 'fixed',
    fixedBackendUrl: state.fixedBackendUrl,
    backendUrl: null,
    adapter: state.adapter,
  }),
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: false, isAuthenticated: state.isAuthenticated, isSuperAdmin: false, user: { steamId: state.userSteamId } }),
}));
vi.mock('@/hooks/useDatabasePlayers', () => ({
  useDatabasePlayers: () => ({ players: state.dbPlayers, loading: false, error: null, fetchPlayers: state.fetchPlayers }),
}));
vi.mock('@/hooks/useMapLayers', () => ({
  useMapLayers: (...args: unknown[]) => state.useMapLayers(...args),
}));
vi.mock('@/hooks/useServerConfig', () => ({
  useServerConfig: () => ({ config: null, loading: false, error: null, fetchConfig: vi.fn() }),
}));
vi.mock('@/hooks/useAdminMapping', () => ({
  useAdminMapping: () => ({
    map: state.mapAvailable ? { available: true, metadata: { worldKey: 'world-1' } } : { available: false },
    plugins: [],
    pluginsAvailable: true,
    pluginsLoading: false,
    pluginsError: false,
    admins: ['steam-admin'],
  }),
}));
vi.mock('@/components/AdminMapTab', () => ({
  AdminMapTab: () => <div>map-content</div>,
}));
vi.mock('@/components/PluginsTab', () => ({
  PluginsTab: () => <div>plugin-content</div>,
}));

const { ServerDetail } = await import('@/components/ServerDetail');

describe('server detail mapping tabs', () => {
  beforeEach(() => {
    state.mapAvailable = true;
    state.fixedBackendUrl = 'https://manager.example';
    state.isAuthenticated = true;
    state.userSteamId = 'steam-admin';
    state.dbPlayers = [];
    state.fetchPlayers.mockClear();
    state.fetchPlayers.mockResolvedValue(undefined);
    state.useMapLayers.mockReset();
    state.useMapLayers.mockReturnValue({
      capabilities: null,
      claims: [],
      players: [],
      gpsGlobalMarkers: [],
      error: false,
      refreshClaims: vi.fn(),
      marketplaceOffersDelta: null,
    });
    state.getServerStatistics.mockResolvedValue({
      serverId: 'server-1',
      buckets: [
        {
          id: 'bucket-1',
          serverId: 'server-1',
          hourStart: '2026-06-25T10:00:00.000Z',
          sampleCount: 2,
          onlineSampleCount: 2,
          playerSampleTotal: 6,
          maxPlayers: 4,
          averagePlayers: 3,
          availability: 100,
          updatedAt: '2026-06-25T10:30:00.000Z',
        },
      ],
    });
  });

  it('renders nested description formatting and web links across escaped line breaks', () => {
    const target = server();
    target.infoData = {
      name: 'New World', shortname: '', contact: '', headerimage: false,
      description: String.raw`<size=200%><u><b>Description title</b></u></size>\n<color=green><u><a href="https://greenvalleys-rw.com/">World map</a></u></color>\n<img src=x onerror=alert(1)>`,
    };
    const { container } = render(<ServerDetail server={target} onRefresh={vi.fn()} />);
    const title = screen.getByText('Description title');
    expect(title.tagName).toBe('STRONG');
    expect(title.parentElement?.tagName).toBe('U');
    const sizedTitle = title.parentElement?.parentElement;
    expect(sizedTitle).toHaveStyle({ fontSize: '200%' });
    expect(sizedTitle?.parentElement).toHaveClass('whitespace-pre-wrap');
    expect(sizedTitle?.parentElement?.textContent).toBe('Description title\nWorld map\n<img src=x onerror=alert(1)>');
    const link = screen.getByRole('link', { name: 'World map' });
    expect(link).toHaveAttribute('href', 'https://greenvalleys-rw.com/');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(container.querySelector('img[onerror]')).toBeNull();
  });

  it('orders players, available map, plugins, and configuration tabs', () => {
    render(<ServerDetail server={server()} onRefresh={vi.fn()} />);
    expect(screen.getByRole("tablist")).toHaveClass("overflow-x-auto", "max-w-full");

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'overview',
      'players1',
      'statistics',
      'map',
      'globalMarketplace',
      'plugins',
      'configuration',
    ]);
  });

  it('uses the public count and shows public names for an online server without a Tools export', async () => {
    const target = { ...server(), publicPlayerCount: 2, onlinePlayers: [] };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ names: ['One', 'Two'], count: 2 }));
    try {
      render(<ServerDetail server={target} onRefresh={vi.fn()} />);
      const tab = screen.getByRole('tab', { name: /^players/ });
      expect(tab).toHaveTextContent('players2');
      fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
      for (const name of ['One', 'Two']) {
        const row = await screen.findByRole('row', { name: new RegExp(`^${name} `) });
        expect(within(row).getAllByRole('cell').map(cell => cell.textContent))
          .toEqual([name, '-', '-', '-', '-', '-', '-']);
        expect(within(row).queryByRole('link')).not.toBeInTheDocument();
      }
      expect(fetchMock).toHaveBeenCalledWith(
        'https://manager.example/api/storage/server/server-1/guest-online-players',
        expect.any(Object),
      );
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('adds a public name-only row beside a consented export on the same server', async () => {
    const target = server();
    target.queryData = { ...target.queryData!, playercount: 2 };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ names: ['Online Steam', 'Declined Player'] }),
    );
    try {
      render(<ServerDetail server={target} onRefresh={vi.fn()} />);
      const tab = screen.getByRole('tab', { name: /^players/ });
      expect(tab).toHaveTextContent('players2');
      fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
      const row = await screen.findByRole('row', { name: /^Declined Player / });
      expect(within(row).getAllByRole('cell').map(cell => cell.textContent))
        .toEqual(['Declined Player', '-', '-', '-', '-', '-', '-']);
      expect(screen.getAllByText('Online Steam')).toHaveLength(1);
      expect(screen.getByText('onlinePlayers').parentElement).toHaveTextContent('onlinePlayers2');
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('hides only the map tab when no rendered map is available', () => {
    state.mapAvailable = false;
    render(<ServerDetail server={server()} onRefresh={vi.fn()} />);

    expect(screen.queryByRole('tab', { name: 'map' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'plugins' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'configuration' })).toBeInTheDocument();
  });

  it('hides map and plugin tabs without a backend', () => {
    state.fixedBackendUrl = null;
    render(<ServerDetail server={server(null)} onRefresh={vi.fn()} />);

    expect(screen.queryByRole('tab', { name: 'map' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'plugins' })).not.toBeInTheDocument();
  });

  it('hides configuration from authenticated users who are not server admins', () => {
    state.userSteamId = 'steam-user';
    render(<ServerDetail server={server()} onRefresh={vi.fn()} />);

    expect(screen.queryByRole('tab', { name: 'configuration' })).not.toBeInTheDocument();
  });

  it('opens the statistics tab without shadowing the Map constructor', async () => {
    render(<ServerDetail server={server()} onRefresh={vi.fn()} />);

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'statistics' }), { button: 0, ctrlKey: false });

    await waitFor(() => expect(state.getServerStatistics).toHaveBeenCalled());
  });

  it('shows aggregate server statistics to guests', async () => {
    state.isAuthenticated = false;
    render(<ServerDetail server={server()} onRefresh={vi.fn()} />);

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'statistics' }), { button: 0, ctrlKey: false });

    await waitFor(() => expect(state.getServerStatistics).toHaveBeenCalled());
    expect(screen.queryByRole('tab', { name: 'configuration' })).not.toBeInTheDocument();
  });

  it('keeps server charts mounted through live status updates and statistics refreshes', async () => {
    const currentBucket = {
      id: 'bucket-today', serverId: 'server-1', hourStart: new Date().toISOString(),
      sampleCount: 2, onlineSampleCount: 2, playerSampleTotal: 6,
      maxPlayers: 4, averagePlayers: 3, availability: 100, updatedAt: new Date().toISOString(),
    };
    state.getServerStatistics.mockResolvedValue({ serverId: 'server-1', buckets: [currentBucket] });
    let refresh: (() => void) | undefined;
    const setInterval = vi.spyOn(window, 'setInterval').mockImplementation((callback) => {
      refresh = callback as () => void;
      return 1;
    });
    try {
      const initialServer = server();
      const { container, rerender } = render(<ServerDetail server={initialServer} onRefresh={vi.fn()} />);
      fireEvent.mouseDown(screen.getByRole('tab', { name: 'statistics' }), { button: 0, ctrlKey: false });
      await waitFor(() => expect(container.querySelectorAll('[data-chart]')).toHaveLength(2));
      const charts = [...container.querySelectorAll('[data-chart]')];
      const requestCount = state.getServerStatistics.mock.calls.length;

      rerender(<ServerDetail server={{ ...initialServer, lastChecked: new Date(), status: 'loading' }} onRefresh={vi.fn()} />);
      expect(state.getServerStatistics).toHaveBeenCalledTimes(requestCount);
      expect([...container.querySelectorAll('[data-chart]')]).toEqual(charts);

      let resolveRefresh: (value: { serverId: string; buckets: typeof currentBucket[] }) => void = () => {};
      state.getServerStatistics.mockImplementationOnce(() => new Promise((resolve) => { resolveRefresh = resolve; }));
      act(() => { refresh?.(); });
      expect(container.querySelectorAll('[data-chart]')).toHaveLength(2);
      expect([...container.querySelectorAll('[data-chart]')]).toEqual(charts);
      await act(async () => { resolveRefresh({ serverId: 'server-1', buckets: [{ ...currentBucket, averagePlayers: 5 }] }); });
      expect([...container.querySelectorAll('[data-chart]')]).toEqual(charts);
    } finally {
      setInterval.mockRestore();
    }
  });

  it('starts player baselines for the detail and keeps them across tab changes', async () => {
    render(<ServerDetail server={server()} onRefresh={vi.fn()} />);

    await waitFor(() => expect(state.fetchPlayers).toHaveBeenCalledTimes(1));
    expect(state.fetchPlayers).toHaveBeenCalledWith('https://manager.example', 'server-1');
    expect(state.useMapLayers).toHaveBeenLastCalledWith(
      'https://manager.example',
      'server-1',
      'world-1',
      expect.any(Array),
      state.dbPlayers,
      '/api/storage',
      true,
    );

    fireEvent.mouseDown(screen.getByRole('tab', { name: /^players/ }), { button: 0, ctrlKey: false });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'map' }), { button: 0, ctrlKey: false });
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'overview' }), { button: 0, ctrlKey: false });

    expect(state.fetchPlayers).toHaveBeenCalledTimes(1);
  });

  it('returns to overview when live event access is lost', () => {
    configureEventsSession('https://manager.example', 'steam-admin', 'token');
    act(() => dispatchEventsMessage({ type: 'events.capability', schemaVersion: 1, serverId: 'server-1', available: true }));
    render(<ServerDetail server={server()} onRefresh={vi.fn()} />);
    fireEvent.mouseDown(screen.getByRole('tab', { name: /eventsTitle/ }), { button: 0, ctrlKey: false });
    expect(screen.getByText('eventsEmpty')).toBeInTheDocument();
    act(() => dispatchEventsMessage({ type: 'events.capability', schemaVersion: 1, serverId: 'server-1', available: false, revoked: true }));
    expect(screen.queryByRole('tab', { name: /eventsTitle/ })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'overview' })).toHaveAttribute('data-state', 'active');
    configureEventsSession();
  });

  it('omits UID columns and database players for guests', () => {
    state.isAuthenticated = false;
    state.dbPlayers = [{ uid: '76561198000000001', name: 'Db Steam', platform: 'Steam' }];
    render(
      <TooltipProvider>
        <ServerDetail server={server()} onRefresh={vi.fn()} />
      </TooltipProvider>,
    );

    fireEvent.mouseDown(screen.getByRole('tab', { name: /^players/ }), { button: 0, ctrlKey: false });

    expect(screen.queryByRole('columnheader', { name: 'uid' })).not.toBeInTheDocument();
    expect(screen.queryByText('dbPlayers')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '76561198000000001' })).not.toBeInTheDocument();
  });

  it('shows stored group, playtime, and health for the matching online UID', () => {
    state.dbPlayers = [
      { uid: 'other-player', name: 'Online Steam', permissiongroup: 'Wrong Group', playtime: 36000, health: 10 },
      { uid: '76561198000000001', name: 'Stored Name', permissiongroup: 'Builders', playtime: 7200, health: 80, hunger: 60, thirst: 0 },
    ];
    const target = server();
    target.onlinePlayers = [
      ...target.onlinePlayers!,
      { id: 2, uid: 'not-in-database', name: 'New Player', platform: 'Steam', ping: 15 },
    ];
    render(<TooltipProvider><ServerDetail server={target} onRefresh={vi.fn()} /></TooltipProvider>);
    fireEvent.mouseDown(screen.getByRole('tab', { name: /^players/ }), { button: 0, ctrlKey: false });

    const matchedRow = screen.getAllByText('Online Steam')[0].closest('tr')!;
    expect(within(matchedRow).getByText('Builders')).toBeInTheDocument();
    expect(within(matchedRow).getByText('2h')).toBeInTheDocument();
    expect(within(matchedRow).getByText('80')).toBeInTheDocument();
    expect(within(matchedRow).getByText('60')).toBeInTheDocument();
    expect(within(matchedRow).getByText('0')).toBeInTheDocument();
    expect(within(matchedRow).queryByText('Wrong Group')).not.toBeInTheDocument();

    const missingRow = screen.getByText('New Player').closest('tr')!;
    expect(within(missingRow).getAllByRole('cell').map(cell => cell.textContent))
      .toEqual(['New Player', 'not-in-database', 'Steam', '15 ms', '-', '-', '-']);
  });
});

function server(backendUrl: string | null = 'https://backend.example'): ServerWithStatus {
  return {
    id: 'server-1',
    label: 'New World',
    queryUrl: 'https://query.example',
    backendUrl: backendUrl ?? undefined,
    createdAt: '2026-06-12T00:00:00.000Z',
    status: 'online',
    onlinePlayers: [{ id: 1, uid: '76561198000000001', name: 'Online Steam', platform: 'Steam', ping: 10 }],
  };
}
