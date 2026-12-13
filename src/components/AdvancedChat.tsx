import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChatLanguage, ChatOrigin } from '@/components/ChatMetadata';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import { TOKEN_KEY } from '@/lib/authApi';
import {
  advancedChatUrl, appendChatMessage, parseChatFrame,
  type ChatIdentity, type ChatMessage, type ChatPresence,
} from '@/lib/advancedChat';

interface ChatProps {
  baseUrl: string;
  serverId: string;
  view?: 'detail' | 'standalone' | 'embed';
}

export function AdvancedChat(props: ChatProps) {
  const { isAuthenticated, user } = useAuth();
  const identity = isAuthenticated ? user?.id ?? 'authenticated' : 'guest';
  return <ChatSession key={JSON.stringify([props.baseUrl, props.serverId, identity])}
    {...props} token={isAuthenticated ? localStorage.getItem(TOKEN_KEY) ?? '' : ''} />;
}

const classes: Record<string, string> = { b: 'font-bold', i: 'italic', u: 'underline', s: 'line-through' };

export function ChatContent({ content }: { content: string }): ReactNode {
  const tokens = /<\/?(?:b|i|u|s)>|<color=#[a-fA-F0-9]{6}>|<\/color>/g;
  const stack: { tag: string; color?: string; children: ReactNode[] }[] = [{ tag: '', children: [] }];
  let start = 0;
  for (const match of content.matchAll(tokens)) {
    const current = stack[stack.length - 1];
    const index = match.index ?? 0;
    current.children.push(content.slice(start, index));
    const token = match[0];
    start = index + token.length;
    if (token.startsWith('</')) {
      if (current.tag !== token.slice(2, -1)) return content;
      stack.pop();
      stack[stack.length - 1].children.push(
        <span key={index} className={classes[current.tag]} style={current.color ? { color: current.color } : undefined}>
          {current.children}
        </span>,
      );
    } else {
      const color = token.startsWith('<color=') ? token.slice(7, -1) : undefined;
      stack.push({ tag: color ? 'color' : token.slice(1, -1), color, children: [] });
    }
  }
  if (stack.length > 1) return content;
  stack[0].children.push(content.slice(start));
  return stack[0].children;
}

