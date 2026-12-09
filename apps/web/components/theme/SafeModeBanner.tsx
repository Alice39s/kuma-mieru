'use client';

import { useThemeSystem } from '@/components/context/ThemeSystemContext';
import { Button } from '@heroui/react';
import { RotateCcw, ShieldAlert, X } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function SafeModeBanner() {
  const t = useTranslations();
  const { isSafeMode, exitSafeMode, clearCustomCssAndExitSafeMode, resetToDefault } =
    useThemeSystem();

  if (!isSafeMode) return null;

  return (
    <div
      data-theme-playground="safe-banner"
      role="status"
      aria-live="polite"
      className="sticky top-0 z-[90] border-b border-warning/40 bg-warning-50/95 px-4 py-2.5 text-foreground backdrop-blur-md dark:bg-warning-900/35"
    >
      <div className="container mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm">
          <ShieldAlert className="h-4 w-4 shrink-0 text-warning-600 dark:text-warning-400" />
          <span className="font-medium">{t('playground.safeMode.title')}</span>
          <span className="hidden text-xs text-default-600 sm:inline">
            {t('playground.safeMode.description')}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="flat" color="warning" onPress={clearCustomCssAndExitSafeMode}>
            {t('playground.safeMode.clearCss')}
          </Button>
          <Button
            size="sm"
            variant="flat"
            color="danger"
            startContent={<RotateCcw className="h-3.5 w-3.5" />}
            onPress={() => {
              resetToDefault();
              exitSafeMode();
            }}
          >
            {t('playground.safeMode.resetAll')}
          </Button>
          <Button
            size="sm"
            variant="light"
            isIconOnly
            aria-label={t('playground.safeMode.exit')}
            onPress={exitSafeMode}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
