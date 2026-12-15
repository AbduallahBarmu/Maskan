/** Languages the app is written in. English is the default and the fallback. */
export const locales = ['en', 'ar'] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

/** Right-to-left languages. */
export const rtlLocales: ReadonlySet<Locale> = new Set(['ar']);

/** Each language's name in its own script, for language links. */
export const languageNames: Record<Locale, string> = { en: 'English', ar: 'العربية' };

/** Times and dates are shown in Istanbul time, the launch city. */
export const timeZone = 'Europe/Istanbul';
