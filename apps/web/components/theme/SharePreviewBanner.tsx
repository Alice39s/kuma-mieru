'use client';

import { useThemeSystem } from '@/components/context/ThemeSystemContext';
import { getThemePreset } from '@/config/theme-presets';
import { Button } from '@heroui/react';
import { Check, Eye, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

export function SharePreviewBanner() {
  const t = useTranslations();
  const { isSharePreview, shareError, config, applySharePreview, exitSharePreview } =
    useThemeSystem();

  if (!isSharePreview && !shareError) return null;

  const presetName = getThemePreset(config.preset).name;

  return (
    <div
      data-theme-playground="share-banner"
      role="status"
      aria-live="polite"
      className="border-b border-primary/30 bg-primary/10 px-4 py-2 text-foreground"
    >
      <div className="container mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm">
          <Eye className="h-4 w-4 shrink-0 text-primary" />
          {shareError ? (
            <span className="text-danger">{t('playground.share.invalidLink')}</span>
          ) : (
            <span>
              {t('playground.share.previewing', {
                preset: presetName,
              })}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {!shareError && (
            <Button
              size="sm"
              color="primary"
              variant="solid"
              startContent={<Check className="h-3.5 w-3.5" />}
              onPress={() => {
                applySharePreview();
                toast.success(t('playground.share.applied'));
              }}
            >
              {t('playground.share.applyLocal')}
            </Button>
          )}
          <Button
            size="sm"
            variant="flat"
            startContent={<X className="h-3.5 w-3.5" />}
            onPress={exitSharePreview}
          >
            {t('playground.share.exitPreview')}
          </Button>
        </div>
      </div>
    </div>
  );
}
