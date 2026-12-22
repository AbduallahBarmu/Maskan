# Moderator console: safety and separate roles

Approved 22 December 2026. Four phases, each its own pull request; this file covers all four and details Phase 1.

## Why

Moderators and admins (called supervisors until now) shared one console: the same menu, chats, audit log and search. Some rules were only in the screens, staff accounts could be held from the member pages, and the console said "sent" where nothing was sent.

## Roles

| May                                                                       | Moderator       | Admin |
| ------------------------------------------------------------------------- | --------------- | ----- |
| Reports, appeals, ID checks, listings, trips, events, members, bookings   | Yes             | Yes   |
| Notes, warnings, sign out everywhere, hold until review or for 7 days     | Yes             | Yes   |
| Hold for 30 days, ban                                                     | Asks            | Yes   |
| Lift a hold an admin set, reverse a ban, change a tier, delete an account | No              | Yes   |
| Read a reported or flagged chat (logged)                                  | No, one message | Yes   |
| Requests, audit log, moderation rules, search bar, platform numbers       | No              | Yes   |
| Act on a staff account from the member pages                              | No              | No    |

The list is `staffCan` in `src/lib/admin-rules.ts`. The services check it before they change or show anything; `src/lib/permissions.ts` closes the admin pages in the proxy, and each page checks again. The stored role is still `supervisor`; only the name on screen changed.

## Phases

1. **Safety and separate roles** (below).
2. **Pages:** Trips and events with waiting, live, rejected and taken down; filters on Users and Bookings that match their columns; Appeals inside Reports; Flagged content and Travel plans go, flagged messages move to an admin list.
3. **Reaching members:** warnings, case messages and hold reasons in her account.
4. **Daily work and oversight:** My work by deadline, one owner per case, reviews removed and restored, a Staff page with shifts.

## Phase 1

- **Requests.** `staff_requests` holds what a moderator asks: a 30-day hold, a ban, or a look at a case. Choosing 30 days puts the account on hold until review at once, so nothing waits on the admin for safety. The admin approves by doing it on the usual page, which settles the request, or refuses with a reason the moderator reads on the case and the member's record.
- **Holds.** Dismissing a report lifts the automatic hold it caused, unless another urgent report about her is open. A hold a person set stays. Lifting needs a reason.
- **Private pictures.** Report screenshots, ID photos and pending listing photos need the second step, not only a staff session. An ID look closes after 30 minutes for both roles.
- **Blocked contacts.** A banned account keeps its email and phone, so they cannot sign up again. If the account is deleted, `blocked_contacts` keeps a keyed hash of them. Sign up answers "taken", the same as for a contact in use.
- **Honest wording.** "Write to them", "Alert her trusted contacts" and "Send her a copy of her data" sent nothing, so they are gone until they work; the other messages say only what happens.

## Approaches

- **Requests as their own table (chosen).** One place for waiting and answered, with who and why.
- **A state on the hold or ban.** No new table, but a refused ban would leave a trace on an account that was never banned.
- **Only the audit log and case history.** What "Send to a supervisor" did: nothing waited anywhere, so nobody saw it.

## Not included

Blocking the ID document itself (needs the ID vendor, D-6), and email or text to anyone (D-5).
