import 'server-only';
import { isoDay } from '@/lib/stay-rules';
import type { Member } from '@/types/member';
import { events, rsvps } from '../mock/events';
import { blocks, threads } from '../mock/messages';
import { plans } from '../mock/plans';
import { appeals, reports } from '../mock/reports';
import { reviews } from '../mock/reviews';
import { tripShares, trustedContacts } from '../mock/safety';
import { listingStore } from '../store/listings';
import { memberStore } from '../store/members';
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
    plans: plans.filter(
      (p) => p.posterId === member.id || p.members.some((m) => m.memberId === member.id),
    ),
    events: {
      organised: events.filter((e) => e.organizerId === member.id),
      rsvps: rsvps.filter((r) => r.memberId === member.id),
    },
    // Her own messages only: the other women's words are theirs.
    messages: threads
      .filter((t) => t.memberIds.includes(member.id))
      .flatMap((t) =>
        t.messages
          .filter((m) => m.senderId === member.id)
          .map((m) => ({ threadId: t.id, sentAt: m.sentAt, body: m.body })),
      ),
    blocked: blocks.filter((b) => b.blockerId === member.id).map((b) => b.blockedId),
    reviewsWritten: reviews.filter((r) => r.authorId === member.id && !r.deleted),
    reports: reports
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
    appeals: appeals.filter((a) => a.memberId === member.id),
    trustedContacts: trustedContacts[member.id] ?? [],
    tripShares: tripShares.filter((s) => s.memberId === member.id),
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
  for (const plan of plans) {
    if (plan.posterId === member.id && !plan.cancelled) plan.cancelled = true;
    plan.members = plan.members.filter((m) => m.memberId !== member.id);
  }
  for (let i = rsvps.length - 1; i >= 0; i--) {
    if (rsvps[i].memberId === member.id) rsvps.splice(i, 1);
  }
  for (const share of tripShares) {
    if (share.memberId === member.id && !share.stoppedAt) share.stoppedAt = at;
  }
  delete trustedContacts[member.id];
  return { ok: true };
}

export function isDeleted(member: Member | undefined): boolean {
  return !!member?.deletedAt;
}
