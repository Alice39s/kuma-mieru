'use client';

import { parseErrorDetails } from '@/app/lib/error-details';
import { Footer } from '@/components/Footer';
import { KumaMark } from '@/components/basic/KumaMark';
import { ErrorStackTrace } from '@/components/error/ErrorStackTrace';
import enUS from '@/messages/en-US.json';
import { defaultLocale, getLocaleDirection, locales, type Locale } from '@/utils/i18n/config';
import { loadMessages } from '@/utils/i18n/messages';
import { resolveLocaleFromCandidates } from '@/utils/i18n/resolve-locale';
import { kumaIcon } from '@/utils/kuma-icon';
import {
  Button,
  Dropdown as HeroUIDropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
} from '@heroui/react';
import {
  FlagBr,
  FlagCn,
  FlagDe,
  FlagEs,
  FlagFr,
  FlagHk,
  FlagIn,
  FlagJp,
  FlagKr,
  FlagRu,
  FlagSa,
  FlagTw,
  FlagUs,
} from '@sankyu/react-circle-flags';
import { Languages, RotateCw } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, useSyncExternalStore, useTransition } from 'react';

const flagComponents: Record<string, React.ComponentType<{ width?: number; height?: number }>> = {
  BR: FlagBr,
  CN: FlagCn,
  TW: FlagTw,
  HK: FlagHk,
  US: FlagUs,
  JP: FlagJp,
  KR: FlagKr,
  RU: FlagRu,
  FR: FlagFr,
  SA: FlagSa,
  ES: FlagEs,
  IN: FlagIn,
  DE: FlagDe,
};

const subscribeToLanguageChange = (onLanguageChange: () => void) => {
  window.addEventListener('languagechange', onLanguageChange);
  return () => window.removeEventListener('languagechange', onLanguageChange);
};

const getBrowserLocale = (): Locale =>
  resolveLocaleFromCandidates(
    navigator.languages.length > 0 ? navigator.languages : [navigator.language]
  );

const getServerLocale = (): Locale => defaultLocale;

interface GlobalErrorLanguageSwitchProps {
  currentLocale: Locale;
  onLocaleChange: (locale: Locale) => void;
}

const GlobalErrorLanguageSwitch = ({
  currentLocale,
  onLocaleChange,
}: GlobalErrorLanguageSwitchProps) => {
  const currentLocaleName = useMemo(
    () => locales.find(item => item.key === currentLocale)?.name ?? currentLocale,
    [currentLocale]
  );

  return (
    <HeroUIDropdown aria-label="Switch Language">
      <DropdownTrigger>
        <Button
          variant="light"
          isIconOnly
          className="text-default-500"
          aria-label={currentLocaleName}
        >
          <Languages size={22} />
        </Button>
      </DropdownTrigger>
      <DropdownMenu aria-label="Switch Language" variant="faded">
        {locales.map(item => {
          const FlagComponent = flagComponents[item.alpha2Code];
          return (
            <DropdownItem
              key={item.key}
              onPress={() => onLocaleChange(item.key)}
              className="flex flex-row items-center gap-2 text-default-500"
              startContent={FlagComponent ? <FlagComponent width={24} height={24} /> : null}
            >
              {item.name}
            </DropdownItem>
          );
        })}
      </DropdownMenu>
    </HeroUIDropdown>
  );
};

const subscribeToColorScheme = (callback: () => void) => {
  if (typeof window === 'undefined') return () => {};
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', callback);
  window.addEventListener('storage', callback);
  return () => {
    media.removeEventListener('change', callback);
    window.removeEventListener('storage', callback);
  };
};

const getClientDarkPreference = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const stored = window.localStorage.getItem('theme');
    return (
      stored === 'dark' ||
      ((!stored || stored === 'system') &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  } catch {
    return false;
  }
};

