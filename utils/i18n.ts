import { I18n } from 'i18n-js';
import { getLocales } from 'expo-localization';
import { logger } from '@/utils/logger';

export type SupportedLocale = 'en' | 'fr' | 'nl';

export type TranslationKey = string;

export type TranslationScope = string;

export interface TranslationOptions {
  [key: string]: string | number | boolean | null | undefined;
}

export interface PluralOptions extends TranslationOptions {
  count: number;
}

export function getDeviceLocale(): SupportedLocale {
  const supportedLanguages: SupportedLocale[] = ['en', 'fr', 'nl'];
  const locales = getLocales();

  if (!locales || locales.length === 0) {
    return 'en';
  }

  const localeCode = locales[0]?.languageCode;

  if (localeCode && supportedLanguages.includes(localeCode as SupportedLocale)) {
    return localeCode as SupportedLocale;
  }

  return 'en';
}

const i18n = new I18n();

function initializeI18n(): void {
  let translations: Record<SupportedLocale, any> = {
    en: {},
    fr: {},
    nl: {},
  };

  try {
    const locales = require('@/constants/locales');
    translations = {
      en: locales.en || {},
      fr: locales.fr || {},
      nl: locales.nl || {},
    };
  } catch (error) {
    logger.warn('Translation files not yet loaded. Using empty translations.', {
      error: error instanceof Error ? error.message : String(error),
    });
  }

  i18n.translations = translations;
  i18n.defaultLocale = 'en';
  i18n.enableFallback = true;
  i18n.locale = getDeviceLocale();
}

initializeI18n();

export function t(key: TranslationKey, options?: TranslationOptions): string {
  try {
    const result = i18n.t(key, options);
    if (result.startsWith('[missing ')) {
      return key;
    }
    return result;
  } catch (error) {
    logger.warn('Translation error', {
      key,
      error: error instanceof Error ? error.message : String(error),
    });
    return key;
  }
}

export function tScope(scope: TranslationScope, key: string, options?: TranslationOptions): string {
  return t(`${scope}.${key}`, options);
}

export function tPlural(key: TranslationKey, count: number, options?: TranslationOptions): string {
  return t(key, { count, ...options });
}

export function getCurrentLocale(): SupportedLocale {
  return i18n.locale as SupportedLocale;
}

export function setLocale(locale: SupportedLocale): void {
  if (['en', 'fr', 'nl'].includes(locale)) {
    i18n.locale = locale;
  } else {
    logger.warn('Unsupported locale. Falling back to current locale.', { locale });
  }
}

export function isSupportedLocale(locale: string): locale is SupportedLocale {
  return ['en', 'fr', 'nl'].includes(locale);
}

export { i18n };

export default {
  t,
  tScope,
  tPlural,
  getCurrentLocale,
  setLocale,
  getDeviceLocale,
  isSupportedLocale,
};
