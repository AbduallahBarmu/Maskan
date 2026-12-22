# Maskan: development plan, from first screens to launch

|                   |                                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Status**        | Phases 0 and 1 confirmed; later phases still proposed                                                                   |
| **Last updated**  | 15 December 2026                                                                                                        |
| **Current phase** | Phase 1, Frontend with mock data                                                                                        |
| **Source design** | "Maskan web app" design canvas (flows, sitemap, page list, proposals, open questions, key screens, clickable prototype) |

---

## How to use this document

This is the single plan we both work from. You edit it; I build from it.

- **To change the plan:** edit any section directly. Strike out what you drop and write what you want instead.
- **To confirm a phase:** change its `Plan status` from `Proposed` to `Confirmed`. I start a phase only after it is confirmed.
- **To answer a decision:** fill the `Your answer` column in [Decisions needed from you](#11-decisions-needed-from-you).
- **To follow progress:** check the [milestone tracker](#10-milestone-tracker). Each phase also has its own checklist. I tick items as they land, and note the commit or pull request.

Status words used everywhere:

| Word          | Meaning                                   |
| ------------- | ----------------------------------------- |
| `Done`        | Built, checked and merged                 |
| `In progress` | Being built now                           |
| `Not started` | Planned, not begun                        |
| `Blocked`     | Waiting on a decision or an outside party |
| `Later`       | Agreed to be after launch                 |

---

## 1. Where we are now

- **Built:** Phase 1 is done. Every screen from the design, member side and admin console, works on a phone and on a desktop.
- **Data:** everything is in the database (Stages 2.2 to 2.4, done 17 Dec 2026): members, sign-in, listings, stays, hosting, saved stays, travel plans, events, messages, trusted contacts, Trip Share, reviews, reports, appeals and the admin console's own records. `src/server/mock/` is gone; sample content lives in `src/server/db/sample/`, read only by `npm run db:reset` and the tests. The five test accounts sign in with their passwords (section 2.3).
- **Phases 3 to 8 (18 Dec 2026):** built as far as they go without outside services. ID checks go to a person (no vendor yet); stays, hosting, messages, plans, events, safety and the account work end to end on the database, with timed jobs (pg-boss) for request clocks, reminders, holds that end, ID pictures deleted after 30 days, event reminders and missed arrivals. Each phase's list below marks what is left.
- **Waiting on outside services or people:** email and SMS (Resend and Twilio, D-5): every "we email and text you", alerts to trusted contacts and the on-call moderator; the ID vendor (D-6); maps and the public area circle (D-8); legal texts (a lawyer); the EU server (Stage 2.1, your server account).
- **Next:** go back over the early stages, then the server side (Stage 2.1) when the server account is ready.
- **Checks:** typecheck, lint, unit tests (Vitest), database tests, end-to-end tests (Playwright, desktop and phone) and the build run on every pull request.

---

## 2. What Maskan is, in one page

A web app for Muslim women. Every member is a woman whose ID and live selfie are checked. Three pillars:

1. **Stays:** women host other women in their homes, free (for reward) or paid. Maskan never takes or holds money; guests pay hosts directly.
2. **Travel plans:** women share routes and dates, and find companions.
3. **Events:** women organize and attend local women-only events.

Under all three sits a **safety layer**: verification tiers, two-way reviews, reporting with a 4-hour target for urgent reports, and Trip Share for family.

**Roles:** one account can be a traveler, a host and an organizer. Moderators and admins run the back office (section 2.2).

### 2.1 Launch scope (MVP) vs Later

Taken from the design's page list. Change anything here and the phases below follow.

| Area         | MVP (at launch)                                                                                                                                     | Later                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Public       | Landing, search (list and map), listing details, how trust works, community guidelines, help                                                        |                                                                                   |
| Account      | Sign up, one-time code, sign in, recovery; ID and selfie check (pending, verified, rejected, appeal); profile; privacy, data export, delete account | Arabic interface for every page                                                   |
| Stays        | Booking request and instant book; my stays with every status; cancel a stay                                                                         | Friends on one booking; several cities in one trip; saved searches and favourites |
| Hosting      | Create or edit listing, review by moderator; today dashboard and requests; calendar with rooms; reviews and response rate                           | Bulk room tools; calendar sync with other sites                                   |
| Messages     | Inbox and thread; report and block                                                                                                                  | Translation inside a thread                                                       |
| Travel plans | Feed, plan details, post, join, approve                                                                                                             | Co-hosts                                                                          |
| Events       | List, details, RSVP; create, attendees, check-in, reviews                                                                                           | Paid tickets; waitlist automation                                                 |
| Safety       | Two-way reviews; report, status, appeal; Trip Share and emergency contacts                                                                          | Home video check for the Trusted tier                                             |
| Platform     | Web app that works well on phones                                                                                                                   | Native mobile app                                                                 |
| Back office  | Moderator console (queues, holds, bans, appeals, action log); admin dashboard (staff, members, settings, overview numbers, audit log)               | Detailed analytics; exports for authorities on request                            |

> **Note:** the design marks Events as MVP because they are one of the three pillars, and suggests moving them to Later if we need to ship sooner. See decision D-11.

### 2.2 Back office: moderators and admins

Staff work in one console at `/admin`, separate from the member app and only open to staff accounts. What each role sees:

| Area              | What it does                                                                                                                                                                         | Moderator             | Admin |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- | ----- |
| Queues            | ID checks a person must review; listings in review; reports, urgent first, with the 4-hour clock; flagged chats; every new trip and event                                            | Yes                   | Yes   |
| Case page         | Everything about one item: history, past actions, the reported message; decide with a reason. Reading the whole chat (only when reported or flagged) is for admins                   | Yes                   | Yes   |
| Holds and appeals | Hold until review or for 7 days, lift a hold; decide appeals (always by a different person than the first decision). 30 days needs an admin, and so does lifting a hold an admin set | Yes, asks for 30 days | Yes   |
| Members           | See her tier, stays, reports and holds; notes and warnings. Trusted tier, ban and deleting an account are for admins; a moderator asks for a ban                                     | Part                  | Yes   |
| Staff             | Add or remove moderators and admins; the night rota for urgent reports (D-19)                                                                                                        | No                    | Yes   |
| Settings          | Safety-scan word lists, cancellation days, open cities, without a code change                                                                                                        | No                    | Yes   |
| Overview          | Sign-ups, ID checks passed, live listings, stays, open and urgent reports, share of urgent reports answered within 4 hours                                                           | No                    | Yes   |
| Audit log         | Every staff action: who, what, when and why                                                                                                                                          | No                    | Yes   |

Rules: we never store ID images; the console shows them blurred, from the ID provider, only when staff choose to look, and each look is logged (D-38); a moderator cannot decide on a case about herself or someone she has stayed with; every action needs a reason and is logged; staff sign in with a second step.

**When it is built:** screens on sample data in Stage 1.8; each queue goes live with its feature (ID checks in Phase 3, listings in Phase 4, flagged chats in Phase 5, events in Phase 6); reports, holds, appeals, bans, members, staff, settings and the audit log in Phase 7; overview numbers and staff second-step sign-in in Phase 9.

### 2.3 Test accounts and what each may do (D-36)

Until real accounts exist (Phase 2), five test accounts cover each kind of user. Sign in at `/sign-in` with the email below; the passwords are in `src/server/mock/members.ts` (`samplePasswords`). The rules live in `src/lib/permissions.ts`; `src/proxy.ts` applies them to pages, and the server actions check them again.

| Account   | Who                    | Email                  | Roles          | May                                                                                      | May not                                                                                                            |
| --------- | ---------------------- | ---------------------- | -------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Guest     | Layla, a student       | `layla@maskan.com`     | Traveler       | Search and book stays, my stays, messages, travel plans, events, account                 | Hosting pages (shows "Hosting is for hosts")                                                                       |
| Host      | Maryam, hosts in Fatih | `maryam@maskan.com`    | Host           | Hosting (today, requests, listings, calendar, reviews), messages, plans, events, account | Book a stay; no "My stays"                                                                                         |
| Both      | Sena, hosts in Kadıköy | `sena@maskan.com`      | Host, Traveler | Everything a guest and a host can do                                                     |                                                                                                                    |
| Admin     | Nadia, admin           | `admin@maskan.com`     | Admin          | The whole admin console at `/admin`, including bans, rules and deleting an account       | The member app: Home, Messages, Account and Hosting send her back to `/admin`                                      |
| Moderator | Elif, staff            | `moderator@maskan.com` | Moderator      | The admin console: queues, cases, holds, ID checks, listings, new trips and events       | Ban, hold for 30 days (she asks an admin), read chats, the audit log, the rules, the search (D-39); the member app |

Everyone, signed in or not, can browse the landing page, search, listings, travel plans and events. Posting a travel plan or an event is open to every member (D-18). Signing up, or signing in with a code to an email with no test account, signs in as the Guest, because new accounts are not stored yet.

---

## 3. Architecture

### 3.1 The shape of the system

One codebase, one deployable web app (a "modular monolith"). The Next.js app serves the pages _and_ runs the backend logic. Outside services handle the jobs we should not build ourselves: ID checks, SMS, email, file storage, realtime chat and scheduled jobs.

```
                    ┌─────────────────────────────────────────────┐
  Browser ─────────▶│  Next.js app (Docker, own EU server)         │
  (phone/desktop)   │                                              │
                    │  Frontend: pages, components (src/app,       │
                    │            src/components, src/features)     │
                    │                                              │
                    │  Backend:  Server Actions  (forms, buttons)  │
                    │            Route Handlers  (/api/v1, hooks)  │
                    │            Domain services (src/server/*)    │
                    └──────┬──────────┬──────────┬────────────────┘
                           │          │          │
              ┌────────────▼──┐  ┌────▼─────┐  ┌─▼───────────────────────┐
              │ PostgreSQL     │  │ File     │  │ Outside services         │
              │ + PostGIS      │  │ storage  │  │ ID check · SMS · email · │
              │ (EU region)    │  │ (photos) │  │ realtime · jobs · maps   │
              └────────────────┘  └──────────┘  └──────────────────────────┘
```

**Why one app and not a separate backend server:** one person plus Claude can move much faster with one codebase, one deploy and one set of types. The domain services in `src/server/` are kept free of page code, so a public REST API for the native app (Later) can sit on top of the same services without a rewrite.

### 3.2 Proposed stack

Everything marked `Proposed` needs your confirmation (decisions D-1 to D-9).

| Layer               | Proposal                                                                      | Why                                                                                    | Alternatives                                       | Status                   |
| ------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------ |
| Frontend            | Next.js 16 App Router, React 19, TypeScript, plain CSS from the design tokens | Already built and working                                                              |                                                    | `Done`                   |
| Translations        | `next-intl` with English and Arabic message files                             | Arabic is designed; right to left already works                                        | Keep hand-made dictionaries                        | `Proposed`               |
| Backend             | Next.js Server Actions and Route Handlers, domain services in `src/server/`   | One codebase, typed end to end                                                         | Separate NestJS or Express server                  | `Proposed`               |
| Database            | PostgreSQL with PostGIS in Docker: on your laptop and on our EU server (D-3)  | Relational data, geo search on areas, branching databases for testing                  | Supabase Postgres; AWS RDS                         | `Proposed`               |
| Database toolkit    | Drizzle ORM and Drizzle migrations                                            | Close to SQL, good PostGIS support, light                                              | Prisma                                             | `Proposed`               |
| Sign-in             | Better Auth: email or phone, one-time codes, sessions in our own database     | Data stays with us; supports phone OTP                                                 | Clerk (fastest, paid, data held by Clerk); Auth.js | `Proposed`               |
| ID and selfie check | Veriff or Sumsub (document + liveness + face match)                           | Strong coverage of Türkiye and the Middle East; ID images stay with the vendor, not us | Persona, Onfido                                    | `Proposed`, compare both |
| Photo storage       | Cloudflare R2 with signed uploads; Next.js Image for resizing                 | Cheap, no egress fees                                                                  | AWS S3; Vercel Blob                                | `Proposed`               |
| Realtime chat       | Ably (or Pusher Channels)                                                     | Managed websockets, no server to run                                                   | Supabase Realtime; polling at first                | `Proposed`               |
| Scheduled jobs      | Inngest                                                                       | The 24-hour request clock, reminders, missed check-ins, review windows                 | Trigger.dev; Vercel Cron plus a queue              | `Proposed`               |
| Email               | Resend                                                                        | Simple, good deliverability                                                            | Postmark; AWS SES                                  | `Proposed`               |
| SMS and phone codes | Twilio (Verify for codes, Messaging for alerts)                               | Reliable in Türkiye                                                                    | Vonage; MessageBird                                | `Proposed`               |
| Maps                | MapLibre with MapTiler tiles, showing circles only                            | No exact addresses ever drawn                                                          | Mapbox; Google Maps                                | `Proposed`               |
| Hosting             | Docker on our own EU server (D-9); the same images as on your laptop          | Made for Next.js; previews on every pull request                                       | Fly.io; AWS                                        | `Proposed`               |
| Errors and logs     | Sentry                                                                        | Errors with context, privacy controls                                                  |                                                    | `Proposed`               |
| Product analytics   | PostHog (EU cloud), no ad trackers                                            | Privacy-friendly                                                                       | Plausible                                          | `Proposed`               |
| Tests               | Vitest + Testing Library (units), Playwright (end to end)                     | Standard for this stack                                                                |                                                    | `Proposed`               |
| CI                  | GitHub Actions: typecheck, lint, test, build on every pull request            |                                                                                        |                                                    | `Proposed`               |

### 3.3 Folder structure as the app grows

```
src/
  app/                 Routes only: thin pages, layouts, route handlers (/api/v1/...)
  components/          Shared UI from the design system (Avatar, Photo, SiteShell, ...)
  features/            Screen pieces grouped by feature (search, listing, booking, hosting, ...)
  server/              Backend, never imported by client components
    db/                Drizzle schema, migrations, seed
    auth/              Sign-in, sessions, role checks
    services/          Business rules per domain (listings, bookings, messages, reports, ...)
    jobs/              Scheduled and background jobs (Inngest functions)
    integrations/      Wrappers for ID check, SMS, email, storage, realtime
  i18n/                English and Arabic messages
  lib/                 Small shared helpers (dates, money, routes)
  types/               Shared TypeScript types
docs/                  This plan, decisions, API notes
tests/                 Playwright end-to-end tests
```

---

## 4. Database

### 4.1 Main tables

| Table                     | What it holds                                                              | Key fields                                                                                                                                                                                                                                       |
| ------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `users`                   | One row per woman                                                          | id, email, phone, display name, locale, status (active, on hold, banned), created at                                                                                                                                                             |
| `profiles`                | What others see                                                            | user, first name, age range, languages, home city, bio, photo (visible to verified women only), prayer and food needs, pet allergy                                                                                                               |
| `user_roles`              | Traveler, host, organizer, moderator, admin                                | user, role                                                                                                                                                                                                                                       |
| `verifications`           | Each ID and selfie attempt                                                 | user, vendor, vendor reference, status (pending, verified, rejected, needs review), reason, decided at, expires at. **No ID images stored**                                                                                                      |
| `tiers` (column on users) | Contact confirmed, Verified, Trusted                                       | tier, tier since, granted by                                                                                                                                                                                                                     |
| `appeals`                 | Appeals against rejections, holds and bans                                 | user, subject, reason, status, moderator, outcome                                                                                                                                                                                                |
| `listings`                | A home or guesthouse                                                       | host, title, description, room summary, home type (fully women-only, women-only when scheduled), who lives here, rules, cancellation policy, instant book, trusted guests only, status (draft, in review, changes needed, live, paused, removed) |
| `listing_locations`       | Where the listing is                                                       | listing, **exact address (private)**, exact point (private), public area point (offset), neighbourhood, city                                                                                                                                     |
| `rooms`                   | Rooms inside a listing (one for a single room, several for a guesthouse)   | listing, name, beds, max guests, bathroom (private or shared)                                                                                                                                                                                    |
| `prices`                  | Price per room                                                             | room, amount or free, currency, period (night, week, month)                                                                                                                                                                                      |
| `listing_photos`          | Photos, at least 5                                                         | listing, storage key, order, alt text, moderation status                                                                                                                                                                                         |
| `listing_features`        | Prayer space, halal kitchen, masjid minutes, transport, WiFi, ...          | listing, feature, value                                                                                                                                                                                                                          |
| `availability`            | Free and blocked days per room                                             | room, date range, reason (booked, host blocked)                                                                                                                                                                                                  |
| `booking_requests`        | A request or instant booking                                               | guest, listing, room, dates, guests, message, status (see 6.1), expires at, clock restarted, decline reason, reference `MSK-####`                                                                                                                |
| `stays`                   | A confirmed booking                                                        | request, arrival check-in time, checked out, cancelled by, cancel reason                                                                                                                                                                         |
| `threads`                 | A conversation                                                             | kind (stay, plan, event), subject id                                                                                                                                                                                                             |
| `thread_members`          | Who is in a thread                                                         | thread, user, last read at, muted                                                                                                                                                                                                                |
| `messages`                | Messages                                                                   | thread, sender, body, sent at, flagged by scan, deleted                                                                                                                                                                                          |
| `blocks`                  | Who blocked whom                                                           | blocker, blocked                                                                                                                                                                                                                                 |
| `travel_plans`            | A posted plan                                                              | poster, cities and dates (route), purpose, transport, open to companions or meetups, visibility, status                                                                                                                                          |
| `plan_members`            | Join requests and members                                                  | plan, user, status (requested, accepted, declined, left, removed), role (member, co-host)                                                                                                                                                        |
| `events`                  | An event                                                                   | organizer, title, city, area, venue (hidden until RSVP), starts at, language, capacity, free or price, RSVP or approval, status                                                                                                                  |
| `event_rsvps`             | Going, waitlist, checked in                                                | event, user, status, checked in at, no-show                                                                                                                                                                                                      |
| `reviews`                 | Two-way reviews for stays, plans and events                                | subject kind and id, author, target user, stars, text, would stay again, status (hidden, published, locked, removed), reply                                                                                                                      |
| `reports`                 | Reports on anything                                                        | reporter, target kind and id, category, urgent, details, attachments, status (open, investigating, resolved, dismissed), reference code, moderator                                                                                               |
| `moderation_actions`      | Every action a moderator takes                                             | moderator, target, action, reason, at                                                                                                                                                                                                            |
| `trusted_contacts`        | Up to 3 per woman                                                          | user, name, phone or email, verified contact                                                                                                                                                                                                     |
| `trip_shares`             | A share link for a stay or plan                                            | user, subject, token, active from and until                                                                                                                                                                                                      |
| `notifications`           | Email, SMS and in-app notices                                              | user, kind, channel, payload, sent at, read at                                                                                                                                                                                                   |
| `audit_log`               | Sensitive actions (sign-ins, data export, deletion) and every staff action | user or staff member, action, target, reason, at, ip hash                                                                                                                                                                                        |
| `app_settings`            | Settings admins change without a release                                   | key (scan word lists, cancellation days, open cities), value, updated by, updated at                                                                                                                                                             |
| `staff_shifts`            | Who covers urgent reports when                                             | staff member, starts at, ends at, languages                                                                                                                                                                                                      |

### 4.2 Rules the database protects

- **Privacy of place:** the exact address and point live only in `listing_locations` and are returned only to a guest with a confirmed stay, and to the host.
- **No double booking:** an exclusion constraint on `availability` stops two confirmed stays overlapping in one room.
- **No money tables:** Maskan takes no payment, so there are no card, payout or balance tables.
- **ID images never stored:** we keep only the vendor's reference and decision.
- **Soft delete for safety records:** reports, moderation actions and the audit log survive account deletion (anonymised), as the law allows.

---

## 5. API

### 5.1 How the frontend talks to the backend

| Use                            | Mechanism                                                 | Example                                                        |
| ------------------------------ | --------------------------------------------------------- | -------------------------------------------------------------- |
| Reading data for a page        | Server Components call domain services directly           | Listing page loads the listing                                 |
| Forms and buttons              | Server Actions that call domain services                  | Send booking request, accept request                           |
| Outside services calling us    | Route Handlers under `/api/webhooks/*`, signature checked | ID check result, SMS delivery status                           |
| Future native app and partners | Versioned REST under `/api/v1/*`                          | Built in Phase 9 on the same services, documented with OpenAPI |

Every action checks three things before it runs: **who is signed in, her tier, and whether she may touch this item.**

### 5.2 Main operations by area

Written as REST so they read clearly. In Phases 2 to 8 most are Server Actions; the same names become `/api/v1` routes later.

**Account and verification**

- `POST /auth/sign-up`, `POST /auth/code`, `POST /auth/verify-code`, `POST /auth/sign-in`, `POST /auth/recover`
- `GET /me`, `PATCH /me/profile`, `POST /me/roles`
- `POST /verification/start` (returns the vendor session), `POST /webhooks/verification` (vendor result)
- `POST /appeals`, `GET /me/export`, `DELETE /me`

**Stays**

- `GET /listings?city&dates&filters&bbox`, `GET /listings/:id`
- `POST /listings`, `PATCH /listings/:id`, `POST /listings/:id/submit`, `POST /listings/:id/pause`
- `POST /listings/:id/photos` (signed upload), `PUT /rooms/:id/availability`
- `POST /booking-requests`, `POST /booking-requests/:id/accept | decline | ask | withdraw`
- `GET /me/stays`, `POST /stays/:id/cancel`, `POST /stays/:id/arrived`

**Messages**

- `GET /threads`, `GET /threads/:id/messages`, `POST /threads/:id/messages`, `POST /threads/:id/read`
- `POST /blocks`, `DELETE /blocks/:userId`

**Travel plans**

- `GET /plans?from&to&dates`, `POST /plans`, `PATCH /plans/:id`, `POST /plans/:id/join`, `POST /plans/:id/members/:userId/accept | decline | remove`

**Events**

- `GET /events?city&dates`, `POST /events`, `PATCH /events/:id`, `POST /events/:id/rsvp`, `DELETE /events/:id/rsvp`, `POST /events/:id/check-in/:userId`, `POST /events/:id/finish`

**Safety**

- `POST /reviews`, `PATCH /reviews/:id` (within 48 hours), `POST /reviews/:id/reply`
- `POST /reports`, `GET /me/reports`
- `PUT /me/trusted-contacts`, `POST /trip-shares`, `GET /share/:token` (public, view-only)

**Moderation (staff only)**

- `GET /mod/queue?kind=listings|verifications|reports|chats|events`, `GET /mod/cases/:id`, `POST /mod/actions`

**Admin (admins only)**

- `GET /admin/members?q`, `GET /admin/members/:id`, `POST /admin/members/:id/actions` (hold, lift hold, ban, grant Trusted)
- `GET /admin/staff`, `POST /admin/staff`, `DELETE /admin/staff/:id`, `PUT /admin/shifts`
- `GET /admin/settings`, `PUT /admin/settings/:key`
- `GET /admin/stats`, `GET /admin/audit`

---

## 6. Business rules to build exactly

These come from the design's flow boards. Each becomes code with tests.

### 6.1 Booking request

```
requested ──accept──▶ confirmed ──check-out──▶ completed ──▶ review window (14 days)
    │  ├──decline──▶ declined   (guest sees a kind message and similar stays)
    │  ├──ask──────▶ requested  (clock restarts once, 24 hours)  [proposal, Q16]
    │  ├──24h pass─▶ expired    (host's response rate drops)
    │  └──withdraw─▶ withdrawn  (no penalty before acceptance)
confirmed ──cancel──▶ cancelled (follows the policy; shows on reviews or profile)
instant book: requested is skipped, straight to confirmed
```

- A guest must be **Verified** (Tier 2) to request. A host can choose **Trusted guests only**.
- Accepting one request closes other requests for the same room and dates.
- The exact address and a message thread open on confirmation.
- Reminder to both 24 hours before check-in. "I have arrived" check-in; if missed by next morning, remind her, then alert her trusted contacts.

### 6.2 Listing

`draft → in review (24 to 48 hours) → live`, or `changes needed → resubmit`, or `rejected → appeal`. At least 5 photos to submit. Price or rule changes never touch confirmed stays. Pausing needs every booked stay honoured or cancelled first.

### 6.3 Verification tiers

| Tier                 | How she gets it                                                                                           | What she can do                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 1. Contact confirmed | Email or phone code                                                                                       | Browse, save                                    |
| 2. Verified          | ID and live selfie match                                                                                  | Book, host, post plans, join, message, organize |
| Trusted              | Tier 2 plus 3 good completed stays or events, and no upheld report in 6 months; or granted by a moderator | Hosts may limit their listing to Trusted guests |

Unclear match: pending, a person reviews within 24 hours. Rejected: reason if safe to share, one appeal to a different moderator.

### 6.4 Reviews, reports and Trip Share

- Reviews are hidden until both sides submit, or 14 days pass. Editable or deletable for 48 hours, then locked. The reviewed woman may reply once or report; never delete.
- Reports get a reference code. Safety reports and a suspected man are **urgent**: 4-hour target and a temporary hold. Reporters stay anonymous to the reported side.
- Trip Share: up to 3 contacts, who need no account. They get a view-only link with city, dates and the host's first name. The link closes the day after the stay.

### 6.5 Messaging safety

A safety scan flags risky words (payment before acceptance, off-platform contact, threats). Flagged threads can be read by moderators. A confirmed stay cannot be blocked away until it is cancelled. Any request to pay before acceptance is reportable as possible fraud.

---

## 7. Security, privacy and law

- **Data location:** database, storage and functions in the EU (Frankfurt). Check Türkiye's KVKK rules on sending data abroad (decision D-10).
- **Least data:** no ID images kept; profile photos visible only to verified women; exact addresses only after acceptance.
- **Sign-in:** one-time codes, rate limits (5 tries then 15 minutes), session expiry, sign-out everywhere.
- **Access checks** in every service, with tests for "she may not see this".
- **Your rights:** data export and account deletion in-app, as the design specifies.
- **Legal before launch** (from the design's question 19): home hosting and paid stays in Türkiye may need permits and guest ID reporting. A lawyer must check this before launch. Also needed: terms of use, privacy notice, community guidelines, cookie notice.
- **Security review** of the whole app before beta (Phase 9).

---

## 8. Phases and stages

Each phase ends with something you can open and try. Estimates assume one developer working with Claude, full time; they are rough and we will update them as we go.

---

### Phase 0. Foundations and key screens

|                 |                                                                              |
| --------------- | ---------------------------------------------------------------------------- |
| **Goal**        | Turn the design into a working web app shell with the most important screens |
| **Plan status** | Confirmed                                                                    |
| **Progress**    | `Done`                                                                       |
| **Estimate**    | Done                                                                         |

- [x] Read the design canvas: flows, sitemap, page list, proposals, questions
- [x] Choose the web stack (Next.js + TypeScript), set up the project, Prettier, ESLint
- [x] Port the design system: colours, fonts, spacing, components
- [x] Landing page
- [x] Search results with quick filters, all filters, map, loading, empty and error states
- [x] Listing details in English
- [x] Listing details in Arabic, right to left (sample; removed on 16 Dec 2026 until the Arabic stage, D-20)
- [x] Booking request with validation, sending, sent and failed states
- [x] Responsive layouts for desktop, tablet and phone
- [x] Placeholder pages so every link works
- [x] Committed: `a83827d` on `web-key-screens`

**Exit check:** you ran the app and confirmed it looks right. ✔

---

### Phase 1. Every MVP screen, on mock data

|                 |                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Goal**        | All screens from the design's clickable prototype exist and work on mock data, so you can click through the whole product before we build any backend |
| **Plan status** | Confirmed                                                                                                                                             |
| **Progress**    | `Done`                                                                                                                                                |
| **Estimate**    | 3 to 4 weeks                                                                                                                                          |

**Stage 1.1, foundations for the remaining screens** — built on branch `phase-1/foundations`, waiting for your review

- [x] Move all copy into `next-intl` message files (English; Arabic comes with the Arabic stage) (D-2)
- [x] Add the prototype-screen styles from the design (`.d2`, `.msg`, `.slipcard`, ...)
- [x] Mock data layer shaped like the future API (`src/server/services` with mock implementations)
- [x] Shared pieces: tabs, stepper, toast, status pills, empty state, bottom sheet on phones
- [x] Set up Vitest and Playwright; first tests on search filters and booking request rules
- [x] GitHub Actions: typecheck, lint, test, build on every pull request

How the code is organised from now on:

- **Text:** every word on screen lives in `messages/en.json`. The app is English only for now; Arabic is the Arabic stage below (D-20).
- **Data:** pages read data only through `src/server/services/*`. Today these return sample data from `src/server/mock/`; in Phase 2 and later the same functions query the database.
- **Actions:** buttons that change something call Server Actions in `src/server/actions/*`. They check every rule again on the server.
- **Rules:** product rules that both the screen and the server need (for example booking request checks) live in `src/lib/*-rules.ts` and have unit tests.
- **Checks:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e` and `npm run build` must pass. GitHub runs all of them on every pull request.

**Stage 1.2, account** — built on branch `phase-1/account`, waiting for your review

- [x] Sign up: email or phone, password, display name, roles
- [x] One-time code: wrong, expired, 5-tries lock
- [x] Community guidelines agreement
- [x] ID and selfie check screens: start, pending, verified, rejected, appeal
- [x] Sign in, forgot password
- [x] Profile and edit; verification and tiers page

Notes for your review:

- **Steps renumbered.** The design shows both the selfie and "A few words about you" as "Step 6 of 6". Now: 1 account, 2 role, 3 code, 4 guidelines, 5 ID and selfie, 6 profile.
- **Trying it out.** While the backend is sample data, a dashed "Testing" note shows how: the code is always `123456`; sign in as `layla@maskan.com` with the password `salam-istanbul`; name the ID photo with `blur`, `unsure` or `expired` to see the other outcomes. These notes disappear when `MOCK_MODE` is turned off.
- **Nothing is stored yet.** New accounts, roles and the ID decision are checked but not saved, because sign-in sessions arrive in Phase 2. Every visitor is the sample member Layla, so edits to her profile are shared and reset when the server restarts.
- **Photos never leave the phone.** The mock check reads only the photo's name, size and type. In Phase 3 photos go straight to the ID vendor (D-6), never to Maskan.
- **Public profiles** show the age range, never the date of birth or contact. The listing's "View profile" now opens the host's profile.
- **Later:** privacy and data, trusted contacts and reviews open placeholder pages until Stage 1.7 (built 16 Dec 2026).

**Stage 1.3, stays for travelers** — built on branch `phase-1/stays`, waiting for your review

- [x] My stays: requested, confirmed, completed, declined, expired, cancelled
- [x] Stay details with the exact address after confirmation
- [x] Cancel a stay
- [x] Instant book path
- [x] "Not verified yet" gate returns her to the listing after verifying

Notes for your review:

- **Where it lives.** "My stays" is on her account (`/account/stays`), each stay at `/account/stays/<id>` (moved from the Trips tab on 16 Dec, D-34). The member home shows her next stay.
- **Also built from the design:** withdraw a waiting request, answer a host's question (the 24-hour clock restarts once), "Someone just booked those dates" with the next free dates, similar stays after a decline or expiry, the day-before reminder and "I have arrived".
- **Cancellation windows** follow the listing page: flexible 1 day, moderate 5 days, strict 14 days before check in. Late cancellations will show on reviews (Stage 1.6).
- **Instant book** no longer needs a message; requests still do.
- **Exact addresses** are kept apart from listings and only reach a guest whose stay is confirmed.
- **Not built (design proposals):** staying with a friend, multi-city trips and Trip Share. They are marked "Proposal: not in the doc" in the design, so they wait for your decision.
- **Pages read per request** (`/trips`, `/trips/<id>`), because time-left and expiry depend on the clock. They will need the signed-in member's cookie in Phase 2 anyway.

**Stage 1.4, hosting** — built on branch `phase-1/hosting`, waiting for your review

- [x] Create or edit a listing: steps, draft, 5-photo rule, review status
- [x] Today dashboard: arrivals, requests, messages needing a reply
- [x] Request screen: guest profile, tier, reviews, accept, decline with reason, ask
- [x] Calendar with rooms
- [x] Hosting reviews and response rate (layout and slots; numbers arrive with reviews in Stage 1.7)

Notes for your review:

- **Whose home.** Until sign-in is real (Phase 2), hosting pages show the sample host Maryam, so there are requests to answer. A "Testing" note says so.
- **Where it lives.** Today at `/hosting`, then Calendar, Listings and Reviews. A request opens at `/hosting/stays/<id>`; the listing editor at `/hosting/listings/<id>/edit?step=1..6`.
- **Accepting** confirms the stay, gives the guest the address, and closes other waiting requests for the same nights (their guests see similar rooms).
- **Declining** needs a reason. The guest only sees a kind standard message; "Safety concern" offers a report instead.
- **Asking a question** restarts the 24-hour clock once, as in Stage 1.3.
- **The host can cancel** a confirmed stay with a reason (ill, home not available, safety).
- **Listing editor:** six steps, saved on every step, "Save draft and leave" on each. At least 5 photos. Under review it cannot change. A moderator approves it, asks for changes or rejects it in the admin console (`/admin/listings`, Stage 1.8).
- **Pausing** hides the listing from search and stops new bookings; confirmed stays still happen.
- **Calendar:** 7 days at a time, a row per listing; tap a free day to close it. Closed days also block booking. "A calendar per room" stays a proposal, as marked in the design.
- **Response rate and time** show as `[rate] · [time]` placeholders until there is real history to count (Phase 2).
- **Photos** are only names and local previews; uploading to storage is Phase 3.

**Stage 1.5, messages** — built on branch `phase-1/messages`, waiting for your review

- [x] Inbox and thread, payment banner, quick replies
- [x] Report a message, block a person

Notes for your review:

- **Where it lives.** The inbox at `/messages`; each chat at `/messages/<id>`, with its report and block screens under it.
- **A chat opens with the request.** Her request message is the first message. The host's question, her answer and any cancel note are posted into the same chat. Every "Message Maryam" button now opens the right chat.
- **Payment banner.** A paid stay shows "Maskan never takes payment. Do not send money before your request is accepted." A free stay shows "Keep your chats on Maskan".
- **Safety scan.** Messages about paying first (IBAN, deposit, Western Union, kapora), moving off Maskan (WhatsApp, phone numbers, email) or threats are still sent, but flagged for a moderator, and the chat shows the "being checked" note. The word lists are a first cut, English and Turkish, for you to extend.
- **Read receipts and unread counts.** "Sent" becomes "Read" once the other side opens the chat; the inbox shows "3 new".
- **Not sent.** A failed message stays in the chat as "Not sent" with "Try again". In testing, a message containing "heater" fails once so this can be seen.
- **Report** a message: six reasons, anything to add, a reference `RPT-####`. Safety and suspected man are urgent (4-hour answer). The reported woman never learns who reported.
- **Block** a person: she cannot message you or ask to stay with you, and is not told. With a confirmed stay together, the screen offers "Cancel stay and block" or "Report instead". Unblock from the chat.
- **Plan and event chats** show in the inbox with sample messages; joining plans and events opens them (Stage 1.6).
- **Host side in testing:** a chat Layla is not in but Maryam is (one of Maryam's guests) opens as Maryam, so hosting's "Message" buttons work. A "Testing" note says so.
- **Not built yet:** realtime delivery (Phase 2, Ably; for now a new message shows when the page refreshes), "Messaging is paused" for an account on hold (comes with reports in Stage 1.7), and translation inside a chat (a later proposal).

**Stage 1.6, travel plans and events**

- [x] Plans feed, details, post a plan, join, approve members
- [x] Events list, details, RSVP, waitlist
- [x] Create event, attendee list, check-in, finish

What Stage 1.6 built, and the choices made along the way:

- **Plans show cities and dates only.** The form refuses a hotel name, a street word (street, cadde, sokak, mahalle…), "no: 12" or a phone number, in the route or the description, with "Remove the hotel name, street or phone number". The word list is a first cut for you to extend.
- **Feed filters** From, To, After and Purpose work as a plain form (the address keeps them). From matches a city she leaves from, To a city she goes to. Her own plans show first, marked "You posted this", with "Manage plan" and no "Report"; then the ones she is in or asked to join, marked so; plans that are cancelled, ended or "only with my link" are not in the feed.
- **Joining.** "Ask to join" sends a short message; the poster or a co-host accepts, declines or asks in the chat. A request with no answer closes after 7 days (a proposal, shown as such) and she can ask again. Accepting opens the plan's group chat for everyone accepted. Declining says "Not this time" without a reason.
- **Your group** (poster and co-hosts): requests, companions, "Make co-host", "Remove", group chat, "Cancel plan". Only the poster chooses co-hosts; a co-host cannot remove another co-host. Leaving or cancelling posts a notice in the group chat.
- **Plans archive by themselves** the day after they end. "Write reviews" arrives with reviews in Stage 1.7.
- **Events list** with chips: This week, Free, In Arabic, In English, Walks, Study. The chips are links, so the address keeps them.
- **RSVP.** "I am coming" gives a place; on approval events it sends a request the organizer answers; when full it joins the waitlist ("You are number 2"). Giving up a place moves the first woman on the waitlist up. The 12-hour offer by text message comes with SMS in Phase 6; for now the place moves straight away.
- **Meeting point** shows only to women going and the organizer; everyone else sees the area.
- **No-shows.** When an organizer finishes an event, women going who were not checked in count a no-show. After 3, she cannot say she is coming (proposal).
- **Create an event.** Every event waits for a moderator ("Under review"), and so does every travel plan (changed 22 Dec 2026; before, only her first 2 events did). A major edit to a live one sends it back: route or description of a plan; title, description, area or meeting point of an event. A moderator approves or refuses it in the admin console (Flagged content, Stage 1.8); refusing needs a reason she reads on the event. The venue must be confirmed women only.
- **Attendees** (organizer only): requests to accept or decline, who is going, and on the day "Check in, N going" with an Arrived tick per woman, then "Finish event".
- **Not built yet:** editing a plan or an event (later; for now cancel and post again), the "Tell me" alert when an event is added (Phase 6 notifications), reviews after a plan or event (Stage 1.7), and reports from these screens go to the general report page (Stage 1.7).

**Menus follow sign-in (D-35, 16 Dec 2026).** Until real accounts exist, signing in or joining sets a test session cookie (`maskan_session`) and "Sign out" on Account clears it. Every header has one layout: brand on the left, the main menu in the middle (same style, with icons), account actions on the right. Signed out, the middle menu is Stays, Trips, Events, with Sign in and Join on the right ("How trust works" was dropped from the menu and stays in the footer and on the landing page); signed in, the middle menu is Home, Stays, Trips, Messages, Account, with Hosting on the right for hosts, on every page, the landing page included. A page has one name in every menu: Trips opens the travel plans. Visitors can browse the landing page, search, listings, travel plans and events; members-only pages (Home, Messages, Account, Hosting, member profiles, ID check, booking requests, posting a plan or an event, attendees) send them to sign in and back. The check lives in `src/proxy.ts` and `src/lib/permissions.ts`. Phase 2 replaces the cookie with a real, signed session.

**Stage 1.7, safety and account settings** — built and merged (PR #14)

- [x] Write a review, read reviews, reply once
- [x] Report anything, report status, appeal
- [x] Trusted contacts, Trip Share, "I have arrived"
- [x] How trust works, community guidelines, help pages
- [x] Privacy: export data, delete account

Notes for your review:

- **Reviews** (Account > Reviews, Hosting > Reviews). After a stay, a travel plan or an event ends, she has 14 days to review: a rating from 1 to 5, "Would you stay again?" (for a host, "Would you host her again?") and a few words. Phone numbers, emails and links are refused, because reviews are public. A stay or plan review stays hidden until both women have written, or the 14 days end (the design's "publish together" proposal); an event review goes to the organizer and shows at once. The writer can edit or delete for 48 hours, then it locks (D-26, built as proposed). Deleting means she cannot write another for that stay. The reviewed woman replies once, in public, and anyone can report a review. Published reviews and the average show on profiles, listings and the hosting reviews page.
- **Reports** (`/report`, Account > My reports). Every Report link now says what it is about: a member, a listing, a plan, an event, a message or a review. Opening Report from the footer asks what she wants to report. Each report gets a reference (RPT-0001) and a status: received, investigating, resolved or dismissed. Safety and suspected-male-account reports are urgent and put the reported account **on hold** at once. On hold, she cannot book, host, message, post or join; she sees a banner and can appeal once. Moderators resolve reports and appeals in Stage 1.8.
- **Trusted contacts and Trip Share.** Up to 3 contacts, each a name and a phone number or email (D-22: any person she chooses). On her stay or plan page she shares the trip and gets a view-only link (`/share/...`). It needs no account and is hidden from search engines. It shows the city, the dates, first names and whether she tapped "I have arrived"; never the address. It closes the day after the trip, or when she stops sharing. Ticking "share with my contacts" when booking shares the stay at once. Sending the link by text or email, and telling contacts when she misses her arrival, arrive with notifications in Phase 6.
- **Pages.** `/trust`, `/guidelines` and `/help`, linked from the footer and the landing page. "Read host guidelines" now opens the guidelines.
- **Privacy and data** (Account > Privacy and data). Who sees what, "Download my data" (a JSON file with her profile, stays, plans, events, her own messages, reviews, reports and contacts) and "Delete my account". Deleting is refused while a stay is still to come, as guest or host, so nobody is left without a room (D-37). Once deleted, she cannot sign in, her old session counts as signed out, her profile and rooms disappear, her plans are cancelled and her shares stop. Her reviews stay, signed "Former member".
- **Sample data.** Layla has a stay with Zeynep, a weekend plan with Fatima and a tea morning with Hatice that ended in the last few days, so there is something to review. Every sample member has a stay coming up, so "Delete my account" shows the refusal; the unit tests cover a full delete.
- **Holds are not in the proxy.** The proxy only knows roles; the hold is checked on each page and server action that books, hosts, messages, posts or joins.

**Stage 1.8, admin and moderation console** — built from your admin design (desktop and phone boards) and merged (PR #15)

- [x] `/admin` area with its own sidebar and top bar, open to staff only (test accounts: Nadia, supervisor; Elif, moderator)
- [x] Queues: ID checks needing a person, listings in review, reports (urgent first, with the 4-hour clock), flagged content, an organizer's first events
- [x] Case page with the action chain and a decision; the member sees the outcome (the Stage 1.4 and 1.6 testing buttons are gone: listings and first events are decided here)
- [x] Holds, lifting a hold, appeals decided by a different person
- [x] Members: search, member record, change tier (Trusted), notes, ban (supervisor only)
- [ ] Staff list and the urgent-report rota: not in the design, so not built; staff and their duty hours are sample data for now (Phase 7)
- [x] Settings: trigger words, the safety-check lines and the never-flag list (supervisor only). Cancellation days and open cities are not in the design: Phase 7
- [x] Overview numbers and the audit log

Notes for your review:

- **Sign in** as `admin@maskan.com` (Nadia, supervisor) or `moderator@maskan.com` (Elif, moderator); passwords in `src/server/mock/members.ts`. The sidebar counts what waits; the top search opens a case (RPT-0003) or a booking (MSK-0995) by number, or searches members.
- **Two staff roles (D-39, your design's proposal).** Moderators review IDs, listings and flags, and put accounts on hold. Only a supervisor bans, reverses a ban, changes the moderation rules or deletes an account. A moderator who presses Ban sees "Only a supervisor can ban" with "Put on hold instead" and "Send to a supervisor". **Changed 22 Dec 2026:** a supervisor is now called an admin, and the two consoles are separate: see `docs/superpowers/specs/2026-12-22-moderator-console-design.md`. "Send to a supervisor", "Write to them", "Alert her trusted contacts" and "Send her a copy of her data" below are gone: the first is a request to an admin now, and the others sent nothing.
- **Reports.** Urgent first, then oldest, with the time left of 4 hours. The case page shows what was reported, the account, the action chain and the Decide panel (status, assignee, safety incident, hold, ban, remove message, warn, resolve, dismiss). Holding or banning from a case closes it and tells the reporter we acted; "Write to them" sends to the reporter, the reported account or both, and neither says who reported. "Alert her trusted contacts" asks to confirm and never sends her address.
- **Reading chats.** A chat opens only when it was flagged, reported or is part of a dispute, and only after the staff member chooses "Read the chat"; the read is in the audit log, and stays open for 30 minutes.
- **ID checks (D-38).** Pictures stay blurred until "Show ID" or "Show selfie", and each look is logged. The sample data has no pictures: the button logs the look and says the picture opens from the ID provider once it is connected. Approve makes her Verified; reject needs a reason and a message; a second rejection lets her appeal.
- **Listings.** Approve only with every "What we check" box ticked. "Ask for changes" suggests fixes (a photo that may show a door number, who lives in the home, the masjid distance) and stops her 48-hour clock. The photo check is a stand-in that looks at file names until photos are stored (Phase 4).
- **Trigger words and the safety check now apply to new messages.** A message scoring above the review line goes to a person; above the pause line (0.90) the sender is put on hold at once, for example a threat.
- **Holds hide content.** With "Hide her listings, plans and events" ticked, they leave search, the plans feed and the events list until the hold is lifted. A taken-down plan leaves the feed too.
- **Bookings.** Disputes record an outcome and can flag the listing for a re-check; nothing is refunded, because guests pay hosts directly.
- **Data requests.** "Send her a copy of her data" sends it to her, never to the desk (the email itself comes in Phase 6). Deleting an account is supervisor only, and refused while she has a stay still to come (D-37).
- **Sample data.** New members for the queues (Selin and Rabia on hold, Rania banned with an appeal, Nur and Dina waiting for ID checks), a flagged chat between Layla and Selin, more reports, two listings in review, a disputed stay and the Konya to Ankara plan.

**Exit check:** you can click through every flow on the design's flow boards, including the failure paths, on a phone and on a desktop.

**Exit check, done 17 Dec 2026** (branch `phase-1/exit-check`). Every step of the six flow boards (traveler, host, messaging, plans, events, safety) was checked against the app. What was missing is now built:

- [x] **Stale "coming in Stage…" texts** are gone. An ended plan or a finished event offers "Review Fatima" (or "Write 2 reviews"); a plan's or event's group chat links back to it.
- [x] **Verify first, then return.** An unverified member who opens a plan or an event sees "Verify me", and the ID check brings her back to it.
- [x] **Appeals for a rejected listing or event.** "Appeal" used to open the general report form. Now she writes one appeal under the decision; it reaches Appeals in the console, a different moderator answers, and upheld it goes live. Ask for changes or reject records who decided.
- [x] **Host cancellations on her profile.** "Cancelled 1 stay as host this year" shows on a host's profile; a cancellation for her safety never counts.
- [x] **Remove a listing.** Refused while a stay or a request on it is still to come ("Honour or cancel each one first"); past stays keep their history.
- [x] **Edit a plan or an event** (the poster or organizer, before it ends). New dates or a new route are posted in the group chat. A new date, time or meeting point asks every woman going "Are you still coming?"; the organizer sees who has not confirmed. Fewer places than women already in is refused.
- [x] **Report a guest from her request.** The request is held: the clock stops and the host can decline but not accept, until a moderator closes the report; then it waits again with the time it had left. The guest is never told.
- [x] **Screenshots on a report**, up to 4. Only their names travel until photos are stored (Phase 4); the case page counts them.
- [x] **Offline in a chat.** A message written offline stays as "Not sent" and goes when she is back online.
- [x] **"We agreed how to pay"** in a paid, confirmed stay's chat. Each side marks it once; both marked shows "Payment agreed by both". Maskan still never takes payment.
- **Left for later phases, as planned:** emails and text messages for every step (Phase 6), real response rate and time (Phase 2), the 12-hour waitlist offer by text (Phase 6), telling contacts after a missed arrival (Phase 6), a message bouncing to a wrong contact number (Phase 6), and the Later items in section 2.1 (friends on one booking, several cities in one trip, saved searches), and a calendar per room, which stays a design proposal.

---

### Phase 2. Backend foundations: database, sign-in, environments

|                 |                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------ |
| **Goal**        | A real database and real accounts behind the screens                                             |
| **Plan status** | Proposed                                                                                         |
| **Progress**    | `In progress`                                                                                    |
| **Estimate**    | 2 to 3 weeks                                                                                     |
| **Needs**       | An EU server account (proposal: Hetzner); Docker Desktop running; accounts for Twilio and Resend |

**Stage 2.1, environments**

- [ ] Two environments, both in Docker: local (your laptop) and production (our EU server). A staging copy on the same server, for checking a release before it goes live
- [ ] The app as a Docker image (Next.js standalone output), built in CI
- [ ] Server set up: Docker, a web server with HTTPS (Caddy), firewall, automatic security updates
- [ ] Secrets in the server's environment file, never in the repo
- [ ] Deploy from GitHub Actions when master changes
- [ ] Sentry wired in

**Stage 2.2, database**

- [x] Local database in Docker: `docker-compose.yml` with PostgreSQL 17 and PostGIS, data kept in a Docker volume (D-32)
- [x] `npm run db:up`, `db:down`, `db:reset` (wipe, migrate and seed in one step), and a `.env.example` with the local connection link
- [ ] PostgreSQL with PostGIS in Docker on the EU server, from the same image (D-3)
- [x] CI runs database tests against the same Docker database, built fresh for each run
- [x] Drizzle schema for users, profiles, roles, verifications, listings, rooms, prices, photos, availability, booking requests, stays
- [ ] Migrations run automatically on deploy
- [x] Seed script with the design's sample stays (Maryam, Zeynep, Hatice, Sena) and test members
- [ ] Database backups: nightly copies to storage outside the server, and a tested restore
- [x] Services read and write the database instead of the sample data: members in Stage 2.3, everything else in Stage 2.4

Notes for your review (local database, 17 Dec 2026):

- **Start it:** open Docker Desktop, then `npm run db:up`. Copy `.env.example` to `.env.local` once. `npm run db:reset` wipes it, builds every table and loads the sample members, listings and stays. `npm run db:down` stops it; your data stays in the Docker volume. `npm run db:studio` opens a browser view of the tables.
- **The image:** the official `postgres:17` image plus PostGIS from PostgreSQL's own packages (`docker/postgres/Dockerfile`), because the usual PostGIS image has no build for Apple Silicon Macs. The server will run the same image.
- **Port 5433** on your Mac, open only to your own machine, so it never clashes with another PostgreSQL.
- **Rules the database itself keeps:** no two bookings share a night in one room; check out after check in; every account has an email or a phone; emails are the same whatever their capitals; a free room has no price, never 0.
- **Tests:** `npm run test:db` runs against a separate `maskan_test` database, never your local data. CI does the same on every pull request.
- **The pages still read the sample data.** They move to the database together with real sign-in (Stage 2.3), so nothing changes on screen yet.
- **A fix the database found:** two sample stays (Aisha and Noor) were both booked in Maryam's one room on the same nights. Aisha now leaves the day Noor arrives.

**Stage 2.3, sign-in**

- [x] Better Auth with a password and one-time codes by email or phone (D-5)
- [ ] Codes really sent: Resend for email, Twilio Verify for phone (until then they print in the `npm run dev` terminal, on a local database only)
- [x] Sessions, sign-out, recovery, rate limits
- [x] Role and tier checks as shared helpers, with tests
- [x] Staff-only `/admin` area: a member who is not staff gets "not found", never a hint that it exists
- [x] Replace the mock "current member" with the real session
- [ ] Turn off the testing hints (`MOCK_MODE` in `src/lib/mock-mode.ts`) before the preview server: they show the test password

Notes for your review (sign-in, 17 Dec 2026):

- **Members live in the database now.** Every page and action reads and writes members through one place (`src/server/store/members.ts`), so a hold, a ban or a tier change is seen everywhere at once. Listings, stays, plans, events, messages, reviews and reports are still the sample data.
- **Sign in:** a password, or a 6-digit code sent to her email or phone. Sign up: email or phone, password and name, then a code. Passwords are stored hashed (scrypt), never as written; codes are stored hashed too.
- **Codes for now:** printed in the terminal where `npm run dev` runs. The app refuses to print them anywhere but a local database, so they can never leak from a server. Tests use a fixed code from the environment.
- **Limits:** 5 wrong codes lock that code for 15 minutes; 10 wrong passwords in 15 minutes pause password sign-in for that email or phone (a code still works); at most 5 codes an hour to one email or phone. Sign in answers the same whether or not the account exists, so nobody can find out who is a member.
- **Sessions:** a cookie that pages cannot read (`maskan.session_token`, signed), 30 days, renewed daily while she uses the app. Signing out ends it in the database, so a copied cookie stops working too. Hold with "sign her out", ban and "sign out everywhere" in the admin console really end her sessions now.
- **Guidelines:** the date she agreed is saved on her account.
- **Deleting an account** removes her sign-in and frees her email or phone; the account itself stays, marked deleted, as before.
- **Pages that show listings** (landing page, search, a listing) now read at request time, so a banned host's rooms disappear at once instead of at the next deploy.
- **`/admin`** answers 404 to visitors and members alike; staff sign in at `/sign-in` as before.
- **End-to-end tests** run against the test database, wiped and filled at the start of every run, with a real session for each test account. Start Docker (`npm run db:up`) before `npm run test:e2e`.

**Exit check:** you can sign up with a real phone or email, sign in and out, and see your own profile, on the preview link.

**Stage 2.4, every area in the database**

Asked for on 17 Dec 2026: real data, no sample data in the app. Four parts, one pull request each, so each can be tested and merged on its own. As each part lands, its files leave `src/server/mock/`.

- [x] Part 1: rooms, stays and hosting (listings, booking requests, stays, the host's listings, drafts and calendar)
- [x] Part 2: travel plans and events
- [x] Part 3: messages, trusted contacts and Trip Share
- [x] Part 4a: reviews, reports and appeals; the "[rating]" placeholders show real numbers
- [x] Part 4b: the admin console's records (ID checks, holds, bans, disputes, rules, audit log, case history); then `src/server/mock/` is gone

Decided with you (17 Dec 2026):

- **Sample content only on your Mac.** Your local and test databases are filled by `npm run db:reset` from `src/server/db/sample/`, which only the seed script and the tests read; the app never does. The real server starts empty except the staff accounts.
- **One area per pull request**, in the order above.

Notes for your review (part 1, 17 Dec 2026):

- **One source of truth.** Listings and stays are read and changed only through `src/server/store/listings.ts` and `src/server/store/stays.ts`, like members. Nothing is lost when the app restarts.
- **No double booking, by the database itself.** A confirmed stay holds its nights in `availability`; the database refuses a second stay on the same night in the same room, even if two guests press "Book" at the same moment. The loser is told the dates were taken.
- **A host's draft and the live listing are kept apart.** She edits a working copy; guests see the approved version until a moderator approves the next one.
- **A host's listing and its public page now share one id** (it was two in the sample data). Links to `/hosting/listings/<id>` for live listings changed accordingly.
- **Gap found: the listing form has no address step.** A newly approved listing gets a public page only once it has an address and city, which the six steps do not ask for yet. Stage 4.1 adds it; until then only the sample listings show in search.
- **Your local database needs `npm run db:reset` once** after this part, to add the new columns and reload the sample content. It wipes accounts you created by signing up.

Notes for your review (part 2, 17 Dec 2026):

- **Plans and events are saved whole.** A plan is written together with the women in it, an event's answers together, each in one transaction, so a half-saved join or waitlist move cannot happen.
- **The waitlist keeps its order** in the database (`rsvps.position`), so the first woman waiting still gets the next place.
- **No-shows and events held before** live in `event_records`. "Held before" only exists for the sample organizers; real organizers start at 0, and their finished events count.
- **Design notes removed** from hosting, the calendar, plans and events ("Testing: hosting shows Maryam's home", five "Proposal:" badges). The ones left on the admin and account pages go with parts 3 and 4.
- **Sample dates are set when the database is filled.** Sample plans and events are dated from the day of `npm run db:reset`; after a few weeks they are in the past. Reset again for fresh dates.

Notes for your review (part 3, 17 Dec 2026):

- **Chats, messages, blocks, trusted contacts and Trip Share links are in the database.** Read times are kept per woman, and a woman who leaves a group chat keeps hers.
- **Messages keep the order they were sent in**, even two in the same millisecond (`messages.seq`).
- **A stay's chat has a fixed id** (stay-1042 → thread-1042) and opens with her request, so "Message" buttons need no lookup.
- **No more built-in fake failure.** A message with the word "heater" used to fail once on purpose, to show "Not sent". The end-to-end test now drops the connection itself instead, and the app never fails on purpose.
- **Design notes removed** from the chat ("Testing:" hints) and the host's stay page ("Proposal: clock restarts once").
- **Left for part 4:** the "Proposal:" badges on the account and admin pages, and the one-time code hint on sign-in, which stays until codes go out by email and SMS (Resend and Twilio).

Notes for your review (part 4a, 17 Dec 2026):

- **Reviews, reports and appeals are in the database.** A woman can review the same person for the same stay, plan or event only once, and the database itself refuses a second one.
- **Report numbers come from the database** (`report_numbers`), so two reports filed at the same moment never share an RPT number. New ones continue after the sample reports.
- **Real numbers instead of "[rating]" placeholders**, on cards, search, the listing page, the request form, profiles, the host's Today page, the guest card, plans and events:
  - Ratings come only from published reviews (both sides wrote, or 14 days passed), so a waiting review never counts.
  - Response rate is the share of requests a host answered before they expired. Instant bookings, withdrawn requests and requests still waiting do not count.
  - Reply speed is the median time to her first answer: accepting, asking a question or writing in the chat.
  - A line with no data yet is left out ("No reviews yet" for ratings). Nothing is made up.
- **The landing page's hero card** now says "ID checked by our team" instead of a made-up date and reply time.
- **Left for part 4b:** the admin console's own records, the "Proposal:" badges (on the listing page too), and the fake waits (`mockLatency`) that slow every action by up to 1.5 seconds.

Notes for your review (part 4b, 17 Dec 2026):

- **The admin console's records are in the database:** staff, each case's history, assignee and incident mark, holds and bans, warnings, ID checks, disputes, moderation rules and never-flag phrases, staff notes, cleared flags, taken-down plans, logged chat reads and ID-photo looks. They no longer reset when the app restarts.
- **The audit log is append only.** The database itself refuses any change or deletion, whoever asks; a test proves it.
- **Removed:** `src/server/mock/`, the fake waits (`mockLatency`) on every action, and the last six "Proposal:" badges. Their rules stay, now stated plainly, among them D-38 on the ID-check page: ID photos stay with the provider and are deleted 30 days after the decision.
- **Left on purpose:** the "Testing:" hints on the sign-in code and ID-check screens, until codes are really sent and the ID vendor is in (`MOCK_MODE`, Stage 2.3).

Notes for your review (Stays page, 17 Dec 2026):

- **The Stays page follows the "Hosts in Istanbul" design:** quick-filter pills that stay in step with a filter sidebar, price per night in dollars with a two-handle slider, stay type, amenities and host checks. No map (D-8 can bring it back).
- **New facts behind the filters:** stay type (with "Guest suite"), an optional "I wear hijab" on the profile, and the amenities separate bed, female-only floor and "mothers with children welcome".
- **Saved stays:** the heart on a card saves it to her account, listed under Saved stays.

---

### Phase 3. Identity verification and trust tiers

|                 |                                                            |
| --------------- | ---------------------------------------------------------- |
| **Goal**        | Only checked women can book, host, post or message         |
| **Plan status** | Proposed                                                   |
| **Progress**    | `In progress`                                              |
| **Estimate**    | 2 weeks, plus vendor onboarding time                       |
| **Needs**       | D-6 (vendor chosen and contract signed); D-13 (tier rules) |

- [ ] Vendor integration: start a check, receive the result by webhook, store only the decision
- [x] Unclear matches go to the moderator queue; decision within 24 hours (until D-6, every check goes to a person)
- [x] Rejection with reason and one appeal to another moderator
- [ ] ID expiry handling (D-13)
- [ ] Tier calculation job for Trusted
- [ ] Email and SMS when a decision is made
- [x] Gates on every protected action, with tests

**Exit check:** a test member completes a real ID and selfie check in the vendor's test mode and reaches Verified.

---

### Phase 4. Stays, end to end

|                 |                                                                           |
| --------------- | ------------------------------------------------------------------------- |
| **Goal**        | Hosts list homes; travelers find, request and stay                        |
| **Plan status** | Proposed                                                                  |
| **Progress**    | `In progress`                                                             |
| **Estimate**    | 4 to 5 weeks                                                              |
| **Needs**       | D-7 (storage), D-8 (maps), D-14 (cancellation days), D-16 (request clock) |

**Stage 4.1, listings**

- [x] Create, edit and submit listings; drafts saved; changes to a live listing wait for a moderator while guests see the approved version
- [x] Photo upload to storage, resizing, at least 5
- [x] Moderator review of listings; changes needed; appeal
- [x] Exact address stored privately
- [ ] Public area circle offset from it (waits for D-8)
- [x] Rooms, prices (free or per night, week, month), calendar

**Stage 4.2, search**

- [x] Search by city and dates, with every filter from the design
- [ ] Map of approximate areas (PostGIS; waits for D-8)
- [x] Visitors without an account see the limited listing (D-15)

**Stage 4.3, booking**

- [x] Booking request with the 24-hour clock (scheduled job)
- [x] Accept, decline with reason, ask a question (clock restarts once)
- [x] Instant book, with "Trusted guests only" option (D-17)
- [x] Accepting closes overlapping requests; no double booking
- [x] Withdraw, cancel by guest, cancel by host, with the policy rules
- [x] Reminders 24 hours before check-in; "I have arrived"
- [ ] Email and SMS for every step in the flow board (waits for D-5)

**Stage 4.4, hosting dashboard**

- [x] Today: arrivals, requests, replies needed
- [x] Response rate and response time
- [ ] Guesthouse: a calendar per room

**Exit check:** two test members, one host and one guest, complete a full stay on the preview link: list, review, search, request, accept, arrive, check out.

---

### Phase 5. Messaging

|                 |                                                       |
| --------------- | ----------------------------------------------------- |
| **Goal**        | Safe in-app conversations for stays, plans and events |
| **Plan status** | Proposed                                              |
| **Progress**    | `In progress`                                         |
| **Estimate**    | 2 weeks                                               |
| **Needs**       | D-8 (realtime service)                                |

- [x] Threads open from a request, an accepted plan or an event RSVP
- [x] Delivery, read state, unread count on the tab (open chats check every 5 seconds and the tab every 15, instead of a realtime service)
- [x] Failed and offline messages kept and retried
- [ ] Email or SMS when she is away (waits for D-5)
- [x] Safety scan with a word list; flagged threads to moderators
- [x] Payment banner and "terms agreed" for paid stays
- [x] Report a message, block a person (with the confirmed-stay rule)

**Exit check:** two test members chat in real time on two phones; a flagged phrase reaches the moderator queue.

---

### Phase 6. Travel plans and events

|                 |                                                |
| --------------- | ---------------------------------------------- |
| **Goal**        | The second and third pillars                   |
| **Plan status** | Proposed                                       |
| **Progress**    | `In progress`                                  |
| **Estimate**    | 3 to 4 weeks (2 if Events move to Later)       |
| **Needs**       | D-11 (Events in MVP?), D-18 (who may organize) |

**Stage 6.1, travel plans**

- [x] Post a plan: route, dates, purpose, transport, companions, meetups, visibility
- [x] Block addresses and phone numbers in plan text
- [x] Feed by origin, destination and dates
- [x] Join requests; accept, decline, ask; 7-day expiry
- [x] Group thread, leave, remove, cancel, archive after end date

**Stage 6.2, events**

- [x] Create event; women-only venue confirmation; first 2 events reviewed
- [x] Browse by date; RSVP or approval; venue address after RSVP (one city for now)
- [x] Capacity and waitlist; cancel frees a place (the 12-hour SMS offer waits for D-5)
- [x] Reminder the day before, and changes and cancellations, in the event chat (email and SMS wait for D-5)
- [x] Attendee list, check-in by name, no-shows (3 limits new RSVPs)

**Exit check:** a test plan gets a companion, and a test event runs from creation to check-in.

---

### Phase 7. Safety layer and moderation

|                 |                                                            |
| --------------- | ---------------------------------------------------------- |
| **Goal**        | Reviews, reports, Trip Share and the tools moderators need |
| **Plan status** | Proposed                                                   |
| **Progress**    | `In progress`                                              |
| **Estimate**    | 3 weeks                                                    |
| **Needs**       | D-12 (moderator console design), D-19 (urgent report rota) |

- [x] Two-way reviews: hidden until both submit or 14 days; 48-hour edit; reply once
- [x] Reports on any item, with categories, screenshots and a reference code
- [x] Urgent queue with the 4-hour target and temporary holds that end on their own
- [ ] Alerts to the on-call moderator (waits for D-5 and D-19)
- [x] Outcomes told to the reporter; the reported side told what, never who
- [x] Appeals; permanent bans for confirmed men, fraud or safety incidents
- [x] Trusted contacts, Trip Share links; a missed arrival is asked about in the stay chat the next morning
- [ ] Missed check-in alerts to trusted contacts (waits for D-5)
- [x] Moderator console on real data: queues, case pages, history, actions log (section 2.2)
- [x] Admin dashboard on real data: members, holds and bans, staff (added with `npm run staff:add`), settings, audit log
- [ ] Staff rota screen

**Exit check:** an urgent test report reaches the on-call moderator within minutes, and the whole cycle from report to outcome works.

---

### Phase 8. Account, privacy and content pages

|                 |                                                                              |
| --------------- | ---------------------------------------------------------------------------- |
| **Goal**        | Everything a woman needs to control her account, and the pages the law needs |
| **Plan status** | Proposed                                                                     |
| **Progress**    | `In progress`                                                                |
| **Estimate**    | 1 to 2 weeks                                                                 |

- [x] Profile edit, languages, photo visible to verified women only
- [x] Data export, downloaded from the account (emailed once D-5 is in)
- [x] Account deletion with the upcoming-stay rule and a confirm step
- [x] A one-time code to her sign-in email or phone confirms the deletion (printed in the dev terminal until D-5)
- [ ] Terms of use, privacy notice, community guidelines, cookie notice (texts from a lawyer)
- [x] How trust works, help centre, contact

**Exit check:** a test member exports her data and deletes her account; safety records stay anonymised.

---

### Phase 9. Hardening

|                 |                                                 |
| --------------- | ----------------------------------------------- |
| **Goal**        | Safe, fast, accessible and ready for real women |
| **Plan status** | Proposed                                        |
| **Progress**    | `Not started`                                   |
| **Estimate**    | 2 to 3 weeks                                    |

- [ ] Security review: access checks, rate limits, uploads, webhooks, secrets
- [x] Automated accessibility check (axe, WCAG 2.2 AA rules) of 31 pages on desktop and phone, 18 Dec 2026: one contrast fault, fixed
- [ ] Accessibility check by hand: keyboard only, screen readers (VoiceOver, TalkBack)
- [ ] Performance: Core Web Vitals on a mid-range phone on 4G
- [ ] End-to-end tests for every flow board's main path and key failure paths
- [ ] Load test of search and messaging
- [ ] Backups restored once as a drill
- [ ] Monitoring and alerts: errors, failed jobs, SMS failures, urgent queue age
- [ ] Admin overview numbers (from the database, plus PostHog for visits)
- [x] Staff sign in with a second step (an authenticator app code); staff sessions expire after 12 hours; `npm run staff:reset-step` for a lost phone
- [ ] Public REST API `/api/v1` documented with OpenAPI (only if the native app is planned soon)

**Exit check:** no open high-severity issues; all checks green.

---

### Phase 10. Closed beta in Istanbul

|                 |                                                               |
| --------------- | ------------------------------------------------------------- |
| **Goal**        | Real women use Maskan in one city before it opens to everyone |
| **Plan status** | Proposed                                                      |
| **Progress**    | `Not started`                                                 |
| **Estimate**    | 4 to 6 weeks                                                  |

- [ ] Invite-only sign-up
- [ ] Recruit 10 to 20 hosts and 30 to 50 travelers, matching the six personas (Layla, Fatima, Aisha, Zeynep, Sena, Hatice)
- [ ] Usability sessions with the personas the design flagged at risk: Aisha (little English) and Layla (basic English)
- [ ] Moderator rota tested for real, including nights (D-19)
- [ ] Weekly fixes; feedback log in `docs/`
- [ ] Decide what moves from Later to launch (for example Arabic everywhere, D-20)

**Exit check:** at least 10 completed stays with reviews, no unresolved safety incident, and you are happy to open it.

---

### Phase 11. Launch

|                 |                            |
| --------------- | -------------------------- |
| **Goal**        | Maskan opens to the public |
| **Plan status** | Proposed                   |
| **Progress**    | `Not started`              |
| **Estimate**    | 1 to 2 weeks               |

- [ ] Lawyer sign-off on hosting rules, guest ID reporting, terms and privacy in Türkiye (D-10)
- [ ] Production domain, email sending domain, SMS sender name
- [ ] Remove invite-only; turn on public sign-up
- [ ] Support and moderation rota live, with the 4-hour urgent promise
- [ ] Launch-day monitoring and a rollback plan
- [ ] Announce

**Exit check:** Maskan is live, and the first week has no critical incident.

---

### Arabic stage (Later: you choose when, D-20)

|                 |                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------- |
| **Goal**        | Every page in Arabic, right to left, with the language she chooses kept as she moves around |
| **Plan status** | `Later`: Arabic was taken out of the app on 16 Dec 2026 so English could be finished first  |
| **Progress**    | `Not started`                                                                               |
| **Estimate**    | 2 to 3 weeks, plus time for a native speaker to check the text                              |

What was there before, and was removed: one Arabic sample listing at `/ar/listing/<id>`, about 100 of 1,300 phrases in `messages/ar.json`, the "العربية" links, and the right-to-left styles. They are in git history (before 16 Dec 2026) if useful.

**Stage A.1, language that sticks**

- [ ] Language in the address (`/ar/...`) for every page, with English at `/`
- [ ] A language switch in the header, footer and Account that keeps her on the same page
- [ ] Remember her choice (cookie, and her account once sign-in is real in Phase 2)
- [ ] `<html lang>` and `dir` set for the whole page; search engines see both languages

**Stage A.2, translation**

- [ ] Translate all of `messages/en.json` into `messages/ar.json`
- [ ] Arabic copy for sample listings, plans and events; hosts can write their listing in both languages
- [ ] Dates, months and money in Arabic with Latin digits, as in the design
- [ ] A native Arabic speaker checks every screen; a test fails if a phrase is missing

**Stage A.3, right to left**

- [ ] Right-to-left styles: fonts (Amiri), arrows, patterns, calendars, chat bubbles, progress steps
- [ ] Check every screen on phone and desktop in Arabic; e2e tests run in both languages

**Exit check:** you switch to Arabic on any page, click through every flow, and it stays Arabic and right to left everywhere.

---

### After launch (Later)

Arabic interface for every page (unless the Arabic stage moves up, D-20) · friends on one booking · several cities in one trip · saved searches and favourites · calendar sync with other sites · bulk room tools · translation inside threads · plan co-hosts · paid event tickets and waitlist automation · home video check for Trusted · native mobile app (React Native, reusing `/api/v1`).

---

## 9. How we work on each phase

1. You confirm the phase here (`Plan status: Confirmed`) and answer the decisions it needs.
2. I work on a branch per stage, for example `phase-1/account`.
3. Each stage ends with a pull request, typecheck, lint, tests and build green, and a preview link to try.
4. You try it and confirm, or ask for changes.
5. I merge, tick the checklist here with the commit, and update the tracker.

---

## 10. Milestone tracker

Edit the target dates when we agree them.

| Phase | Name                            | Plan status | Progress      | Target end | Done on     | Notes                                   |
| ----- | ------------------------------- | ----------- | ------------- | ---------- | ----------- | --------------------------------------- |
| 0     | Foundations and key screens     | Confirmed   | `Done`        |            | 15 Dec 2026 | Commit `a83827d`                        |
| 1     | Every MVP screen, mock data     | Confirmed   | `Done`        |            | 17 Dec 2026 | Exit check: PR for `phase-1/exit-check` |
| 2     | Database, sign-in, environments | Proposed    | `In progress` |            |             | 2.2 to 2.4 done; 2.1 needs the server   |
| 3     | Identity verification and tiers | Proposed    | `In progress` |            |             | Checks by a person; vendor waits (D-6)  |
| 4     | Stays end to end                | Proposed    | `In progress` |            |             | Maps (D-8), email/SMS (D-5) left        |
| 5     | Messaging                       | Proposed    | `In progress` |            |             | Email/SMS when away (D-5) left          |
| 6     | Travel plans and events         | Proposed    | `In progress` |            |             | Email/SMS (D-5) left                    |
| 7     | Safety layer and moderation     | Proposed    | `In progress` |            |             | Alerts (D-5, D-19), rota left           |
| 8     | Account, privacy, content pages | Proposed    | `In progress` |            |             | Legal texts from a lawyer left          |
| 9     | Hardening                       | Proposed    | `Not started` |            |             |                                         |
| 10    | Closed beta, Istanbul           | Proposed    | `Not started` |            |             |                                         |
| 11    | Launch                          | Proposed    | `Not started` |            |             |                                         |

**Rough total:** about 6 to 8 months from now to public launch, most of it before the beta. Phases 5 to 8 can partly overlap once Phase 4 is in place.

---

## 11. Decisions needed from you

### 11.1 Technical decisions

| #    | Decision                                              | My proposal                                                                                                                                                                                                                      | Needed by                        | Your answer                                                                                                                                                                                                                                     |
| ---- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1  | Backend inside Next.js, or a separate server?         | Inside Next.js (modular monolith)                                                                                                                                                                                                | Phase 2                          | Inside Next.js (confirmed 17 Dec 2026)                                                                                                                                                                                                          |
| D-2  | Translations library                                  | `next-intl`                                                                                                                                                                                                                      | Phase 1                          | `next-intl` (confirmed 15 Dec 2026)                                                                                                                                                                                                             |
| D-3  | Database host                                         | Neon PostgreSQL, EU (Frankfurt)                                                                                                                                                                                                  | Phase 2                          | Docker everywhere (17 Dec 2026): PostgreSQL + PostGIS in Docker on our own EU server, the same image as on your laptop. Provider to choose (proposal: Hetzner, Germany)                                                                         |
| D-4  | Database toolkit                                      | Drizzle                                                                                                                                                                                                                          | Phase 2                          | Drizzle (confirmed 17 Dec 2026)                                                                                                                                                                                                                 |
| D-5  | Sign-in                                               | Better Auth with phone and email codes                                                                                                                                                                                           | Phase 2                          | Better Auth with one-time codes by email (Resend) and phone (Twilio Verify) (confirmed 17 Dec 2026)                                                                                                                                             |
| D-6  | ID and selfie vendor                                  | Compare Veriff and Sumsub on price and Türkiye coverage                                                                                                                                                                          | Phase 3 (start talks in Phase 1) |                                                                                                                                                                                                                                                 |
| D-7  | Photo storage                                         | Cloudflare R2                                                                                                                                                                                                                    | Phase 4                          |                                                                                                                                                                                                                                                 |
| D-8  | Maps and realtime                                     | MapLibre + MapTiler; Ably                                                                                                                                                                                                        | Phases 4 and 5                   |                                                                                                                                                                                                                                                 |
| D-9  | Hosting                                               | Vercel, Frankfurt functions                                                                                                                                                                                                      | Phase 2                          | Docker everywhere (17 Dec 2026): the app runs in Docker on the same EU server, behind a web server with HTTPS                                                                                                                                   |
| D-10 | Where data may live under KVKK                        | EU region, with a lawyer's check                                                                                                                                                                                                 | Phase 2                          |                                                                                                                                                                                                                                                 |
| D-32 | Local database while developing                       | Docker: PostgreSQL + PostGIS in `docker-compose.yml`                                                                                                                                                                             | Phase 2                          | Docker (confirmed 15 Dec 2026, Docker Desktop already installed)                                                                                                                                                                                |
| D-12 | Moderator and admin console design                    | Claude builds a first version in the app's style (Stage 1.8); the designer polishes it later                                                                                                                                     | Phase 1                          |                                                                                                                                                                                                                                                 |
| D-33 | Who are the first moderators and admins?              | You as admin; 2 or 3 moderators covering Arabic, Turkish and English before beta                                                                                                                                                 | Phase 7                          |                                                                                                                                                                                                                                                 |
| D-34 | What is the Trips tab for?                            | Finding travel plans to join. Her own stays, plans and events are on her account                                                                                                                                                 | Done                             | Yes: Trips is for joining plans; my stays and joined plans go on the profile (16 Dec 2026). Changed 17 Dec 2026: her own plans also show in the Trips feed, first and marked as hers, so she sees what others see; they stay on her account too |
| D-35 | Which menu does each page show?                       | The one for whoever is looking: the visitor menu when signed out, the member menu when signed in, on every page                                                                                                                  | Done                             | Yes: menus follow sign-in (16 Dec 2026). A test session cookie until real sign-in in Phase 2                                                                                                                                                    |
| D-36 | Which test accounts, and what may each do?            | Guest, Host, Both, Admin and Moderator, with the permissions in section 2.3                                                                                                                                                      | Done                             | Yes: four test accounts (16 Dec 2026); the Moderator added in Stage 1.8. Real accounts and staff sign-in arrive in Phase 2 and Phase 9                                                                                                          |
| D-37 | Can she delete her account with a stay still to come? | No: she cancels or declines it first, so nobody is left without a room                                                                                                                                                           | Built in Stage 1.7               |                                                                                                                                                                                                                                                 |
| D-38 | Can staff look at ID pictures?                        | Your design: blurred until staff choose to look, each look logged, files deleted 30 days after the decision. This replaces "staff never see ID images" in section 2.2. We still never store them: they come from the ID provider | Phase 3                          | Confirmed 17 Dec 2026, as built                                                                                                                                                                                                                 |
| D-39 | Staff roles                                           | Your design's proposal: moderator and supervisor; only supervisors ban, reverse bans, change rules or delete accounts                                                                                                            | Built in Stage 1.8               | Confirmed 17 Dec 2026; changed 22 Dec 2026: moderator and admin (was supervisor), separate consoles; moderators ask for bans and 30-day holds, and see no chats or audit log                                                                    |

### 11.2 Product questions from the design

These are the design's open questions and proposals. Each one changes something we build.

| #    | Question                                                                      | Design's proposal                                                                        | Affects         | Your answer                                                                              |
| ---- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------- | ---------------------------------------------------------------------------------------- |
| D-11 | Keep Events in MVP?                                                           | Yes, as one of three pillars; cut to Later to ship sooner                                | Phase 6         |                                                                                          |
| D-13 | Are the tier bars right? Does an expired ID drop her to Tier 1? (Q1)          | Tiers as in section 6.3                                                                  | Phase 3         |                                                                                          |
| D-14 | Days for each cancellation policy (Q9)                                        | Flexible 1 day, moderate 5, strict 14                                                    | Phase 4         |                                                                                          |
| D-15 | May visitors without an account browse? A man could be a visitor. (Q10)       | Yes, limited: room photos, area, price, rules; no host face, reviewer names or address   | Phase 4         |                                                                                          |
| D-16 | Does the 24-hour clock restart once when the host asks a question? (Q16)      | Yes, once                                                                                | Phase 4         |                                                                                          |
| D-17 | Limit instant book to Trusted guests when the host wants? (Q17)               | Yes                                                                                      | Phase 4         |                                                                                          |
| D-18 | Who may organize events; paid events at launch? (Q3)                          | Any verified woman, every one reviewed (22 Dec 2026); free or paid directly to organizer | Phase 6         |                                                                                          |
| D-19 | Who answers urgent reports within 4 hours at night, in which languages? (Q18) | Needs a rota                                                                             | Phase 7         |                                                                                          |
| D-20 | Launch languages: can Arabic, then Turkish, move up? (Q14)                    | English first; Arabic designed                                                           | Phases 1 and 10 | Later. Arabic removed from the app on 16 Dec 2026; the Arabic stage is ready to schedule |
| D-21 | Is a guest's photo required, as for hosts? (Q2)                               | Optional for guests                                                                      | Phase 2         |                                                                                          |
| D-22 | May a trusted contact be a man, for example her father? (Q4)                  | Yes, he sees only the share link                                                         | Phase 7         |                                                                                          |
| D-23 | Can a mother verify for a daughter under 18? Are minors allowed? (Q5)         | Undecided                                                                                | Phase 3         |                                                                                          |
| D-24 | Is a grouped request page enough for several cities at launch? (Q6)           | Several cities is Later                                                                  | Later           |                                                                                          |
| D-25 | Friends or follow feature later? (Q7)                                         | "Only people with my link" for now                                                       | Later           |                                                                                          |
| D-26 | Review deletion rules (Q8)                                                    | Edit or delete for 48 hours, then locked                                                 | Phase 7         | Built as proposed in Stage 1.7; change it if you disagree                                |
| D-27 | Who may be in a "fully women-only" home; what age for a son? (Q11)            | Needs a rule                                                                             | Phase 4         |                                                                                          |
| D-28 | "Women-only when scheduled" means men stay away for the whole stay? (Q12)     | Yes, shown in those words                                                                | Phase 4         |                                                                                          |
| D-29 | Can a helper prepare a request that the traveler confirms? (Q13)              | Undecided                                                                                | Later           |                                                                                          |
| D-30 | Show price on listing cards? The design system says no. (Q15)                 | Show it, change the design system                                                        | Done in Phase 0 |                                                                                          |
| D-31 | Legal checks for home hosting and paid stays in Türkiye (Q19)                 | Ask a lawyer before launch                                                               | Phase 11        |                                                                                          |

---

## 12. Risks

| Risk                                      | Effect                        | What we do                                                                  |
| ----------------------------------------- | ----------------------------- | --------------------------------------------------------------------------- |
| ID vendor onboarding is slow              | Phase 3 slips                 | Start talks during Phase 1                                                  |
| Legal rules for home hosting in Türkiye   | Could block paid stays        | Lawyer review before beta, not after                                        |
| A man gets through verification           | Trust is broken               | Vendor liveness plus gender on ID, urgent reports, permanent bans           |
| Night-time urgent reports                 | 4-hour promise missed         | Rota and alerts tested in beta                                              |
| English-only launch                       | Aisha and Layla struggle      | Arabic is designed; decide in beta (D-20)                                   |
| Payment disputes off-platform             | Bad experience with no remedy | Clear banners, "do not pay before acceptance", reviews record cancellations |
| Double bookings with other sites (Hatice) | Lost trust for guesthouses    | Manual calendar blocking at launch; sync is Later                           |

---

## 13. Change log

| Date        | Change                                                                                                                                                    | By     |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 15 Dec 2026 | First draft of the plan                                                                                                                                   | Claude |
| 15 Dec 2026 | Phase 1 and D-2 (`next-intl`) confirmed; Stage 1.1 built                                                                                                  | Claude |
| 15 Dec 2026 | D-32: local database runs in Docker; Phase 2 stages updated                                                                                               | Claude |
| 15 Dec 2026 | Stage 1.2 built (account, ID check, profiles)                                                                                                             | Claude |
| 15 Dec 2026 | Stage 1.3 built (my stays, stay page, instant book, cancel)                                                                                               | Claude |
| 15 Dec 2026 | Stage 1.4 built (hosting: today, requests, listings, calendar)                                                                                            | Claude |
| 16 Dec 2026 | Stage 1.5 built (messages: inbox, chat, report, block)                                                                                                    | Claude |
| 16 Dec 2026 | Admin and moderation console added (section 2.2, Stage 1.8, Phases 2, 7, 9; D-33)                                                                         | Claude |
| 16 Dec 2026 | Stage 1.6 built (travel plans and events)                                                                                                                 | Claude |
| 16 Dec 2026 | D-34: Trips tab is for travel plans; my stays, plans and events moved to the account                                                                      | Claude |
| 16 Dec 2026 | Arabic removed from the app for now; Arabic stage added (D-20)                                                                                            | Claude |
| 16 Dec 2026 | D-35: menus follow sign-in; test sign-in and sign-out; members-only pages ask to sign in                                                                  | Claude |
| 16 Dec 2026 | D-36: four test accounts (Guest, Host, Both, Admin) with permissions per role; admin console placeholder                                                  | Claude |
| 16 Dec 2026 | Visitor menu: "How trust works" removed (it stays in the footer and on the landing page)                                                                  | Claude |
| 16 Dec 2026 | Header: one layout signed in or out (menu in the middle, account actions on the right); "Trips" is the menu name for travel plans everywhere              | Claude |
| 16 Dec 2026 | Stage 1.7 built (reviews, reports and holds, trusted contacts and Trip Share, trust, guidelines and help pages, privacy); D-37                            | Claude |
| 16 Dec 2026 | Stage 1.8 built (admin and moderation console from the admin design); Moderator test account; D-38, D-39                                                  | Claude |
| 17 Dec 2026 | Phase 1 exit check: the six flow boards walked against the app, gaps built; Phase 1 done. D-1, D-4, D-5, D-38, D-39 answered                              | Claude |
| 17 Dec 2026 | D-3, D-9: Docker everywhere (own EU server); Phase 2 started with the local Docker database, schema, migrations and seed                                  | Claude |
| 17 Dec 2026 | Members' Home is the main page (`/home` removed); hosting moves into the account at `/account/hosting`; old links redirect                                | Claude |
| 17 Dec 2026 | Stage 2.4 part 4a: reviews, reports and appeals in the database; real ratings, response rates and reply speeds instead of placeholders                    | Claude |
| 17 Dec 2026 | Stage 2.4 part 3: messages, trusted contacts and Trip Share in the database; no built-in send failure                                                     | Claude |
| 17 Dec 2026 | Stage 2.4 part 2: travel plans and events in the database; design notes removed from hosting, plans and events                                            | Claude |
| 17 Dec 2026 | Stage 2.4 part 1: rooms, stays and hosting in the database; sample content moves to `src/server/db/sample`                                                | Claude |
| 17 Dec 2026 | D-34 changed: her own plans show in the Trips feed, marked as hers (no join or report button on them)                                                     | Claude |
| 18 Dec 2026 | Phase 4: Trusted guests only (D-17) and the limited listing for visitors (D-15)                                                                           | Claude |
| 18 Dec 2026 | Early bugs fixed: ID checks by a person, sign-up profile saved, holds that end, one staff list (`npm run staff:add`), sample dates from today             | Claude |
| 18 Dec 2026 | Phases 5 to 8 as far as they go without outside services; this plan's lists brought up to date                                                            | Claude |
| 18 Dec 2026 | Her account mode is saved and leads her account page; deleting an account needs a code; staff second step and 12-hour staff sessions; accessibility check | Claude |
| 17 Dec 2026 | Stage 2.3: real sign-in (Better Auth, password and codes), members in the database, `/admin` not found for non-staff                                      | Claude |
| 17 Dec 2026 | Home: "Our covenant" section; Stays page from the design: filter sidebar and pills, house cards, saved stays                                              | Claude |
| 17 Dec 2026 | Stage 2.4 part 4b: the admin console's records in the database, append-only audit log; `src/server/mock/` removed                                         | Claude |
| 18 Dec 2026 | ID-check page states D-38 again (photos deleted 30 days after the decision); plan brought up to date                                                      | Claude |
