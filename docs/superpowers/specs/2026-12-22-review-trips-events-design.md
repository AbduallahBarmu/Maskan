# A moderator approves every trip and event

Approved by the owner on 22 Dec 2026.

## Why

Trips (travel plans) went live with no check, and events were checked only until the organizer had held two. A moderator should see every one before other women can find it or join it.

## What it does

1. Every new trip and event starts `underReview`, for every member, every time, link-only trips included.
2. While it waits, only its owner and staff see it. It is in no list, its address answers "not found" to others, and nobody can join. She can edit or cancel it.
3. A moderator or supervisor approves it, or refuses it with a reason, from Flagged content. She also sees an event's exact meeting point.
4. Approved: it is in the lists and can be joined. Refused: it stays hidden; the owner reads the reason on it and on her account, and can appeal once.
5. A major edit to a live one sends it back to review: route or description of a trip; title, description, area or meeting point of an event. Women already in it still see it and keep their chat; nobody new gets in. Other edits stay live.
6. Trips and events live before this change stay live.

## Approaches

- **A state on the trip, as events have (chosen).** `travel_plans.state` with the reason and who refused. The same shape as events, so the queue, appeals and account read both alike.
- **A separate review table.** Keeps history, but every read of a trip would need a join, and events would work differently.
- **Reusing `cancelled` or `visibility`.** No migration, but it mixes up "she cancelled" with "not approved yet".

## Calls made while building

- If the owner changes the post while a moderator is reading it, the decision is refused and she is asked to read it again. Otherwise an edit could be approved unread.
- A pending request to join can be declined but not accepted until the post is approved.
- Check-in still works for an event sent back to review if women are going, so an edit on the day does not lock the organizer out.
- After a refusal, women already in it see that it is not going ahead, without the reason.

## Not included

Emails about the decision (Maskan does not send email yet), and showing the moderator what changed since the last approval.
