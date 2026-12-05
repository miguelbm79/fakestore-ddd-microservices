import { createI18n } from 'vue-i18n';

import en from './locales/en.json';
import es from './locales/es.json';

export const SUPPORTED_LOCALES = ['en', 'es'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

const STORAGE_KEY = 'fakestore.locale';

/** BCP 47 tags for number and date formatting: prices in Spanish use Colombian conventions. */
export const FORMAT_LOCALES: Record<Locale, string> = { en: 'en-US', es: 'es-CO' };

function isLocale(value: unknown): value is Locale {
  return SUPPORTED_LOCALES.includes(value as Locale);
}

/** Saved choice first, then the browser's language, then English. */
export function detectLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLocale(saved)) {
      return saved;
    }
  } catch {
    // Storage can be unavailable (privacy modes): fall back to the browser language.
  }
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export const i18n = createI18n({
  legacy: false,
  locale: detectLocale(),
  fallbackLocale: 'en',
  messages: { en, es },
});

export function currentLocale(): Locale {
  const locale = i18n.global.locale.value;
  return isLocale(locale) ? locale : 'en';
}

export function setLocale(locale: Locale): void {
  i18n.global.locale.value = locale;
  document.documentElement.lang = locale;
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // Not persisted; the choice still applies to this page.
  }
}

/** Translation key for a category name: "men's clothing" -> "categories.men-s-clothing". */
export function categoryKey(category: string): string {
  return `categories.${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}
