'use client';

import { Footer } from '@/components/Footer';
import Analytics from '@/components/basic/google-analytics';
import { Navbar } from '@/components/basic/navbar';
import { PageTabs } from '@/components/basic/page-tabs';
import { usePageConfig } from '@/components/context/PageConfigContext';
import { useThemeSystem } from '@/components/context/ThemeSystemContext';
import { SafeModeBanner } from '@/components/theme/SafeModeBanner';
import { SharePreviewBanner } from '@/components/theme/SharePreviewBanner';
import { useConfig } from '@/components/utils/swr';
import type { SiteConfig } from '@/types/config';
import type { PageTabMeta } from '@/types/page';
import { useTheme } from 'next-themes';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

const LazyThemePlaygroundDrawer = dynamic(
  () => import('@/components/theme/ThemePlaygroundDrawer').then(mod => mod.ThemePlaygroundDrawer),
  { ssr: false }
);

const LazyAdminUnlockModal = dynamic(
  () => import('@/components/theme/AdminUnlockModal').then(mod => mod.AdminUnlockModal),
  { ssr: false }
);

interface AppShellProps {
  children: React.ReactNode;
  footerConfig?: SiteConfig;
  pageTabs?: PageTabMeta[];
}

export function AppShell({ children, footerConfig, pageTabs }: AppShellProps) {
  const { pageId, isShowNetlifyBadge } = usePageConfig();
  const { setTheme } = useTheme();
  const {
    isAdminEnabled,
    canCustomizeTheme,
    isUnlockModalOpen,
    isPlaygroundOpen,
    setUpstreamCustomCss,
  } = useThemeSystem();
  const { config: liveConfig } = useConfig();
  const [hasOpenedUnlockModal, setHasOpenedUnlockModal] = useState(false);
  const [hasOpenedPlayground, setHasOpenedPlayground] = useState(false);
  if (isUnlockModalOpen && !hasOpenedUnlockModal) {
    setHasOpenedUnlockModal(true);
  }
  if (isPlaygroundOpen && !hasOpenedPlayground) {
    setHasOpenedPlayground(true);
  }
  const resolvedFooterConfig = liveConfig?.config ?? footerConfig;
  const resolvedPageTabs = liveConfig?.pageTabs ?? pageTabs;
  const failedTabs = (resolvedPageTabs ?? []).filter(tab => tab.health === 'unavailable');
  const hasPartialFailure =
    failedTabs.length > 0 && failedTabs.length < (resolvedPageTabs?.length ?? 0);

  useEffect(() => {
    if (!liveConfig?.config.theme || window.localStorage.getItem('theme')) {
      return;
    }

    setTheme(liveConfig.config.theme);
  }, [liveConfig?.config.theme, setTheme]);

  useEffect(() => {
    setUpstreamCustomCss(liveConfig?.config.customCSS ?? '');
  }, [liveConfig?.config.customCSS, setUpstreamCustomCss]);

  return (
    <div className="relative flex flex-col min-h-screen">
      {liveConfig?.config.googleAnalyticsId ? (
        <Analytics id={liveConfig.config.googleAnalyticsId} />
      ) : null}
      <SafeModeBanner />
      <SharePreviewBanner />
      <Navbar />
      <PageTabs tabs={resolvedPageTabs} />
      {hasPartialFailure ? (
        <div className="container mx-auto max-w-7xl px-6 pt-4">
          <div className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-2.5 text-sm text-warning-700 dark:text-warning-400">
            <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-warning animate-pulse" />
            <span>
              Some status pages are unavailable:{' '}
              <span className="font-medium">{failedTabs.map(tab => tab.id).join(', ')}</span>
            </span>
          </div>
        </div>
      ) : null}
      <main
        key={pageId}
        className="container mx-auto max-w-7xl pt-4 px-3 sm:px-6 grow fade-in-soft"
      >
        {children}
      </main>
      <Footer config={resolvedFooterConfig} showNetlifyBadge={isShowNetlifyBadge} />
      {isAdminEnabled && (hasOpenedUnlockModal || isUnlockModalOpen) ? (
        <LazyAdminUnlockModal />
      ) : null}
      {canCustomizeTheme && (hasOpenedPlayground || isPlaygroundOpen) ? (
        <LazyThemePlaygroundDrawer />
      ) : null}
    </div>
  );
}
