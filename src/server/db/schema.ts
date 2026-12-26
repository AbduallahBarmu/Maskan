import { sql } from 'drizzle-orm';
import { locales } from '../../i18n/locales';
import { ACCOUNT_MODES } from '../../lib/account-rules';
import type { Audience } from '../../types/announcement';
import type { PermissionChange } from '../../lib/role-permissions';
import {
  AUDIT_ACTIONS,
  CASE_EVENT_KINDS,
  STAFF_REQUEST_KINDS,
  type AuditLink,
} from '../../types/admin';
import { AMENITIES, type ListingDraft } from '../../types/hosting';
import type { ListingPresentation } from '../../types/listing';
import { NOTICE_KINDS, NOTICE_SUBJECTS } from '../../types/notice';
import type { ReportTarget } from '../../types/report';
import {
  bigint,
  bigserial,
  boolean,
  doublePrecision,
  check,
  customType,
  date,
  geometry,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgSequence,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/**
 * The database (plan section 4.1), Stage 2.2: accounts, profiles, roles, ID checks,
 * listings with their rooms, prices, photos and availability, booking requests and stays.
 * Stage 2.4 adds travel plans, events, messages, trusted contacts, Trip Share, reviews,
 * reports and appeals; the admin console's own records follow.
 *
 * Enum values use the app's own names (src/types), so services read rows without
 * translating. Ids are text: generated UUIDs for real rows, readable ids for sample data.
 */

const id = () =>
  text('id')
    .primaryKey()
    .default(sql`gen_random_uuid()`);
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/** Case-insensitive text, for emails (extension `citext`). */
const citext = customType<{ data: string }>({ dataType: () => 'citext' });
/** A range of days, [check in, check out). */
const daterange = customType<{ data: string }>({ dataType: () => 'daterange' });

// ----- Accounts -------------------------------------------------------------------

/** Languages the app is written in (src/i18n/locales.ts). */
export const locale = pgEnum('locale', locales);
export const standing = pgEnum('standing', ['active', 'onHold', 'banned']);
/** Plan 6.3: contact confirmed ("pending" in the app), Verified, Trusted. */
export const tier = pgEnum('tier', ['pending', 'verified', 'trusted']);
export const role = pgEnum('role', ['traveler', 'host', 'organizer', 'moderator', 'admin']);
export const accountMode = pgEnum('account_mode', ACCOUNT_MODES);
/** Her ID check as the app shows it: the latest check's outcome, or none yet. */
export const memberVerification = pgEnum('member_verification', [
  'none',
  'pending',
  'verified',
  'rejected',
]);
export const verificationStatus = pgEnum('verification_status', [
  'pending',
  'verified',
  'rejected',
  'needsReview',
]);

/**
 * One row per woman (and per staff member). Contact details are private. Also Better
 * Auth's user model (src/server/auth): an account has an email or a phone, and is only
 * created once a code sent to it was confirmed, so the contact is always proven.
 */
export const users = pgTable(
  'users',
  {
    id: id(),
    /** The name she signed up with; her profile's first name starts as this. */
    name: text('name').notNull().default(''),
    email: citext('email').unique(),
    emailVerified: boolean('email_verified').notNull().default(false),
    phone: text('phone').unique(),
    phoneVerified: boolean('phone_verified').notNull().default(false),
    /** Better Auth's picture field; unused, profiles hold the photo. */
    image: text('image'),
    locale: locale('locale').notNull().default('en'),
    standing: standing('standing').notNull().default('active'),
    tier: tier('tier').notNull().default('pending'),
    tierSince: timestamp('tier_since', { withTimezone: true }),
    /** A moderator who granted Trusted by hand. */
    tierGrantedBy: text('tier_granted_by'),
    /** Her ID check as shown in the app; each attempt is in `verifications`. */
    verification: memberVerification('verification').notNull().default('none'),
    /** The day of her last successful ID check. */
    checkedOn: date('checked_on'),
    /** Private: others see only the age range. */
    birthDate: date('birth_date'),
    /** When she agreed to the community guidelines (sign up, step 4). */
    guidelinesAgreedAt: timestamp('guidelines_agreed_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** Her account is deleted: nothing about her is shown any more. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [
    // A deleted account's contact is cleared, so she can sign up again with it.
    check(
      'users_contact',
      sql`${t.deletedAt} is not null or ${t.email} is not null or ${t.phone} is not null`,
    ),
  ],
);

/** What other verified women may see. */
export const profiles = pgTable('profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  firstName: text('first_name').notNull(),
  bio: text('bio').notNull().default(''),
  languages: text('languages')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  city: text('city').notNull(),
  homeCity: text('home_city'),
  /** Storage key; shown to verified women only. */
  photoKey: text('photo_key'),
  prayerFoodNeeds: text('prayer_food_needs'),
  /** For hosts: why she hosts. */
  hostingNote: text('hosting_note'),
  /** Counted from stays once they move here (Phase 4); kept from the sample data until then. */
  completedStays: integer('completed_stays').notNull().default(0),
  /** Her own choice, off unless she turns it on; lets guests filter for a hijabi host. */
  wearsHijab: boolean('wears_hijab').notNull().default(false),
  /** The side she chose on her account page (traveling, hosting, organizing). */
  mode: accountMode('mode'),
  updatedAt: updatedAt(),
});

export const userRoles = pgTable(
  'user_roles',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: role('role').notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.role] })],
);

