import { kumaIcon, type KumaPose } from '@/utils/kuma-icon';
import clsx from 'clsx';
import Image from 'next/image';

interface KumaMarkProps {
  pose: KumaPose;
  size: number;
  className?: string;
  alt?: string;
}

export function KumaMark({ pose, size, className, alt = '' }: KumaMarkProps) {
  return (
    <Image
      src={kumaIcon(pose)}
      unoptimized
      width={size}
      height={size}
      alt={alt}
      className={clsx('shrink-0 self-center', className)}
    />
  );
}
