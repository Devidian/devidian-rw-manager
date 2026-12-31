import { CatalogSort } from '@/components/CatalogSort';
import { BossesTab } from '@/components/BossesTab';
import { authHeaders, TOKEN_KEY } from '@/lib/authApi';
import { TraderManagement } from '@/components/traders/TraderManagement';
import { useTraderAccess } from '@/hooks/useTraderAccess';
import { EventsTab } from '@/components/EventsTab';
import { useServerEvents } from '@/lib/eventsLive';
import { getServerPlayerCount } from '@/lib/serverDisplay';
import { usePublicOnlinePlayers } from '@/hooks/usePublicOnlinePlayers';
import { unexportedOnlineNames, type ListedOnlinePlayer } from '@/lib/onlinePlayers';
import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { ServerWithStatus, DbPlayer, ServerConfig, ServerStatisticsBucket } from '@/types/server';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge, badgeVariants } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeft, RefreshCw, Users, MapPin, Tag, Lock, Gamepad2,
  Search, Loader2, WifiOff, HardDrive, Globe, Shield,
  Clock, Monitor, Sword, Heart, Star, ExternalLink, Settings, Pencil,
  ArrowUp, ArrowDown,
  Map as MapIcon, Camera, Plug, BarChart3, Drumstick, Droplets, Store, ScrollText,
} from 'lucide-react';
import { useDatabasePlayers } from '@/hooks/useDatabasePlayers';
import { PlayerNameLink } from '@/components/PlayerNameLink';
import type { UseDatabasePlayersResult } from '@/hooks/useDatabasePlayers';
import { useServerConfig } from '@/hooks/useServerConfig';
import { useServerContext } from '@/context/ServerContext';
import { useStorageMode } from '@/context/StorageModeContext';
import { AdvancedChat } from '@/components/AdvancedChat';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { de as deFns } from 'date-fns/locale';
import { enUS } from 'date-fns/locale';
import { useNavigate } from 'react-router-dom';
import { hasRichTextTags, RichText } from '@/components/RichText';
import { formatServerDescription } from '@/lib/server-description';
import { EditServerDialog } from '@/components/EditServerDialog';
import {
  Tooltip, TooltipContent, TooltipTrigger,
} from '@/components/ui/tooltip';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAdminMapping } from '@/hooks/useAdminMapping';
import { useMapLayers } from '@/hooks/useMapLayers';
import { ServerGallery } from '@/components/ServerGallery';
import { useServerGallery } from '@/hooks/useServerGallery';
import type { GalleryImage } from '@/lib/gallery';
import { AdminMapTab } from '@/components/AdminMapTab';
import { GlobalMarketplaceTab } from '@/components/GlobalMarketplaceTab';
import { PluginsTab } from '@/components/PluginsTab';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import {
  buildServerStatisticsPoints,
  isoDate,
  statisticsPickerValue,
  statisticsRange,
  type StatisticsView,
} from '@/lib/statistics';
import { StatisticsDatePicker } from '@/components/StatisticsDatePicker';
import { serverConnectUrl } from '@/lib/serverConnect';
import { PlayerUid } from '@/components/PlayerUid';
import { maskPlayerUid } from '@/lib/maskPlayerUid';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from 'recharts';

interface ServerDetailProps {
  openGallery?: boolean;
  focusImageId?: string;
  server: ServerWithStatus | undefined;
  onRefresh: () => void;
}

function useDateLocale() {
  const { i18n } = useTranslation();
  return i18n.language?.startsWith('de') ? deFns : enUS;
}

function StatusDisplay({ status }: { status: ServerWithStatus['status'] }) {
  const { t } = useTranslation();
  if (status === 'loading') {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>{t('connectionCheck')}</span>
      </div>
    );
  }
  if (status === 'online') {
    return (
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-full status-dot-online" />
        <span className="text-[hsl(var(--status-online))] font-semibold text-lg">{t('online')}</span>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <WifiOff className="h-5 w-5 text-destructive" />
      <span className="text-destructive font-semibold text-lg">{t('offline')}</span>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value, allowLinks }: { icon: React.ElementType; label: string; value?: string | number | boolean | null; allowLinks?: boolean }) {
  const { t } = useTranslation();
  if (value === undefined || value === null || value === '') return null;
  const display = typeof value === 'boolean' ? (value ? t('yes') : t('no')) : String(value);
  return (
    <div className="flex items-start gap-3 py-3 border-b border-border last:border-0">
      <div className="flex h-8 w-8 items-center justify-center rounded bg-muted shrink-0">
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        {display.includes('\n') ? (
          hasRichTextTags(display, allowLinks) ? (
            <RichText text={display} allowLinks={allowLinks} className="text-sm text-muted-foreground whitespace-pre-wrap font-mono mt-1 block" />
          ) : (
            <pre className="text-sm text-muted-foreground whitespace-pre-wrap font-mono mt-1">{display}</pre>
          )
        ) : (
          <p className="text-sm text-foreground font-medium mt-0.5">{hasRichTextTags(display, allowLinks) ? <RichText text={display} allowLinks={allowLinks} /> : display}</p>
        )}
      </div>
    </div>
  );
}

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function formatPlaytime(seconds: number): string {
  const h = Math.round(seconds / 3600);
  if (h > 0) return `${h}h`;
  return `${Math.round(seconds / 60)} min`;
}

