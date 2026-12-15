import type { Metadata } from 'next';
import { Amiri, Cormorant_Garamond, Manrope } from 'next/font/google';
import './globals.css';

const cormorant = Cormorant_Garamond({
  variable: '--font-cormorant',
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
});

const manrope = Manrope({
  variable: '--font-manrope',
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700', '800'],
});

const amiri = Amiri({
  variable: '--font-amiri',
  subsets: ['arabic', 'latin'],
  weight: ['400', '700'],
});

export const metadata: Metadata = {
  title: {
    default: 'Maskan · Stay with sisters who feel like home',
    template: '%s · Maskan',
  },
  description:
    'A trusted hosting network for Muslim women travelers: verified hosts, halal-friendly homes and safe spaces.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${cormorant.variable} ${manrope.variable} ${amiri.variable}`}>
      <body>{children}</body>
    </html>
  );
}
