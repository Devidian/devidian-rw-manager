import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, LogIn, MessageSquare, Send, Server, Users, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RichText } from '@/components/RichText';
import { useAuth } from '@/context/AuthContext';
import { submitGlobalIntercomDraft, useGlobalIntercom } from '@/context/GlobalIntercomContext';
import { GLOBAL_INTERCOM_CHANNELS } from '@/lib/globalIntercom';
import { cn } from '@/lib/utils';

const MAX_MESSAGE_LENGTH = 500;

export default function GlobalIntercomChatPage() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState('');
  const [channelDraft, setChannelDraft] = useState('');
  const [channelSaving, setChannelSaving] = useState(false);
  const [channelSaveError, setChannelSaveError] = useState<string | null>(null);
  const { activeChannel, channels, channelError, canSend: canSendMessage, connectionState, joinChannel, leaveChannel, markRead, messages, selectChannel, sendMessage, servers, unreadCounts } = useGlobalIntercom();
  const [presenceView, setPresenceView] = useState<'servers' | 'players'>('servers');
  const players = useMemo(() => servers.flatMap((server) => server.players.map((name) => ({ name, server: server.name }))), [servers]);

  useEffect(() => {
    markRead();
  }, [markRead]);

  useEffect(() => {
    scrollRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages]);

  const canSend = canSendMessage && draft.trim().length > 0;
  const addChannel = async (event: React.FormEvent) => {
    event.preventDefault();
    setChannelSaving(true);
    setChannelSaveError(null);
    try {
      await joinChannel(channelDraft);
      setChannelDraft('');
    } catch (error) {
      setChannelSaveError(error instanceof Error && error.message === 'INVALID_CHANNEL' ? t('globalIntercomInvalidChannel') : t('globalIntercomSaveFailed'));
    } finally {
      setChannelSaving(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-7rem)] [overflow-wrap:anywhere] max-w-5xl flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t('globalIntercomChat')}</h1>
          <p className="text-sm text-muted-foreground mt-1">{t('globalIntercomDesc')}</p>
        </div>
        <Badge variant="outline" className={cn('gap-1.5', connectionState === 'connected' && 'border-primary/40 text-primary')}>
          <span className={cn(
            'h-1.5 w-1.5 rounded-full',
            connectionState === 'connected' ? 'status-dot-online' : 'status-dot-unknown',
          )} />
          {t(`globalIntercomStatus.${connectionState}`)}
        </Badge>
      </div>

      {connectionState === 'unconfigured' && (
        <Alert>
          <MessageSquare className="h-4 w-4" />
          <AlertTitle>{t('globalIntercomUnconfiguredTitle')}</AlertTitle>
          <AlertDescription>{t('globalIntercomUnconfiguredDesc')}</AlertDescription>
        </Alert>
      )}

      {!isAuthenticated && (
        <Alert>
          <LogIn className="h-4 w-4" />
          <AlertTitle>{t('globalIntercomReadOnlyTitle')}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-2">
            <span>{t('globalIntercomReadOnlyDesc')}</span>
            <Button asChild size="sm" variant="outline" className="h-8">
              <Link to="/auth/login">{t('loginSubmit')}</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Global chat visibility</AlertTitle>
        <AlertDescription>
          Global chat messages may be visible on the website, Discord, and connected Rising World servers. Do not post
          private or sensitive information.{' '}
          <Link to="/community-rules" className="text-primary underline underline-offset-4 hover:text-primary/80">
            Community Rules
          </Link>
        </AlertDescription>
      </Alert>

      <div className="flex min-h-64 h-[55dvh] flex-col overflow-hidden rounded-md border border-border bg-card md:flex-row">
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-2 text-xs text-muted-foreground">
            {channels.map((channel) => (
              <div key={channel} className="flex items-center">
              <button
                type="button"
                aria-pressed={activeChannel === channel}
                onClick={() => selectChannel(channel)}
                className={cn('flex items-center gap-1 rounded px-2 py-1.5', activeChannel === channel && 'bg-muted text-foreground')}
              >
                {GLOBAL_INTERCOM_CHANNELS.includes(channel as typeof GLOBAL_INTERCOM_CHANNELS[number]) ? t(`globalIntercomChannel.${channel}`) : `#${channel.toUpperCase()}`}
                {unreadCounts[channel] > 0 && <Badge className="h-4 min-w-4 px-1 text-[10px]">{unreadCounts[channel]}</Badge>}
              </button>
              {isAuthenticated && !GLOBAL_INTERCOM_CHANNELS.includes(channel as typeof GLOBAL_INTERCOM_CHANNELS[number]) && (
                <button type="button" aria-label={t('globalIntercomLeaveChannel', { channel })} onClick={() => void leaveChannel(channel).catch(() => setChannelSaveError(t('globalIntercomSaveFailed')))} className="rounded p-1 hover:bg-muted"><X className="h-3 w-3" /></button>
              )}
              </div>
            ))}
            {isAuthenticated && (
              <form onSubmit={(event) => void addChannel(event)} className="ml-auto flex items-center gap-1">
                <Input aria-label={t('globalIntercomChannelName')} value={channelDraft} onChange={(event) => setChannelDraft(event.target.value)} placeholder={t('globalIntercomChannelName')} className="h-7 w-32 text-xs" maxLength={65} />
                <Button type="submit" size="sm" variant="outline" className="h-7" disabled={channelSaving || !channelDraft.trim()}>{t('globalIntercomJoinChannel')}</Button>
              </form>
            )}
          </div>
          {(channelError || channelSaveError) && <p role="alert" className="border-b border-border px-3 py-2 text-xs text-destructive">{channelError || channelSaveError}</p>}
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {messages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center text-sm text-muted-foreground">
              {t('globalIntercomEmpty')}
            </div>
          ) : (
            <div className="space-y-3">
              {messages.map(message => (
                <div key={message.id} className={cn('flex', message.direction === 'outgoing' && 'justify-end')}>
                  <div className={cn(
                    'max-w-[min(42rem,85%)] rounded-md border px-3 py-2',
                    message.direction === 'outgoing'
                      ? 'border-primary/30 bg-primary/10'
                      : 'border-border bg-background/60',
                  )}>
                    <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{message.playerName}</span>
                      <span>{formatTime(message.createdOn)}</span>
                      <RichText text={message.sourceName} />
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm text-foreground">{message.chatContent}</p>
                    {message.attachment && (
                      <img
                        src={`data:image/jpeg;base64,${message.attachment}`}
                        alt=""
                        className="mt-2 max-h-80 rounded border border-border object-contain"
                      />
                    )}
                  </div>
                </div>
              ))}
              <div ref={scrollRef} />
            </div>
          )}
          </div>

          <form
          onSubmit={(event) => submitGlobalIntercomDraft(event, {
            canSend,
            draft,
            sendMessage,
            clearDraft: () => setDraft(''),
          })}
          className="flex gap-2 border-t border-border p-3"
        >
          <Input
            value={draft}
            onChange={(event) => setDraft(event.target.value.slice(0, MAX_MESSAGE_LENGTH))}
            disabled={!isAuthenticated || connectionState !== 'connected'}
            placeholder={isAuthenticated ? t('globalIntercomMessagePlaceholder', { channel: activeChannel }) : t('globalIntercomLoginPlaceholder')}
            aria-label={t('globalIntercomMessage')}
          />
          <Button type="submit" disabled={!canSend} className="gap-2">
            <Send className="h-4 w-4" />
            {t('send')}
          </Button>
          </form>
        </div>
        <aside className="border-t border-border p-4 md:w-56 md:border-l md:border-t-0">
          <div className="mb-3 grid grid-cols-2 rounded-md border border-border p-1">
            <button
              type="button"
              aria-label={t('globalIntercomServers')}
              aria-pressed={presenceView === 'servers'}
              onClick={() => setPresenceView('servers')}
              className={cn('flex items-center justify-center rounded px-2 py-1.5 text-sm', presenceView === 'servers' && 'bg-muted text-foreground')}
            ><Server className="h-4 w-4" /></button>
            <button
              type="button"
              aria-label={t('globalIntercomPlayers')}
              aria-pressed={presenceView === 'players'}
              onClick={() => setPresenceView('players')}
              className={cn('flex items-center justify-center rounded px-2 py-1.5 text-sm', presenceView === 'players' && 'bg-muted text-foreground')}
            ><Users className="h-4 w-4" /></button>
          </div>
          <div key={presenceView}>
          {presenceView === 'servers' && servers.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('globalIntercomServersEmpty')}</p>
          ) : presenceView === 'servers' ? (
            <ul className="space-y-2">
              {servers.map((server) => (
                <li key={server.name} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate" title={plainServerName(server.name)}>
                    <RichText className="text-foreground" text={server.name} />
                  </span>
                  <span className="shrink-0 text-muted-foreground">{t('globalIntercomServerPlayers', { count: server.playerCount })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="space-y-3">{players.map((player) => <li key={`${player.server}:${player.name}`} className="text-sm"><div className="text-foreground">{player.name}</div><RichText className="text-xs text-muted-foreground" text={player.server} /></li>)}</ul>
          )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(date);
}

function plainServerName(value: string): string {
  return value.replace(/<[^>]*>/g, '');
}
