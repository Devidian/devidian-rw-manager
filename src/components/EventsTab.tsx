import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useEventsState } from '@/lib/eventsLive';
import { RichText } from '@/components/RichText';
import { Button } from '@/components/ui/button';

export function EventsTab({ serverId }: { serverId: string }) {
  return <EventsView key={serverId} serverId={serverId} />;
}

function EventsView({ serverId }: { serverId: string }) {
  const { t } = useTranslation();
  const snapshot = useEventsState();
  const events = useMemo(() => [...(snapshot.servers[serverId]?.events ?? [])]
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)), [snapshot.servers, serverId]);
  const status = snapshot.connection;
  const [plugin, setPlugin] = useState<string>();
  const [channel, setChannel] = useState<string>();

  const groups = useMemo(() => {
    const result = new Map<string, Set<string>>();
    for (const event of events) {
      if (!result.has(event.plugin)) result.set(event.plugin, new Set());
      result.get(event.plugin)!.add(event.channel);
    }
    return result;
  }, [events]);
  const visible = events.filter((event) => (!plugin || event.plugin === plugin) && (!channel || event.channel === channel));
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">{t(`eventsStatus.${status}`)}</p>
    <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
      <nav aria-label={t('eventsNavigation')} className="space-y-1">
        <Button variant={!plugin ? 'secondary' : 'ghost'} className="w-full justify-start" onClick={() => { setPlugin(undefined); setChannel(undefined); }}>{t('eventsAll')}</Button>
        {[...groups].map(([name, channels]) => <div key={name}>
          <Button variant={plugin === name && !channel ? 'secondary' : 'ghost'} className="w-full justify-start" onClick={() => { setPlugin(name); setChannel(undefined); }}>{name}</Button>
          {[...channels].sort().map((item) => <Button key={item} variant={plugin === name && channel === item ? 'secondary' : 'ghost'} className="w-full justify-start pl-8" onClick={() => { setPlugin(name); setChannel(item); }}>{item}</Button>)}
        </div>)}
      </nav>
      <div className="overflow-auto rounded border">
        {visible.length === 0 ? <p className="p-4 text-sm text-muted-foreground">{t('eventsEmpty')}</p> : <table className="w-full text-sm text-left">
          <thead><tr className="border-b">{['eventsPlayer', 'eventsMessage', 'eventsCode', 'eventsTime', 'eventsChannel'].map((key) => <th className="p-2" key={key}>{t(key)}</th>)}</tr></thead>
          <tbody>{visible.map((event, index) => <tr className="border-b" key={`${event.timestamp}-${index}`}>
            <td className="p-2">{event.playerName ?? '—'}</td>
            <td className="p-2 whitespace-pre-wrap"><RichText text={event.message} /></td>
            <td className="p-2">{event.code}</td><td className="p-2 whitespace-nowrap">{new Date(event.timestamp).toLocaleString()}</td><td className="p-2">{event.channel}</td>
          </tr>)}</tbody>
        </table>}
      </div>
    </div>
  </div>;
}
