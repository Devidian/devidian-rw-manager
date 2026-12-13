import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatOrigin } from '@/components/ChatMetadata';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AdvancedChat, ChatContent } from '@/components/AdvancedChat';
import { advancedChatUrl, appendChatMessage, parseChatFrame } from '@/lib/advancedChat';

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: false, hasAuthService: false }) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

describe('Advanced Chat browser contract', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens the detail view chat destination in a new tab with opener isolation', () => {
    vi.stubGlobal('WebSocket', class { close() {} });
    const props = { baseUrl: 'https://manager.example/backend', serverId: 'server/1' };
    const { rerender } = render(
      <MemoryRouter basename="/manager" initialEntries={['/manager/server/server%2F1']}>
        <AdvancedChat {...props} />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'advancedChat.standalone' });
    expect(link).toHaveAttribute('href', '/manager/chat/server%2F1');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    rerender(
      <MemoryRouter basename="/manager" initialEntries={['/manager/server/server%2F1']}>
        <AdvancedChat {...props} view="embed" />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('link', { name: 'advancedChat.standalone' })).toBeNull();
  });

  it('shows a custom origin, honors an explicit opt-out and retains the legacy icon', () => {
    const view = (indicator?: string) => (
      <TooltipProvider><ChatOrigin origin="game" indicator={indicator} /></TooltipProvider>
    );
    const { container, rerender } = render(view('🕹️'));
    expect(container).toHaveTextContent('🕹️');
    expect(container.querySelector('svg')).toBeNull();
    rerender(view(''));
    expect(container.querySelector('[role="img"]')).toBeNull();
    rerender(view());
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });

  it('uses the existing backend base path without a token in the URL', () => {
    expect(advancedChatUrl('https://manager.example/backend/')).toBe('wss://manager.example/backend/api/storage/advanced-chat');
  });

  it('renders supported formatting and leaves other markup inert', () => {
    const { container } = render(<div><ChatContent content="<b>bold</b> 👋 <script>text</script>" /></div>);
    expect(screen.getByText('bold')).toHaveClass('font-bold');
    expect(container.querySelector('script')).toBeNull();
    expect(container).toHaveTextContent('👋 <script>text</script>');
  });

  it('keeps one copy of each live message and omits excess sender properties', () => {
    const frame = parseChatFrame(JSON.stringify({ type: 'chat.message', schemaVersion: 1, message: {
      id: 'm', timestamp: '2026-12-10T00:00:00Z', playerId: 2, characterName: 'Ada', group: '', language: 'en',
      content: 'Hello', origin: 'game', originIndicator: '🕹️', steamId: 'private',
    } }));
    expect(frame?.type).toBe('chat.message');
    if (frame?.type !== 'chat.message') throw new Error('Expected a valid chat message');
    expect(frame.message.originIndicator).toBe('🕹️');
    expect(frame.message).not.toHaveProperty('steamId');
    expect(appendChatMessage([frame.message], frame.message)).toEqual([frame.message]);
  });
});
