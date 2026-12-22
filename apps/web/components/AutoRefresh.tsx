'use client';

import { cn } from '@heroui/react';
import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';
import { Pause, Play, RefreshCw } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

dayjs.extend(utc);
dayjs.extend(timezone);

interface AutoRefreshProps {
  onRefresh: () => Promise<void> | void;
  interval?: number;
  children: ReactNode;
}

interface RefreshButtonProps {
  isRefreshing: boolean;
  onClick: () => void;
  children: ReactNode;
}

interface HandleRefreshOptions {
  showToast?: boolean;
}

interface ControlButtonProps {
  isPaused: boolean;
  onClick: () => void;
}

function RefreshButton({ isRefreshing, onClick, children }: RefreshButtonProps) {
  const t = useTranslations('timer');
  return (
    <button
      type="button"
      className={`km-control-pill inline-flex items-center gap-2 px-3 py-1.5 text-sm rounded-medium transition-colors duration-200
        ${
          isRefreshing
            ? 'bg-content2 text-default-400 cursor-not-allowed'
            : 'bg-content2 hover:bg-content3 text-foreground'
        }`}
      onClick={onClick}
      disabled={isRefreshing}
    >
      <RefreshCw
        className={`h-4 w-4 transition-transform ${isRefreshing ? 'animate-spin' : 'group-hover:rotate-180'}`}
      />
      {isRefreshing ? t('refreshing') : children}
    </button>
  );
}

function ControlButton({ isPaused, onClick }: ControlButtonProps) {
  const t = useTranslations('timer');
  return (
    <button
      type="button"
      className="km-control-pill km-control-primary inline-flex items-center gap-2 px-3 py-1.5 text-sm rounded-medium bg-primary/15 hover:bg-primary/25 text-primary transition-colors duration-200"
      onClick={onClick}
    >
      {isPaused ? (
        <Play className="h-4 w-4 transition-transform hover:translate-x-0.5" />
      ) : (
        <Pause className="h-4 w-4 transition-transform hover:scale-110" />
      )}
      {isPaused ? t('paused') : t('pause')}
    </button>
  );
}

export default function AutoRefresh({ onRefresh, interval = 60000, children }: AutoRefreshProps) {
  const t = useTranslations('timer');
  const format = useFormatter();

  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(interval);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshTime, setLastRefreshTime] = useState(() => Date.now());
  const [showRefreshAnimation, setShowRefreshAnimation] = useState<boolean>(false);

  const handleRefresh = useCallback(
    async ({ showToast = true }: HandleRefreshOptions = {}) => {
      if (isRefreshing) return;

      setIsRefreshing(true);
      setShowRefreshAnimation(true);

      try {
        const toastId = showToast ? toast.loading(t('refreshing')) : undefined;

        const result = onRefresh();
        if (result instanceof Promise) {
          await result;
        }

        if (showToast) {
          toast.success(t('refreshSuccess'), {
            id: toastId,
          });
        }

        setLastRefreshTime(dayjs().valueOf());
      } catch (error) {
        console.error(t('error.refresh'), ':', error);
        toast.error(
          `${t('error.refresh')}: ${error instanceof Error ? error.message : t('error.unknown')}`
        );
      } finally {
        setIsRefreshing(false);
        setTimeLeft(interval);
        setTimeout(() => setShowRefreshAnimation(false), 500);
      }
    },
    [isRefreshing, onRefresh, interval, t]
  );

  const handleTogglePause = useCallback(() => {
    const newPausedState = !isPaused;
    setIsPaused(newPausedState);

    if (newPausedState) {
      toast.info(t('pausedInfo'));
    } else {
      toast.info(t('resumedInfo'));
    }
  }, [isPaused, t]);

  const handleSilentRefresh = useCallback(
    () => handleRefresh({ showToast: false }),
    [handleRefresh]
  );
  const handleManualRefresh = useCallback(() => {
    void handleRefresh();
  }, [handleRefresh]);

  useEffect(() => {
    if (isPaused) return;

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1000) {
          void handleSilentRefresh();
          return interval;
        }
        return prev - 1000;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isPaused, interval, handleSilentRefresh]);

  const progress = (timeLeft / interval) * 100;

  return (
    <>
      <div className={cn('km-surface-panel relative mb-4', 'p-4 space-y-2.5')}>
        <div className="flex flex-wrap items-center gap-4 max-w-7xl mx-auto">
          <div className="min-w-[min(100%,160px)] flex-1">
            <div className="km-progress-track h-2 bg-default-200 rounded-full overflow-hidden transition-colors duration-300">
              <div
                className={`km-progress-fill h-full bg-primary transition-all duration-1000 
                  ${isPaused ? 'opacity-45' : 'opacity-100'} 
                  ${isRefreshing ? 'animate-pulse' : ''}`}
                style={{
                  width: `${!isPaused ? progress : 0}%`,
                  transition: isRefreshing ? 'none' : 'all 1s linear',
                }}
              />
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2 max-[15rem]:[&_button]:flex-col max-[15rem]:[&_button]:px-1 max-[15rem]:[&_button]:wrap-anywhere">
            <ControlButton isPaused={isPaused} onClick={handleTogglePause} />
            <RefreshButton isRefreshing={isRefreshing} onClick={handleManualRefresh}>
              {t('refreshNow')}
            </RefreshButton>
          </div>
        </div>

        <div className="km-numeric flex flex-wrap justify-between gap-2 text-xs sm:text-sm text-default-500 max-w-7xl mx-auto transition-colors duration-300">
          <div suppressHydrationWarning={true}>
            {t('lastTime', {
              time: format.dateTime(dayjs(lastRefreshTime).toDate(), {
                timeZone: dayjs.tz.guess(),
                hour: 'numeric',
                minute: 'numeric',
                second: 'numeric',
                year: 'numeric',
                month: 'numeric',
                day: 'numeric',
              }),
            })}
          </div>
          {!isPaused && (
            <div
              suppressHydrationWarning={true}
              className={`transition-opacity duration-300 ${isPaused ? 'opacity-0' : 'opacity-100'}`}
            >
              {t('nextTime', {
                sec: Math.ceil(timeLeft / 1000),
              })}
            </div>
          )}
        </div>
      </div>

      <div
        className={`transition-all duration-300 ${showRefreshAnimation ? 'opacity-30 scale-[0.99] blur-[1px]' : ''}`}
      >
        {children}
      </div>
    </>
  );
}
