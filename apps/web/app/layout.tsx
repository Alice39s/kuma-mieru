import '@/styles/globals.css';
import '@/styles/windows-themes.css';
import { clsx } from 'clsx';
import type { Metadata, Viewport } from 'next';

import { buildDefaultMetadata } from '@/app/lib/site-metadata';
import { env } from '@/config/env';
import { fontMono, fontSans } from '@/config/fonts';
import { DEFAULT_THEME_DEPLOYMENT_CONFIG } from '@/constants/theme';
import { isAdminAuthEnabled, isThemeDemoModeEnabled } from '@/server/admin-auth';
import { getLocaleDirection } from '@/utils/i18n/config';
import { buildThemeBootScript } from '@/utils/theme/boot-script';
import { getLocale, getMessages } from 'next-intl/server';
import { Providers } from './providers';

export const metadata: Metadata = buildDefaultMetadata();

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [locale, messages] = await Promise.all([getLocale(), getMessages()]);
  const deploymentTheme = env.config.theme ?? DEFAULT_THEME_DEPLOYMENT_CONFIG;
  const isAdminEnabled = isAdminAuthEnabled();
  const isDemoMode = isThemeDemoModeEnabled();
  const bootScript = buildThemeBootScript(deploymentTheme);

  return (
    <html suppressHydrationWarning={true} lang={locale} dir={getLocaleDirection(locale)}>
      <head>
        <script
          id="km-theme-boot"
          // oxlint-disable-next-line react/no-danger -- 同步主题初始化脚本仅序列化受校验的配置快照
          dangerouslySetInnerHTML={{ __html: bootScript }}
        />
      </head>
      <body
        className={clsx(
          'min-h-screen bg-background font-sans antialiased',
          fontSans.variable,
          fontMono.variable
        )}
      >
        <Providers
          locale={locale}
          messages={messages}
          themeProps={{ attribute: 'class' }}
          deploymentTheme={deploymentTheme}
          isAdminEnabled={isAdminEnabled}
          isDemoMode={isDemoMode}
        >
          <div className="min-h-screen bg-background">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
