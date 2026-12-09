import dayjs from 'dayjs';
import { useTranslations } from 'next-intl';
import { formatLatency, getLatencyColor } from '../utils/format';

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    value?: number;
    payload?: {
      status?: number;
      time?: string | number;
      ping?: number;
    };
  }>;
  label?: string | number;
}

const LATENCY_TEXT_CLASS: Record<string, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  primary: 'text-primary',
  default: 'text-default-500',
};

export function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  const t = useTranslations();
  if (active && payload && payload.length) {
    const status = payload[0]?.payload?.status;

    let statusText: string;
    switch (status) {
      case 1:
        statusText = t('node.online');
        break;
      case 2:
        statusText = t('node.pending');
        break;
      case 3:
        statusText = t('node.maintenance');
        break;
      default: // 0
        statusText = t('node.offline');
    }

    let statusColor: string;
    switch (status) {
      case 1: // online
        statusColor = 'text-success';
        break;
      case 2: // pending
        statusColor = 'text-warning';
        break;
      case 3: // maintenance
        statusColor = 'text-[hsl(var(--km-status-maintenance))]';
        break;
      default: // 0, offline
        statusColor = 'text-danger';
    }

    const ping = payload[0]?.value;
    const latencyColor = getLatencyColor(ping || 0);
    const latencyClass = LATENCY_TEXT_CLASS[latencyColor] ?? 'text-foreground';

    const formattedDate = label
      ? (() => {
          try {
            const timestamp =
              typeof label === 'number' ? label : Number.parseInt(label.toString(), 10);
            return dayjs(timestamp).isValid()
              ? dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss')
              : 'Invalid timestamp';
          } catch (e) {
            console.error('Date parse error:', e);
            return 'Invalid timestamp';
          }
        })()
      : '';

    return (
      <div className="flex h-auto min-w-[140px] items-center gap-x-2 rounded-medium border border-divider bg-content3 p-2 text-tiny shadow-medium">
        <div className="flex w-full flex-col gap-y-1">
          <div className="flex w-full items-center gap-x-2">
            <div className="flex w-full items-center gap-x-1 text-small">
              <span className={`text-small font-medium ${statusColor}`}>{statusText}</span>
              <span className="text-default-400">-</span>
              <span className={`km-numeric ${latencyClass}`}>{formatLatency(ping || 0)}</span>
            </div>
          </div>
          <span className="km-numeric text-small font-medium text-default-500">
            {formattedDate}
          </span>
        </div>
      </div>
    );
  }
  return null;
}
