import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdvancedChat } from '@/components/AdvancedChat';
import { useStorageMode } from '@/context/StorageModeContext';
import SteamCallbackPage from './SteamCallbackPage';

export default function AdvancedChatPage({ embed = false }: { embed?: boolean }) {
  const { serverId } = useParams<{ serverId: string }>();
  const { fixedBackendUrl, backendUrl } = useStorageMode();
  const { t } = useTranslation();
  const baseUrl = fixedBackendUrl ?? backendUrl;
  return (
    <main className={embed ? 'flex h-dvh w-full overflow-hidden bg-background' : 'mx-auto min-h-dvh max-w-5xl bg-background p-4 sm:p-8'}>
      {baseUrl && serverId ? <AdvancedChat baseUrl={baseUrl} serverId={serverId} view={embed ? 'embed' : 'standalone'} />
        : <p>{t('advancedChat.access.unavailable')}</p>}
    </main>
  );
}

export function AdvancedChatSteamCallbackPage({ embed = false }: { embed?: boolean }) {
  const { serverId } = useParams<{ serverId: string }>();
  return <SteamCallbackPage returnTo={`/${embed ? 'embedded-chat' : 'chat'}/${encodeURIComponent(serverId ?? '')}`} />;
}
