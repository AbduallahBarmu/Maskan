import 'server-only';
import { isoDay } from '@/lib/stay-rules';
import type { Member } from '@/types/member';
import { eventStore } from '../store/events';
import { listingStore } from '../store/listings';
import { memberStore } from '../store/members';
import { messageStore } from '../store/messages';
import { planStore } from '../store/plans';
import { reportStore } from '../store/reports';
import { reviewStore } from '../store/reviews';
import { safetyStore } from '../store/safety';
import { stayStore } from '../store/stays';

/**
 * Privacy and data (Stage 1.7): a copy of her data, and deleting her account.
 * TODO(Phase 2): the export is built by a job and emailed as a link; deleting also
 * removes her ID check result and photos from storage after the legal hold period.
 */

const LIVE = ['requested', 'question', 'confirmed'];

/** Every listing she hosts or hosted, removed ones too: their stays are hers as host. */
async function listingIdsOf(hostId: string): Promise<string[]> {
  return (await listingStore().all()).filter((r) => r.host.hostId === hostId).map((r) => r.host.id);
}

/** Everything Maskan holds about her, as she would see it. Others' private data stays out. */
export async function exportData(member: Member, now: Date) {
  const hostListingIds = await listingIdsOf(member.id);
  const stays = await stayStore().all();
  return {
    exportedAt: now.toISOString(),
    profile: {
      id: member.id,
      firstName: member.firstName,
      contact: member.contact,
      city: member.city,
      languages: member.languages,
      roles: member.roles,
      verification: member.verification,
      memberSince: member.memberSince,
    },
    stays: stays.filter((s) => s.guestId === member.id),
    staysHosted: stays
      .filter((s) => hostListingIds.includes(s.listingId))
      .map(({ id, reference, listingId, checkIn, checkOut, guests, status }) => ({
        id,
        reference,
        listingId,
        checkIn,
        checkOut,
        guests,
        status,
      })),
    plans: await planStore().forMember(member.id),
    events: {
      organised: (await eventStore().all()).filter((e) => e.organizerId === member.id),
      rsvps: await eventStore().rsvpsOf(member.id),
    },
    // Her own messages only, in every chat she was in: the other women's words are theirs.
    messages: (await messageStore().all()).flatMap((t) =>
      t.messages
        .filter((m) => m.senderId === member.id)
        .map((m) => ({ threadId: t.id, sentAt: m.sentAt, body: m.body })),
    ),
    blocked: await messageStore().blockedBy(member.id),
    reviewsWritten: (await reviewStore().all()).filter(
      (r) => r.authorId === member.id && !r.deleted,
    ),
    reports: (await reportStore().all())
      .filter((r) => r.reporterId === member.id)
      .map(({ id, reference, target, category, details, createdAt, status, outcome }) => ({
        id,
        reference,
        target,
        category,
        details,
        createdAt,
        status,
        outcome,
      })),
    appeals: (await reportStore().appeals()).filter((a) => a.memberId === member.id),
    trustedContacts: await safetyStore().contacts(member.id),
    tripShares: await safetyStore().shares(member.id),
  };
}

export type DeleteResult = { ok: true } | { ok: false; reason: 'upcomingStays'; count: number };

/** Stays still to come, as guest or host. They must be cancelled or declined first. */
export async function upcomingStays(memberId: string, now: Date): Promise<number> {
  const today = isoDay(now);
  const hostListingIds = await listingIdsOf(memberId);
  return (await stayStore().all()).filter(
    (s) =>
      LIVE.includes(s.status) &&
      s.checkOut >= today &&
      (s.guestId === memberId || hostListingIds.includes(s.listingId)),
  ).length;
}

/**
 * Closes her account: she can no longer sign in, her profile and listings disappear,
 * her plans are cancelled and her shares stop. Her reviews stay, signed "Former member".
 */
export async function deleteAccount(member: Member, now: Date): Promise<DeleteResult> {
  const count = await upcomingStays(member.id, now);
  if (count > 0) return { ok: false, reason: 'upcomingStays', count };
  const at = now.toISOString();
  // Her password, sessions and contact go with the sign-in (forgetSignIn, src/server/auth).
  await memberStore().update(member.id, { deletedAt: at });
  for (const plan of await planStore().forMember(member.id)) {
    if (plan.posterId === member.id) plan.cancelled = true;
    plan.members = plan.members.filter((m) => m.memberId !== member.id);
    await planStore().save(plan);
  }
  await eventStore().deleteRsvpsOf(member.id);
  await safetyStore().stopSharesOf(member.id, at);
  await safetyStore().deleteContactsOf(member.id);
  return { ok: true };
}

export function isDeleted(member: Member | undefined): boolean {
  return !!member?.deletedAt;
}
