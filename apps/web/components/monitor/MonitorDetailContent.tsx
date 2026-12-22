'use client';

import AutoRefresh from '@/components/AutoRefresh';
import { MonitorCard } from '@/components/MonitorCard';
import { KumaMark } from '@/components/basic/KumaMark';
import { usePageConfig } from '@/components/context/PageConfigContext';
import { MonitorCardSkeleton } from '@/components/ui/CommonSkeleton';
import { revalidateData, useMonitor } from '@/components/utils/swr';
import { getPageIcon, kumaIcon } from '@/utils/kuma-icon';
import { getLatestHeartbeat, getMonitorStatusKey } from '@/utils/monitor-status';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

const pageVariants = {
  initial: {
    opacity: 0,
    y: 20,
  },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
    },
  },
  exit: {
    opacity: 0,
    y: -20,
    transition: {
      duration: 0.3,
    },
  },
};

interface MonitorDetailContentProps {
  monitorId: string;
}

export function MonitorDetailContent({ monitorId }: MonitorDetailContentProps) {
  const t = useTranslations();
  const router = useRouter();
  const pageConfig = usePageConfig();

  const homePath = useMemo(
    () => (pageConfig.pageId === pageConfig.defaultPageId ? '/' : `/${pageConfig.pageId}`),
    [pageConfig.defaultPageId, pageConfig.pageId]
  );

  const { monitor, monitoringData, isLoading, isError, error } = useMonitor(monitorId);
  const heartbeats = monitor ? monitoringData.heartbeatList[monitor.id] : [];
  const status = isError ? 'unknown' : getMonitorStatusKey(getLatestHeartbeat(heartbeats)?.status);
  const favicon = (
    <link
      rel="icon"
      href={
        !monitor && !isLoading && !isError
          ? kumaIcon('search')
          : getPageIcon(pageConfig.pageId, pageConfig.siteMeta.icon, isLoading ? undefined : status)
      }
    />
  );

  const handleRefresh = async () => {
    await revalidateData(pageConfig.pageId);
  };

  const handleBack = () => {
    try {
      router.back();
      setTimeout(() => {
        if (window.location.pathname === `/monitor/${monitorId}`) {
          router.push(homePath);
        }
      }, 500);
    } catch {
      router.push(homePath);
    }
  };

  if (isLoading) {
    return (
      <motion.div initial="initial" animate="animate" exit="exit" variants={pageVariants}>
        {favicon}
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 }}
              className="mb-4"
            >
              <div className="h-10 w-32 bg-default-100 rounded-lg" />
            </motion.div>
            <MonitorCardSkeleton />
          </div>
        </div>
      </motion.div>
    );
  }

  if (isError || !monitor) {
    return (
      <motion.div
        initial="initial"
        animate="animate"
        exit="exit"
        variants={pageVariants}
        className="flex flex-col items-center justify-center min-h-screen gap-4"
      >
        {favicon}
        <KumaMark pose={isError ? 'unknown' : 'search'} size={80} />
        <p className="text-xl text-default-500">
          {error instanceof Error ? error.message : t('error.monitorNotFound')}
        </p>
        <button
          type="button"
          onClick={handleBack}
          className="km-control-pill px-4 py-2 text-sm text-primary-foreground bg-primary rounded-medium hover:opacity-90 transition-opacity"
        >
          {t('page.back')}
        </button>
      </motion.div>
    );
  }

  return (
    <motion.div initial="initial" animate="animate" exit="exit" variants={pageVariants}>
      {favicon}
      <AutoRefresh onRefresh={handleRefresh} interval={60000}>
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.2 }}
              className="mb-4"
            >
              <button
                type="button"
                onClick={handleBack}
                className="px-3 py-1.5 text-sm text-default-500 hover:text-foreground transition-colors rounded-medium hover:bg-content2"
              >
                ← {t('page.backMonitor')}
              </button>
            </motion.div>
            <MonitorCard
              monitor={monitor}
              heartbeats={heartbeats}
              uptime24h={monitoringData.uptimeList[`${monitor.id}_24`] || 0}
              isHome={false}
            />
          </div>
        </div>
      </AutoRefresh>
    </motion.div>
  );
}
