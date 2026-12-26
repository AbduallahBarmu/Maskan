# Staff can delete a listing

Approved by the owner on 26 Dec 2026.

## Why

Staff can approve, send back or reject a listing under review, but cannot take down one that is live, paused, rejected or still a draft. An unsafe or fake home must come off Maskan at once, whatever state it is in.

## Decided by the owner

- Admins and moderators can delete a listing in any state. The permission is on the Roles page and can be switched per role.
- Upcoming bookings are cancelled and each guest gets a message.
- Staff must give a reason, and the host reads it.
- Paused listings get a tab on the Listings page. Drafts appear only on their host's page in the staff console.

## What it does

1. **Permission.** "Delete listings" (`deleteListings`), in the queues group, on for admins and moderators. Owners always have it. The server checks it on every delete.
2. **Where.** A "Delete listing" section on the staff listing page, shown in every state to staff with the permission. The Listings page gets a "Paused" tab. The member page gets a "Listings" card with all of her listings, drafts included, each with its state.
3. **Confirmation.** A separate page shows the title, the host, how many confirmed bookings will be cancelled and how many requests closed, and whether a guest is staying now. Staff write the reason (up to 500 characters) and press "Delete listing".
4. **The listing** gets the existing `removed` status. It leaves the Stays page, its public page, the host's list and the staff queues. The record stays, so past stays keep their history.
5. **Bookings.** Confirmed stays that start after today, and requests still waiting, become `cancelledByMaskan`. Their nights are freed and their timed jobs end. A stay whose check-in day has come goes on, with its address and chat.
6. **Guests** each get a "Message from Maskan": the listing is no longer on Maskan and her booking or request is cancelled. It never gives the reason. Her trip page says Maskan cancelled it, not the host.
7. **The host** gets a "Message from Maskan" with the listing's title and the reason. It is refused if it names a woman who reported her.
8. **Audit log.** A new `deletedListing` entry with the staff member, title, reason and the number of bookings and requests cancelled. It opens the host's record, as the listing's own page is gone.

## Approaches

For the bookings:

- **A new booking status, `cancelledByMaskan` (chosen).** Both women read what really happened, and it never counts against the host. Every place that lists statuses needs the new one.
- **Reusing `cancelledByHost` with a new reason.** Smaller, but the guest would read "{host} had to cancel", which is untrue, and it would need an exception in the host's cancellation count.

For the listing:

- **The existing `removed` status (chosen).** Every public page already respects it.
- **Permanent erase.** Breaks past stays and loses a record a safety case may need.

## Calls made while designing

- Both the listing page and the Listings page open with either the "listings" or the "delete listings" permission, so each switch works alone. Approving still needs "listings".
- A host can no longer accept a request on a removed listing.
- Nothing can bring a removed listing back by accident: a colleague's approval sent at the same moment is refused.
- The listing is removed first and its bookings cancelled next. Running the deletion again finishes any cancellations that were interrupted.
- One additive migration: new values for the booking status, who cancelled, audit action and notice kinds. No data is changed or deleted.

## Not included

- Undoing a deletion, or appealing one in the app. The host can create a new listing, which staff review as usual.
- Email or text to guests and hosts: Maskan has no provider yet, so they read it in their accounts.

## Tests

- Unit: each state, the permission off, a missing reason, a reason naming a reporter, which bookings are cancelled or kept, no count against the host, no accepting afterwards.
- Database: the new statuses, freed nights, and a removed listing that stays removed.
- Browser: a moderator deletes a live listing; an owner switches the permission off and the server refuses; desktop and phone.
