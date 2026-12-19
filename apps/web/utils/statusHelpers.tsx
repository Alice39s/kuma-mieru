import { KumaMark } from '@/components/basic/KumaMark';
import type { FilterStatus } from '@/components/context/NodeSearchContext';
import { MONITOR_STATUS_VISUAL } from '@/constants/monitor';
import type { MonitorStatusKey } from '@/types/monitor';
import {
  CheckCircle2,
  CircleQuestionMark,
  CircleX,
  ListFilter,
  MinusCircle,
  Wrench,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * Get color variant based on status
 */
export const getStatusColor = (status: FilterStatus) => {
  switch (status) {
    case 'up':
      return 'success';
    case 'down':
      return 'danger';
    case 'pending':
      return 'warning';
    case 'maintenance':
      return 'primary';
    default:
      return 'default';
  }
};

const COMPACT_ICONS = {
  up: CheckCircle2,
  down: CircleX,
  unknown: CircleQuestionMark,
  pending: MinusCircle,
  maintenance: Wrench,
};

interface MonitorStatusIconProps {
  status: MonitorStatusKey;
  detail?: boolean;
  size?: number;
}

export function MonitorStatusIcon({ status, detail, size = 20 }: MonitorStatusIconProps) {
  const t = useTranslations();
  const label = status === 'unknown' ? t('status.systemUnknown') : t(`node.statusFilter.${status}`);

  if (detail) {
    return <KumaMark pose={status} size={32} alt={label} />;
  }

  const Icon = COMPACT_ICONS[status];
  return (
    <Icon
      size={size}
      role="img"
      aria-label={label}
      className={`shrink-0 ${MONITOR_STATUS_VISUAL[status].iconClassName}`}
    />
  );
}

export const getStatusIcon = (status: FilterStatus) => {
  switch (status) {
    case 'up':
    case 'down':
    case 'maintenance':
    case 'pending':
      return (
        <span aria-hidden="true" className="inline-flex">
          <MonitorStatusIcon status={status} size={16} />
        </span>
      );
    default:
      return <ListFilter size={16} aria-hidden="true" />;
  }
};
