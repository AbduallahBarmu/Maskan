# Maskan — Product & Engineering Spec

Maskan (مَسْكَن) is a mobile platform for Muslim women: safe stays hosted by verified women, plus community events. Travelers book stays, hosts open their homes, organizers run events.

This document is the single source of truth for scope, data model, API, and build order. Read it with `design/flows.md` (screen-by-screen behaviour) and `CLAUDE.md` (coding conventions and design tokens).

**Status:** greenfield. Nothing is built yet. The design is complete for the screens listed in §13; everything else is a placeholder.

---

## 1. Product principles

These shape technical decisions, not just copy. Keep them in mind when something is ambiguous.

1. **Women only.** Every account is a woman. Verification and trust features are the product, not a nice-to-have.
2. **Privacy by default.** No profile photos in the UI — initials only. Exact addresses hidden until a booking is confirmed. Photos visible only to verified sisters.
3. **Hospitality over commerce.** Hosting as *sadaqah* (free, earning hospitality credits) is a first-class option, not an edge case.
4. **Calm, warm tone.** Copy says "sisters", uses she/her, and never reads like a generic marketplace.
5. **No payments at request time.** A booking request is an intent. *You won't be charged until [host] accepts.*

---

## 2. Roles

A user holds one or more roles. Role decides the fourth tab in the bottom bar.

| Role | Gains | Fourth tab |
|---|---|---|
| `TRAVELER` | default on signup | Bookings |
| `HOST` | completes Become a Host + ID verification | Dashboard |
| `ORGANIZER` | chosen at signup or applied for later | Hub |
| `ADMIN` | granted internally | Admin (replaces Search; four tabs total) |

A traveler who becomes a host keeps both roles. The tab bar reads the **active role** from the session; dual-role users can switch.

---

## 3. Tech stack

### Backend — NestJS

| Concern | Choice |
|---|---|
| Framework | NestJS 10+, TypeScript strict |
| Database | PostgreSQL 16 |
| ORM | Prisma |
| Auth | JWT access (15 min) + refresh (30 d, rotated), argon2 password hashing |
| Validation | `class-validator` + `class-transformer`, global `ValidationPipe` with whitelist |
| Realtime | Socket.IO gateway (`@nestjs/websockets`) for chat |
| Jobs / queues | BullMQ + Redis (emails, image processing, booking expiry) |
| Mail | Nodemailer in dev (Mailhog), Resend or Postmark in production |
| Storage | S3-compatible (Cloudflare R2 or AWS S3), presigned uploads |
| Docs | Swagger via `@nestjs/swagger` at `/docs` |
| Config | `@nestjs/config` + zod-validated env schema |
| Tests | Jest unit, Supertest e2e against a test database |

### Frontend — React Native (Expo)

| Concern | Choice |
|---|---|
| Runtime | Expo SDK (managed), TypeScript strict |
| Navigation | Expo Router (file-based, typed routes) |
| Server state | TanStack Query |
| Client state | Zustand (session, active role, search filters) |
| Forms | react-hook-form + zod (schemas shared with the backend) |
| Icons / pattern | react-native-svg |
| Storage | expo-secure-store (tokens), AsyncStorage (prefs) |
| i18n | i18next + react-i18next, EN + AR with RTL |
| Fonts | expo-font — Cormorant Garamond (display), Amiri (Arabic), system sans (body) |
| Realtime | socket.io-client |
| Push | expo-notifications |

**No UI kit.** Components are hand-built from the design system file.

### Repository

A monorepo keeps types shared between the two sides:

```
maskan/
  apps/
    api/        # NestJS
    mobile/     # Expo
  packages/
    shared/     # zod schemas, DTO types, enums, constants
  design/       # the 9 HTML design files + flows.md
  SPEC.md
  CLAUDE.md
```

Use npm workspaces. `packages/shared` is the contract: every enum (`BookingStatus`, `Role`, `ListingStatus`) and every request/response zod schema lives there and is imported by both apps. Changing an API shape in one place updates both.

---

## 4. Data model

Prisma schema, grouped by domain. Every table has `id` (cuid), `createdAt`, `updatedAt`.

