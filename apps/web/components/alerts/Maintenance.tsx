'use client';

import { ExpandableAlert } from '@/components/alerts/ExpandableAlert';
import { extractPlainText, getMarkdownClasses, useMarkdown } from '@/components/utils/markdown';
import type { Maintenance } from '@/types/config';
import { Card, CardBody, Chip, Progress } from '@heroui/react';
import { Calendar, CalendarClock, Clock, Timer } from 'lucide-react';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import type { DateTimeFormatOptions } from 'next-intl';
import { useMemo } from 'react';
import { useMaintenanceTimeline } from './hooks/useMaintenanceTimeline';

function MaintenanceScheduleCard({
  isActive,
  timeline,
  statusTitle,
  now,
}: {
  isActive: boolean;
  timeline: ReturnType<typeof useMaintenanceTimeline>;
  statusTitle: string;
  now: number;
}) {
  const t = useTranslations('maintenance');
  const format = useFormatter();
  const dateTimeFormat: DateTimeFormatOptions = {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  };

  if (!timeline) return null;

  return (
    <Card className="km-surface-panel border shadow-none border-primary/35 bg-primary/10">
      <CardBody className="p-4">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isActive ? (
              <Timer className="h-4 w-4 text-primary" />
            ) : (
              <Clock className="h-4 w-4 text-primary" />
            )}
            <span className="text-sm font-semibold text-foreground">{statusTitle}</span>
          </div>
          {isActive ? (
            <Chip size="sm" color="primary" variant="flat" className="km-numeric">
              {timeline.progressPercent}%
            </Chip>
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="km-numeric flex flex-wrap items-center gap-3 text-sm text-default-500">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4" />
              <span>{format.dateTime(timeline.displayStartTime, dateTimeFormat)}</span>
            </div>
            <span>-</span>
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4" />
              <span>{format.dateTime(timeline.displayEndTime, dateTimeFormat)}</span>
            </div>
          </div>

          {isActive ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{t('Progress')}</span>
                <span className="text-sm">
                  {t('EndsIn', {
                    time: format.relativeTime(timeline.endTime, now),
                  })}
                </span>
              </div>
              <Progress
                aria-label={t('Progress')}
                value={timeline.progressPercent}
                color="primary"
                className="h-3"
              />
            </div>
          ) : (
            <div className="pt-1 text-sm font-medium text-primary">
              {t('StartsIn', {
                time: format.relativeTime(timeline.startTime, now),
              })}
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

function MaintenanceAlert({ maintenance }: { maintenance: Maintenance }) {
  const t = useTranslations('maintenance');
  const format = useFormatter();
  const now = useNow({ updateInterval: 60_000 }).getTime();
  const dateTimeFormat: DateTimeFormatOptions = {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  };

  const isActive = maintenance.status === 'under-maintenance';
  const isScheduled = maintenance.status === 'scheduled';
  const renderedDescription = useMarkdown(maintenance.description || '');

  const timeline = useMaintenanceTimeline(maintenance, now);

  const statusText = useMemo(() => {
    if (isActive) return t('InProgress');
    if (isScheduled) return t('Scheduled');
    return t('default');
  }, [isActive, isScheduled, t]);

  const statusTitle = `${statusText}: ${maintenance.title}`;
  const alertColor = isActive ? 'primary' : 'default';

  const previewText = maintenance.description
    ? extractPlainText(maintenance.description, 150)
    : timeline
      ? `${format.dateTime(timeline.displayStartTime, dateTimeFormat)} - ${format.dateTime(timeline.displayEndTime, dateTimeFormat)}`
      : '';

  return (
    <ExpandableAlert
      title={statusTitle}
      preview={previewText}
      color={alertColor}
      className="mb-8"
      icon={<CalendarClock aria-hidden="true" className="size-5 shrink-0 self-center" />}
    >
      <div className="space-y-4">
        <MaintenanceScheduleCard
          isActive={isActive}
          timeline={timeline}
          statusTitle={statusText}
          now={now}
        />

        {maintenance.description && renderedDescription ? (
          <Card className="km-surface-panel border border-divider bg-content2 shadow-none">
            <CardBody className="p-4">
              <div
                className={getMarkdownClasses()}
                // oxlint-disable-next-line react/no-danger -- 内容已通过 rehype-sanitize 白名单净化
                dangerouslySetInnerHTML={{ __html: renderedDescription }}
              />
            </CardBody>
          </Card>
        ) : null}

        <div className="flex items-center justify-end border-t border-divider pt-3 text-sm text-default-500">
          {t('timezoneInfo', {
            timezone: maintenance.timezoneOffset || 'UTC',
          })}
        </div>
      </div>
    </ExpandableAlert>
  );
}

export default MaintenanceAlert;
