import { ThemeProvider } from "next-themes";
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SidebarProvider } from '@/components/ui/sidebar';
import type { ServerWithStatus } from '@/types/server';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    isAuthenticated: authState.signedIn,
    isAdmin: false,
    isSuperAdmin: authState.superAdmin,
    hasAuthService: true,
    logout: vi.fn(),
  }),
}));

const authState = vi.hoisted(() => ({ signedIn: true, superAdmin: false }));

const intercomState = vi.hoisted(() => ({
  unreadCount: 0,
}));

vi.mock('@/context/GlobalIntercomContext', () => ({
  useGlobalIntercom: () => ({
    unreadCount: intercomState.unreadCount,
  }),
}));

const { AppSidebar } = await import('@/components/AppSidebar');

describe('app sidebar', () => {
  beforeEach(() => {
    intercomState.unreadCount = 0;
    authState.signedIn = true;
    authState.superAdmin = false;
  });

  it.each([false, true])('persists theme choices with signed-in state %s', signedIn => {
    authState.signedIn = signedIn;
    const storageKey = 'test-manager-theme';
    try {
      render(
        <ThemeProvider storageKey={storageKey} defaultTheme="dark" attribute="class">
          <MemoryRouter>
            <SidebarProvider><AppSidebar servers={[]} onlinePlayerCount={0} /></SidebarProvider>
          </MemoryRouter>
        </ThemeProvider>
      );
      const select = screen.getByRole('combobox', { name: 'theme.label' });
      expect(select).toHaveValue('dark');
      for (const value of ['light', 'dark', 'system']) {
        fireEvent.change(select, { target: { value } });
        expect(localStorage.getItem(storageKey)).toBe(value);
        expect(select).toHaveValue(value);
      }
    } finally {
      localStorage.removeItem(storageKey);
      document.documentElement.classList.remove('light', 'dark');
      document.documentElement.style.removeProperty('color-scheme');
    }
  });

  it('orders guest navigation and keeps login-only destinations disabled', () => {
    authState.signedIn = false;
    render(<MemoryRouter><SidebarProvider><AppSidebar servers={[]} onlinePlayerCount={0} /></SidebarProvider></MemoryRouter>);
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual([
      'dashboard', 'gallery.label', 'serverList', 'statistics', 'playerList', 'globalIntercomChat', 'participation.title', 'ozPluginPortal',
    ]);
    expect(screen.getByRole('link', { name: 'gallery.label' })).toHaveAttribute('href', '/gallery');
    for (const name of ['dashboard', 'playerList', 'globalIntercomChat']) {
      const entry = screen.getByRole('link', { name });
      expect(entry).toHaveAttribute('aria-disabled', 'true');
      expect(entry).not.toHaveAttribute('href');
    }
    expect(screen.getAllByRole('separator')).toHaveLength(1);
  });

  it('adds separated administration links for signed-in superadmins', () => {
    authState.superAdmin = true;
    render(<MemoryRouter><SidebarProvider><AppSidebar servers={[]} onlinePlayerCount={0} /></SidebarProvider></MemoryRouter>);
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual([
      'dashboard', 'gallery.label', 'serverList', 'statistics', 'playerList', 'globalIntercomChat', 'participation.title', 'ozPluginPortal',
      'userManagement', 'serverDuplicates',
    ]);
    expect(screen.getByRole("combobox", { name: "theme.label" })).toHaveValue("dark");
    expect(screen.getByRole('link', { name: 'dashboard' })).toHaveAttribute('href', '/');
    expect(screen.getAllByRole('separator')).toHaveLength(2);
  });

  it.each([false, true])('opens the portal in a new tab (signed in: %s)', (signedIn) => {
    authState.signedIn = signedIn;
    render(<MemoryRouter><SidebarProvider><AppSidebar servers={[]} onlinePlayerCount={0} /></SidebarProvider></MemoryRouter>);

    const link = screen.getByRole('link', { name: 'ozPluginPortal' });
    expect(link).toHaveAttribute('href', 'https://rw-plugins.omega-zirkel.de/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders the Global Intercom navigation item and player counts for pinned servers', () => {
    render(
      <MemoryRouter>
        <SidebarProvider>
          <AppSidebar servers={[server()]} onlinePlayerCount={0} />
        </SidebarProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('globalIntercomChat')).toBeInTheDocument();
    expect(screen.getByText('Pinned Server')).toBeInTheDocument();
    expect(screen.getByText('3/12')).toBeInTheDocument();
  });

  it('shows the live server name instead of an imported server ID', () => {
    render(
      <MemoryRouter>
        <SidebarProvider>
          <AppSidebar servers={[{ ...server(), label: 'server-a' }]} onlinePlayerCount={0} />
        </SidebarProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Pinned Server')).toBeInTheDocument();
    expect(screen.queryByText('server-a')).not.toBeInTheDocument();
  });

  it('uses the stored name while live query data is unavailable', () => {
    render(
      <MemoryRouter>
        <SidebarProvider>
          <AppSidebar servers={[{ ...server(), label: 'server-a', name: 'Development Server', queryData: undefined }]} onlinePlayerCount={0} />
        </SidebarProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('Development Server')).toBeInTheDocument();
  });

  it('renders the unread Global Intercom badge', () => {
    intercomState.unreadCount = 7;

    render(
      <MemoryRouter>
        <SidebarProvider>
          <AppSidebar servers={[]} onlinePlayerCount={0} />
        </SidebarProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText('7')).toBeInTheDocument();
  });
});

function server(): ServerWithStatus {
  return {
    id: 'server-a',
    label: 'Pinned Server',
    queryUrl: 'https://server-a.example',
    createdAt: '2026-06-12T00:00:00.000Z',
    status: 'online',
    queryData: {
      version: '0.9.9',
      legacy: false,
      ip: '127.0.0.1',
      port: 4255,
      steamid: 1,
      contact: '',
      name: 'Pinned Server',
      map: 'World A',
      os: 'linux',
      uptime: 1,
      visible: true,
      locked: false,
      whitelist: false,
      pvp: false,
      pve: true,
      gamemode: 0,
      peaceful: false,
      maxplayers: 12,
      playercount: 3,
      mods: false,
    },
  };
}
