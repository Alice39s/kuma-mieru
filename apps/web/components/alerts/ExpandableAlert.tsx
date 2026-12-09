'use client';

import clsx from 'clsx';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

type AlertTone = 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'danger';

interface ExpandableAlertProps {
  title: string;
  preview?: string;
  color?: AlertTone;
  className?: string;
  icon?: ReactNode;
  children: ReactNode;
}

const toneClassMap: Record<AlertTone, string> = {
  default: 'border-divider bg-content1 text-foreground',
  primary: 'border-primary/35 bg-primary/10 text-foreground',
  secondary: 'border-secondary/35 bg-secondary/10 text-foreground',
  success: 'border-success/35 bg-success/10 text-foreground',
  warning: 'border-warning/35 bg-warning/10 text-foreground',
  danger: 'border-danger/35 bg-danger/10 text-foreground',
};

const iconClassMap: Record<AlertTone, string> = {
  default: 'bg-content2 text-default-600',
  primary: 'bg-primary/15 text-primary',
  secondary: 'bg-secondary/15 text-secondary',
  success: 'bg-success/15 text-success',
  warning: 'bg-warning/15 text-warning',
  danger: 'bg-danger/15 text-danger',
};

export function ExpandableAlert({
  title,
  preview,
  color = 'default',
  className,
  icon,
  children,
}: ExpandableAlertProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [hasEverExpanded, setHasEverExpanded] = useState(false);
  const contentId = useId();

  const handleToggle = () => {
    setIsExpanded(prev => {
      const nextExpanded = !prev;
      if (nextExpanded) {
        setHasEverExpanded(true);
      }
      return nextExpanded;
    });
  };

  return (
    <div
      className={clsx(
        'km-surface-panel w-full overflow-hidden border',
        toneClassMap[color],
        className
      )}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isExpanded}
        aria-controls={contentId}
        className="w-full cursor-pointer px-4 py-3 text-left"
      >
        <div className={clsx('flex w-full items-start', isExpanded ? 'gap-2' : 'gap-3')}>
          {!isExpanded && icon ? (
            <div
              className={clsx(
                'mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                iconClassMap[color]
              )}
            >
              {icon}
            </div>
          ) : null}

          <div className="min-w-0 flex-1">
            <h5 className={clsx('truncate font-semibold', isExpanded ? 'text-base' : 'text-sm')}>
              {title}
            </h5>
            {!isExpanded && preview ? (
              <p className="mt-1 line-clamp-2 text-sm text-default-500">{preview}</p>
            ) : null}
          </div>

          <div className="ml-2 mt-0.5 shrink-0 text-default-500">
            {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </div>
        </div>
      </button>

      <div
        className={clsx(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-in-out',
          isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        )}
      >
        <div
          id={contentId}
          role="region"
          aria-hidden={!isExpanded}
          inert={!isExpanded}
          className="overflow-hidden"
        >
          <div className="border-t border-divider px-4 pb-4 pt-4">
            {hasEverExpanded ? children : null}
          </div>
        </div>
      </div>
    </div>
  );
}