function ChatSession({ baseUrl, serverId, view = 'detail', token }: ChatProps & { token: string }) {
  const { t, i18n } = useTranslation();
  const { hasAuthService, loginWithSteam } = useAuth();
  const [status, setStatus] = useState('loading');
  const [player, setPlayer] = useState<ChatIdentity>();
  const [connected, setConnected] = useState(false);
  const [canSend, setCanSend] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [presence, setPresence] = useState<ChatPresence[]>([]);
  const [text, setText] = useState('');
  const [sendState, setSendState] = useState('');
  const socket = useRef<WebSocket | null>(null);
  const pending = useRef<{ id: string; timer: number }>();
  const log = useRef<HTMLOListElement>(null);
  const follow = useRef(true);
  const scopedPath = `/${view === 'embed' ? 'embedded-chat' : 'chat'}/${encodeURIComponent(serverId)}`;

  useEffect(() => {
    let retired = false;
    let retry: number | undefined;
    let attempts = 0;
    const clearSession = (newStatus: string) => {
      setStatus(newStatus); setCanSend(false); setConnected(false);
      setMessages([]); setPresence([]); setPlayer(undefined);
      if (pending.current) {
        window.clearTimeout(pending.current.timer);
        pending.current = undefined;
        setSendState('unconfirmed');
      }
    };
    const connect = () => {
      if (retired) return;
      let active: WebSocket;
      try { active = new WebSocket(advancedChatUrl(baseUrl)); }
      catch { clearSession('unavailable'); return; }
      socket.current = active;
      let authorized = false;
      active.onopen = () => {
        if (!retired) active.send(JSON.stringify({ type: 'chat.subscribe', schemaVersion: 1, serverId, token }));
      };
      active.onmessage = ({ data }) => {
        if (retired || active !== socket.current || typeof data !== 'string') return;
        const frame = parseChatFrame(data);
        if (!frame) return;
        attempts = 0;
        if (frame.type === 'chat.state') {
          authorized = frame.status === 'authorized' && !!frame.player && !!token;
          if (!authorized) { clearSession(frame.status); return; }
          setStatus('authorized'); setPlayer(frame.player); setConnected(frame.connected); setCanSend(frame.canSend);
          if (frame.history) setMessages(frame.history);
          return;
        }
        if (!authorized) return;
        if (frame.type === 'chat.message') setMessages((items) => appendChatMessage(items, frame.message));
        if (frame.type === 'chat.presence') setPresence(frame.players);
        if (frame.type === 'chat.remove') {
          setMessages((items) => items.filter((item) => item.playerId !== frame.playerId));
          setPresence((items) => items.filter((item) => item.playerId !== frame.playerId));
        }
        if (frame.type === 'chat.result' && pending.current?.id === frame.requestId) {
          window.clearTimeout(pending.current.timer);
          pending.current = undefined;
          setSendState(frame.status);
          if (frame.status === 'delivered') setText('');
        }
      };
      active.onclose = () => {
        if (retired || active !== socket.current) return;
        socket.current = null;
        clearSession('unavailable');
        retry = window.setTimeout(connect, Math.min(20_000, 1500 * (2 ** attempts++)));
      };
    };
    clearSession('loading');
    connect();
    return () => {
      retired = true;
      if (retry !== undefined) window.clearTimeout(retry);
      if (pending.current) window.clearTimeout(pending.current.timer);
      pending.current = undefined;
      socket.current?.close();
      socket.current = null;
    };
  }, [baseUrl, serverId, token]);

  useEffect(() => {
    if (follow.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() || !canSend || pending.current || socket.current?.readyState !== WebSocket.OPEN) return;
    const requestId = globalThis.crypto.randomUUID();
    try {
      socket.current.send(JSON.stringify({ type: 'chat.send', schemaVersion: 1, content: text, requestId }));
      setSendState('sending');
      pending.current = { id: requestId, timer: window.setTimeout(() => {
        pending.current = undefined;
        setSendState('unconfirmed');
      }, 20_000) };
    } catch { setSendState('unconfirmed'); }
  }

  return (
    <section className={view === 'embed'
      ? 'flex min-h-0 min-w-0 flex-1 flex-col gap-3 bg-card p-3 text-card-foreground'
      : 'space-y-4 rounded-lg border border-border bg-card p-4 text-card-foreground'} aria-label={t('advancedChat.title')}>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t('advancedChat.title')}</h2>
        {view === 'detail' && (
          <Button asChild size="sm" variant="outline">
            <Link to={scopedPath} target="_blank" rel="noopener noreferrer">{t('advancedChat.standalone')}</Link>
          </Button>
        )}
      </header>
      {status !== 'authorized' || !player ? (
        <div className="space-y-3">
          <p role="status" className="text-sm text-muted-foreground">{t(`advancedChat.access.${status}`, { defaultValue: t('advancedChat.access.unavailable') })}</p>
          {status === 'login' && hasAuthService && (
            <Button onClick={() => loginWithSteam(`${scopedPath}/auth/steam/callback`)}>{t('loginWithSteam')}</Button>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
            <span>{t('advancedChat.identity', { name: player.characterName })}</span>
            <span role="status">{t(`advancedChat.connection.${connected ? canSend ? 'connected' : 'restricted' : 'offline'}`)}</span>
          </div>
          <div className={view === 'embed'
            ? 'grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] gap-3 md:grid-cols-[minmax(0,1fr)_minmax(10rem,15rem)] md:grid-rows-1'
            : 'grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(10rem,15rem)]'}>
            <ol ref={log} role="log" aria-label={t('advancedChat.history')}
              className={`space-y-3 overflow-y-auto rounded border bg-background p-3 break-words ${view === 'embed' ? 'min-h-0' : 'h-[min(48dvh,26rem)]'}`}
              onScroll={(event) => {
                const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
                follow.current = scrollHeight - scrollTop - clientHeight < 48;
              }}>
              {messages.map((entry) => (
                <li key={entry.id}>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <strong className="text-sm text-foreground">{entry.characterName}</strong>
                    {entry.group && <span>{entry.group}</span>}
                    <ChatLanguage code={entry.language} />
                    <time dateTime={entry.timestamp}>{new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' }).format(new Date(entry.timestamp))}</time>
                    <ChatOrigin origin={entry.origin} indicator={entry.originIndicator} />
                  </div>
                  <div className="whitespace-pre-wrap"><ChatContent content={entry.content} /></div>
                </li>
              ))}
            </ol>
            <aside className={view === 'embed'
              ? 'flex min-h-0 flex-col rounded border bg-background p-3'
              : 'rounded border bg-background p-3'}>
              <h3 className="mb-2 text-sm font-medium">{t('advancedChat.presence')}</h3>
              <ul className={`space-y-2 overflow-auto text-sm ${view === 'embed'
                ? 'max-h-[25dvh] md:min-h-0 md:max-h-none' : 'max-h-40 md:max-h-[min(42dvh,22rem)]'}`}>
                {presence.map((entry) => (
                  <li key={entry.playerId} className="flex flex-wrap justify-between gap-x-2 break-all">
                    <span>{entry.characterName}</span>
                    <span className="text-muted-foreground">
                      <ChatLanguage code={entry.language} />{' '}
                      <ChatOrigin origin={entry.web && entry.game ? 'both' : entry.web ? 'web' : 'game'} />
                    </span>
                  </li>
                ))}
              </ul>
            </aside>
          </div>
          <form onSubmit={submit} className="flex shrink-0 gap-2">
            <Input aria-label={t('advancedChat.message')} maxLength={400} value={text} onChange={(event) => setText(event.target.value)} disabled={!canSend || sendState === 'sending'} />
            <Button type="submit" disabled={!canSend || !text.trim() || sendState === 'sending'}>{t('advancedChat.send')}</Button>
          </form>
          {sendState && <p role="status" className="text-sm text-muted-foreground">{t(`advancedChat.delivery.${sendState}`, { defaultValue: t('advancedChat.delivery.unconfirmed') })}</p>}
        </>
      )}
    </section>
  );
}