/** Each ID and selfie check. Only the vendor's reference and decision: never the images. */
export const verifications = pgTable(
  'verifications',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    vendor: text('vendor').notNull(),
    vendorRef: text('vendor_ref'),
    status: verificationStatus('status').notNull().default('pending'),
    reason: text('reason'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: text('decided_by'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('verifications_user').on(t.userId, t.createdAt)],
);

// ----- Sign-in (Better Auth, src/server/auth) --------------------------------------

/** A signed-in browser. The cookie holds the token, signed with BETTER_AUTH_SECRET. */
export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    token: text('token').notNull().unique(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('sessions_user').on(t.userId)],
);

/**
 * Staff sign in with a second step (Phase 9): the key her authenticator app shares with
 * us, encrypted with the server's secret. Confirmed once she types her first code.
 */
export const staffSecondSteps = pgTable('staff_second_steps', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  secret: text('secret').notNull(),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  /** The time step of the last code accepted: that code and older ones are refused. */
  usedStep: bigint('used_step', { mode: 'number' }),
  /** Wrong codes in a row; 5 lock the step for 15 minutes. */
  failures: integer('failures').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  createdAt: createdAt(),
});

/** Sessions whose second step is done. Gone with the session. */
export const sessionChecks = pgTable('session_checks', {
  sessionId: text('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  at: timestamp('at', { withTimezone: true }).notNull(),
});

/** How she signs in: provider `credential` holds her password, hashed (scrypt). */
export const accounts = pgTable(
  'accounts',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    password: text('password'),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('accounts_provider').on(t.providerId, t.accountId)],
);