const getServerDarkPreference = (): boolean => false;

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  const [isRetrying, startRetryTransition] = useTransition();
  const isDark = useSyncExternalStore(
    subscribeToColorScheme,
    getClientDarkPreference,
    getServerDarkPreference
  );
  const browserLocale = useSyncExternalStore(
    subscribeToLanguageChange,
    getBrowserLocale,
    getServerLocale
  );
  const [selectedLocale, setSelectedLocale] = useState<Locale | null>(null);
  const lang = selectedLocale ?? browserLocale;
  const [messages, setMessages] = useState(enUS);

  useEffect(() => {
    console.error(error);
  }, [error]);

  const parsed = parseErrorDetails(error.message ?? 'Unknown error');
  const isDevDetailsMode =
    process.env.NEXT_PUBLIC_ERROR_PAGE_DEV_MODE === 'true' ||
    process.env.NODE_ENV === 'development';

  useEffect(() => {
    let isMounted = true;

    void loadMessages(lang)
      .then(localeMessages => {
        if (isMounted) {
          setMessages(localeMessages);
        }
      })
      .catch(() => {
        if (isMounted) {
          setMessages(enUS);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [lang]);

  const t = useMemo(() => messages.errorPage, [messages]);
  const resolvedTitle = parsed.kind === 'all_unavailable' ? t.globalTitle : t.title;
  const resolvedHttpStatus =
    parsed.statusCode !== undefined
      ? `${parsed.statusCode} ${parsed.statusMessage ?? ''}`.trim()
      : parsed.statusMessage && parsed.statusMessage.length > 0
        ? `${t.httpStatusUnavailable} (${parsed.statusMessage})`
        : t.httpStatusUnavailable;

  const handleRetry = () => {
    startRetryTransition(() => {
      reset();
      router.refresh();
    });
  };

  const errorText = useMemo(
    () =>
      `Title: ${resolvedTitle}\nDiagnostics: ${parsed.diagnostics}\nStatus: ${resolvedHttpStatus}\n\nStack:\n${error.stack || 'N/A'}`,
    [resolvedTitle, parsed.diagnostics, resolvedHttpStatus, error.stack]
  );

  return (
    <html lang={lang} dir={getLocaleDirection(lang)} className={isDark ? 'dark' : undefined}>
      <head>
        <link rel="icon" href={kumaIcon('down')} />
      </head>
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
        <div className="relative flex min-h-screen flex-col">
          <main className="container mx-auto flex max-w-2xl grow items-center justify-center px-4 py-12 sm:px-6 sm:py-16">
            <div className="w-full rounded-2xl border border-danger/30 bg-danger/10 p-6 shadow-medium">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 gap-3">
                  <KumaMark pose="down" size={52} />
                  <div className="flex min-w-0 flex-col wrap-anywhere">
                    <h1 className="text-xl font-bold text-danger">{resolvedTitle}</h1>
                    <p className="mt-1 text-sm text-default-600">{t.globalMessage}</p>
                  </div>
                </div>
                <GlobalErrorLanguageSwitch
                  currentLocale={lang}
                  onLocaleChange={setSelectedLocale}
                />
              </div>

              <div className="mt-6 space-y-4">
                <div className="rounded-lg bg-background/50 p-3">
                  <p className="text-xs font-semibold uppercase text-default-500">
                    {t.diagnostics}
                  </p>
                  <p className="mt-1 text-sm text-default-700">{parsed.diagnostics}</p>
                </div>

                <div className="rounded-lg bg-background/50 p-3">
                  <p className="text-xs font-semibold uppercase text-default-500">{t.httpStatus}</p>
                  <p className="mt-1 text-sm font-mono text-default-700">{resolvedHttpStatus}</p>
                </div>

                {isDevDetailsMode && error.stack ? (
                  <ErrorStackTrace stack={error.stack} errorText={errorText} />
                ) : null}
              </div>

              <div className="mt-6 flex justify-end">
                <Button
                  onPress={handleRetry}
                  color="danger"
                  variant="flat"
                  startContent={<RotateCw size={18} />}
                  className="font-medium"
                  isLoading={isRetrying}
                >
                  {isRetrying ? t.retrying : t.retry}
                </Button>
              </div>
            </div>
          </main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
