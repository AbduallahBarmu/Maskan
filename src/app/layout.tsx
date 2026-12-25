import type { Metadata } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { Cormorant_Garamond, Inter_Tight, Marcellus } from 'next/font/google';
import './globals.css';

const inter = Inter_Tight({
  variable: '--font-inter',
  subsets: ['latin', 'latin-ext'],
});

/** Headlines in capitals (.h1, .h2). */
const marcellus = Marcellus({
  variable: '--font-marcellus',
  weight: '400',
  subsets: ['latin', 'latin-ext'],
});

/** Short italic lines under headlines (.script). */
const cormorant = Cormorant_Garamond({
  variable: '--font-cormorant',
  weight: ['400', '500'],
  style: 'italic',
  subsets: ['latin', 'latin-ext'],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('metadata');
  return {
    title: { default: t('title'), template: '%s · Maskan' },
    description: t('description'),
  };
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${inter.variable} ${marcellus.variable} ${cormorant.variable}`}>
      {/* Browser extensions (a color picker, for one) add attributes to <body> before the
          page loads; this keeps that from showing as an error. It covers <body>'s own
          attributes only, not the page inside it. */}
      <body suppressHydrationWarning>
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
