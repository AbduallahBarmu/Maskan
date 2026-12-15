/** Every path the app links to, in one place. */
export const routes = {
  home: '/',
  trust: '/#trust',
  guidelines: '/#welcome',
  search: '/search',
  listing: (id: string) => `/listing/${id}`,
  listingAr: (id: string) => `/ar/listing/${id}`,
  request: (id: string) => `/listing/${id}/request`,
  trips: '/trips',
  plans: '/plans',
  events: '/events',
  messages: '/messages',
  account: '/account',
  hosting: '/hosting',
  join: '/join',
  signIn: '/join?mode=sign-in',
  verify: '/join?step=verify',
  report: '/report',
} as const;

/** The listing that has an Arabic translation, used by language links. */
export const ARABIC_SAMPLE_LISTING = 'room-near-university';

/** Arabic page for a listing, or the translated sample when this one has no Arabic copy yet. */
export function arabicListingHref(listing: { id: string; details?: { ar?: unknown } }): string {
  return routes.listingAr(listing.details?.ar ? listing.id : ARABIC_SAMPLE_LISTING);
}
