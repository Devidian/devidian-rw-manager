import { Gamepad2, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router-dom';
import { AdminMapTab } from '@/components/AdminMapTab';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useStorageMode } from '@/context/StorageModeContext';
import { parseMapResponse } from '@/hooks/useAdminMapping';
import { useServerGallery } from '@/hooks/useServerGallery';
import { useMapLayers } from '@/hooks/useMapLayers';
import type { ServerMapResponse } from '@/types/adminMapping';

const DATA_API_PATH = '/api/data';

export default function EmbeddedMapPage() {
  const { serverId } = useParams<{ serverId: string }>();
  const [searchParams] = useSearchParams();
  const satelliteOptions = searchParams.getAll('allowSat');
  const allowGuestSatellite = satelliteOptions.length === 1 && satelliteOptions[0] === '1';
  const { t } = useTranslation();
  const { fixedBackendUrl } = useStorageMode();
  const { hasAuthService, isAdmin, isAuthenticated, loginWithSteam } = useAuth();
  const gallery = useServerGallery(fixedBackendUrl ?? undefined, serverId);
  const [map, setMap] = useState<ServerMapResponse>({ available: false });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!fixedBackendUrl || !serverId) {
      setMap({ available: false });
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetch(embeddedMapRequestUrl(fixedBackendUrl, serverId, allowGuestSatellite), {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error('Map request failed');
        return parseMapResponse(await response.json());
      })
      .then((response) => setMap(response))
      .catch((error: unknown) => {
        if ((error as Error).name !== 'AbortError') setMap({ available: false });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [fixedBackendUrl, serverId, allowGuestSatellite]);

  const metadata = map.available ? map.metadata : undefined;
  const mapLayers = useMapLayers(
    fixedBackendUrl ?? '',
    metadata?.serverId,
    metadata?.worldKey ?? '',
    [],
    [],
    DATA_API_PATH,
    isAuthenticated,
  );

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-background"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }
  if (!fixedBackendUrl || !metadata) {
    return <div className="flex min-h-screen items-center justify-center bg-background p-6 text-center text-muted-foreground">{t('embeddedMapUnavailable')}</div>;
  }

  return (
    <main className="h-[100dvh] w-full bg-background">
      <AdminMapTab
        apiBaseUrl={fixedBackendUrl}
        apiPath={DATA_API_PATH}
        key={JSON.stringify([fixedBackendUrl, serverId, metadata.worldKey])}
        serverId={metadata.serverId}
        galleryEndpoint={gallery.mapLayerAvailable ? gallery.endpoint : undefined}
        metadata={metadata}
        mapLayers={mapLayers}
        isAdmin={isAdmin}
        isAuthenticated={isAuthenticated}
        allowGuestSatellite={allowGuestSatellite}
        fullViewport
        mapControls={!isAuthenticated && hasAuthService ? (
          <Button
            type="button"
            className="pointer-events-auto gap-2 bg-[hsl(215_60%_35%)] text-white shadow-lg hover:bg-[hsl(215_60%_40%)]"
            onClick={() => loginWithSteam(`/embedded-map/${encodeURIComponent(serverId)}/auth/steam/callback`)}
          >
            <Gamepad2 className="h-4 w-4" />
            {t('loginWithSteam')}
          </Button>
        ) : undefined}
      />
    </main>
  );
}

export function embeddedMapRequestUrl(backendUrl: string, serverId: string, allowGuestSatellite = false): string {
  const mapUrl = `${backendUrl.replace(/\/$/, '')}${DATA_API_PATH}/server/${encodeURIComponent(serverId)}/map`;
  return allowGuestSatellite ? `${mapUrl}?allowSat=1` : mapUrl;
}