### Identity

**User** — `email` (unique), `passwordHash`, `fullName`, `nationality`, `bio` (≤160), `languages` (string[]), `roles` (Role[]), `activeRole`, `emailVerifiedAt`, `idVerificationStatus` (`NOT_STARTED | PENDING | VERIFIED | REJECTED`), `photoUrl` (nullable, shown only to verified users), `memberSince`, `hospitalityCredits` (int), `status` (`ACTIVE | SUSPENDED | DELETED`), `pushTokens` (string[]).

Derived, never stored: `initials` (first letters of the first two name words).

**EmailVerification** — `userId`, `codeHash` (6 digits), `expiresAt` (10 min), `attempts`, `consumedAt`.
**RefreshToken** — `userId`, `tokenHash`, `expiresAt`, `revokedAt`, `deviceInfo`.
**IdVerification** — `userId`, `frontIdKey`, `selfieKey`, `status`, `reviewedBy`, `reviewedAt`, `rejectionReason`. Images are deleted after review.

### Stays

**Listing** — `hostId`, `title`, `description`, `roomType` (`ENTIRE_HOME | PRIVATE_ROOM | SHARED_ROOM`), `maxGuests`, `city`, `neighbourhood`, `addressLine` (**never returned to a traveler until a booking is confirmed**), `lat`, `lng`, `approxLat`, `approxLng` (jittered ~500m, used for the public map), `amenities` (Amenity[]), `pricePerNight` (int, minor units), `currency` (default GBP), `isSadaqah` (bool), `cleaningFee` (default 1500), `status` (`DRAFT | PENDING_REVIEW | ACTIVE | PAUSED | REMOVED`), `ratingAvg`, `reviewCount`, `womenOnly` (always true), `houseRules`.

**ListingPhoto** — `listingId`, `storageKey`, `position`, `isCover`. Max 6.

Amenity enum: `WIFI, PRAYER_SPACE, HALAL_KITCHEN, TRANSPORT_NEARBY, AIRPORT_PICKUP, KITCHEN, PARKING, AC, WASHER, WORKSPACE`.

**SavedListing** — `userId`, `listingId`, unique together.

### Bookings

**Booking** — `ref` (`MSK-####`, unique), `listingId`, `travelerId`, `hostId`, `checkIn` (date), `checkOut` (date), `guests`, `messageToHost`, `status` (`PENDING | CONFIRMED | COMPLETED | CANCELLED | DECLINED`), `nightlyRate`, `nights`, `subtotal`, `cleaningFee`, `total`, `currency`, `isSadaqah`, `cancellationPolicy` (`FLEXIBLE`), `respondedAt`, `cancelledAt`, `cancelledBy`, `refundAmount`, `declineReason`.

Status transitions — enforce these in a service, never let a controller set status directly:

```
PENDING   → CONFIRMED (host accepts)
PENDING   → DECLINED  (host declines)
PENDING   → CANCELLED (traveler withdraws; "Cancel request")
CONFIRMED → CANCELLED (either party, refund per policy)
CONFIRMED → COMPLETED (job, the day after checkOut)
```

Rules:
- A pending request expires after 48h if the host doesn't respond (BullMQ job → `DECLINED`, reason `EXPIRED`).
- Accepting a booking auto-declines other pending requests that overlap the same dates on that listing.
- `addressLine` and any exact coordinates are exposed only when `status === CONFIRMED` and only to the traveler.
- Sadaqah bookings: `total = 0`, and on `COMPLETED` the host is credited `20 × nights` hospitality credits.
- Flexible policy: full refund if cancelled >48h before check-in; otherwise the first night is non-refundable.

**Availability** — `listingId`, `date`, `isBlocked`, `priceOverride`. Confirmed bookings block their date range.

**Review** — `bookingId` (unique), `authorId`, `listingId`, `hostId`, `rating` (1–5), `text`. Only after `COMPLETED`, within 14 days. Writing a review recomputes `Listing.ratingAvg`.

### Messaging