function displayNumber(value: number | undefined, suffix = ''): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value}${suffix}` : '-';
}

function HealthMetric({ icon: Icon, label, value }: {
  icon: React.ElementType;
  label: string;
  value: number | undefined;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex min-w-10 items-center gap-1 text-muted-foreground">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{displayNumber(value)}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function sortString(value: string | number | undefined): string {
  return value === undefined ? '' : String(value);
}

function OnlinePlayersSection({
  players,
  authenticated,
  databasePlayers,
}: {
  players: ListedOnlinePlayer['player'][];
  authenticated: boolean;
  databasePlayers: Map<string, DbPlayer>;
}) {
  const { t } = useTranslation();
  if (players.length === 0) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        <Users className="h-8 w-8 mx-auto mb-2 opacity-30" />
        <p className="text-sm">{t('noPlayersOnline')}</p>
      </div>
    );
  }
  return (
    <div className="catalog detail-players">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/30 hover:bg-muted/30">
            <TableHead>{t('name')}</TableHead>
            {authenticated && <TableHead>{t('uid')}</TableHead>}
            <TableHead>{t('platform')}</TableHead>
            <TableHead>{t('ping')}</TableHead>
            <TableHead>{t('group')}</TableHead>
            <TableHead>{t('playtime')}</TableHead>
            <TableHead>{t('health')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {players.map((p, index) => {
            const identity = typeof p.id === 'string' ? p.id : p.uid;
            const stored = identity ? databasePlayers.get(identity) : undefined;
            const hasHealth = stored && [stored.health, stored.hunger, stored.thirst].some(value => typeof value === 'number');
            return (
              <TableRow key={p.id ?? index} className="hover:bg-muted/20">
                <TableCell className="catalog-title font-medium"><PlayerNameLink id={p.id} uid={p.uid} name={p.name} /></TableCell>
                {authenticated && <TableCell data-label={t('uid')} data-wide=""><PlayerUid uid={p.uid} platform={p.platform} authenticated={authenticated} /></TableCell>}
                <TableCell data-label={t('platform')} className="text-muted-foreground text-sm">{typeof p.platform === 'string' && p.platform ? p.platform : '-'}</TableCell>
                <TableCell data-label={t('ping')} className="text-muted-foreground text-sm">{displayNumber(p.ping, ' ms')}</TableCell>
                <TableCell data-label={t('group')}>
                  {stored?.permissiongroup ? (
                    <Badge variant="secondary" className="text-xs py-0 h-5">{stored.permissiongroup}</Badge>
                  ) : '-'}
                </TableCell>
                <TableCell data-label={t('playtime')} className="text-muted-foreground text-sm">
                  {typeof stored?.playtime === 'number' ? formatPlaytime(stored.playtime) : '-'}
                </TableCell>
                <TableCell data-label={t('health')} data-wide="" className="text-muted-foreground text-sm">
                  {hasHealth ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <HealthMetric icon={Heart} label={t('health')} value={stored.health} />
                      <HealthMetric icon={Drumstick} label={t('hunger')} value={stored.hunger} />
                      <HealthMetric icon={Droplets} label={t('thirst')} value={stored.thirst} />
                    </div>
                  ) : '-'}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

const CONFIG_GROUPS = ['Server', 'World', 'Settings', 'Database', 'RCON', 'Plugins', 'Permissions'] as const;

function ConfigTab({ backendUrl, serverId }: { backendUrl: string; serverId: string }) {
  const { t } = useTranslation();
  const { config, loading, error, fetchConfig } = useServerConfig();

  useEffect(() => {
    fetchConfig(backendUrl, serverId);
  }, [backendUrl, fetchConfig, serverId]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground text-sm p-4">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t('connectionCheck')}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
        {t('backendError')}: {error}
      </div>
    );
  }

  if (!config) return null;

  const grouped: Record<string, [string, string | number | boolean][]> = {};
  for (const [key, val] of Object.entries(config)) {
    const prefix = CONFIG_GROUPS.find(g => key.startsWith(g + '_')) ?? 'Other';
    if (!grouped[prefix]) grouped[prefix] = [];
    grouped[prefix].push([key, val]);
  }

  return (
    <div className="space-y-4">
      {CONFIG_GROUPS.map(group => {
        const entries = grouped[group];
        if (!entries || entries.length === 0) return null;
        return (
          <Card key={group} className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{group}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="rounded-lg border border-border overflow-hidden">
                <Table>
                  <TableBody>
                    {entries.map(([key, val]) => {
                      const shortKey = key.replace(`${group}_`, '');
                      const isSensitive = val === '***';
                      const isBool = val === 'True' || val === 'False';
                      const isRichText = typeof val === 'string' && hasRichTextTags(val);
                      const strVal = String(val);

                      return (
                        <TableRow key={key} className="hover:bg-muted/20">
                          <TableCell className="font-medium text-sm w-1/3">{shortKey}</TableCell>
                          <TableCell className="text-sm">
                            {isRichText ? (
                              <RichText text={strVal} />
                            ) : isSensitive ? (
                              <Badge variant="outline" className="gap-1.5 text-xs text-muted-foreground">
                                <Lock className="h-3 w-3" />
                                {t('configSensitive')}
                              </Badge>
                            ) : isBool ? (
                              <Badge
                                variant="outline"
                                className={cn(
                                  'text-xs',
                                  val === 'True'
                                    ? 'bg-[hsl(120_55%_42%/0.15)] text-[hsl(var(--status-online))] border-[hsl(120_55%_42%/0.4)]'
                                    : 'bg-[hsl(0_55%_42%/0.15)] text-[hsl(var(--status-offline))] border-[hsl(0_55%_42%/0.4)]'
                                )}
                              >
                                {val === 'True' ? t('configTrue') : t('configFalse')}
                              </Badge>
                            ) : strVal.includes('\n') ? (
                              <pre className="text-xs text-muted-foreground whitespace-pre-wrap font-mono">{strVal}</pre>
                            ) : (
                              <span className="text-muted-foreground">{strVal}</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ─── Player sort types ───────────────────────────────────────────────────────
type PlayerSortField = 'name' | 'platform' | 'permissiongroup' | 'playtime' | 'lastseen';
type SortDir = 'asc' | 'desc';
const PAGE_SIZE_KEY = 'rwm_player_page_size';

function SortablePlayerHeader({ field, label, sortField, sortDir, onSort }: {
  field: PlayerSortField; label: string; sortField: PlayerSortField; sortDir: SortDir;
  onSort: (f: PlayerSortField) => void;
}) {
  const active = sortField === field;
  return (
    <TableHead className="cursor-pointer select-none hover:text-foreground" onClick={() => onSort(field)}>
      <span className="inline-flex items-center gap-1">
        {label}
        {active && (sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
      </span>
    </TableHead>
  );
}

function PlayersTab({
  server,
  apiBaseUrl,
  databasePlayers,
}: {
  server: ServerWithStatus;
  apiBaseUrl?: string;
  databasePlayers: UseDatabasePlayersResult;
}) {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const dateLocale = useDateLocale();
  const [search, setSearch] = useState('');
  const { players: dbPlayers, loading: dbLoading, error: dbError } = databasePlayers;
  const hasDbAccess = isAuthenticated && !!apiBaseUrl;
  const publicNames = usePublicOnlinePlayers(apiBaseUrl ?? null, [server], true, isAuthenticated);
  const online = server.status !== 'offline';
  const exported = online && isAuthenticated && server.publicPlayerCount === undefined ? server.onlinePlayers ?? [] : [];
  const names = online ? publicNames[server.id] ?? null : null;
  const onlinePlayers = [...exported, ...unexportedOnlineNames(names ?? [], exported).map(name => ({ name }))];
  const databasePlayersByUid = useMemo(
    () => new Map(dbPlayers.map(player => [typeof player.id === 'string' ? player.id : player.uid ?? '', player])),
    [dbPlayers],
  );

  // Sort state
  const [sortField, setSortField] = useState<PlayerSortField>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  // Pagination state
  const [pageSize, setPageSize] = useState<number>(() => {
    const stored = localStorage.getItem(PAGE_SIZE_KEY);
    return stored ? parseInt(stored, 10) : 50;
  });
  const [currentPage, setCurrentPage] = useState(0);

  const handleSort = (field: PlayerSortField) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
  };

  const handlePageSize = (val: string) => {
    const num = parseInt(val, 10);
    setPageSize(num);
    setCurrentPage(0);
    localStorage.setItem(PAGE_SIZE_KEY, val);
  };

  const filteredDb = dbPlayers.filter(p =>
    (p.name ?? '').toLowerCase().includes(search.toLowerCase()) ||
    (p.uid ?? '').toLowerCase().includes(search.toLowerCase())
  );

  const sortedDb = useMemo(() => {
    return [...filteredDb].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'name': cmp = (a.name ?? '').localeCompare(b.name ?? ''); break;
        case 'platform': cmp = sortString(a.platform).localeCompare(sortString(b.platform)); break;
        case 'permissiongroup': cmp = (a.permissiongroup || '').localeCompare(b.permissiongroup || ''); break;
        case 'playtime': cmp = (a.playtime ?? 0) - (b.playtime ?? 0); break;
        case 'lastseen': cmp = (a.lastseen || 0) - (b.lastseen || 0); break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredDb, sortField, sortDir]);

  const totalPages = pageSize === -1 ? 1 : Math.max(1, Math.ceil(sortedDb.length / pageSize));
  const pagedDb = pageSize === -1 ? sortedDb : sortedDb.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  // Reset page when search changes
  useEffect(() => { setCurrentPage(0); }, [search]);

  return (
    <div className="space-y-6">
      <Card className="bg-card border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Globe className="h-4 w-4" />
            {t('onlinePlayers')}
            <Badge variant="secondary" className="text-xs">{names !== null ? onlinePlayers.length : getServerPlayerCount(server)}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <OnlinePlayersSection
            players={onlinePlayers}
            authenticated={isAuthenticated}
            databasePlayers={hasDbAccess && !dbLoading && !dbError ? databasePlayersByUid : new Map()}
          />
        </CardContent>
      </Card>

      {isAuthenticated && <Card className="bg-card border-border">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <HardDrive className="h-4 w-4" />
            {t('dbPlayers')}
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          {!hasDbAccess ? (
            <div className="text-center py-12 text-muted-foreground">
              <HardDrive className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium">{t('noBackend')}</p>
              <p className="text-sm mt-1 max-w-sm mx-auto">{t('noBackendDesc')}</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-0 flex-1 basis-60 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder={t('searchPlayers')}
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="h-11 pl-9"
                  />
                </div>
                <Badge variant="outline" className="gap-1.5 text-xs">
                  <HardDrive className="h-3 w-3" />
                  {t('dbConnected')}
                </Badge>
              </div>

              {dbLoading && (
                <div className="flex items-center gap-2 text-muted-foreground text-sm p-4">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {t('loadingPlayers')}
                </div>
              )}

              {dbError && (
                <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                  {t('backendError')}: {dbError}
                </div>
              )}

              {!dbLoading && !dbError && filteredDb.length === 0 && (
                <div className="text-center py-12 text-muted-foreground">
                  <Users className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">{t(dbPlayers.length === 0 ? 'noExportParticipants' : 'noPlayersFound')}</p>
                </div>
              )}

              {pagedDb.length > 0 && (
                <>
                  <div className="catalog detail-players">
                    <CatalogSort value={sortField} direction={sortDir} onSort={handleSort} labels={{
                      name: t('name'), platform: t('platform'), permissiongroup: t('group'),
                      playtime: t('playtime'), lastseen: t('lastSeen'),
                    }} />
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableHead>{t('databaseId')}</TableHead>
                          <SortablePlayerHeader field="name" label={t('name')} sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                          <TableHead>{t('uid')}</TableHead>
                          <SortablePlayerHeader field="platform" label={t('platform')} sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                          <SortablePlayerHeader field="permissiongroup" label={t('group')} sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                          <SortablePlayerHeader field="playtime" label={t('playtime')} sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                          <SortablePlayerHeader field="lastseen" label={t('lastSeen')} sortField={sortField} sortDir={sortDir} onSort={handleSort} />
                          <TableHead>{t('health')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pagedDb.map(player => (
                          <TableRow key={player.id ?? player.uid} className="hover:bg-muted/20">
                            <TableCell data-label={t('databaseId')} className="font-mono text-xs">{typeof player.id === 'number'
                              ? player.id : typeof player.id === 'string' ? player.id.match(/:(\d+)$/)?.[1] ?? '—' : '—'}</TableCell>
                            <TableCell className="catalog-title font-medium"><PlayerNameLink id={player.id} uid={player.uid} name={player.name} /></TableCell>
                            <TableCell data-label={t('uid')} data-wide=""><PlayerUid uid={player.uid} platform={player.platform} authenticated={isAuthenticated} /></TableCell>
                            <TableCell data-label={t('platform')} className="text-muted-foreground text-sm">{player.platform || '-'}</TableCell>
                            <TableCell data-label={t('group')}>
                              {player.permissiongroup ? (
                                <Badge variant="secondary" className="text-xs py-0 h-5">{player.permissiongroup}</Badge>
                              ) : '—'}
                            </TableCell>
                            <TableCell data-label={t('playtime')} className="text-muted-foreground text-sm">
                              {typeof player.playtime === 'number' ? formatPlaytime(player.playtime) : '-'}
                            </TableCell>
                            <TableCell data-label={t('lastSeen')} className="text-muted-foreground text-sm">
                              {player.lastseen
                                ? formatDistanceToNow(new Date(player.lastseen * 1000), { addSuffix: true, locale: dateLocale })
                                : '—'}
                            </TableCell>
                            <TableCell data-label={t('health')} data-wide="" className="text-muted-foreground text-sm">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <HealthMetric icon={Heart} label={t('health')} value={player.health} />
                                <HealthMetric icon={Drumstick} label={t('hunger')} value={player.hunger} />
                                <HealthMetric icon={Droplets} label={t('thirst')} value={player.thirst} />
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {/* Pagination controls */}
                  <div className="flex flex-wrap gap-3 items-center justify-between text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <span>{t('pageSize')}:</span>
                      <Select value={String(pageSize)} onValueChange={handlePageSize}>
                        <SelectTrigger className="h-11 w-20 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[10, 25, 50, 100].map(n => (
                            <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                          ))}
                          <SelectItem value="-1">{t('all')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {pageSize !== -1 && (
                      <div className="flex whitespace-nowrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="size-11 px-2 text-xs"
                          disabled={currentPage === 0}
                          onClick={() => setCurrentPage(p => p - 1)}
                        >
                          ‹
                        </Button>
                        <span>{t('page')} {currentPage + 1} {t('of')} {totalPages}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          className="size-11 px-2 text-xs"
                          disabled={currentPage >= totalPages - 1}
                          onClick={() => setCurrentPage(p => p + 1)}
                        >
                          ›
                        </Button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>}
    </div>
  );
}

function ServerStatisticsTab({ server }: { server: ServerConfig }) {
  const { t, i18n } = useTranslation();
  const { adapter } = useStorageMode();
  const [view, setView] = useState<StatisticsView>('day');
  const [dateValue, setDateValue] = useState(() => isoDate(new Date()));
  const [buckets, setBuckets] = useState<ServerStatisticsBucket[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const serverId = server.id;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    let inFlight = false;
    let snapshot = '';
    const refresh = () => {
      if (inFlight) return;
      inFlight = true;
      adapter.getServerStatistics({ id: serverId }, statisticsRange(view, dateValue))
        .then((payload) => {
          if (cancelled) return;
          const nextSnapshot = JSON.stringify(buildServerStatisticsPoints(payload.buckets, view, dateValue, 'en'));
          if (nextSnapshot !== snapshot) {
            snapshot = nextSnapshot;
            setBuckets(payload.buckets);
          }
          setError(null);
        })
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'UNKNOWN_ERROR');
        })
        .finally(() => {
          inFlight = false;
          if (!cancelled) setLoading(false);
        });
    };
    refresh();
    const interval = window.setInterval(refresh, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [adapter, dateValue, serverId, view]);

  const points = useMemo(
    () => buildServerStatisticsPoints(buckets, view, dateValue, i18n.language || 'en'),
    [buckets, dateValue, i18n.language, view],
  );
  const hasData = points.some((point) => point.samples > 0);

  return (
    <Card className="bg-card border-border">
      <CardHeader className="pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="h-4 w-4" />
            {t('statistics')}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={view} onValueChange={(value) => {
              const nextView = value as StatisticsView;
              setView(nextView);
              setDateValue(statisticsPickerValue(nextView));
            }}>
              <SelectTrigger className="h-8 w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="day">{t('statisticsDay')}</SelectItem>
                <SelectItem value="week">{t('statisticsWeek')}</SelectItem>
                <SelectItem value="month">{t('statisticsMonth')}</SelectItem>
                <SelectItem value="weekday">{t('statisticsWeekday')}</SelectItem>
              </SelectContent>
            </Select>
            <StatisticsDatePicker view={view} value={dateValue} onChange={setDateValue} />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading && !hasData && (
          <div className="flex items-center gap-2 text-muted-foreground text-sm py-6">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t('loadingStatistics')}
          </div>
        )}
        {error && (
          <div className="rounded border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
            {t('backendError')}: {error}
          </div>
        )}
        {!loading && !error && !hasData && (
          <div className="text-center py-12 text-muted-foreground">
            <BarChart3 className="h-10 w-10 mx-auto mb-3 opacity-30" />
            <p className="font-medium">{t('noStatistics')}</p>
          </div>
        )}
        {hasData && (
          <div className="space-y-5">
            <ChartContainer
              config={{
                averagePlayers: { label: t('averagePlayers'), color: 'hsl(var(--primary))' },
                maxPlayers: { label: t('maxPlayers'), color: 'hsl(var(--muted-foreground))' },
              }}
              className="h-72 w-full"
            >
              <BarChart data={points}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={20} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="averagePlayers" fill="var(--color-averagePlayers)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="maxPlayers" fill="var(--color-maxPlayers)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ChartContainer>
            <ChartContainer
              config={{
                availability: { label: t('availability'), color: 'hsl(var(--status-online))' },
              }}
              className="h-48 w-full"
            >
              <LineChart data={points}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={20} />
                <YAxis tickLine={false} axisLine={false} domain={[0, 100]} tickFormatter={(value) => `${value}%`} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Line type="monotone" dataKey="availability" stroke="var(--color-availability)" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ChartContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ServerDetail({ openGallery, focusImageId, server, onRefresh }: ServerDetailProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { updateServer, setServerBlocked } = useServerContext();
  const { mode, fixedBackendUrl, backendUrl } = useStorageMode();
  const { isAdmin, isAuthenticated, isSuperAdmin, user } = useAuth();
  const managerApiUrl = fixedBackendUrl ?? backendUrl ?? undefined;
  const [chatSupport, setChatSupport] = useState<{ key: string; available: boolean }>();
  const chatKey = JSON.stringify([managerApiUrl, server?.id]);
  const chatAvailable = chatSupport?.key === chatKey && chatSupport.available;
  useEffect(() => {
    if (!managerApiUrl || !server?.id) return;
    let active = true;
    const endpoint = `${managerApiUrl.replace(/\/$/, '')}/api/data/server/${encodeURIComponent(server.id)}/advanced-chat`;
    const check = () => fetch(endpoint, { signal: AbortSignal.timeout(6000) })
      .then(async (response) => response.ok && (await response.json()).available === true)
      .catch(() => false)
      .then((available) => { if (active) setChatSupport({ key: chatKey, available }); });
    void check();
    const timer = window.setInterval(check, 8000);
    return () => { active = false; window.clearInterval(timer); };
  }, [managerApiUrl, server?.id, chatKey]);
  const [activeTab, setActiveTab] = useState(openGallery ? (focusImageId ? 'gallery-map' : 'gallery') : 'overview');
  const gallery = useServerGallery(managerApiUrl, server?.id);
  const [galleryFocus, setGalleryFocus] = useState<{ endpoint: string; image: GalleryImage }>();
  const [traderFocus, setTraderFocus] = useState<{ x: number; z: number }>();
  const [tradersDirty, setTradersDirty] = useState(false);
  const traderAccess = useTraderAccess(managerApiUrl, server?.id,
    isAuthenticated && user?.id && user.steamId ? JSON.stringify([user.id, localStorage.getItem(TOKEN_KEY)]) : undefined);
  const [bossesCapability, setBossesCapability] = useState<{ serverId: string; baseUrl: string; userId: string; available: boolean; nameGroups: boolean } | null>(null);
  const bossesAvailable = !!server?.id && !!managerApiUrl && bossesCapability?.serverId === server.id && bossesCapability.baseUrl === managerApiUrl && bossesCapability.userId === user?.id && bossesCapability.available;
  const [bossDraftServer, setBossDraftServer] = useState<string | null>(null);
  const bossesDirty = !!server?.id && bossDraftServer === server.id;
  const setBossesDirty = useCallback((dirty: boolean) => {
    const id = server?.id;
    setBossDraftServer(current => dirty ? (id ?? null) : current === id ? null : current);
  }, [server?.id]);
  const eventState = useServerEvents(server?.id ?? '');
  const eventsAvailable = isAuthenticated && eventState.available;
  const availableTab = (activeTab === 'events' && !eventsAvailable)
    || (activeTab === 'traders' && !traderAccess.supported)
    || (activeTab === 'bosses' && !bossesAvailable && !bossesDirty)
    || (activeTab === 'gallery' && !gallery.available) ? 'overview' : activeTab;
  const [blockedPending, setBlockedPending] = useState(false);
  const canEdit = false;
  const showPublicFlag = mode === 'fixed' || mode === 'backend';
  const [editOpen, setEditOpen] = useState(false);
  const adminMapping = useAdminMapping(managerApiUrl, server?.id);
  const databasePlayers = useDatabasePlayers();
  const fetchDatabasePlayers = databasePlayers.fetchPlayers;
  const mapMetadata = adminMapping.map.available ? adminMapping.map.metadata : undefined;
  const selectedTab = activeTab === 'gallery-map'
    ? (gallery.mapLayerAvailable && mapMetadata ? 'admin-map' : gallery.available ? 'gallery' : 'overview')
    : availableTab;
  const tabList = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = tabList.current;
    if (!strip) return;
    const reveal = () => {
      const active = strip.querySelector<HTMLElement>('[data-state="active"]');
      if (!active) return;
      const bounds = strip.getBoundingClientRect();
      const tab = active.getBoundingClientRect();
      if (tab.left < bounds.left) strip.scrollLeft += tab.left - bounds.left;
      else if (tab.right > bounds.right) strip.scrollLeft += tab.right - bounds.right;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(strip);
    for (const child of strip.children) observer.observe(child);
    return () => observer.disconnect();
  }, [selectedTab, server?.id, gallery.available, mapMetadata, eventsAvailable, bossesAvailable]);
  const mapServerId = mapMetadata?.serverId || server?.id;
  const mapLayers = useMapLayers(
    mapMetadata && managerApiUrl ? managerApiUrl : '',
    mapMetadata ? mapServerId : undefined,
    mapMetadata?.worldKey ?? '',
    server?.onlinePlayers ?? [],
    databasePlayers.players,
    '/api/storage',
    isAuthenticated,
  );

  useEffect(() => {
    if (isAuthenticated && managerApiUrl && server?.id) void fetchDatabasePlayers(managerApiUrl, server.id);
  }, [fetchDatabasePlayers, managerApiUrl, server?.id, isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id || !managerApiUrl || !server?.id) {
      setBossesCapability(null);
      return;
    }
    let active = true;
    const check = () => fetch(`${managerApiUrl.replace(/\/$/, '')}/api/storage/server/${encodeURIComponent(server.id)}/bosses/capability`, { headers: authHeaders(), signal: AbortSignal.timeout(10000) })
      .then(response => response.ok ? response.json() : { available: false })
      .then(result => { if (active) setBossesCapability({ serverId: server.id, baseUrl: managerApiUrl, userId: user.id, available: result.available === true, nameGroups: result.nameGroups === true }); })
      .catch(() => { if (active) setBossesCapability({ serverId: server.id, baseUrl: managerApiUrl, userId: user.id, available: false, nameGroups: false }); });
    void check();
    const timer = window.setInterval(check, 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [isAuthenticated, user?.id, managerApiUrl, server?.id]);

  if (!server) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-24 text-muted-foreground">
        <WifiOff className="h-12 w-12 mb-4 opacity-30" />
        <p className="font-medium">{t('serverNotFound')}</p>
        <Button variant="ghost" className="mt-4" onClick={() => navigate('/')}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          {t('back')}
        </Button>
      </div>
    );
  }

  const data = server.queryData;
  const info = server.infoData;
  const serverName = data?.name ?? server.label;
  const playercount = getServerPlayerCount(server);
  const maxplayers = data?.maxplayers ?? '?';
  const gamemodeLabel = data?.gamemode === 0 ? t('survival') : data?.gamemode === 1 ? t('creative') : '—';
  const headerImageUrl = info?.headerimage && managerApiUrl
    ? `${managerApiUrl.replace(/\/+$/, '')}/api/data/server/${encodeURIComponent(server.id)}/header`
    : null;
  const hasBackend = !!managerApiUrl;
  const canViewConfig = hasBackend && isAuthenticated && !!user?.steamId && adminMapping.admins.includes(user.steamId);
  const connectUrl = serverConnectUrl(server);
  const appBasePath = ((window as unknown as Record<string, unknown>)['__BASE_URL__'] as string | undefined) ?? '/';
  const embeddedMapHref = `${appBasePath === '/' ? '' : appBasePath.replace(/\/$/, '')}/embedded-map/${encodeURIComponent(server.id)}`;
  const toggleBlocked = async () => {
    if (!server) return;
    setBlockedPending(true);
    try {
      await setServerBlocked(server.id, server.blocked !== true);
    } finally {
      setBlockedPending(false);
    }
  };

  return (
    <div className="server-detail space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-64">
          <Button
            variant="ghost"
            size="sm"
            className="mb-3 text-muted-foreground hover:text-foreground -ml-2"
            onClick={() => { if (!bossesDirty || window.confirm(t('bossEditor.unsaved'))) navigate('/'); }}
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            {t('dashboard')}
          </Button>
          <h1 className="text-2xl font-bold text-foreground">
            <RichText text={serverName} />
          </h1>
          {server.blocked && (
            <Badge variant="destructive" className="mt-2 gap-1">
              <Lock className="h-3 w-3" />
              {t('serverBlockedBadge')}
            </Badge>
          )}
          {info?.shortname && (
            <p className="text-sm text-muted-foreground mt-0.5">{info.shortname}</p>
          )}
          {!info?.shortname && server.label !== serverName && (
            <p className="text-sm text-muted-foreground mt-0.5">{server.label}</p>
          )}
          {/* {info?.description && (
            <span className="text-sm text-muted-foreground mt-2">
              <RichText text={info.description} code={true} />
            </span>
          )} */}
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-3 lg:pt-9 [&>button]:min-h-11 [&>a]:min-h-11">
          <StatusDisplay status={server.status} />
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              className="gap-2"
              onClick={() => setEditOpen(true)}
            >
              <Pencil className="h-4 w-4" />
            </Button>
          )}
          {isAuthenticated && <Button
            size="sm"
            variant="outline"
            className="gap-2"
            onClick={onRefresh}
            disabled={server.status === 'loading'}
          >
            <RefreshCw className={cn('h-4 w-4', server.status === 'loading' && 'animate-spin')} />
            {t('refresh')}
          </Button>}
          {connectUrl && (
            <Button asChild size="sm" variant="outline" className="gap-2">
              <a href={connectUrl}>
                <ExternalLink className="h-4 w-4" />
                {t('connectServer')}
              </a>
            </Button>
          )}
          {isSuperAdmin && (
            <Button
              size="sm"
              variant={server.blocked ? 'destructive' : 'outline'}
              className="gap-2"
              onClick={() => void toggleBlocked()}
              disabled={blockedPending}
            >
              <Lock className="h-4 w-4" />
              {server.blocked ? t('unblockServer') : t('blockServer')}
            </Button>
          )}
        </div>
      </div>

      <Alert>
        <Shield className="h-4 w-4" />
        <AlertDescription>
          Server names, descriptions and public server data are provided by the respective server. The server operator
          is responsible for this content.{' '}
          <a
            href={`/report?server=${encodeURIComponent(server.id)}`}
            className="text-primary underline underline-offset-4 hover:text-primary/80"
          >
            Report this server
          </a>
        </AlertDescription>
      </Alert>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: t('playerCount'), value: `${playercount} / ${maxplayers}`, icon: Users },
          { label: t('map'), value: data?.map ?? '—', icon: MapPin },
          { label: t('version'), value: data?.version ? `v${data.version}` : '—', icon: Tag },
          { label: t('gamemode'), value: gamemodeLabel, icon: Gamepad2 },
        ].map(stat => (
          <Card key={stat.label} className="bg-muted/20 border-border">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-1">
                <stat.icon className="h-3.5 w-3.5 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">{stat.label}</p>
              </div>
              <p className="text-sm font-semibold text-foreground truncate">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Tabs activationMode={tradersDirty ? 'manual' : 'automatic'} value={selectedTab} onValueChange={(value) => {
        if (activeTab === 'traders' && tradersDirty && !window.confirm(t('traders.unsaved'))) return;
        if (activeTab !== 'bosses' || !bossesDirty || window.confirm(t('bossEditor.unsaved'))) {
          setGalleryFocus(undefined);
          setTraderFocus(undefined);
          setActiveTab(value);
        }
      }}>
        <TabsList ref={tabList} className="server-tabs max-w-full overflow-x-auto justify-start h-auto [&>button]:min-h-11 bg-muted/30 border border-border">
          <TabsTrigger value="overview" className="gap-2 data-[state=active]:bg-muted">
            <Globe className="h-4 w-4" />
            {t('overview')}
          </TabsTrigger>
          <TabsTrigger value="players" className="gap-2 data-[state=active]:bg-muted">
            <Users className="h-4 w-4" />
            {t('players')}
            {playercount > 0 && (
              <Badge variant="secondary" className="h-5 px-1.5 text-xs">{playercount}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="statistics" className="gap-2 data-[state=active]:bg-muted">
            <BarChart3 className="h-4 w-4" />
            {t('statistics')}
          </TabsTrigger>
          {managerApiUrl && (chatAvailable || activeTab === 'advanced-chat') && (
            <TabsTrigger value="advanced-chat" className="gap-2 data-[state=active]:bg-muted">
              {t('advancedChat.title')}
            </TabsTrigger>
          )}
          {gallery.available && (
            <TabsTrigger value="gallery" className="gap-2 data-[state=active]:bg-muted">
              <Camera className="h-4 w-4" /> {t('gallery.label')}
            </TabsTrigger>
          )}
          {hasBackend && adminMapping.map.available && (
            <TabsTrigger value="admin-map" className="gap-2 data-[state=active]:bg-muted">
              <MapIcon className="h-4 w-4" />
              {t('map')}
            </TabsTrigger>
          )}
          {isAuthenticated && hasBackend && adminMapping.map.available && (
            <TabsTrigger value="global-marketplace" className="gap-2 data-[state=active]:bg-muted">
              <Store className="h-4 w-4" />
              {t('globalMarketplace')}
            </TabsTrigger>
          )}
          {hasBackend && adminMapping.pluginsAvailable && (
            <TabsTrigger value="plugins" className="gap-2 data-[state=active]:bg-muted">
              <Plug className="h-4 w-4" />
              {t('plugins')}
            </TabsTrigger>
          )}
          {isAuthenticated && eventsAvailable && (
            <TabsTrigger value="events" className="gap-2 data-[state=active]:bg-muted">
              <ScrollText className="h-4 w-4" aria-hidden="true" />
              {t('eventsTitle')}
              <span
                className={badgeVariants({ variant: 'secondary', className: 'h-5 px-1.5 text-xs tabular-nums' })}
                aria-label={t('eventsSessionCount', { count: eventState.count })}
              >
                {eventState.count}
              </span>
            </TabsTrigger>
          )}
          {isAuthenticated && hasBackend && (bossesAvailable || (activeTab === 'bosses' && bossesDirty)) && (
            <TabsTrigger value="bosses" className="gap-2 data-[state=active]:bg-muted">
              <Sword className="h-4 w-4" />{t('bossesAndLoot')}
            </TabsTrigger>
          )}
          {traderAccess.supported && (
            <TabsTrigger value="traders" className="gap-2 data-[state=active]:bg-muted">
              <Store className="h-4 w-4" />{t('traders.title')}
            </TabsTrigger>
          )}
          {canViewConfig && (
            <TabsTrigger value="config" className="gap-2 data-[state=active]:bg-muted">
              <Settings className="h-4 w-4" />
              {t('configuration')}
            </TabsTrigger>
          )}
        </TabsList>

        {/* Preserve an open draft during a transient connector outage without exposing a tab. */}
        {activeTab === 'traders' && (traderAccess.supported || (tradersDirty && traderAccess.status === 'unavailable')) && (
          <TabsContent forceMount hidden={!traderAccess.supported} value="traders" className="mt-4">
            <TraderManagement key={traderAccess.scope} serverId={server.id} access={traderAccess}
              onDirtyChange={setTradersDirty} onMap={mapMetadata ? position => {
                setTraderFocus(position);
                setActiveTab('admin-map');
              } : undefined} />
          </TabsContent>
        )}
        {isAuthenticated && (bossesAvailable || (activeTab === 'bosses' && bossesDirty)) && managerApiUrl && (
          <TabsContent value="bosses" className="mt-4">
            <BossesTab key={server.id} baseUrl={managerApiUrl} serverId={server.id} available={bossesAvailable} nameGroupsAvailable={bossesCapability?.nameGroups === true} onDirtyChange={setBossesDirty} />
          </TabsContent>
        )}
        {managerApiUrl && (chatAvailable || activeTab === 'advanced-chat') && (
          <TabsContent value="advanced-chat" className="mt-4">
            <AdvancedChat baseUrl={managerApiUrl} serverId={server.id} />
          </TabsContent>
        )}
        <TabsContent value="overview" className="mt-4">
          <Card className="bg-card border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t('serverInfo')}</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {server.status === 'offline' ? (
                <div className="text-center py-8 text-muted-foreground">
                  <WifiOff className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p>{t('serverOffline')}</p>
                  {server.errorMessage && (
                    <p className="text-xs mt-2 text-destructive/70">{server.errorMessage}</p>
                  )}
                </div>
              ) : (
                <div>
                  {headerImageUrl && (
                    <img
                      src={headerImageUrl}
                      alt={`${serverName} Banner`}
                      className="mb-4 max-w-[300px] rounded border border-border object-contain"
                      onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    />
                  )}
                  <InfoRow icon={Tag} label={t('serverName')} value={serverName} />
                  {info?.shortname && <InfoRow icon={Tag} label={t('shortName')} value={info.shortname} />}
                  {info?.description && <InfoRow icon={Tag} label={t('description')} value={formatServerDescription(info.description)} allowLinks />}
                  <InfoRow icon={MapPin} label={t('map')} value={data?.map} />
                  <InfoRow icon={Tag} label={t('version')} value={data?.version} />
                  <InfoRow icon={Users} label={t('playerCount')} value={`${playercount} / ${maxplayers}`} />
                  <InfoRow icon={Gamepad2} label={t('gamemode')} value={gamemodeLabel} />
                  <InfoRow icon={Clock} label={t('uptime')} value={data?.uptime != null ? formatUptime(data.uptime) : undefined} />
                  <InfoRow icon={Monitor} label={t('os')} value={data?.os} />
                  <InfoRow icon={Globe} label={t('ipPort')} value={data?.ip && data?.port ? `${data.ip}:${data.port}` : undefined} />
                  <InfoRow icon={Tag} label={t('steamId')} value={data?.steamid != null ? (isAuthenticated ? String(data.steamid) : maskPlayerUid(String(data.steamid))) : undefined} />
                  <InfoRow icon={Tag} label={t('contact')} value={info?.contact ?? data?.contact} />
                  <InfoRow icon={Lock} label={t('locked')} value={data?.locked} />
                  <InfoRow icon={Shield} label={t('whitelist')} value={data?.whitelist} />
                  <InfoRow icon={Sword} label={t('pvp')} value={data?.pvp} />
                  <InfoRow icon={Heart} label={t('pve')} value={data?.pve} />
                  <InfoRow icon={Star} label={t('peaceful')} value={data?.peaceful} />
                  <InfoRow icon={HardDrive} label={t('modsActive')} value={data?.mods} />
                  <InfoRow icon={Globe} label={t('queryUrl')} value={server.queryUrl} />
                  {server.backendUrl && (
                    <InfoRow icon={HardDrive} label={t('backendUrl')} value={server.backendUrl} />
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="players" className="mt-4">
          <PlayersTab
            server={server}
            apiBaseUrl={managerApiUrl}
            databasePlayers={databasePlayers}
          />
        </TabsContent>

        <TabsContent value="statistics" className="mt-4">
          {activeTab === 'statistics' && <ServerStatisticsTab server={server} />}
        </TabsContent>

        {gallery.available && gallery.endpoint && (
          <TabsContent value="gallery" className="mt-4">
            <ServerGallery
              key={gallery.endpoint}
              endpoint={gallery.endpoint}
              onShowOnMap={gallery.mapLayerAvailable && mapMetadata ? (image) => {
                if (!gallery.endpoint) return;
                setGalleryFocus({ endpoint: gallery.endpoint, image });
                setActiveTab('admin-map');
              } : undefined}
            />
          </TabsContent>
        )}
        {hasBackend && adminMapping.map.available && (
          <TabsContent value="admin-map" className="mt-4">
            <AdminMapTab
              key={JSON.stringify([managerApiUrl, server.id, adminMapping.map.metadata.worldKey])}
              galleryEndpoint={gallery.mapLayerAvailable ? gallery.endpoint : undefined}
              focusImageId={activeTab === 'gallery-map' ? focusImageId : undefined}
              galleryFocus={galleryFocus?.endpoint === gallery.endpoint ? galleryFocus?.image : undefined}
              traderFocus={traderAccess.status === 'enabled' ? traderFocus : undefined}
              apiBaseUrl={managerApiUrl!}
              serverId={mapServerId}
              metadata={adminMapping.map.metadata}
              mapLayers={mapLayers}
              isAdmin={isAdmin}
              isAuthenticated={isAuthenticated}
              embeddedMapHref={embeddedMapHref}
            />
          </TabsContent>
        )}

        {isAuthenticated && hasBackend && adminMapping.map.available && (
          <TabsContent value="global-marketplace" className="mt-4">
            <GlobalMarketplaceTab apiBaseUrl={managerApiUrl!} serverId={server.id} />
          </TabsContent>
        )}

        {hasBackend && adminMapping.pluginsAvailable && (
          <TabsContent value="plugins" className="mt-4">
            <PluginsTab plugins={adminMapping.plugins} latestVersions={adminMapping.latestPluginVersions} nativeAccess={adminMapping.nativePluginAccess} loading={adminMapping.pluginsLoading} error={adminMapping.pluginsError} />
          </TabsContent>
        )}

        {isAuthenticated && eventsAvailable && activeTab === 'events' && managerApiUrl && (
          <TabsContent value="events" className="mt-4"><EventsTab key={server.id} serverId={server.id} /></TabsContent>
        )}
        {canViewConfig && (
          <TabsContent value="config" className="mt-4">
            <ConfigTab backendUrl={managerApiUrl!} serverId={server.id} />
          </TabsContent>
        )}
      </Tabs>

      {canEdit && (
        <EditServerDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          server={server}
          onSave={updateServer}
          showPublicFlag={showPublicFlag}
        />
      )}
    </div>
  );
}
