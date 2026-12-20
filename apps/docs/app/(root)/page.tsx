import type { Metadata } from 'next';
import Link from 'next/link';
import { HeartbeatStrip } from '@/components/heartbeat-strip';
import { htmlLang, i18n, localeNames } from '@/lib/i18n';
import { siteText } from '@/lib/layout.shared';
import { absoluteUrl, basePath, siteName } from '@/lib/shared';

export const metadata: Metadata = {
  title: `${siteName} ${siteText.zh.byline}`,
  alternates: { canonical: absoluteUrl('/zh/') },
};

/** Send readers to their preferred documentation language, falling back to English. */
const redirect = `(() => {
  const first = (navigator.languages[0] ?? navigator.language ?? '').toLowerCase();
  const target =
    first === '' || first.startsWith('zh-cn') || first === 'zh' || first.startsWith('zh-sg')
      ? 'zh'
      : first.startsWith('zh-hk') || first.startsWith('zh-tw') || first.startsWith('zh-mo') || first.startsWith('zh-hant')
        ? 'zh-HK'
        : first.startsWith('ja')
          ? 'ja'
          : first.startsWith('ko')
            ? 'ko'
            : first.startsWith('fr')
              ? 'fr'
              : first.startsWith('pt')
                ? 'pt-BR'
                : first.startsWith('ru')
                  ? 'ru'
                  : 'en';
  location.replace('${basePath}/' + target + '/');
})();`;

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl grow flex-col justify-center gap-6 px-6 py-16">
      <script dangerouslySetInnerHTML={{ __html: redirect }} />
      <HeartbeatStrip count={24} />
      <h1 className="text-h1">{siteName}</h1>
      <nav
        aria-label={`${siteText.zh.chooseLanguage} / ${siteText.en.chooseLanguage}`}
        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
      >
        {i18n.languages.map(language => (
          <Link
            key={language}
            href={`/${language}`}
            hrefLang={htmlLang[language]}
            className="rounded-(--radius-card) border bg-fd-card p-4 text-card-title transition-colors hover:bg-fd-accent"
          >
            {localeNames[language]}
          </Link>
        ))}
      </nav>
    </main>
  );
}
