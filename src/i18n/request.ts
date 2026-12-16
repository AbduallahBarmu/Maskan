import { getRequestConfig } from 'next-intl/server';
import en from '../../messages/en.json';
import { defaultLocale, timeZone } from './locales';

/**
 * Every page is in English for now. The language never comes from request headers,
 * so every page can stay static.
 */
export default getRequestConfig(async () => ({ locale: defaultLocale, messages: en, timeZone }));
