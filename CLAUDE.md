# Maskan — Project Guide for Claude Code

Maskan (مَسْكَن) is a mobile app for Muslim women: safe stays hosted by verified women, plus community events. Travelers book stays, hosts open their homes, organizers run events.

Read `design/flows.md` before working on any screen. It lists every screen, the navigation structure, and the actions on each screen.

---

## Stack

- **React Native + Expo** (managed workflow), **TypeScript**, strict mode
- **Expo Router** for navigation (file-based, typed routes)
- **Zustand** for global state (session, role, filters), **TanStack Query** for server state
- **react-native-svg** for icons and the Islamic pattern
- **expo-secure-store** for tokens, **AsyncStorage** for non-sensitive prefs
- **react-hook-form** + **zod** for forms and validation
- **i18n**: `i18next` + `react-i18next`, English and Arabic, RTL supported
- Fonts via `expo-font`: **Cormorant Garamond** (display/titles), **Amiri** (Arabic), system sans (SF Pro on iOS / Roboto on Android) for body

Do not add a UI kit (no NativeBase, no Tamagui, no react-native-paper). Components are hand-built from the design system.

## Commands

```bash
npm install
npx expo start          # dev server
npx expo start --ios    # iOS simulator
npx expo start --android
npm run lint
npm run typecheck
```

## Folder structure

```
app/                      # Expo Router routes only — thin screens
  (auth)/                 # splash, login, register steps
  (tabs)/                 # role-aware tab layout
  listing/[id].tsx
  booking/[id].tsx
  chat/[id].tsx
  host/                   # dashboard, listings, new-listing steps
  organizer/              # hub, event detail
  profile/                # profile, edit, become-a-host
src/
  components/             # shared, reusable UI (Button, Input, Card…)
  features/               # screen-specific components, grouped by feature
    auth/ search/ listing/ booking/ chat/ host/ organizer/ profile/
  theme/                  # tokens.ts, typography.ts, shadows.ts, pattern.tsx
  icons/                  # one SVG component per icon
  store/                  # zustand stores
  api/                    # API client + hooks (mock layer until backend exists)
  types/                  # shared TypeScript types
  i18n/                   # en.json, ar.json
  utils/
design/                   # the HTML design files + flows.md (reference, never imported)
```

Screens in `app/` stay thin: layout and data wiring only. Anything visual and reusable goes in `src/components/`; anything visual used by one feature goes in `src/features/<feature>/`.

## Design tokens — never hardcode a value

All values come from `src/theme/tokens.ts`. If a value is missing there, add it to tokens first, then use it.

### Colour

| Token | Hex | Use |
|---|---|---|
| `sage` | `#9BA17F` | primary |
| `deepSage` | `#6E7454` | active states, icons, host avatar |
| `peach` | `#E8A055` | CTA, badges, organizer avatar |
| `cream` | `#F5F3EE` | screen surface |
| `tan` | `#D4C4B0` | secondary |
| `softBlue` | `#A8C5D6` | accent |
| `brown` | `#8B6F47` | secondary text, traveler avatar |
| `beige` | `#E6DDD0` | borders |
| `ink` | `#3B2F22` | primary text, admin avatar |
| `muted` | `#A8977F` | inactive tab icons/labels |
| `white` | `#FFFFFF` | cards |

Status pill colours (background / text / dot):

| Status | bg | fg | dot |
|---|---|---|---|
| Pending | `#FBEBD9` | `#8A5320` | `#E8A055` |
| Confirmed | `#DDE2CC` | `#4A4F36` | `#6E7454` |
| Completed | `#E3EDF3` | `#3F5A6A` | `#A8C5D6` |
| Cancelled | `#F7E4E1` | `#A63A30` | `#C4493D` |
| Declined | `#FFFFFF` | `#A63A30` | `#C4493D` + 1.5px red inset ring |

Declined must never read as Cancelled at a glance — it is the only outlined pill.

### Type

| Role | Font | Size / line height |
|---|---|---|
| Display | Cormorant 600 | 34 / 36 |
| Title | Cormorant 600 | 22 / 26 |
| Nav title | Cormorant 600 | 21 |
| Body | system sans 400 | 16 / 23 |
| Caption | system sans 600 | 13 / 18 |
| Arabic | Amiri 400 | — |

Input text is always 16px (prevents iOS zoom).

### Shape, spacing, touch