/** Better Auth's own short-lived tokens. Our sign-in codes are in `sign_in_codes`. */
export const authVerifications = pgTable(
  'auth_verifications',
  {
    id: id(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('auth_verifications_identifier').on(t.identifier)],
);

export const codePurpose = pgEnum('code_purpose', ['signUp', 'signIn', 'reset', 'deleteAccount']);

/**
 * A one-time code sent by email or SMS. Only a hash of the code is kept. A sign-up keeps
 * what she typed until the code is confirmed (her password already hashed), and the
 * account is created only then.
 */
export const signInCodes = pgTable(
  'sign_in_codes',
  {
    id: id(),
    /** Her email (lower case) or phone number (digits, with +). */
    contact: text('contact').notNull(),
    purpose: codePurpose('purpose').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    triesLeft: integer('tries_left').notNull(),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    /** Set once the code has done its job, so it can never be used twice. */
    usedAt: timestamp('used_at', { withTimezone: true }),
    signUpName: text('sign_up_name'),
    signUpPasswordHash: text('sign_up_password_hash'),
    signUpRoles: role('sign_up_roles').array(),
    createdAt: createdAt(),
  },
  (t) => [index('sign_in_codes_contact').on(t.contact, t.createdAt)],
);

/** Wrong passwords, by contact, to slow down guessing (see src/lib/sign-in-limits.ts). */
export const signInFailures = pgTable(
  'sign_in_failures',
  {
    id: id(),
    contact: text('contact').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sign_in_failures_contact').on(t.contact, t.at)],
);

// ----- Listings --------------------------------------------------------------------

export const homeType = pgEnum('home_type', ['women-only', 'women-only-scheduled']);
export const listingStatus = pgEnum('listing_status', [
  'draft',
  'underReview',
  'changesNeeded',
  'rejected',
  'live',
  'paused',
  'removed',
]);
export const cancellation = pgEnum('cancellation', ['flexible', 'moderate', 'strict']);
export const bathroom = pgEnum('bathroom', ['private', 'shared']);
export const stayType = pgEnum('stay_type', ['private', 'shared', 'entire', 'suite']);
export const currency = pgEnum('currency', ['USD', 'TRY', 'EUR']);
export const pricePeriod = pgEnum('price_period', ['night', 'week', 'month']);
export const photoStatus = pgEnum('photo_status', ['pending', 'approved', 'rejected']);
export const blockReason = pgEnum('block_reason', ['booked', 'hostBlocked']);

/** A home or a guesthouse. */
export const listings = pgTable(
  'listings',
  {
    id: id(),
    hostId: text('host_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull().default(''),
    description: text('description').notNull().default(''),
    /** e.g. "Private room · shared bathroom" */
    roomSummary: text('room_summary').notNull().default(''),
    /** What guests get, from the host's room-type answer. Search filters on it. */
    stayType: stayType('stay_type'),
    homeType: homeType('home_type'),
    whoLivesHere: text('who_lives_here').notNull().default(''),
    quietHours: text('quiet_hours').notNull().default(''),
    guestHours: text('guest_hours').notNull().default(''),
    pets: boolean('pets').notNull().default(false),
    cancellation: cancellation('cancellation').notNull().default('moderate'),
    instantBook: boolean('instant_book').notNull().default(false),
    trustedGuestsOnly: boolean('trusted_guests_only').notNull().default(false),
    minNights: integer('min_nights').notNull().default(1),
    maxNights: integer('max_nights').notNull().default(90),
    status: listingStatus('status').notNull().default('draft'),
    /**
     * The host's working copy, saved as she goes through the six steps. The columns above
     * are what guests see: they take the draft's values when a moderator approves it.
     * Closed days are not here: they are rows in `availability`.
     */
    draft: jsonb('draft')
      .$type<Omit<ListingDraft, 'closedDates'>>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    stepsDone: integer('steps_done').notNull().default(0),
    /** First approved: from then it has a public page, and keeps it while live or paused. */
    publishedAt: timestamp('published_at', { withTimezone: true }),
    availableFrom: date('available_from'),
    /** Minutes on foot to the nearest masjid; null when the host did not say. */
    masjidMinutes: smallint('masjid_minutes'),
    /** Minutes on foot to the nearest metro, tram, Marmaray or funicular stop; null when not said. */
    transportMinutes: smallint('transport_minutes'),
    /**
     * What the listing page shows beyond the columns: short facts, the map area, the
     * host's languages, and the longer copy and gallery. Written by hand for the sample
     * listings; Phase 4 builds it from the host's answers and photos.
     */
    presentation: jsonb('presentation').$type<ListingPresentation>(),
    /** From the moderator: what to fix, or why it was rejected, and who decided. */
    fixes: text('fixes').array(),
    rejectionReason: text('rejection_reason'),
    decidedBy: text('decided_by'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('listings_host').on(t.hostId),
    index('listings_status').on(t.status),
    check('listings_nights', sql`${t.minNights} >= 1 and ${t.maxNights} >= ${t.minNights}`),
    // The same limit as MAX_WALK_MINUTES in src/lib/hosting-rules.ts.
    check('listings_masjid_minutes', sql`${t.masjidMinutes} between 0 and 120`),
    check('listings_transport_minutes', sql`${t.transportMinutes} between 0 and 120`),
    // Search: "within 10 minutes of a masjid / a stop" among live listings.
    index('listings_live_masjid')
      .on(t.masjidMinutes)
      .where(sql`${t.status} = 'live'`),
    index('listings_live_transport')
      .on(t.transportMinutes)
      .where(sql`${t.status} = 'live'`),
  ],
);

/**
 * Where a listing is. The exact address and point are private: only the host and a guest
 * with a confirmed stay may read them (plan 4.2). Search uses the offset public point.
 */
export const listingLocations = pgTable(
  'listing_locations',
  {
    listingId: text('listing_id')
      .primaryKey()
      .references(() => listings.id, { onDelete: 'cascade' }),
    /** One line: street, neighbourhood, city. What a confirmed guest is shown. */
    address: text('address').notNull(),
    /** Street, building and door, as the host wrote it. */
    street: text('street'),
    country: text('country'),
    point: geometry('point', { type: 'point', mode: 'xy', srid: 4326 }),
    publicPoint: geometry('public_point', { type: 'point', mode: 'xy', srid: 4326 }),
    neighbourhood: text('neighbourhood').notNull(),
    city: text('city').notNull(),
  },
  (t) => [
    index('listing_locations_city').on(t.city),
    index('listing_locations_public_point').using('gist', t.publicPoint),
  ],
);

export const amenity = pgEnum('amenity', AMENITIES);

/** What the host ticked: prayer space, halal kitchen, WiFi... One row each. */
export const listingAmenities = pgTable(
  'listing_amenities',
  {
    listingId: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    amenity: amenity('amenity').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.listingId, t.amenity] }),
    index('listing_amenities_amenity').on(t.amenity, t.listingId),
  ],
);

/** One for a single room, several for a guesthouse. */
export const rooms = pgTable(
  'rooms',
  {
    id: id(),
    listingId: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    beds: integer('beds').notNull().default(1),
    maxGuests: integer('max_guests').notNull().default(1),
    bathroom: bathroom('bathroom').notNull().default('shared'),
  },
  (t) => [
    index('rooms_listing').on(t.listingId),
    check('rooms_sizes', sql`${t.beds} >= 1 and ${t.maxGuests} >= 1`),
  ],
);

/** A room's price. No amount means free (hosted for reward). Maskan takes no payment. */
export const prices = pgTable(
  'prices',
  {
    roomId: text('room_id')
      .primaryKey()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    amount: numeric('amount', { precision: 10, scale: 2 }),
    currency: currency('currency').notNull().default('USD'),
    period: pricePeriod('period').notNull().default('night'),
  },
  (t) => [check('prices_positive', sql`${t.amount} is null or ${t.amount} > 0`)],
);

/** At least 5 to submit. */
export const listingPhotos = pgTable(
  'listing_photos',
  {
    id: id(),
    listingId: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    storageKey: text('storage_key').notNull(),
    position: integer('position').notNull(),
    alt: text('alt').notNull().default(''),
    status: photoStatus('status').notNull().default('pending'),
  },
  (t) => [uniqueIndex('listing_photos_order').on(t.listingId, t.position)],
);

/**
 * Days a room is taken: booked by a confirmed stay, or closed by the host. The
 * `availability_no_overlap` constraint (migration 0002) stops two rows overlapping in
 * one room, so a room can never be double booked.
 */
export const availability = pgTable(
  'availability',
  {
    id: id(),
    roomId: text('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    during: daterange('during').notNull(),
    reason: blockReason('reason').notNull(),
    /** The booking that took these days, when booked. */
    requestId: text('request_id').references(() => bookingRequests.id, { onDelete: 'cascade' }),
  },
  (t) => [index('availability_room').on(t.roomId)],
);

// ----- Booking requests and stays --------------------------------------------------

export const requestStatus = pgEnum('request_status', [
  'requested',
  'question',
  'confirmed',
  'completed',
  'declined',
  'expired',
  'withdrawn',
  'cancelledByGuest',
  'cancelledByHost',
  'cancelledByMaskan',
]);
export const declineReason = pgEnum('decline_reason', [
  'datesTaken',
  'tooLong',
  'notFit',
  'safety',
]);
export const hostCancelReason = pgEnum('host_cancel_reason', ['ill', 'unavailable', 'safety']);
export const cancelledBy = pgEnum('cancelled_by', ['guest', 'host', 'maskan']);

/** A request to book, or an instant booking (plan 6.1). */
export const bookingRequests = pgTable(
  'booking_requests',
  {
    id: id(),
    /** MSK-####, shown to both women. */
    reference: text('reference').notNull().unique(),
    guestId: text('guest_id')
      .notNull()
      .references(() => users.id),
    listingId: text('listing_id')
      .notNull()
      .references(() => listings.id),
    roomId: text('room_id').references(() => rooms.id),
    checkIn: date('check_in').notNull(),
    checkOut: date('check_out').notNull(),
    guests: integer('guests').notNull().default(1),
    /** Her first message to the host. */
    message: text('message').notNull().default(''),
    status: requestStatus('status').notNull().default('requested'),
    instant: boolean('instant').notNull().default(false),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
    /** When the host's time to answer runs out, while she waits. */
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    /** The clock restarts once, after a host question. */
    clockRestarted: boolean('clock_restarted').notNull().default(false),
    questionText: text('question_text'),
    questionAskedAt: timestamp('question_asked_at', { withTimezone: true }),
    questionAnswer: text('question_answer'),
    /** Host side only; the guest sees a kind standard message. */
    declineReason: declineReason('decline_reason'),
    shareWithContacts: boolean('share_with_contacts').notNull().default(false),
    /**
     * The host reported her while the request waited: held, with the clock stopped this
     * many milliseconds before the end, until a moderator closes the report.
     */
    heldForReportId: text('held_for_report_id'),
    heldLeftMs: integer('held_left_ms'),
  },
  (t) => [
    index('booking_requests_guest').on(t.guestId),
    index('booking_requests_listing').on(t.listingId, t.status),
    check('booking_requests_dates', sql`${t.checkOut} > ${t.checkIn}`),
    check('booking_requests_guests', sql`${t.guests} >= 1`),
  ],
);

/** A confirmed booking: what happens from acceptance to check out. */
export const stays = pgTable('stays', {
  requestId: text('request_id')
    .primaryKey()
    .references(() => bookingRequests.id, { onDelete: 'cascade' }),
  arrivedAt: timestamp('arrived_at', { withTimezone: true }),
  /** When Maskan sent both women the day-before reminder (a timed job; sent once). */
  remindedAt: timestamp('reminded_at', { withTimezone: true }),
  checkedOutAt: timestamp('checked_out_at', { withTimezone: true }),
  cancelledBy: cancelledBy('cancelled_by'),
  hostCancelReason: hostCancelReason('host_cancel_reason'),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  /** A paid stay: when each side marked how she pays as agreed. */
  guestAgreedTermsAt: timestamp('guest_agreed_terms_at', { withTimezone: true }),
  hostAgreedTermsAt: timestamp('host_agreed_terms_at', { withTimezone: true }),
});

// ----- Travel plans and events (Stage 2.4 part 2) ------------------------------------

export const planPurpose = pgEnum('plan_purpose', [
  'tourism',
  'umrah',
  'ziyarah',
  'study',
  'relocation',
  'family',
  'other',
]);
export const transport = pgEnum('transport', ['flight', 'bus', 'train', 'car']);
export const planVisibility = pgEnum('plan_visibility', ['all', 'cities', 'link']);
export const planMemberStatus = pgEnum('plan_member_status', [
  'requested',
  'accepted',
  'declined',
  'left',
  'removed',
]);
export const planRole = pgEnum('plan_role', ['member', 'cohost']);

/** A travel plan: cities in order and dates, never an address or a hotel (plan 6.4). */
export const planState = pgEnum('plan_state', ['underReview', 'rejected', 'live']);

export const travelPlans = pgTable(
  'travel_plans',
  {
    id: id(),
    posterId: text('poster_id')
      .notNull()
      .references(() => users.id),
    route: text('route').array().notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    purpose: planPurpose('purpose').notNull(),
    transport: transport('transport').notNull(),
    companions: boolean('companions').notNull(),
    meetups: boolean('meetups').notNull(),
    description: text('description').notNull(),
    visibility: planVisibility('visibility').notNull(),
    /** Places for companions, not counting her. */
    places: integer('places').notNull(),
    cancelled: boolean('cancelled').notNull().default(false),
    state: planState('state').notNull().default('underReview'),
    rejectionReason: text('rejection_reason'),
    rejectedBy: text('rejected_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('travel_plans_dates').on(t.startDate),
    index('travel_plans_poster').on(t.posterId),
    check('travel_plans_dates', sql`${t.endDate} >= ${t.startDate}`),
    check('travel_plans_places', sql`${t.places} >= 1`),
  ],
);

/** Women who asked to join a plan, and what became of it. One row per woman. */
export const planMembers = pgTable(
  'plan_members',
  {
    planId: text('plan_id')
      .notNull()
      .references(() => travelPlans.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id),
    status: planMemberStatus('status').notNull(),
    role: planRole('role').notNull().default('member'),
    message: text('message').notNull().default(''),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull(),
    /** Keeps the order she was added in. */
    position: integer('position').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.planId, t.memberId] }),
    index('plan_members_member').on(t.memberId),
  ],
);

