import { render, type RenderOptions } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import en from '../../messages/en.json';

/** The root English translator, as `useTranslations()` gives it in the app. */
export const tEn = createTranslator({ locale: 'en', messages: en });

/** Renders a client component inside the English message provider. */
export function renderWithIntl(ui: ReactElement, options?: RenderOptions) {
  return render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Istanbul">
      {ui}
    </NextIntlClientProvider>,
    options,
  );
}
