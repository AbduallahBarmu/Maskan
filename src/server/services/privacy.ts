import 'server-only';
import { isoDay } from '@/lib/stay-rules';
import type { Member } from '@/types/member';
import type { TravelPlan } from '@/types/plan';
import type { Stay } from '@/types/stay';
import { alertStore } from '../store/alerts';
import { eventStore } from '../store/events';
import { listingStore } from '../store/listings';
import { memberStore } from '../store/members';
import { messageStore } from '../store/messages';
import { announcementStore } from '../store/announcements';
import { noticeStore } from '../store/notices';
import { planStore } from '../store/plans';
import { reportStore } from '../store/reports';
import { reviewStore } from '../store/reviews';
import { safetyStore } from '../store/safety';
import { savedStore } from '../store/saved';
import { stayStore } from '../store/stays';
import { getNotices } from './notices';
import { removeEventPicturesOf } from './event-pictures';
import { removeProfilePhoto } from './profile-photos';

/**
 * Privacy and data (Stage 1.7): a copy of her data, which she downloads from her account
 * (emailed as a link once Maskan sends email, D-5), and deleting her account. Her ID
 * pictures are deleted 30 days after their check was decided (upkeep job, D-38); her
 * profile photo goes at once.
 */

const LIVE = ['requested', 'question', 'confirmed'];

/** Every listing she hosts or hosted, removed ones too: their stays are hers as host. */
async function listingIdsOf(hostId: string): Promise<string[]> {
  return (await listingStore().all()).filter((r) => r.host.hostId === hostId).map((r) => r.host.id);
}

/** Why a trip or event was refused is hers to know; who on the staff did it is not. */
const withoutStaff = <T extends { rejectedBy?: string }>(post: T) => ({
  ...post,
  rejectedBy: undefined,
});

/**
 * Her stay without what the host told only Maskan: why she declined or cancelled, and that
 * she reported her.
 */
const asGuest = (stay: Stay) => ({
  ...stay,
  declineReason: undefined,
  hostCancelReason: undefined,
  heldForReport: undefined,
});

/**
 * A trip she posted or asked to join. What other women wrote to join, and who they are, is
 * theirs; why a trip was refused is for the woman who posted it.
 */
const planFor =
  (memberId: string) =>
  ({ members, rejectionReason, ...plan }: TravelPlan) => ({
    ...withoutStaff(plan),
    ...(plan.posterId === memberId && { rejectionReason }),
    members: members.filter((m) => m.memberId === memberId),
    companionCount: members.filter((m) => m.memberId !== memberId && m.status === 'accepted')
      .length,
  });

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
    stays: stays.filter((s) => s.guestId === member.id).map(asGuest),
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
    plans: (await planStore().forMember(member.id)).map(planFor(member.id)),
    events: {
      organised: (await eventStore().all())
        .filter((e) => e.organizerId === member.id)
        .map(withoutStaff),
      rsvps: await eventStore().rsvpsOf(member.id),
    },
    // Her own messages only, in every chat she was in: the other women's words are theirs.
    messages: (await messageStore().all()).flatMap((t) =>
      t.messages
        .filter((m) => m.senderId === member.id)
        .map((m) => ({ threadId: t.id, sentAt: m.sentAt, body: m.body })),
    ),
    blocked: await messageStore().blockedBy(member.id),
    reviewsWritten: (await reviewStore().all())
      .filter((r) => r.authorId === member.id && !r.deleted)
      // Why it was removed is hers to know; who on the staff did it is not.
      .map(({ removal, ...r }) => ({ ...r, ...(removal && { removedReason: removal.reason }) })),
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
    appeals: (await reportStore().appeals())
      .filter((a) => a.memberId === member.id)
      // The answer is hers; who on the staff gave it is not.
      .map((a) => ({ ...a, decidedBy: undefined })),
    trustedContacts: await safetyStore().contacts(member.id),
    tripShares: await safetyStore().shares(member.id),
    savedStays: await savedStore().ids(member.id),
    messagesFromMaskan: await getNotices(member.id),
    newsRead: await newsReadBy(member.id),
    alerts: (await alertStore().forMember(member.id)).map(({ kind, city, createdAt }) => ({
      kind,
      city,
      createdAt,
    })),
  };
}

/** The news she opened, by title, and when. */
async function newsReadBy(memberId: string): Promise<Array<{ title: string; readAt: string }>> {
  const reads = await announcementStore().readsOf(memberId);
  return (await announcementStore().all()).flatMap(({ id, title }) => {
    const readAt = reads.get(id);
    return readAt ? [{ title, readAt }] : [];
  });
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
  await noticeStore().removeOf(member.id);
  await announcementStore().removeReadsOf(member.id);
  await removeProfilePhoto(member);
  await removeEventPicturesOf(member.id);
  for (const alert of await alertStore().forMember(member.id)) {
    await alertStore().remove(member.id, alert.kind, alert.city);
  }
  return { ok: true };
}

export function isDeleted(member: Member | undefined): boolean {
  return !!member?.deletedAt;
}
