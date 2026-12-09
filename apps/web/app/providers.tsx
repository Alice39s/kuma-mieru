'use client';

/**
 * Copyright (c) 2025-present, Source: https://github.com/Alice39s/kuma-mieru
 * Under the MPL-2.0 License, see ../LICENSE for more details.
 * PLEASE DO NOT REMOVE THIS HEADER.
 */

import type { ThemeProviderProps } from 'next-themes';

import { NodeSearchProvider } from '@/components/context/NodeSearchContext';
import { ThemeSystemProvider } from '@/components/context/ThemeSystemContext';
import type { ThemeDeploymentConfig } from '@/types/theme';
import { HeroUIProvider } from '@heroui/react';
import { MotionConfig } from 'framer-motion';
import type { AbstractIntlMessages } from 'next-intl';
import { NextIntlClientProvider } from 'next-intl';
import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { useRouter } from 'next/navigation';
import type * as React from 'react';

export interface ProvidersProps {
  children: React.ReactNode;
  themeProps?: ThemeProviderProps;
  deploymentTheme?: ThemeDeploymentConfig;
  isAdminEnabled?: boolean;
  isDemoMode?: boolean;
  locale: string;
  messages: AbstractIntlMessages;
}

declare module '@react-types/shared' {
  interface RouterConfig {
    routerOptions: NonNullable<Parameters<ReturnType<typeof useRouter>['push']>[1]>;
  }
}

export function Providers({
  children,
  themeProps,
  deploymentTheme,
  isAdminEnabled = false,
  isDemoMode = false,
  locale,
  messages,
}: ProvidersProps) {
  const router = useRouter();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  return (
    <MotionConfig reducedMotion="user">
      <NextIntlClientProvider locale={locale} messages={messages} timeZone={timeZone}>
        <HeroUIProvider navigate={(path, routerOptions) => router.push(path, routerOptions)}>
          <NextThemesProvider {...themeProps}>
            <ThemeSystemProvider
              deployment={deploymentTheme}
              isAdminEnabled={isAdminEnabled}
              isDemoMode={isDemoMode}
            >
              <NodeSearchProvider>{children}</NodeSearchProvider>
            </ThemeSystemProvider>
          </NextThemesProvider>
        </HeroUIProvider>
      </NextIntlClientProvider>
    </MotionConfig>
  );
}
