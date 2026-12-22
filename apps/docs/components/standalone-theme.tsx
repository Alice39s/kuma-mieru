import { RootProvider } from 'fumadocs-ui/provider/next';
import type { ReactNode } from 'react';

/**
 * Theme provider for pages outside the docs layout (the language entry page and the 404 page),
 * following the system preference by default.
 */
export function StandaloneTheme({ children }: { children: ReactNode }) {
  return (
    <RootProvider
      search={{ enabled: false }}
      theme={{ defaultTheme: 'system', enableSystem: true, disableTransitionOnChange: true }}
    >
      {children}
    </RootProvider>
  );
}
