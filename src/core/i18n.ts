import { ru } from '@/shared/i18n/ru';

export type Locale = 'ru';

const dictionaries: Record<Locale, Record<string, string>> = { ru };

let currentLocale: Locale = 'ru';

export function setLocale(locale: Locale): void {
  currentLocale = locale;
}

export function getLocale(): Locale {
  return currentLocale;
}

/** Ключ без значения в словаре возвращается как есть (не роняет рендер). */
export function t(key: string, params?: Record<string, string | number>): string {
  const dict = dictionaries[currentLocale];
  let text = dict[key] ?? key;
  if (params) {
    text = text.replace(/\{(\w+)\}/g, (_, k: string) =>
      k in params ? String(params[k]) : `{${k}}`,
    );
  }
  return text;
}
