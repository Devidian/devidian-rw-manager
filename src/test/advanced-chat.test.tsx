import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChatContent } from '@/components/AdvancedChat';
import { advancedChatUrl, appendChatMessage, parseChatFrame } from '@/lib/advancedChat';

describe('Advanced Chat browser contract', () => {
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
      content: 'Hello', origin: 'game', steamId: 'private',
    } }));
    expect(frame?.type).toBe('chat.message');
    if (frame?.type !== 'chat.message') throw new Error('Expected a valid chat message');
    expect(frame.message).not.toHaveProperty('steamId');
    expect(appendChatMessage([frame.message], frame.message)).toEqual([frame.message]);
  });
});
