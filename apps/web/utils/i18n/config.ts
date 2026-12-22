export type Locale = (typeof locales)[number]['key'];
export const defaultLocale: Locale = 'zh-CN';

export const locales = [
  {
    key: 'zh-CN',
    name: '简体中文',
    flag: '🇨🇳',
    alpha2Code: 'CN',
  },
  {
    key: 'zh-TW',
    name: '繁體中文 (台灣)',
    flag: '🇹🇼',
    alpha2Code: 'TW',
  },
  {
    key: 'zh-HK',
    name: '繁體中文 (香港)',
    flag: '🇭🇰',
    alpha2Code: 'HK',
  },
  {
    key: 'en-US',
    name: 'English',
    flag: '🇺🇸',
    alpha2Code: 'US',
  },
  {
    key: 'ja-JP',
    name: '日本語',
    flag: '🇯🇵',
    alpha2Code: 'JP',
  },
  {
    key: 'ko-KR',
    name: '한국어',
    flag: '🇰🇷',
    alpha2Code: 'KR',
  },
  {
    key: 'ru-RU',
    name: 'Русский',
    flag: '🇷🇺',
    alpha2Code: 'RU',
  },
  {
    key: 'fr-FR',
    name: 'Français',
    flag: '🇫🇷',
    alpha2Code: 'FR',
  },
  {
    key: 'pt-BR',
    name: 'Português (Brasil)',
    flag: '🇧🇷',
    alpha2Code: 'BR',
  },
  {
    key: 'ar-SA',
    name: 'العربية',
    flag: '🇸🇦',
    alpha2Code: 'SA',
  },
  {
    key: 'es-ES',
    name: 'Español',
    flag: '🇪🇸',
    alpha2Code: 'ES',
  },
  {
    key: 'hi-IN',
    name: 'हिन्दी',
    flag: '🇮🇳',
    alpha2Code: 'IN',
  },
  {
    key: 'de-DE',
    name: 'Deutsch',
    flag: '🇩🇪',
    alpha2Code: 'DE',
  },
] as const;

const RTL_LANGUAGE_CODES = new Set(['ar', 'he', 'fa', 'ur']);

export const rtlLocales: readonly Locale[] = ['ar-SA'];

export function getLocaleDirection(locale: string): 'ltr' | 'rtl' {
  const baseLanguage = locale.split('-')[0]?.toLowerCase() ?? '';
  return rtlLocales.includes(locale as Locale) || RTL_LANGUAGE_CODES.has(baseLanguage)
    ? 'rtl'
    : 'ltr';
}
