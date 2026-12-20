import { defineI18n } from 'fumadocs-core/i18n';

/**
 * Chinese is the primary language. Every URL carries its locale (`/zh/…`, `/en/…`) because a static export has no
 * server to rewrite prefix-less paths. Locales without their own content files fall back to English.
 */
export const i18n = defineI18n({
  defaultLanguage: 'zh',
  fallbackLanguage: 'en',
  languages: ['zh', 'en', 'zh-HK', 'ja', 'ko', 'fr', 'pt-BR', 'ru'],
  hideLocale: 'never',
  parser: 'dot',
});

export type Locale = (typeof i18n.languages)[number];

/** Locales that currently serve English content with a warning banner inviting translation contributions. */
export const untranslatedLocales = ['fr', 'pt-BR', 'ru'] as const satisfies readonly Locale[];

export type UntranslatedLocale = (typeof untranslatedLocales)[number];

/** BCP 47 tags for `<html lang>`, `hreflang` and Open Graph. */
export const htmlLang = {
  zh: 'zh-CN',
  en: 'en',
  'zh-HK': 'zh-HK',
  ja: 'ja',
  ko: 'ko',
  fr: 'fr',
  'pt-BR': 'pt-BR',
  ru: 'ru',
} as const satisfies Record<Locale, string>;

export const localeNames = {
  zh: '简体中文',
  en: 'English',
  'zh-HK': '繁體中文',
  ja: '日本語',
  ko: '한국어',
  fr: 'Français',
  'pt-BR': 'Português (Brasil)',
  ru: 'Русский',
} as const satisfies Record<Locale, string>;

export function isLocale(value: string): value is Locale {
  return i18n.languages.some(language => language === value);
}

export function isUntranslatedLocale(value: Locale): value is UntranslatedLocale {
  return untranslatedLocales.some(language => language === value);
}
