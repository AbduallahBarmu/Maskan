# Admin dashboard: control, then communication

Approved 22 Dec 2026. Two phases; Phase 2 starts only after Phase 1 is reviewed.

## Why

What each role may do is fixed in the code, staff are added from a terminal and cannot be
removed, and the audit log misses sign-ins, opened records and staff changes. Admins need to
run Maskan from the dashboard, and an owner needs to see and decide who holds which power.

## Phase 1: control

**Access levels.** Owner, Admin, Moderator. An owner holds every permission and is the only
one who changes permissions, manages admins and owners, and downloads the audit log. An owner
is stored as `owner` on the staff list; her account role stays `admin`.

**Permissions.** One list in `src/lib/role-permissions.ts`, for staff and for members. The
database keeps only what differs from the recommended setting (`role_permissions`), so a
permission added later starts at its recommended setting. Permissions are read once per
request, so a change applies from each person's next click. Services check them; the screens
only follow.

**Locked, whoever asks.**

- Moderators never read chats, see the audit log, search the platform, answer staff requests,
  change the moderation rules or manage staff.
- Only owners change permissions, manage admins and owners, and download the audit log.
- Members can always report, block, appeal, download their data and delete their account:
  these are not on the list, so nothing can turn them off.

**Members.** A woman with several roles may do what any of them allows. Turning something off
stops new ones only: stays, trips and events that exist go on.

**Staff.** Added by sign-in email or phone; she signs up first. Refused for an account on hold
or banned, and for one with stays still to come, because staff cannot use the member side.
Nobody changes or removes herself, and the last owner stays. Someone who leaves is kept as a
past name, so old decisions still show who made them; her sessions end, her authenticator is
forgotten, her coming shifts go and her open cases go back to the team.

**Audit log.** Adds sign-ins, opened member records, staff and permission changes (before and
after) and downloads. Each new entry points at the member, case or post it is about. An opened
record is logged once per person per half hour. Entries from before have no link.

## Phase 2: communication and overview

Announcements (a bell with "For you" and "News", a banner on the home page for important
ones), an overview with week-on-week numbers, and deadlines for disputes (48 h) and flagged
messages (24 h).

## Approaches considered

- **Stored differences from a recommended list** (chosen): small, safe defaults, new
  permissions need no data change.
- **Permissions per person:** more flexible, but soon nobody knows who can do what.
- **Free-form roles made by admins:** more than a small team needs; the list can grow to it.

## Not now

Email about announcements (no provider yet), a real retention period for the audit log (needs
legal advice; nothing is deleted until then).