export const eventCategory = pgEnum('event_category', ['walk', 'study', 'craft', 'social']);
export const eventState = pgEnum('event_state', [
  'underReview',
  'rejected',
  'live',
  'cancelled',
  'finished',
]);
export const rsvpStatus = pgEnum('rsvp_status', [
  'requested',
  'going',
  'waitlist',
  'declined',
  'cancelled',
]);

/** A women-only event. The meeting point is shown only to women going (plan 6.5). */
export const events = pgTable(
  'events',
  {
    id: id(),
    organizerId: text('organizer_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    description: text('description').notNull(),
    city: text('city').notNull(),
    area: text('area').notNull(),
    meetingPoint: text('meeting_point').notNull(),
    date: date('date').notNull(),
    startTime: text('start_time').notNull(),
    endTime: text('end_time'),
    languages: text('languages').array().notNull(),
    category: eventCategory('category').notNull(),
    capacity: integer('capacity').notNull(),
    /** null: free. Paid to the organizer, never to Maskan. */
    price: numeric('price', { precision: 10, scale: 2, mode: 'number' }),
    approval: boolean('approval').notNull().default(false),
    state: eventState('state').notNull(),
    /** Ids of the organizer's own pictures, in private storage. */
    cardImage: text('card_image'),
    bannerImage: text('banner_image'),
    rejectionReason: text('rejection_reason'),
    rejectedBy: text('rejected_by').references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    index('events_date').on(t.date),
    index('events_organizer').on(t.organizerId),
    check('events_capacity', sql`${t.capacity} >= 1`),
  ],
);

/** "I am coming": one row per woman per event. */
export const rsvps = pgTable(
  'rsvps',
  {
    eventId: text('event_id')
      .notNull()
      .references(() => events.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id),
    status: rsvpStatus('status').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    checkedIn: boolean('checked_in'),
    askStillComing: boolean('ask_still_coming').notNull().default(false),
    /** Keeps the order she answered in, for the waitlist. */
    position: integer('position').notNull(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.memberId] }), index('rsvps_member').on(t.memberId)],
);