**Conversation** — `participantIds` (exactly 2), `contextType` (`BOOKING | EVENT | NONE`), `contextId`, `lastMessageAt`. Unique per (participants, context).
**Message** — `conversationId`, `senderId`, `body`, `attachmentKey`, `readAt`, `deliveredAt`.
**ConversationParticipant** — `conversationId`, `userId`, `lastReadAt`, `unreadCount`.

### Community

**Event** — `organizerId`, `type` (`HALAQA | WALK | IFTAR | RETREAT | WORKSHOP | OTHER`), `title`, `description`, `city`, `venue`, `startsAt`, `endsAt`, `capacity`, `price` (0 = free), `coverKey`, `status` (`DRAFT | PENDING_REVIEW | LIVE | COMPLETED | CANCELLED`).
**EventRegistration** — `eventId`, `userId`, `status` (`REGISTERED | CANCELLED | WAITLIST`), `checkedInAt`. Unique per (event, user).
**Community** — `organizerId`, `name`, `category`, `description`, `city`.
**CommunityMember** — `communityId`, `userId`, `role` (`MEMBER | MODERATOR`).

### Platform

**Notification** — `userId`, `type`, `title`, `body`, `data` (json), `readAt`.
**CreditLedger** — `userId`, `delta`, `reason`, `bookingId`.
**Report** — `reporterId`, `targetType` (`LISTING | USER | EVENT | MESSAGE`), `targetId`, `reason`, `notes`, `status`.
**AuditLog** — `actorId`, `action`, `targetType`, `targetId`, `meta`. Write one for every admin action and every booking status change.

---

## 5. API surface

REST, versioned at `/api/v1`. JSON only. Auth via `Authorization: Bearer <access>`. Errors use RFC 7807 shape: `{ type, title, status, detail, errors? }`.

Lists are cursor-paginated: `?cursor=&limit=` → `{ data: [], nextCursor }`.

### Auth
```
POST   /auth/register              { fullName, email, password, nationality }
POST   /auth/verify-email          { email, code }
POST   /auth/resend-code           { email }
POST   /auth/select-role           { role }                 (auth)
POST   /auth/login                 { email, password }
POST   /auth/refresh               { refreshToken }
POST   /auth/logout                (auth)
POST   /auth/forgot-password       { email }
POST   /auth/reset-password        { token, password }
GET    /auth/session               (auth) → user + roles + activeRole
POST   /auth/active-role           { role }                 (auth)
```

### Users
```
GET    /users/me                   (auth)
PATCH  /users/me                   { fullName?, bio?, nationality?, languages? }
POST   /users/me/photo             → presigned upload
GET    /users/:id                  public profile (initials, bio, role badges, stats)
POST   /users/me/become-host       { hostType, hostingStyle, lifestyle }
POST   /users/me/id-verification   { frontIdKey, selfieKey }
GET    /users/me/credits           ledger + balance
PATCH  /users/me/preferences       { language, notificationsEnabled }
```

### Listings & search
```
GET    /listings                   ?city&minPrice&maxPrice&amenities&guests&checkIn&checkOut&sort&cursor
GET    /listings/:id               (address omitted unless a confirmed booking exists)
GET    /listings/:id/availability  ?from&to
GET    /listings/:id/reviews
GET    /cities                     popular cities + listing counts
POST   /listings                   (host) create draft
PATCH  /listings/:id               (host, owner)
POST   /listings/:id/photos        presigned upload
DELETE /listings/:id/photos/:photoId
POST   /listings/:id/publish       DRAFT → PENDING_REVIEW/ACTIVE
POST   /listings/:id/pause
GET    /host/listings              (host) own listings incl. drafts
POST   /listings/:id/save          wishlist toggle
GET    /users/me/saved
```

### Bookings
```
POST   /bookings                   { listingId, checkIn, checkOut, guests, message }
GET    /bookings                   ?role=traveler|host&status=&cursor
GET    /bookings/:id
POST   /bookings/:id/accept        (host)
POST   /bookings/:id/decline       (host) { reason? }
POST   /bookings/:id/cancel        (either) → computes refund
GET    /bookings/:id/refund-quote  what a cancellation would return
POST   /bookings/:id/review        { rating, text }
```

