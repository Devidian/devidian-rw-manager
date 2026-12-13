import { Gamepad2, Globe2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

const flagUrls = import.meta.glob<string>('../assets/chat-flags/*.svg', {
  eager: true,
  import: 'default',
  query: '?url',
});

const languageFlags: Readonly<Record<string, string>> = {
  ar: 'sa', bg: 'bg', cs: 'cz', da: 'dk', de: 'de', el: 'gr', en: 'gb', es: 'es',
  fi: 'fi', fr: 'fr', hu: 'hu', id: 'id', it: 'it', ja: 'jp', ko: 'kr', nl: 'nl',
  nb: 'no', nn: 'no', no: 'no', pl: 'pl', pt: 'pt', ro: 'ro', ru: 'ru', sv: 'se',
  tr: 'tr', uk: 'ua', vi: 'vn', zh: 'cn',
};

export function ChatLanguage({ code }: { code: string }) {
  const { i18n } = useTranslation();
  const flag = flagUrls[`../assets/chat-flags/${languageFlags[code.toLowerCase()]}.svg`];
  let label = code.toUpperCase();
  try {
    label = new Intl.DisplayNames([i18n.resolvedLanguage ?? 'en'], { type: 'language' }).of(code) ?? label;
  } catch {
    // Older servers can supply a code that Intl does not recognize.
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center" aria-label={label} role="img" tabIndex={0}>
          {flag ? <img src={flag} alt="" className="h-3 w-4 rounded-sm object-cover" /> : <span aria-hidden>{code}</span>}
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function ChatOrigin({ origin, indicator }: { origin: 'game' | 'web' | 'both'; indicator?: string }) {
  const { t } = useTranslation();
  if (indicator === '') return null;
  const label = t(`advancedChat.origin.${origin}`);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex shrink-0 items-center gap-1" aria-label={label} role="img" tabIndex={0}>
          {indicator !== undefined && <span aria-hidden>{indicator}</span>}
          {indicator === undefined && origin !== 'web' && <Gamepad2 className="size-3.5" aria-hidden />}
          {indicator === undefined && origin !== 'game' && <Globe2 className="size-3.5" aria-hidden />}
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