/**
 * Per member: no-shows, counted when an organizer finishes an event, and events she
 * held before Maskan counted them (for the first-two-reviewed rule, D-18).
 */
export const eventRecords = pgTable('event_records', {
  memberId: text('member_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  noShows: integer('no_shows').notNull().default(0),
  heldBefore: integer('held_before').notNull().default(0),
});

// ----- Messages, trusted contacts and Trip Share (Stage 2.4 part 3) -----------------

export const threadKind = pgEnum('thread_kind', ['stay', 'plan', 'event']);
export const scanFlag = pgEnum('scan_flag', ['payment', 'offPlatform', 'threat', 'trigger']);

/** A chat: a stay's, opened by the request, or a plan's or event's group chat. */
export const threads = pgTable(
  'threads',
  {
    id: text('id').primaryKey(),
    kind: threadKind('kind').notNull(),
    /** Plan or event name; a stay chat is named after the other member. */
    title: text('title'),
    stayId: text('stay_id').references(() => bookingRequests.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('threads_stay').on(t.stayId)],
);

/**
 * Who is in a chat, and when each last read it. A woman who leaves a group chat keeps
 * her row, marked as gone, so her read time stays.
 */
export const threadMembers = pgTable(
  'thread_members',
  {
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id),
    active: boolean('active').notNull().default(true),
    readAt: timestamp('read_at', { withTimezone: true }),
    /** Keeps the order she was added in. */
    position: integer('position').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.threadId, t.memberId] }),
    index('thread_members_member').on(t.memberId),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: id(),
    /** The order messages were sent in, even within one millisecond. */
    seq: bigserial('seq', { mode: 'number' }).notNull(),
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    /** Empty for a notice from Maskan itself, such as a reminder (timed jobs). */
    senderId: text('sender_id').references(() => users.id),
    body: text('body').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
    /** Set by the safety scan; a moderator can read the thread. */
    flags: scanFlag('flags').array(),
    /** A moderator removed it: the chat shows that, not what it said. */
    removedAt: timestamp('removed_at', { withTimezone: true }),
  },
  (t) => [index('messages_thread').on(t.threadId, t.seq), index('messages_sender').on(t.senderId)],
);

/** She blocked someone. The other woman is not told. */
export const blocks = pgTable(
  'blocks',
  {
    blockerId: text('blocker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    blockedId: text('blocked_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] })],
);

/** Someone she trusts with her trips: a view-only link, never an account. */
export const trustedContacts = pgTable(
  'trusted_contacts',
  {
    id: id(),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Email or phone number. Private: only she sees it. */
    contact: text('contact').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('trusted_contacts_member').on(t.memberId)],
);

export const shareKind = pgEnum('share_kind', ['stay', 'plan']);

/** A view-only link to one trip, sent to her trusted contacts. The token is the secret. */
export const tripShares = pgTable(
  'trip_shares',
  {
    token: text('token').primaryKey(),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: shareKind('kind').notNull(),
    subjectId: text('subject_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    stoppedAt: timestamp('stopped_at', { withTimezone: true }),
  },
  (t) => [index('trip_shares_member').on(t.memberId)],
);

// ----- Reviews, reports and appeals (Stage 2.4 part 4a) ----------------------------

/** Stays a member saved with the heart, shown in her account. */
export const savedListings = pgTable(
  'saved_listings',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    listingId: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.listingId] }),
    index('saved_listings_user').on(t.userId),
  ],
);

export const alertKind = pgEnum('alert_kind', ['stay', 'event']);

/**
 * "Tell me when one is added": a stay in a city, or any event. `known` holds what was
 * already live when she asked or last looked, so what is new is everything else.
 */
export const alerts = pgTable(
  'alerts',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: alertKind('kind').notNull(),
    /** The stay city; empty for events, which are any city. */
    city: text('city').notNull().default(''),
    known: text('known')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.city] })],
);

export const reviewSubject = pgEnum('review_subject', ['stay', 'plan', 'event']);

/**
 * A review one woman writes about another after they met: guest and host, travel
 * companions, an attendee about the organizer. One per writer, meeting and woman.
 */