### Messaging
```
GET    /conversations              ?q= (search filters the list)
POST   /conversations              { recipientId, contextType, contextId }
GET    /conversations/:id/messages ?cursor
POST   /conversations/:id/messages { body, attachmentKey? }
POST   /conversations/:id/read
```
WebSocket `/ws` — client emits `message:send`, `typing:start|stop`; server emits `message:new`, `message:read`, `typing`, `presence`.

### Events & communities
```
GET    /events                     ?city&from&type&cursor
GET    /events/:id
POST   /events/:id/register
DELETE /events/:id/register
POST   /events                     (organizer)
PATCH  /events/:id
POST   /events/:id/cancel
POST   /events/:id/duplicate
GET    /events/:id/attendees       (organizer)
POST   /events/:id/attendees/:userId/check-in
GET    /events/:id/attendees/export (organizer) CSV
POST   /events/:id/broadcast       (organizer) message all attendees
GET    /organizer/overview         stats for the hub
GET    /communities  POST /communities  PATCH /communities/:id
POST   /communities/:id/join
```

### Platform
```
GET    /notifications   POST /notifications/:id/read   POST /notifications/read-all
POST   /uploads/presign            { kind, contentType } → { url, key }
POST   /reports
GET    /admin/verifications  POST /admin/verifications/:id/approve|reject   (admin)
GET    /admin/listings/pending  POST /admin/listings/:id/approve|reject     (admin)
GET    /admin/reports  POST /admin/users/:id/suspend                        (admin)
GET    /health
```

### Cross-cutting backend rules

- **Guards:** `JwtAuthGuard` global (opt out with `@Public()`), `RolesGuard` with `@Roles('HOST')`, plus ownership checks inside services — never trust an id from the client.
- **Rate limits:** `@nestjs/throttler` — 5/min on login, register, resend-code, forgot-password; 60/min elsewhere.
- **Money** is stored as integer minor units. Never floats. All price math happens on the server; the client only displays what the server returns.
- **Dates** are ISO 8601 UTC. Stay dates are calendar dates (no time), nights = `checkOut − checkIn`.
- **Idempotency:** `POST /bookings` accepts an `Idempotency-Key` header.
- **Soft delete** users and listings; never hard-delete anything with bookings attached.

---

## 6. Frontend architecture

```
apps/mobile/
  app/                       # routes only, thin
    (auth)/  splash, login, register/[step]
    (tabs)/  _layout.tsx (role-aware), home, search, inbox, bookings|dashboard|hub, profile
    listing/[id].tsx
    booking/new.tsx, booking/[id].tsx, booking/sent.tsx
    chat/[id].tsx
    host/listings.tsx, host/listing/new/[step].tsx
    organizer/event/[id].tsx
    profile/edit.tsx, profile/become-host.tsx
    dev/components.tsx       # the living design-system page
  src/
    components/              # shared UI, built once
    features/<domain>/       # screen-specific pieces
    theme/                   # tokens, typography, shadows, pattern
    icons/
    api/                     # client, hooks, mock layer
    store/
    i18n/
    utils/
```

- Screens are thin: data wiring + layout. Visual pieces live in `components/` or `features/`.
- All server access goes through TanStack Query hooks in `src/api/`. No `fetch` in a screen.
- Every list screen implements three states: skeleton, empty, error-with-retry.
- Design tokens are the only source of colour, spacing, and radius values. See `CLAUDE.md` for the full table.
- All strings go through i18n keys.

---

## 7. Design system reference

Full tables in `CLAUDE.md`. The essentials:

**Colour** — sage `#9BA17F`, deep sage `#6E7454` (active), peach `#E8A055` (CTA), cream `#F5F3EE` (surface), tan `#D4C4B0`, soft blue `#A8C5D6`, brown `#8B6F47`, beige `#E6DDD0` (borders), ink `#3B2F22` (text), muted `#A8977F` (inactive).

**Type** — Cormorant 600 for display (34/36) and titles (22/26); system sans for body (16/23) and captions (13/18); Amiri for Arabic. Inputs always 16px.

