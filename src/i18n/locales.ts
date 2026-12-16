/**
 * Languages the app is written in. English only for now: Arabic is planned for later
 * (see the Arabic stage in docs/DEVELOPMENT_PLAN.md).
 */
export const locales = ['en'] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

/** Times and dates are shown in Istanbul time, the launch city. */
export const timeZone = 'Europe/Istanbul';
