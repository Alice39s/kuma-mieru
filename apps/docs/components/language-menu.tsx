'use client';

import { Menu } from '@base-ui/react/menu';
import { Check, Languages } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { iconButton } from './icon-button';
import { i18n, localeNames, type Locale } from '@/lib/i18n';
import { siteText } from '@/lib/layout.shared';

/** The same page in another language: the locale segment is replaced and the rest of the path is kept. */
function switchLocalePath(pathname: string, target: Locale): string {
  const [, ...rest] = pathname.split('/').filter(segment => segment.length > 0);
  return `/${[target, ...rest].join('/')}`;
}

/** Language selector menu matching the theme menu controls. */
export function LanguageMenu({ locale }: { locale: Locale }) {
  const text = siteText[locale];
  const pathname = usePathname();
  const router = useRouter();

  return (
    <Menu.Root>
      <Menu.Trigger
        className={iconButton}
        aria-label={text.switchLanguage}
        title={text.switchLanguage}
      >
        <Languages aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="isolate z-50 outline-none" align="end" sideOffset={6}>
          <Menu.Popup className="min-w-44 origin-(--transform-origin) rounded-(--radius-card) border bg-fd-popover p-1 text-fd-popover-foreground shadow-(--shadow-overlay) outline-none data-open:animate-fd-popover-in data-closed:animate-fd-popover-out">
            <Menu.RadioGroup
              value={locale}
              onValueChange={value => {
                const target = i18n.languages.find(language => language === value);
                if (target && target !== locale) {
                  router.push(switchLocalePath(pathname, target));
                }
              }}
              aria-label={text.chooseLanguage}
            >
              {i18n.languages.map(language => (
                <Menu.RadioItem
                  key={language}
                  value={language}
                  className="relative flex cursor-default items-center gap-2 rounded-(--radius) py-1.5 pr-8 pl-2 text-sm outline-none select-none data-highlighted:bg-fd-accent data-highlighted:text-fd-accent-foreground [&_svg]:size-4 [&_svg]:shrink-0"
                >
                  <span>{localeNames[language]}</span>
                  <span className="pointer-events-none absolute right-2 flex items-center">
                    <Menu.RadioItemIndicator>
                      <Check aria-hidden="true" />
                    </Menu.RadioItemIndicator>
                  </span>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
