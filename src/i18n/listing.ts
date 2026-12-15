import type { HomeType, Listing, Locale } from '@/types/listing';

type Policy = Listing['cancellation'];

export interface ListingPageCopy {
  backToResults: string;
  approximateArea: string;
  ratingSlot: string;
  save: string;
  share: string;
  showAllPhotos: (n: number) => string;
  homeType: Record<HomeType, string>;
  homeTypeBanner: Record<HomeType, string>;
  yourHost: string;
  verified: string;
  checked: (date: string) => string;
  tierVerified: string;
  responseRate: string;
  repliesIn: string;
  ask: (name: string) => string;
  viewProfile: string;
  reportHost: string;
  theRoom: string;
  prayerFoodNearby: string;
  rules: string;
  freeFrom: (date: string) => string;
  weekdays: string[];
  calendarLabel: string;
  calendarHint: string;
  cancellationTitle: Record<Policy, string>;
  proposedDefinition: string;
  cancellationBody: Record<Policy, string>;
  reviews: string;
  reviewsSummary: string;
  guestSlot: string;
  stayedSlot: string;
  reviewSlot: string;
  reportReview: string;
  whereYouWillBe: string;
  addressHidden: (name: string) => string;
  reportListing: string;
  checkIn: string;
  checkOut: string;
  guests: string;
  oneGuest: string;
  requestToBook: string;
  bookNow: string;
  hostHasDay: (name: string) => string;
  payDirect: string;
  paidToHost: string;
  cancellationNote: Record<Policy, string>;
}

