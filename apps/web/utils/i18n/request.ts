import { getRequestConfig } from 'next-intl/server';
import { defaultLocale } from './config';
import { getUserLocale } from './locale';
import { hasMessages, loadMessages } from './messages';

export default getRequestConfig(async () => {
  const requestedLocale = (await getUserLocale()) || defaultLocale;
  const locale = hasMessages(requestedLocale) ? requestedLocale : defaultLocale;
  if (locale !== requestedLocale) {
    console.warn(
      `[i18n] Locale file for "${requestedLocale}" not found, falling back to "${defaultLocale}"`
    );
  }
  const messages = await loadMessages(locale);
  return {
    locale,
    formats: {
      dateTime: {
        normal: {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: 'numeric',
          minute: 'numeric',
          second: 'numeric',
        },
      },
    },
    messages,
  };
});