| Token | Value |
|---|---|
| Screen margin | 16 |
| Card gap | 16 |
| Input radius | 18 |
| Card radius | 28 |
| Sheet top radius | 32 |
| Button radius | full pill |
| Button / input height | 52 |
| Min touch target | 44 |
| Top nav bar height | 56 |
| Tab bar | 49 + 34 home-indicator safe area |
| Base frame | 390 × 844 |

Card shadow: one very soft shadow only — `0 1px 3px rgba(59,47,34,.12)`. No heavy elevation anywhere.

Islamic pattern: eight-point star lattice, 60px tile, deep sage stroke at **4% opacity**. Felt, not seen. Used behind empty states and OTP screens.

## Components

Build these once in `src/components/` and reuse them everywhere. Never re-style a one-off variant inside a screen.

`Button` (primary peach / secondary / ghost / disabled, pressed = darken + 98% scale) · `IconButton` (44×44, on-surface / over-photo white fill / filled-primary) · `TextField` (label above, error text, password toggle) · `PickerSheet` (Cancel / Done) · `Stepper` (− value +) · `Chip` · `Toggle` · `Slider` · `Card` · `ListingCard` · `EventCard` · `BookingCard` · `StatusPill` (28px + 22px compact) · `Avatar` (initials only, sizes 32/40/48/64/80, fill by role) · `BottomSheet` (32px top corners, 36×5 handle, 35% ink scrim) · `TopBar` (56px, three slots) · `TabBar` (role-aware) · `EmptyState` (64px line icon, serif heading, caption, one peach action, pattern behind) · `Skeleton` (mirrors the real card exactly, chrome stays real) · `OtpInput` + `Keypad`

**Avatars are initials only — no profile photos anywhere in the UI.** Fill colour signals role: Host = deep sage, Organizer = peach, Traveler = brown, Admin = ink.

## Roles and navigation

Four roles. The role decides the fourth tab. A user can hold more than one role.

| Role | Tabs |
|---|---|
| Traveler | Home · Search · Inbox · **Bookings** · Profile |
| Host | Home · Search · Inbox · **Dashboard** · Profile |
| Organizer | Home · Search · Inbox · **Hub** · Profile |
| Admin | Home · **Admin** · Inbox · Profile (four tabs) |

Active tab: deep sage icon + label, weight 600. Inactive: `#A8977F`, weight 500. A peach count badge appears on the Inbox tab only.

The tab bar reads the role from the session store. Never hardcode a tab set in a screen.

## Conventions

- TypeScript everywhere. No `any`. Props typed with an exported `interface`.
- Components: `PascalCase.tsx`, one component per file, named export plus default for routes.
- Hooks: `useThing.ts`. Stores: `useThingStore.ts`.
- Styles with `StyleSheet.create` at the bottom of the file, referencing tokens.
- All user-facing strings go through i18n keys — no literals in JSX.
- Every list screen implements three states: **loading** (skeleton), **empty** (EmptyState), **error** (retry).
- Respect safe areas with `react-native-safe-area-context` on every screen.
- No `console.log` in committed code.

## Product rules worth knowing

- Maskan is women-only. Copy uses "sisters", "she/her", and warm, calm language. Match the tone in the designs; never write generic marketplace copy.
- A listing's exact address is hidden until a booking is confirmed — only the neighbourhood shows.
- A booking request is not a payment. Copy: *You won't be charged until [host] accepts.*
- Hosts may host as **sadaqah**: the stay is free and the host earns 20 hospitality credits per night. Show "Free" instead of a rate.
- Maskan takes a **5% community fee** on paid stays; the host sees guest-pays, fee, and earnings in the pricing step.
- Cleaning fee in the mock data is £15.
- Booking refs follow `MSK-####`.
- Cancellation (Flexible): free until 48h before check-in for a full refund; after that, the first night is non-refundable.
- Profile photos are visible only to verified sisters; everyone else sees initials.
- Listing photos should contain no people or faces.

## Working agreements

- Work one screen at a time. Before writing a screen, check `design/flows.md` for its actions and its neighbours in the flow.
- Reuse existing components. If a screen seems to need a new shared component, say so before building it.
- Mock data lives in `src/api/mock/` with the same shape the real API will return. Screens never hold hardcoded data.
- For screens listed as "not yet designed" in `flows.md`, build a minimal placeholder that matches the design system and note it as a TODO. Don't invent an elaborate design.
- Don't install a package without saying why first.
- After each screen, make sure `npm run typecheck` and `npm run lint` pass.
