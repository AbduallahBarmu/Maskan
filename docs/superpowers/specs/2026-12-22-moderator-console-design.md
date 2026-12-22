# Moderator console: safety and separate roles

Approved 22 December 2026. Four phases, each its own pull request; this file covers all four and details Phases 1 and 2.

## Why

Moderators and admins (called supervisors until now) shared one console: the same menu, chats, audit log and search. Some rules were only in the screens, staff accounts could be held from the member pages, and the console said "sent" where nothing was sent.

## Roles

| May                                                                        | Moderator       | Admin |
| -------------------------------------------------------------------------- | --------------- | ----- |
| Reports, appeals, ID checks, listings, trips, events, members, bookings    | Yes             | Yes   |
| Notes, warnings, sign out everywhere, hold until review or for 7 days      | Yes             | Yes   |
| Write to a member, from her record or a case                               | Yes             | Yes   |
| Hold for 30 days, ban                                                      | Asks            | Yes   |
| Take down and restore a live trip or event                                 | Yes             | Yes   |
| Lift a hold an admin set, reverse a ban, change a tier, delete an account  | No              | Yes   |
| Remove and restore a review                                                | Yes             | Yes   |
| Act on a case another moderator has                                        | No              | Yes   |
| Restore a trip, event or review an admin took down, or decide its appeal   | No              | Yes   |
| Read a reported or flagged chat (logged)                                   | No, one message | Yes   |
| Requests, audit log, moderation rules, search bar, platform numbers, Staff | No              | Yes   |
| Act on a staff account from the member pages                               | No              | No    |

The list is `staffCan` in `src/lib/admin-rules.ts`. The services check it before they change or show anything; `src/lib/permissions.ts` closes the admin pages in the proxy, and each page checks again. The stored role is still `supervisor`; only the name on screen changed.

## Phases

1. **Safety and separate roles** (below).
2. **Pages:** Trips and events, in a table each, with waiting, live, rejected and taken down; filters on Users and Bookings that match their columns; Appeals inside Reports; Flagged content and Travel plans go, flagged messages move to an admin list.
3. **Reaching members:** warnings, case messages and hold reasons in her account.
4. **Daily work and oversight:** My work by deadline, one owner per case, reviews removed and restored, a Staff page with shifts.

## Phase 1

- **Requests.** `staff_requests` holds what a moderator asks: a 30-day hold, a ban, or a look at a case. Choosing 30 days puts the account on hold until review at once, so nothing waits on the admin for safety. The admin approves by doing it on the usual page, which settles the request, or refuses with a reason the moderator reads on the case and the member's record.
- **Holds.** Dismissing a report lifts the automatic hold it caused, unless another urgent report about her is open. A hold a person set stays. Lifting needs a reason.
- **Private pictures.** Report screenshots, ID photos and pending listing photos need the second step, not only a staff session. An ID look closes after 30 minutes for both roles.
- **Blocked contacts.** A banned account keeps its email and phone, so they cannot sign up again. If the account is deleted, `blocked_contacts` keeps a keyed hash of them. Sign up answers "taken", the same as for a contact in use.
- **Honest wording.** "Write to them", "Alert her trusted contacts" and "Send her a copy of her data" sent nothing, so they are gone until they work; the other messages say only what happens.

## Phase 2

- **Trips and events** (`/admin/posts`, `src/server/services/admin/posts.ts`) replaces Travel plans and the trips and events in Flagged content. Waiting: oldest first, approve or reject with a reason. Live: reported first, take down with a reason. Rejected and taken down: who decided and why, and restore. Staff never change a member's words.
- **A takedown is stored as a rejection plus a record** (`taken_down_plans`, `taken_down_events`: by, at, reason). The owner sees why and can appeal to someone else, and women going see that it is not going ahead, with no new state to handle everywhere. The other way, a new "taken down" state, would touch every place that reads a state.
- **Restoring** needs a reason, kept only in the audit log. It is closed while an appeal exists, because someone else decides that, and a moderator cannot undo an admin's takedown.
- **Reports** about a post close with the decision: taken down or shown only by link is "we acted", kept is "no rule broken".
- **Filters** follow the table's columns, in order. Users: name, tier, roles, city, joined, status. Bookings: dates (stays with a day in the period), city, status; dispute, incident and cancelled are status choices, and the status column shows them.
- **Appeals** are a tab in Reports. **Flagged messages** (`/admin/flagged`) are a list for admins. The old addresses lead to the new pages.

## Phase 3

- **Messages from Maskan** (`notices`, `/account/notices`, `src/server/services/notices.ts`). She reads there: holds with the words written for her and the end date, a hold or ban that ended, warnings, answers to appeals, reports she sent that closed, what staff did to her trip or event, and what staff wrote to her. Unread ones show first on her account and as a line on Home, until she says she read them. An account on hold or closed can read them too.
- **What stays with staff:** who wrote it and the case behind it are stored, and never sent to her page or her data copy. The member's record shows what she was told and whether she read it.
- **Writing to a member** goes one way. From a case it goes to the reporter or to the reported account, and shows in the case's chain.
- **Never who reported.** A message, warning, hold message or takedown reason is refused if it has the first name of a woman who reported that account. It catches a name, not a description, so the form says it too.
- **One appeal per decision.** An answered appeal no longer blocks an appeal against a later hold.
- **Honest wording.** Pages no longer promise an email or a text, except sign-in codes.
- **Deleting an account** deletes its notices.

## Phase 4

- **My work** (`/admin`, `src/server/services/admin/work.ts`) is one list from every queue. Urgent reports first, then the closest deadline: 24 hours for other reports and ID checks, 48 for listings, 7 days for appeals, all as Maskan tells members. A new trip or event has to be answered before it starts. Disputes, admin requests and flagged messages have no promise yet, so they come last, oldest first. What this staff member may not decide, such as an appeal against her own decision, is left out.
- **One owner per case** (`ownership.ts`). Whoever acts on a report first has it, or takes it before that. Other moderators cannot act on it, nor on a trip, event or review whose reports she has. She hands it over or gives it back. An admin can always act. When the owner is off duty anyone may take it over, and an urgent one shows in everyone's list. Two people who take a case at once cannot both get it.
- **Reviews** (`/admin/reviews/[id]`). Staff see published, reported and removed reviews, not ones that still wait for the other side. Removing needs a reason the writer reads, closes the reports about it, and takes its rating out of the averages. Restoring needs a reason for the audit log. A removed review cannot be edited or deleted, and the answer to it stays published. Its writer can appeal each removal once (`/account/reviews/appeal/[id]`), under the same rules as a trip or event: someone else answers, only an admin if an admin removed it, and nobody restores it another way while the appeal exists. Upheld, the review and its rating come back.
- **Shifts** (`staff_shifts`, `/admin/staff`). Admins plan them, once, daily for a week, or weekly for a month: Istanbul time, 12 hours at most because a staff session ends then, never overlapping. "On duty until" comes from them. `staff.duty_until` is kept but no longer shown. People join, and change role, with `npm run staff:add`.

## Approaches

- **Requests as their own table (chosen).** One place for waiting and answered, with who and why.
- **A state on the hold or ban.** No new table, but a refused ban would leave a trace on an account that was never banned.
- **Only the audit log and case history.** What "Send to a supervisor" did: nothing waited anywhere, so nobody saw it.

## Not included

Blocking the ID document itself (needs the ID vendor, D-6), and email or text to anyone (D-5).
