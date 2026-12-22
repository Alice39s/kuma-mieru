import {
  FlagBr,
  FlagCn,
  FlagDe,
  FlagEs,
  FlagFr,
  FlagHk,
  FlagIn,
  FlagJp,
  FlagKr,
  FlagRu,
  FlagSa,
  FlagUs,
} from '@sankyu/react-circle-flags';
import type { Locale } from '@/lib/i18n';

const flags = {
  zh: FlagCn,
  en: FlagUs,
  'zh-HK': FlagHk,
  ja: FlagJp,
  ko: FlagKr,
  fr: FlagFr,
  'pt-BR': FlagBr,
  ru: FlagRu,
  es: FlagEs,
  hi: FlagIn,
  ar: FlagSa,
  de: FlagDe,
} as const satisfies Record<Locale, typeof FlagUs>;

/**
 * The round flag of a docs language. The language name next to it is the accessible label,
 * so the flag is hidden from assistive technology.
 */
export function Flag({ locale, className }: { locale: Locale; className?: string }) {
  const Component = flags[locale];
  return (
    <Component
      aria-hidden="true"
      className={className ?? 'size-4 shrink-0'}
      width={16}
      height={16}
      title=""
    />
  );
}