**Shape** — screen margin 16, card radius 28, input radius 18, sheet top 32, buttons full pill, button/input height 52, min touch 44, nav bar 56, tab bar 49 + 34 safe area. One soft shadow: `0 1px 3px rgba(59,47,34,.12)`.

**Status pills** — Pending peach, Confirmed sage, Completed blue, Cancelled red, Declined outlined red. Declined must never read as Cancelled.

**Avatars** — initials only, no photos. Host = deep sage, Organizer = peach, Traveler = brown, Admin = ink.

**Pattern** — eight-point star lattice, 60px tile, deep sage at 4% opacity, behind empty states and OTP screens.

---

# 8. Build plan

Eleven stages. Each one ends with something you can open and use. Finish a stage, run both apps, commit, then clear the Claude Code context before the next.

A stage is done when its acceptance criteria pass, `typecheck` and `lint` are clean on both apps, and the screens match the design.

**Stages 0–6 are the MVP**: a working stay marketplace. Stages 7–11 complete the app.

---

## Stage 0 — Foundations

*No features. Get both apps running and talking.*

**Backend:** NestJS app, Prisma + Postgres via Docker Compose, env validation with zod, global validation pipe, exception filter with the RFC 7807 shape, Swagger at `/docs`, `GET /health`, Jest + Supertest wired up.

**Mobile:** Expo + TypeScript, Expo Router, folder structure, ESLint + Prettier, fonts loading, safe-area provider, API client pointing at the local backend.

**Shared:** `packages/shared` with enums and the first zod schemas. npm workspaces configured.

**Done when:** `docker compose up`, `npm run dev:api`, `npm run dev:mobile` all work, and the app shows a cream screen displaying the result of `GET /health`.

---

## Stage 1 — Design system

*The whole visual language, before any screen.*

Tokens file, typography helpers, the Islamic pattern component, every icon as an SVG component, and every shared component with all its states: Button (primary/secondary/ghost/disabled/pressed), IconButton (three variants), TextField, PickerSheet, Stepper, Chip, Toggle, Slider, Card, ListingCard, EventCard, BookingCard, StatusPill (28 + 22px), Avatar (5 sizes, 4 role colours), BottomSheet, TopBar, TabBar, EmptyState, Skeleton, OtpInput, Keypad.

Build `/dev/components` rendering all of it — your own copy of the design-system page. Keep it for the project's life.

**Done when:** `/dev/components` looks like `Maskan_Mobile_Design_System_dc.html` on both platforms.

> This stage feels slow and is the one people skip. Don't. Every screen after it becomes assembly instead of design, and it's what keeps twelve screens visually consistent.

---

## Stage 2 — Navigation shell

Role-aware tab layout with all four tab sets, top bar with three slots, session store (user, roles, activeRole), a placeholder screen at every route in `flows.md`, and a dev-only role switcher.

**Done when:** you can reach every screen in the app, each showing its title and the correct tab bar for the selected role.

---

## Stage 3 — Auth, end to end

**Backend:** Users and Auth modules. Register → email verification code → login → refresh rotation → logout. Argon2 hashing, JWT strategy, `@Public()` decorator, throttling on auth routes, verification emails through BullMQ (Mailhog in dev). `GET /auth/session`. Seed script with test users for every role.

**Mobile:** Splash with session check, Login, Register (details → verify → role), nationality picker sheet, OTP keypad with resend countdown, zod validation, secure token storage, auto-refresh on 401, and routing to the right tab bar by role.

**Done when:** you can register a new account, receive the code in Mailhog, verify, choose a role, be dropped on the matching home, kill the app, reopen it, and still be signed in.

---

## Stage 4 — Listings and search (read-only)

**Backend:** Listings module with search filters (city, price, amenities, guests, dates), sorting, cursor pagination, popular cities with counts, listing detail with **address withheld**, reviews list. Seed 20+ realistic listings across Istanbul, Cairo, Makkah, and Kuala Lumpur, including sadaqah ones.

