export type SupportedLocale = 'en' | 'fr' | 'nl';

export interface TranslationStructure {
  [key: string]: any;
}

export type TranslationKey = string;

export type TranslationScope = string;

export interface TranslationOptions {
  [key: string]: string | number | boolean | null | undefined;
}

export interface PluralOptions extends TranslationOptions {
  count: number;
}

export type LocaleData = Record<string, any>;

export type Translations = Record<SupportedLocale, LocaleData>;
