import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventsTab } from '@/components/EventsTab';
import { bindEventsSocket, configureEventsSession, dispatchEventsMessage, unbindEventsSocket, useServerEvents } from '@/lib/eventsLive';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function activate() {
  configureEventsSession('https://manager.example', 'steam-1', 'token-1');
  const sent: string[] = [];
  bindEventsSocket({ readyState: WebSocket.OPEN, send: (frame: string) => sent.push(frame) } as unknown as WebSocket);
  dispatchEventsMessage({ type: 'events.capabilities', schemaVersion: 1, servers: [
    { serverId: 'a', available: true }, { serverId: 'b', available: true },
  ] });
  return sent;
}
function event(serverId: string, index: number, plugin = 'plugin A', channel = 'default', message = `event-${index}`) {
  dispatchEventsMessage({ type: 'events.event', schemaVersion: 1, serverId,
    event: { playerId: null, playerName: null, plugin, channel,
      timestamp: new Date(1700000000000 + index * 1000).toISOString(), message, code: 'TEST' } });
}
function Count({ id }: { id: string }) {
  const state = useServerEvents(id);
  return <div data-testid={`count-${id}`}>{state.count}:{state.events.length}:{String(state.available)}</div>;
}

describe('session live events', () => {
  afterEach(() => { bindEventsSocket(undefined); configureEventsSession(); });
  it('renders Rising World formatting in the message cell while keeping other markup inert', () => {
    activate();
    const formatted = '<color=#00FFFF><b>Claim created</b><color><br><u>Details</u>';
    const plain = '  Plain text\nwith a second line';
    const malformed = 'Readable </b> <color=';
    const unsupported = '<img src="x" onerror="alert(1)"><script>alert(1)</script><a href="javascript:void(0)">Link</a>';
    event('a', 1, 'plugin A', 'default', formatted);
    event('a', 2, 'plugin A', 'default', plain);
    event('a', 3, 'plugin A', 'default', malformed);
    event('a', 4, 'plugin A', 'default', unsupported);
    const { container } = render(<EventsTab serverId="a" />);
    const formattedCell = screen.getByText('Claim created').closest('td');
    expect(formattedCell?.querySelector('strong')?.parentElement).toHaveStyle({ color: '#00FFFF' });
    expect(formattedCell?.querySelector('br')).toBeInTheDocument();
    expect(formattedCell?.querySelector('u')).toHaveTextContent('Details');
    expect(screen.getByText('Plain text with a second line').textContent).toBe(plain);
    expect(screen.getByText(malformed)).toBeInTheDocument();
    expect(screen.getByText(unsupported)).toBeInTheDocument();
    expect(container.querySelector('img, script, a, [onerror]')).toBeNull();
  });
  it('watches once, retains events across tab visits and filters by source', () => {
    const sent = activate();
    expect(sent.map((item) => JSON.parse(item))).toEqual([{ type: 'events.watch', schemaVersion: 1 }]);
    const view = render(<><Count id="a" /><EventsTab serverId="a" /></>);
    act(() => { event('a', 1); event('a', 2, 'plugin B', 'trade'); event('b', 3); });
    expect(screen.getByTestId('count-a')).toHaveTextContent('2:2:true');
    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('event-2');
    fireEvent.click(screen.getByRole('button', { name: 'plugin A' }));
    expect(screen.queryByText('event-2')).toBeNull();
    expect(screen.getByText('event-1')).toBeInTheDocument();
    view.unmount();
    render(<><Count id="a" /><Count id="b" /><EventsTab serverId="a" /></>);
    expect(screen.getByText('event-1')).toBeInTheDocument();
    expect(screen.getByTestId('count-a')).toHaveTextContent('2:2:true');
    expect(screen.getByTestId('count-b')).toHaveTextContent('1:1:true');
  });
  it('bounds each server buffer and keeps cumulative count during disconnect', () => {
    activate();
    render(<Count id="a" />);
    act(() => {
      for (let i = 0; i < 2001; i++) event('a', i);
      bindEventsSocket(undefined);
    });
    expect(screen.getByTestId('count-a')).toHaveTextContent('2001:2000:true');
    render(<EventsTab serverId="a" />);
    expect(screen.queryByText('event-0')).toBeNull();
    expect(screen.getByText('event-2000')).toBeInTheDocument();
  }, 15000);
  it('resets the disabled server and counts its first new event after reactivation', () => {
    activate();
    render(<><Count id="a" /><Count id="b" /></>);
    act(() => {
      event('a', 1); event('b', 2);
      dispatchEventsMessage({ type: 'events.capability', schemaVersion: 1, serverId: 'a', available: false });
    });
    expect(screen.getByTestId('count-a')).toHaveTextContent('0:0:false');
    expect(screen.getByTestId('count-b')).toHaveTextContent('1:1:true');
    act(() => dispatchEventsMessage({ type: 'events.capability', schemaVersion: 1, serverId: 'a', available: true }));
    expect(screen.getByTestId('count-a')).toHaveTextContent('0:0:true');
    act(() => event('a', 3));
    expect(screen.getByTestId('count-a')).toHaveTextContent('1:1:true');
    act(() => {
      bindEventsSocket(undefined);
      dispatchEventsMessage({ type: 'events.capabilities', schemaVersion: 1, servers: [{ serverId: 'a', available: false }] });
    });
    expect(screen.getByTestId('count-a')).toHaveTextContent('0:0:false');
    expect(screen.getByTestId('count-b')).toHaveTextContent('0:0:false');
    act(() => {
      dispatchEventsMessage({ type: 'events.capability', schemaVersion: 1, serverId: 'a', available: true });
      event('a', 4);
      dispatchEventsMessage({ type: 'events.capability', schemaVersion: 1, serverId: 'a', available: false, revoked: true });
    });
    expect(screen.getByTestId('count-a')).toHaveTextContent('0:0:false');
  });
  it('ignores cleanup from an older socket after a replacement binds', () => {
    activate();
    const old = { readyState: WebSocket.OPEN, send: vi.fn() } as unknown as WebSocket;
    const current = { readyState: WebSocket.OPEN, send: vi.fn() } as unknown as WebSocket;
    bindEventsSocket(old);
    bindEventsSocket(current);
    unbindEventsSocket(old);
    expect(current.send).toHaveBeenCalledOnce();
    const view = render(<EventsTab serverId="a" />);
    expect(screen.getByText('eventsStatus.connected')).toBeInTheDocument();
    view.unmount();
  });
  it('clears all data when identity, manager or token changes', () => {
    activate();
    render(<Count id="a" />);
    act(() => { event('a', 1); configureEventsSession('https://other.example', 'steam-1', 'token-1'); });
    expect(screen.getByTestId('count-a')).toHaveTextContent('0:0:false');
    act(() => { dispatchEventsMessage({ type: 'events.capability', schemaVersion: 1, serverId: 'a', available: true }); event('a', 2); configureEventsSession('https://other.example', 'steam-2', 'token-2'); });
    expect(screen.getByTestId('count-a')).toHaveTextContent('0:0:false');
  });
});
