import Link from 'next/link';
import { Flag } from './flag';
import { htmlLang, i18n, localeNames } from '@/lib/i18n';

/** Every docs language as a row with its flag, for the standalone pages. */
export function LanguageList({ label, path = '' }: { label: string; path?: string }) {
  return (
    <nav
      aria-label={label}
      className="grid grid-cols-1 overflow-hidden rounded-(--radius-card) border bg-fd-card sm:grid-cols-2"
    >
      {i18n.languages.map(language => (
        <Link
          key={language}
          href={`/${language}${path}`}
          hrefLang={htmlLang[language]}
          lang={htmlLang[language]}
          className="flex items-center gap-3 border-t px-4 py-3 text-card-title transition-colors first:border-t-0 hover:bg-fd-accent sm:nth-[2]:border-t-0 sm:odd:border-r"
        >
          <Flag locale={language} className="size-5 shrink-0" />
          {localeNames[language]}
        </Link>
      ))}
    </nav>
  );
}
