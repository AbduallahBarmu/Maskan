import type { Locale } from '@/types/listing';

export interface ShellCopy {
  homeLabel: string;
  mainNav: string;
  nav: { home: string; stays: string; trips: string; messages: string; account: string };
  hosting: string;
  footer: {
    tagline: string;
    explore: string;
    findStay: string;
    travelPlans: string;
    events: string;
    hosting: string;
    openHome: string;
    howTrust: string;
    report: string;
    maskan: string;
    guidelines: string;
    privacy: string;
    payment: string;
    danger: string;
  };
}

export const shellCopy: Record<Locale, ShellCopy> = {
  en: {
    homeLabel: 'Maskan home',
    mainNav: 'Main',
    nav: { home: 'Home', stays: 'Stays', trips: 'Trips', messages: 'Messages', account: 'Account' },
    hosting: 'Hosting',
    footer: {
      tagline: 'Verified homes, travel companions and local events, for women only.',
      explore: 'Explore',
      findStay: 'Find a stay',
      travelPlans: 'Travel plans',
      events: 'Events',
      hosting: 'Hosting',
      openHome: 'Open your home',
      howTrust: 'How trust works',
      report: 'Report a problem',
      maskan: 'Maskan',
      guidelines: 'Community guidelines',
      privacy: 'Privacy',
      payment: 'Payment is arranged directly between guest and host.',
      danger: 'In danger now? Call 112, then report to us.',
    },
  },
  ar: {
    homeLabel: 'الصفحة الرئيسية',
    mainNav: 'القائمة الرئيسية',
    nav: {
      home: 'الرئيسية',
      stays: 'الإقامات',
      trips: 'رحلاتي',
      messages: 'الرسائل',
      account: 'حسابي',
    },
    hosting: 'الاستضافة',
    footer: {
      tagline: 'بيوت موثَّقة ورفيقات سفر وفعاليات محلية، للنساء فقط.',
      explore: 'استكشفي',
      findStay: 'ابحثي عن إقامة',
      travelPlans: 'خطط السفر',
      events: 'الفعاليات',
      hosting: 'الاستضافة',
      openHome: 'افتحي بيتكِ',
      howTrust: 'كيف نبني الثقة',
      report: 'أبلغي عن مشكلة',
      maskan: 'مَسْكَن',
      guidelines: 'إرشادات المجتمع',
      privacy: 'الخصوصية',
      payment: 'يتم الدفع مباشرة بين الضيفة والمضيفة.',
      danger: 'في خطر الآن؟ اتصلي بالرقم 112 ثم أبلغينا.',
    },
  },
};
