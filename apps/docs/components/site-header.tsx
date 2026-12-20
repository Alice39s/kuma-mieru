import { Activity, GitBranch, Star } from 'lucide-react';
import Link from 'next/link';
import { iconButton } from './icon-button';
import { LanguageMenu } from './language-menu';
import { ThemeMenu } from './theme-menu';
import type { Locale } from '@/lib/i18n';
import { siteText } from '@/lib/layout.shared';
import { repositoryUrl, siteName } from '@/lib/shared';

/** The site header: brand on the left, repository, star, language and theme on the right. */
export function SiteHeader({ locale }: { locale: Locale }) {
  const text = siteText[locale];

  return (
    <header className="sticky top-0 z-40 h-(--km-header-height) border-b bg-fd-background/75 backdrop-blur-lg backdrop-saturate-150">
      <div className="mx-auto flex h-full max-w-(--fd-layout-width) items-center justify-between gap-4 px-4 sm:px-6">
        {/* The visible words are the link's name; the spaces keep them apart when read out. */}
        <Link
          href={`/${locale}`}
          className="flex min-w-0 items-center gap-2 rounded-(--radius) max-md:min-h-11"
        >
          <Activity
            aria-hidden="true"
            className="size-6 shrink-0 text-success"
            strokeWidth={1.75}
          />
          <span className="truncate font-bold">{siteName}</span>{' '}
          <span aria-hidden="true" className="h-4 w-px shrink-0 bg-fd-border max-[359px]:hidden" />{' '}
          <span className="shrink-0 text-sm text-fd-muted-foreground max-[359px]:hidden">
            {text.byline}
          </span>
        </Link>
        <nav className="flex items-center gap-1" aria-label={text.byline}>
          <a
            href={repositoryUrl}
            className={`${iconButton} sm:w-auto sm:px-2.5`}
            aria-label={text.repository}
            title={text.repository}
            target="_blank"
            rel="noreferrer"
          >
            <GitBranch aria-hidden="true" />
            <span className="hidden text-sm font-medium sm:inline">GitHub</span>
          </a>
          <a
            href={repositoryUrl}
            className={`${iconButton} hover:text-amber-500 dark:hover:text-amber-400`}
            aria-label={text.star}
            title={text.star}
            target="_blank"
            rel="noreferrer"
          >
            <Star aria-hidden="true" />
          </a>
          <LanguageMenu locale={locale} />
          <ThemeMenu locale={locale} />
        </nav>
      </div>
    </header>
  );
}
