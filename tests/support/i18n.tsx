import { render, type RenderOptions } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';
import { withFallback } from '@/i18n/messages';

/** The root English translator, as `useTranslations()` gives it in the app. */
export const tEn = createTranslator({ locale: 'en', messages: en });

/** Arabic with English for anything not translated yet, as in the app. */
export const tAr = createTranslator({
  locale: 'ar',
  messages: withFallback(en, ar),
});

/** Renders a client component inside the English message provider. */
export function renderWithIntl(ui: ReactElement, options?: RenderOptions) {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Istanbul">
      {ui}
    </NextIntlClientProvider>,
    options,
  );
}