**Mobile:** Home (cities, featured stays, events strip), Search results (chips, sort, filter badge count), Filter sheet (price range, city, toggles), Listing detail (gallery, host card, amenities, expandable about, reviews, sticky booking bar). Skeletons and empty states go in here.

**Done when:** you can browse from Home into search, filter down to a city under £100 with a prayer space, open a listing, and see no street address anywhere in the response.

---

## Stage 5 — Booking requests

**Backend:** Bookings module. Create request with server-side price calculation and availability check, list by role and status, detail, accept, decline, cancel with refund quote. Status transitions in a dedicated service with guards. Overlap auto-decline on accept. BullMQ jobs for 48h expiry and for `COMPLETED` the day after checkout. Audit log on every transition.

**Mobile:** Request booking (calendar range picker, guests stepper, message, server-computed price breakdown), Request sent confirmation, My bookings with five filter tabs and per-status actions, Booking details with the full price breakdown and cancellation policy, cancel confirmation sheet.

**Done when:** a traveler sends a request, it appears as Pending with a `MSK-####` ref, the traveler can withdraw it, and double-booking the same dates is rejected by the API.

---

## Stage 6 — Host: dashboard and listing creation

**Backend:** Host endpoints — own listings including drafts, create/update/publish, presigned photo upload, accept/decline wired to notifications. Credit ledger for sadaqah stays.

**Mobile:** Host dashboard (stats, listings, request cards with accept/decline/undo), My Listings, the 5-step New Listing form (basics → location → amenities → photos → pricing) with the live fee breakdown and the sadaqah option, and image upload from camera or gallery.

**Done when:** a host creates and publishes a listing, a traveler finds it in search and requests it, the host accepts, and the booking shows Confirmed on both sides — with the address now visible to the traveler.

**🎯 MVP complete.** The core loop works end to end. Everything after this adds reach.

---

## Stage 7 — Messaging

**Backend:** Conversations and Messages modules, Socket.IO gateway with JWT handshake auth, unread counts, read receipts, conversation search, auto-created conversation when a booking request is sent.

**Mobile:** Inbox (search filtering, unread badges, context lines), Conversation (pinned booking context card, day separators, bubbles, read ticks, typing indicator, composer), tab badge, and every "Message host / Message guest / Message all" entry point wired up.

**Done when:** two simulators exchange messages in real time, unread counts clear on open, and the Inbox tab badge updates live.

---

## Stage 8 — Profile, verification, becoming a host

**Backend:** Profile update, presigned photo upload, become-host application, ID verification submission with images deleted after review, admin approve/reject endpoints, role granting.

**Mobile:** Profile (stats, role chips, menu rows, language toggle, notifications toggle, sign out), Edit profile (bio counter, languages multi-select, ID verification states), Become a Host (host type, hosting style, lifestyle checkboxes, ID capture, submit for review).

**Done when:** a traveler completes Become a Host, an admin approves the verification, and the user's tab bar swaps Bookings for Dashboard without reinstalling.

---

## Stage 9 — Events and organizer hub

**Backend:** Events and Communities modules, registration with capacity and waitlist, check-in, attendee export, broadcast to attendees, organizer stats.

**Mobile:** Organizer hub (stats, events, communities), Event detail for organizers (attendees, check-in, more menu: share / duplicate / export), Create Event, New Community, Manage Community, and the traveler-facing Event detail reached from Home.

**Done when:** an organizer creates an event, a traveler registers from Home, the organizer sees her in the attendee list and checks her in.

---

## Stage 10 — Reviews, wishlist, notifications, credits

**Backend:** Reviews with the eligibility window and rating recomputation, saved listings, notifications with push via Expo, credit ledger display, reports.

**Mobile:** Leave a review, full reviews list, Saved listings, My reviews, Notifications screen, hospitality credits view, Report listing / Report a problem, Help & support, Settings, Forgot password.

These are the screens listed as "not yet designed" in `flows.md` — build them from the design system, and replace them when designs arrive.

**Done when:** every button in the app leads to a real screen, and a completed stay prompts a review.

---

## Stage 11 — Arabic, admin, and launch readiness

