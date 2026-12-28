/** Every path the app links to, in one place. */
export const routes = {
  home: '/',
  trust: '/trust',
  guidelines: '/guidelines',
  help: '/help',
  search: '/search',
  listing: (id: string) => `/listing/${id}`,
  /** The booking form, with her dates if she has chosen them. */
  request: (id: string, dates?: { checkIn: string; checkOut: string }) =>
    dates?.checkIn && dates.checkOut
      ? `/listing/${id}/request?${new URLSearchParams({ in: dates.checkIn, out: dates.checkOut })}`
      : `/listing/${id}/request`,
  /** My stays: requests and confirmed stays. */
  /** Her stays as a guest, under Account. Trips is for travel plans. */
  myStays: '/account/stays',
  stay: (id: string) => `/account/stays/${id}`,
  plans: '/plans',
  plan: (id: string) => `/plans/${id}`,
  postPlan: '/plans/new',
  editPlan: (id: string) => `/plans/${id}/edit`,
  events: '/events',
  event: (id: string) => `/events/${id}`,
  createEvent: '/events/new',
  editEvent: (id: string) => `/events/${id}/edit`,
  /** The organizer's list: requests, who is going, check-in. */
  eventAttendees: (id: string) => `/events/${id}/attendees`,
  messages: '/messages',
  thread: (id: string) => `/messages/${id}`,
  /** Report a message in a chat; without one, the latest message from the others. */
  threadReport: (id: string, messageId?: string) =>
    messageId ? `/messages/${id}/report?message=${messageId}` : `/messages/${id}/report`,
  threadBlock: (id: string) => `/messages/${id}/block`,
  hosting: '/account/hosting',
  hostingCalendar: '/account/hosting/calendar',
  hostingListings: '/account/hosting/listings',
  hostingReviews: '/account/hosting/reviews',
  /** A listing's state: under review, changes needed, live. */
  hostingListing: (id: string) => `/account/hosting/listings/${id}`,
  hostingEdit: (id: string, step?: number) =>
    step
      ? `/account/hosting/listings/${id}/edit?step=${step}`
      : `/account/hosting/listings/${id}/edit`,
  /** A request or stay, from the host's side. */
  hostingStay: (id: string) => `/account/hosting/stays/${id}`,
  /** Report anything. With a target, the form for it; without, what to report. */
  report: (target?: { kind: string; id?: string }) =>
    target
      ? `/report?${new URLSearchParams(target.id ? { kind: target.kind, id: target.id } : { kind: target.kind })}`
      : '/report',
  myReports: '/account/reports',
  myReport: (id: string) => `/account/reports/${id}`,
  /** On hold or closed: what it means and how to appeal. */
  accountStanding: '/account/standing',
  /** Messages from Maskan: warnings, holds and what staff wrote to her. */
  accountNotices: '/account/notices',
  accountNews: '/account/notices?tab=news',

  // Account (Stage 1.2)
  join: '/join',
  joinProfile: '/join/profile',
  signIn: '/sign-in',
  forgotPassword: '/sign-in/forgot',
  /** The ID check. `next` is where to go once she is verified, e.g. back to a room. */
  verify: (next?: string) => (next ? `/verify?${new URLSearchParams({ next })}` : '/verify'),
  admin: '/admin',
  staffCheck: '/staff-check',
  noAccess: (need: 'traveler' | 'host') => `/no-access/${need}`,
  account: '/account',
  accountProfile: '/account/profile',
  accountVerification: '/account/verification',
  accountPrivacy: '/account/privacy',
  accountPrivacyExport: '/account/privacy/export',
  /** A Trip Share link: view-only, for anyone she sends it to, no sign in. */
  tripShare: (token: string) => `/share/${token}`,
  accountReviews: '/account/reviews',
  /** A review of hers that staff removed: why, and her appeal. */
  reviewAppeal: (id: string) => `/account/reviews/appeal/${id}`,
  /** Write, edit or delete her review of one person, met through a stay, plan or event. */
  writeReview: (kind: string, subjectId: string, aboutId: string) =>
    `/account/reviews/${kind}/${subjectId}/${aboutId}`,
  member: (id: string) => `/members/${id}`,
} as const;

/** Only paths inside Maskan may be used as `next`, so a link cannot send her elsewhere. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null;
  return next;
}