export const listingCopyByLocale: Record<Locale, ListingPageCopy> = {
  en: {
    backToResults: 'Back to results',
    approximateArea: 'approximate area',
    ratingSlot: '[rating] · [n] reviews',
    save: 'Save',
    share: 'Share',
    showAllPhotos: (n) => `Show all ${n} photos`,
    homeType: {
      'women-only': 'Fully women-only home',
      'women-only-scheduled': 'Women-only when scheduled',
    },
    homeTypeBanner: {
      'women-only':
        'No men live in or visit this home. The host declared this; report it if it is not true.',
      'women-only-scheduled':
        'Men live here or visit, and stay away for the whole of your stay. The host declared this; report it if it is not true.',
    },
    yourHost: 'Your host',
    verified: 'Verified',
    checked: (date) => `Checked ${date}`,
    tierVerified: 'Tier 2 verified',
    responseRate: 'Response rate [rate]',
    repliesIn: 'Replies in [time]',
    ask: (name) => `Ask ${name}`,
    viewProfile: 'View profile',
    reportHost: 'Report host',
    theRoom: 'The room',
    prayerFoodNearby: 'Prayer, food and nearby',
    rules: 'House rules and who lives here',
    freeFrom: (date) => `Free from ${date}`,
    weekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
    calendarLabel: 'Availability',
    calendarHint: 'Green days are free. Crossed days are taken.',
    cancellationTitle: {
      flexible: 'Cancellation: flexible',
      moderate: 'Cancellation: moderate',
      strict: 'Cancellation: strict',
    },
    proposedDefinition: 'Proposed definition',
    cancellationBody: {
      flexible:
        'Free to cancel until 1 day before check in. Later than that, it shows on your reviews.',
      moderate:
        'Free to cancel until 5 days before check in. Later than that, it shows on your reviews.',
      strict:
        'Free to cancel until 14 days before check in. Later than that, it shows on your reviews.',
    },
    reviews: 'Reviews',
    reviewsSummary: '[rating] from [n] guests',
    guestSlot: '[Guest first name]',
    stayedSlot: 'stayed [month]',
    reviewSlot: "[A past guest's words appear here after a completed stay.]",
    reportReview: 'Report this review',
    whereYouWillBe: 'Where you will be',
    addressHidden: (name) => `The exact address is shared after ${name} accepts your request.`,
    reportListing: 'Report this listing',
    checkIn: 'Check in',
    checkOut: 'Check out',
    guests: 'Guests',
    oneGuest: '1 guest',
    requestToBook: 'Request to book',
    bookNow: 'Book now',
    hostHasDay: (name) =>
      `${name} has 24 hours to accept, decline or ask a question. You need to be verified.`,
    payDirect: 'You pay your host directly. Maskan never takes payment.',
    paidToHost: 'Paid directly to the host',
    cancellationNote: {
      flexible: 'Flexible cancellation: free until 1 day before check in.',
      moderate: 'Moderate cancellation: free until 5 days before check in.',
      strict: 'Strict cancellation: free until 14 days before check in.',
    },
  },
  ar: {
    backToResults: 'العودة إلى النتائج',
    approximateArea: 'موقع تقريبي',
    ratingSlot: '[التقييم] · [العدد] تقييمات',
    save: 'حفظ',
    share: 'مشاركة',
    showAllPhotos: (n) => `عرض الصور (${n})`,
    homeType: {
      'women-only': 'بيت للنساء فقط بالكامل',
      'women-only-scheduled': 'للنساء فقط في المواعيد المحددة',
    },
    homeTypeBanner: {
      'women-only':
        'لا يسكن هذا البيت رجال ولا يزورونه. هذا إقرار من المضيفة، فأبلغينا إن وجدتِ غير ذلك.',
      'women-only-scheduled':
        'يسكن رجال هذا البيت أو يزورونه، ويغيبون طوال إقامتكِ. هذا إقرار من المضيفة، فأبلغينا إن وجدتِ غير ذلك.',
    },
    yourHost: 'مضيفتكِ',
    verified: 'موثَّقة',
    checked: (date) => `فُحصت في ${date}`,
    tierVerified: 'توثيق المستوى 2',
    responseRate: 'نسبة الرد [النسبة]',
    repliesIn: 'ترد خلال [المدة]',
    ask: (name) => `اسألي ${name}`,
    viewProfile: 'ملفها الشخصي',
    reportHost: 'أبلغي عن المضيفة',
    theRoom: 'الغرفة',
    prayerFoodNearby: 'الصلاة والطعام والجوار',
    rules: 'قواعد البيت ومن يسكنه',
    freeFrom: (date) => `متاحة من ${date}`,
    weekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
    calendarLabel: 'الأيام المتاحة',
    calendarHint: 'الأيام الخضراء متاحة، والمشطوبة محجوزة.',
    cancellationTitle: {
      flexible: 'سياسة الإلغاء: مرنة',
      moderate: 'سياسة الإلغاء: متوسطة',
      strict: 'سياسة الإلغاء: صارمة',
    },
    proposedDefinition: 'تعريف مقترح',
    cancellationBody: {
      flexible: 'الإلغاء مجاني حتى يوم واحد قبل الوصول. وبعد ذلك يظهر في تقييماتكِ.',
      moderate: 'الإلغاء مجاني حتى 5 أيام قبل الوصول. وبعد ذلك يظهر في تقييماتكِ.',
      strict: 'الإلغاء مجاني حتى 14 يومًا قبل الوصول. وبعد ذلك يظهر في تقييماتكِ.',
    },
    reviews: 'التقييمات',
    reviewsSummary: '[التقييم] من [العدد] ضيفات',
    guestSlot: '[اسم الضيفة]',
    stayedSlot: 'أقامت في [الشهر]',
    reviewSlot: '[يظهر هنا رأي ضيفة سابقة بعد انتهاء إقامتها.]',
    reportReview: 'أبلغي عن هذا التقييم',
    whereYouWillBe: 'موقع السكن',
    addressHidden: (name) => `نشارك العنوان الدقيق بعد أن تقبل ${name} طلبكِ.`,
    reportListing: 'أبلغي عن هذا الإعلان',
    checkIn: 'تاريخ الوصول',
    checkOut: 'تاريخ المغادرة',
    guests: 'عدد الضيفات',
    oneGuest: 'ضيفة واحدة',
    requestToBook: 'أرسلي طلب إقامة',
    bookNow: 'احجزي الآن',
    hostHasDay: (name) => `أمام ${name} 24 ساعة لتقبل أو تعتذر أو تسأل. يلزم توثيق هويتكِ أولًا.`,
    payDirect: 'تدفعين للمضيفة مباشرة. مَسْكَن لا يستلم أي مبلغ.',
    paidToHost: 'يُدفع للمضيفة مباشرة',
    cancellationNote: {
      flexible: 'إلغاء مرن: مجاني حتى يوم واحد قبل الوصول.',
      moderate: 'إلغاء متوسط: مجاني حتى 5 أيام قبل الوصول.',
      strict: 'إلغاء صارم: مجاني حتى 14 يومًا قبل الوصول.',
    },
  },
};

/** Arabic host names used on the Arabic page. */
export const arabicNames: Record<string, string> = { Maryam: 'مريم' };