**Backend:** Admin module (verification queue, listing moderation, reports, user suspension), structured logging, Sentry, DB indexes reviewed, backups, rate limits tuned, CI running tests and migrations.

**Mobile:** Arabic translation with RTL layout, accessibility labels and dynamic type, error boundaries, offline handling, app icon and splash, EAS build profiles, store listings, a real-device pass on both platforms.

**Done when:** the app works end to end in Arabic with RTL, and a release build runs on a physical iPhone and Android phone.

---

## 9. Testing expectations per stage

- **Backend:** unit tests for every service with business rules (pricing, status transitions, refunds, availability, credits). E2E tests for each stage's happy path plus its main rejection (double-booking, wrong role, expired token).
- **Mobile:** no broad test suite early. Do add tests for pure logic — price formatting, date-range math, initials, refund display.
- Every stage gets a manual pass on both iOS and Android before the commit.

---

## 10. Security and privacy requirements

1. Addresses and exact coordinates are released only to the traveler on a `CONFIRMED` booking. Public endpoints return the jittered approximate location.
2. ID images are write-only to the admin review queue and are deleted once reviewed. They never appear in any list endpoint.
3. Profile photos are returned only to verified users; everyone else gets initials.
4. Passwords: argon2id. Never log tokens, codes, or password fields.
5. Refresh tokens are rotated on use and revoked on logout; reuse of a revoked token revokes the whole family.
6. Ownership is checked server-side on every mutation. Never trust a client-supplied `hostId` or `userId`.
7. Uploads: presigned, content-type allowlist, size cap, strip EXIF (including GPS) on processing.
8. Reports and suspensions are logged to the audit trail with the acting admin.
9. GDPR: account deletion anonymises the user and keeps booking financial records.

---

## 11. Environment variables

**API:** `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_TTL`, `JWT_REFRESH_TTL`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `MAIL_FROM`, `MAIL_URL`, `APP_URL`, `PORT`, `NODE_ENV`, `SENTRY_DSN`.

**Mobile:** `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_WS_URL`, `EXPO_PUBLIC_SENTRY_DSN`.

Validate both with zod at startup and fail loudly on a missing variable.

---

## 12. Out of scope for v1

Payments and payouts (the booking flow stops at acceptance), identity-document OCR (manual review), maps with live geocoding (static approximate preview only), video or voice calls, public web app, multi-currency (GBP only), host calendar sync (iCal), and group bookings across multiple listings.

Design the data model so payments can slot in later: `Booking` already carries the full price breakdown.

---

## 13. Designed vs. not designed

**Designed** (in `design/`): splash, login, register ×3, home, search results, filter sheet, listing detail, request booking, request sent, my bookings, booking details, inbox, conversation, host dashboard, my listings, new listing ×5, organizer hub, organizer event detail, profile, edit profile, become a host, plus the full design system.

**Not designed — build from the system as placeholders:** notifications, host public profile, full reviews list, leave a review, saved listings, my reviews, payment methods, help & support, report a problem, settings, forgot password, edit listing, create event, new community, manage community, edit event, traveler event detail, admin screens, house rules, search tab root.

---

## 14. How to work with Claude Code on this

Run one stage at a time, and within a stage, one screen or one module at a time.

**Start a stage with a plan, not code:**

> Read `SPEC.md` stage 4 and `design/flows.md` section 3.2. Don't write code yet. List the files you'll create, the endpoints, the Prisma changes, and anything in the spec that's ambiguous.

**Then build in pieces:**

> Build the Listing detail screen. `design/flows.md` §3.3, design file `Maskan_Listing_and_Booking_dc.html` screen 01. Use existing components from `src/components/` and tokens from `src/theme/tokens.ts`. Data via a TanStack Query hook in `src/api/listings.ts`. Include loading, empty, and error states. Tell me before adding any new shared component.

**Rules of thumb:**
- Backend before the mobile screens that consume it, within a stage.
- Commit after each screen or module so you can roll back cheaply.
- When output drifts from the design, be specific: "card radius 28 not 16, the price sits under the title, the heart goes over the photo."
- Clear the context between stages. `CLAUDE.md` carries the rules; a fresh context avoids drift.