export const reviews = pgTable(
  'reviews',
  {
    id: id(),
    subjectKind: reviewSubject('subject_kind').notNull(),
    subjectId: text('subject_id').notNull(),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
    aboutId: text('about_id')
      .notNull()
      .references(() => users.id),
    rating: integer('rating').notNull(),
    /** Stays only: would she stay (or host her) again? */
    again: boolean('again'),
    text: text('text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    /** The reviewed woman replies once, in public. */
    replyText: text('reply_text'),
    replyAt: timestamp('reply_at', { withTimezone: true }),
    /** The writer deleted it within 48 hours; she cannot write another for this. */
    deleted: boolean('deleted').notNull().default(false),
    /** A moderator removed it for breaking the rules. */
    removed: boolean('removed').notNull().default(false),
    /** Who removed it, when, and why in words the writer reads. Empty once restored. */
    removedBy: text('removed_by'),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    removedReason: text('removed_reason'),
  },
  (t) => [
    uniqueIndex('reviews_one_each').on(t.subjectKind, t.subjectId, t.authorId, t.aboutId),
    index('reviews_about').on(t.aboutId),
    index('reviews_author').on(t.authorId),
    check('reviews_rating', sql`${t.rating} between 1 and 5`),
  ],
);

export const reportCategory = pgEnum('report_category', [
  'safety',
  'suspectedMan',
  'harassment',
  'fraud',
  'rules',
  'spam',
  'other',
]);
export const reportStatus = pgEnum('report_status', [
  'open',
  'investigating',
  'resolved',
  'dismissed',
]);
export const reportOutcome = pgEnum('report_outcome', ['actionTaken', 'noRuleBroken']);

/** Report numbers, RPT-0001 on: never reused, even if two arrive at once. */
export const reportNumbers = pgSequence('report_numbers');

/** A report from any Report link. The woman it is about never learns who sent it. */
export const reports = pgTable(
  'reports',
  {
    id: text('id').primaryKey(),
    /** RPT-####, shown to the reporter. */
    reference: text('reference').notNull().unique(),
    reporterId: text('reporter_id')
      .notNull()
      .references(() => users.id),
    /** What it is about: a member, listing, plan, event, message, review, or nothing. */
    target: jsonb('target').$type<ReportTarget>().notNull(),
    /** The member it is about. None for a general report. */
    subjectId: text('subject_id').references(() => users.id),
    category: reportCategory('category').notNull(),
    details: text('details').notNull(),
    pictures: text('pictures').array(),
    urgent: boolean('urgent').notNull(),
    status: reportStatus('status').notNull(),
    outcome: reportOutcome('outcome'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    /** The staff member working the case (admin console). */
    assignedTo: text('assigned_to'),
    /** Marked a safety incident: the stay does not count as a safe one. */
    incident: boolean('incident').notNull().default(false),
  },
  (t) => [
    index('reports_status').on(t.status, t.createdAt),
    index('reports_reporter').on(t.reporterId),
    index('reports_subject').on(t.subjectId),
  ],
);

export const appealAbout = pgEnum('appeal_about', [
  'onHold',
  'banned',
  'listing',
  'event',
  'plan',
  'review',
]);
export const appealDecision = pgEnum('appeal_decision', ['lift', 'warning', 'keep']);

/** She appeals her hold or ban, a rejected listing, event or plan, or a removed review. */
export const appeals = pgTable(
  'appeals',
  {
    id: id(),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id),
    about: appealAbout('about').notNull(),
    /** The listing, event, plan or review, for those appeals. */
    subjectId: text('subject_id'),
    text: text('text').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    /** A staff member other than the one who made the first decision. */
    decision: appealDecision('decision'),
    decidedBy: text('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
  },
  (t) => [index('appeals_member').on(t.memberId)],
);

// ----- Admin console (Stage 1.8): its own records -------------------------------------

export const staffRole = pgEnum('staff_role', ['moderator', 'supervisor', 'owner']);

/**
 * Who works the safety desk. The id is her account when she has one; a rota entry
 * may have none yet, so there is no foreign key.
 */
export const staff = pgTable('staff', {
  id: text('id').primaryKey(),
  /** As colleagues see her: first name and initial. */
  name: text('name').notNull(),
  role: staffRole('role').notNull(),
  /** Her usual end of day, "HH:MM". Who is on duty comes from `staff_shifts`. */
  dutyUntil: text('duty_until').notNull(),
  /** When she left the staff. The row stays, so old decisions still show her name. */
  leftAt: timestamp('left_at', { withTimezone: true }),
});

/**
 * What an owner changed on the Roles page. Only what differs from the recommended setting
 * (src/lib/role-permissions.ts) has a row, so a new permission needs no data.
 */
export const rolePermissions = pgTable(
  'role_permissions',
  {
    role: text('role').$type<PermissionChange['role']>().notNull(),
    permission: text('permission').$type<PermissionChange['permission']>().notNull(),
    allowed: boolean('allowed').notNull(),
  },
  (t) => [primaryKey({ columns: [t.role, t.permission] })],
);

/** Hours each staff member is on duty, planned by an admin. One person's never overlap. */
export const staffShifts = pgTable(
  'staff_shifts',
  {
    id: text('id').primaryKey(),
    staffId: text('staff_id')
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    addedBy: text('added_by').notNull(),
  },
  (t) => [
    index('staff_shifts_staff').on(t.staffId, t.endsAt),
    check('staff_shifts_order', sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

/** Each line of a report's action chain. */
/** Steps in a report's action chain (src/types/admin.ts). */
export const caseEventKind = pgEnum('case_event_kind', CASE_EVENT_KINDS);

export const caseEvents = pgTable(
  'case_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    reportId: text('report_id')
      .notNull()
      .references(() => reports.id, { onDelete: 'cascade' }),
    at: timestamp('at', { withTimezone: true }).notNull(),
    kind: caseEventKind('kind').notNull(),
    /** Staff id; none for what the system did. */
    by: text('by'),
    detail: text('detail'),
  },
  (t) => [index('case_events_report').on(t.reportId, t.id)],
);

export const decisionKind = pgEnum('decision_kind', ['hold', 'ban']);

/** A hold or ban on an account, while it lasts. Its history is in the audit log. */
export const accountDecisions = pgTable(
  'account_decisions',
  {
    memberId: text('member_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: decisionKind('kind').notNull(),
    /** Staff id, or "system". */
    by: text('by').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    reason: text('reason').notNull(),
    until: timestamp('until', { withTimezone: true }),
    message: text('message'),
    hideContent: boolean('hide_content').notNull().default(false),
    blockIdentity: boolean('block_identity').notNull().default(false),
    caseRef: text('case_ref'),
  },
  (t) => [primaryKey({ columns: [t.memberId, t.kind] })],
);

export const staffRequestKind = pgEnum('staff_request_kind', STAFF_REQUEST_KINDS);
export const staffRequestStatus = pgEnum('staff_request_status', [
  'waiting',
  'approved',
  'refused',
]);

/** What moderators asked an admin to do: a 30-day hold, a ban, or a look at a case. */
export const staffRequests = pgTable(
  'staff_requests',
  {
    id: text('id').primaryKey(),
    kind: staffRequestKind('kind').notNull(),
    memberId: text('member_id').references(() => users.id, { onDelete: 'cascade' }),
    reportId: text('report_id').references(() => reports.id, { onDelete: 'cascade' }),
    reason: text('reason'),
    note: text('note').notNull(),
    /** Staff id. */
    by: text('by').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    status: staffRequestStatus('status').notNull().default('waiting'),
    answeredBy: text('answered_by'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    answer: text('answer'),
  },
  (t) => [index('staff_requests_status').on(t.status, t.at)],
);

/**
 * Emails and phone numbers that may not sign up again: a banned account that was then
 * deleted. Only a keyed hash is kept, so the list cannot be read back as contacts.
 */
export const blockedContacts = pgTable('blocked_contacts', {
  hash: text('hash').primaryKey(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
});

/** Warnings sent to an account. */
export const warnings = pgTable(
  'warnings',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    text: text('text').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('warnings_member').on(t.memberId)],
);

export const noticeKind = pgEnum('notice_kind', NOTICE_KINDS);
export const noticeSubject = pgEnum('notice_subject', NOTICE_SUBJECTS);

/**
 * "Messages from Maskan" in her account: warnings, holds, what staff wrote to her and what
 * they did to her trips and events. `by` and `report_id` are for staff and never shown to her.
 */
export const notices = pgTable(
  'notices',
  {
    /** Keeps the order of two written at the same moment. */
    n: bigserial('n', { mode: 'number' }).notNull(),
    id: text('id').primaryKey(),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: noticeKind('kind').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    /** Staff id, or "system". */
    by: text('by').notNull(),
    text: text('text'),
    title: text('title'),
    subjectKind: noticeSubject('subject_kind'),
    subjectId: text('subject_id'),
    until: timestamp('until', { withTimezone: true }),
    reportId: text('report_id').references(() => reports.id, { onDelete: 'set null' }),
    readAt: timestamp('read_at', { withTimezone: true }),
  },
  (t) => [index('notices_member').on(t.memberId, t.at), index('notices_report').on(t.reportId)],
);

/** News from Maskan to many members at once. A withdrawn one stays, for the staff's record. */
export const announcements = pgTable(
  'announcements',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    audience: text('audience').$type<Audience>().notNull(),
    /** Also on Home until she closes it. */
    important: boolean('important').notNull(),
    /** Staff id. Never shown to members. */
    by: text('by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
    withdrawnBy: text('withdrawn_by'),
  },
  (t) => [index('announcements_starts').on(t.startsAt)],
);

/** Which news she opened or closed. */
export const announcementReads = pgTable(
  'announcement_reads',
  {
    announcementId: text('announcement_id')
      .notNull()
      .references(() => announcements.id, { onDelete: 'cascade' }),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    readAt: timestamp('read_at', { withTimezone: true }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.announcementId, t.memberId] }),
    index('announcement_reads_member').on(t.memberId),
  ],
);

export const idDocument = pgEnum('id_document', ['passport', 'idCard']);
export const idCheckReason = pgEnum('id_check_reason', [
  'faceMatch',
  'unreadable',
  'nameDiffers',
  'expired',
  // No ID service yet (D-6): a moderator compares her ID photo and selfie herself.
  'person',
]);
export const idCheckStatus = pgEnum('id_check_status', [
  'waiting',
  'approved',
  'rejected',
  'newSelfie',
]);
export const idRejectReason = pgEnum('id_reject_reason', [
  'face',
  'unreadable',
  'expired',
  'man',
  'other',
]);

/**
 * ID checks the system could not decide alone. The vendor's scores only, never the images;
 * until there is a vendor (D-6) every check is a person's, with no scores, and her ID photo
 * and selfie are kept in private storage until 30 days after the decision (D-38).
 */
export const idChecks = pgTable(
  'id_checks',
  {
    id: text('id').primaryKey(),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    country: text('country'),
    document: idDocument('document'),
    reason: idCheckReason('reason').notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull(),
    faceMatch: integer('face_match'),
    liveness: boolean('liveness'),
    documentReal: boolean('document_real'),
    expires: date('expires'),
    nameMatches: boolean('name_matches'),
    age: integer('age'),
    status: idCheckStatus('status').notNull().default('waiting'),
    rejections: integer('rejections').notNull().default(0),
    decidedBy: text('decided_by'),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    rejectReason: idRejectReason('reject_reason'),
    message: text('message'),
    note: text('note'),
    /** Her request for a second review; a different moderator decides it. */
    appeal: text('appeal'),
    /** Who made the decision she appealed. */
    firstDecidedBy: text('first_decided_by'),
    /** When her ID photo and selfie were deleted from storage. */
    photosRemovedAt: timestamp('photos_removed_at', { withTimezone: true }),
  },
  (t) => [index('id_checks_status').on(t.status, t.submittedAt)],
);

export const disputeStatus = pgEnum('dispute_status', ['open', 'decided']);
export const disputeOutcome = pgEnum('dispute_outcome', [
  'noRuleBroken',
  'hostBroke',
  'guestBroke',
]);

/** A guest or host disagrees about a stay. Money is never on Maskan: we record, not refund. */
export const disputes = pgTable(
  'disputes',
  {
    id: text('id').primaryKey(),
    stayId: text('stay_id')
      .notNull()
      .references(() => bookingRequests.id, { onDelete: 'cascade' }),
    openedBy: text('opened_by')
      .notNull()
      .references(() => users.id),
    openedAt: timestamp('opened_at', { withTimezone: true }).notNull(),
    guestSays: text('guest_says').notNull(),
    hostSays: text('host_says').notNull(),
    status: disputeStatus('status').notNull().default('open'),
    outcome: disputeOutcome('outcome'),
    incident: boolean('incident'),
    recheckListing: boolean('recheck_listing'),
    message: text('message'),
    decidedBy: text('decided_by'),
  },
  (t) => [index('disputes_stay').on(t.stayId)],
);

/** The moderation settings: one row. */
export const moderationRules = pgTable(
  'moderation_rules',
  {
    id: integer('id').primaryKey().default(1),
    /** Words and phrases that send a message to a person. */
    triggerWords: text('trigger_words')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    reviewAbove: doublePrecision('review_above').notNull(),
    /** None: never pause the sender. */
    pauseAbove: doublePrecision('pause_above'),
  },
  (t) => [check('moderation_rules_one', sql`${t.id} = 1`)],
);

/** Phrases that never flag a message, with who added them. */
export const neverFlag = pgTable('never_flag', {
  phrase: text('phrase').primaryKey(),
  by: text('by').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull(),
});

/** Notes only staff can read, about a member. */
export const staffNotes = pgTable(
  'staff_notes',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    memberId: text('member_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    by: text('by').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    text: text('text').notNull(),
  },
  (t) => [index('staff_notes_member').on(t.memberId, t.at)],
);

/** Flagged messages a moderator looked at and found fine. */
export const clearedFlags = pgTable('cleared_flags', {
  messageId: text('message_id')
    .primaryKey()
    .references(() => messages.id, { onDelete: 'cascade' }),
  by: text('by').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
});

/** Travel plans staff took down after they were live; the row goes when it is restored. */
export const takenDownPlans = pgTable('taken_down_plans', {
  planId: text('plan_id')
    .primaryKey()
    .references(() => travelPlans.id, { onDelete: 'cascade' }),
  by: text('by').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  /** What she reads. Empty for plans taken down before a reason was asked. */
  reason: text('reason').notNull().default(''),
});

/** Events staff took down, the same way. */
export const takenDownEvents = pgTable('taken_down_events', {
  eventId: text('event_id')
    .primaryKey()
    .references(() => events.id, { onDelete: 'cascade' }),
  by: text('by').notNull(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  reason: text('reason').notNull().default(''),
});

/** Everything the audit log records (src/types/admin.ts). */
export const auditAction = pgEnum('audit_action', AUDIT_ACTIONS);

/**
 * Every staff action. Append only: migration 0009 adds a trigger that refuses any
 * UPDATE or DELETE, so not even the app can change the record. No foreign keys, so an
 * entry outlives whoever it names.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    at: timestamp('at', { withTimezone: true }).notNull(),
    staffId: text('staff_id').notNull(),
    action: auditAction('action').notNull(),
    /** Who or what it was about, as written at the time. */
    about: text('about').notNull(),
    reason: text('reason'),
    /** What it was about, to open it. None for older entries: nothing here is rewritten. */
    linkKind: text('link_kind').$type<AuditLink['kind']>(),
    linkId: text('link_id'),
  },
  (t) => [index('audit_log_at').on(t.at)],
);

/** A staff member chose to read a chat (logged): open to her until `until`. */
export const chatReads = pgTable(
  'chat_reads',
  {
    staffId: text('staff_id').notNull(),
    threadId: text('thread_id')
      .notNull()
      .references(() => threads.id, { onDelete: 'cascade' }),
    until: timestamp('until', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.threadId] })],
);

export const idLookKind = pgEnum('id_look_kind', ['id', 'selfie']);

/** A staff member chose to see an ID check's photo (logged). */
export const idLooks = pgTable(
  'id_looks',
  {
    staffId: text('staff_id').notNull(),
    checkId: text('check_id')
      .notNull()
      .references(() => idChecks.id, { onDelete: 'cascade' }),
    what: idLookKind('what').notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.staffId, t.checkId, t.what] })],
);
