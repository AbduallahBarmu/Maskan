import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import en from '../../messages/en.json';
import { defaultLocale, locales, timeZone } from './locales';
import { withFallback } from './messages';

/**
 * The language comes only from an explicit `locale` (for example the Arabic listing page
 * passes 'ar'), never from request headers, so every page can stay static.
 */
export default getRequestConfig(async ({ locale }) => {
  const resolved = hasLocale(locales, locale) ? locale : defaultLocale;
  const messages =
    resolved === defaultLocale
      ? en
      : withFallback(en, (await import(`../../messages/${resolved}.json`)).default);
  return { locale: resolved, messages, timeZone };
});
