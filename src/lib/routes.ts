/** Every path the app links to, in one place. */
export const routes = {
  home: '/',
  trust: '/#trust',
  guidelines: '/#welcome',
  search: '/search',
  listing: (id: string) => `/listing/${id}`,
  listingAr: (id: string) => `/ar/listing/${id}`,
  request: (id: string) => `/listing/${id}/request`,
  /** My stays: requests and confirmed stays. */
  /** Her stays as a guest, under Account. Trips is for travel plans. */
  myStays: '/account/stays',
  stay: (id: string) => `/account/stays/${id}`,
  plans: '/plans',
  plan: (id: string) => `/plans/${id}`,
  postPlan: '/plans/new',
  events: '/events',
  event: (id: string) => `/events/${id}`,
  createEvent: '/events/new',
  /** The organizer's list: requests, who is going, check-in. */
  eventAttendees: (id: string) => `/events/${id}/attendees`,
  messages: '/messages',
  thread: (id: string) => `/messages/${id}`,
  /** Report a message in a chat; without one, the latest message from the others. */
  threadReport: (id: string, messageId?: string) =>
    messageId ? `/messages/${id}/report?message=${messageId}` : `/messages/${id}/report`,
  threadBlock: (id: string) => `/messages/${id}/block`,
  hosting: '/hosting',
  hostingCalendar: '/hosting/calendar',
  hostingListings: '/hosting/listings',
  hostingReviews: '/hosting/reviews',
  /** A listing's state: under review, changes needed, live. */
  hostingListing: (id: string) => `/hosting/listings/${id}`,
  hostingEdit: (id: string, step?: number) =>
    step ? `/hosting/listings/${id}/edit?step=${step}` : `/hosting/listings/${id}/edit`,
  /** A request or stay, from the host's side. */
  hostingStay: (id: string) => `/hosting/stays/${id}`,
  report: '/report',

  // Account (Stage 1.2)
  join: '/join',
  joinProfile: '/join/profile',
  signIn: '/sign-in',
  forgotPassword: '/sign-in/forgot',
  /** The ID check. `next` is where to go once she is verified, e.g. back to a room. */
  verify: (next?: string) => (next ? `/verify?${new URLSearchParams({ next })}` : '/verify'),
  memberHome: '/home',
  account: '/account',
  accountProfile: '/account/profile',
  accountVerification: '/account/verification',
  accountPrivacy: '/account/privacy',
  accountContacts: '/account/contacts',
  accountReviews: '/account/reviews',
  member: (id: string) => `/members/${id}`,
} as const;

/** The listing that has an Arabic translation, used by language links. */
export const ARABIC_SAMPLE_LISTING = 'room-near-university';

/** Arabic page for a listing, or the translated sample when this one has no Arabic copy yet. */
export function arabicListingHref(listing: { id: string; details?: { ar?: unknown } }): string {
  return routes.listingAr(listing.details?.ar ? listing.id : ARABIC_SAMPLE_LISTING);
}

/** Only paths inside Maskan may be used as `next`, so a link cannot send her elsewhere. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null;
  return next;
}
