import 'server-only';
import { staffCan } from '@/lib/admin-rules';
import type { AppealDecision, StaffMember } from '@/types/admin';
import type { Appeal } from '@/types/report';
import { bans, holds } from '../../mock/admin';
import { events } from '../../mock/events';
import type { HostListing } from '@/types/hosting';
import { listingStore } from '../../store/listings';
import { getAllHostListings } from '../listings';
import { appeals, reports } from '../../mock/reports';
import { liftHold, reverseBan } from './accounts';
import { audit, memberName, memberNames } from './core';

/**
 * Appeals against a hold, a ban, or a rejected listing or event, answered within 7 days.
 * A different person from the one who decided must answer; reversing a ban needs a
 * supervisor.
 */

export interface AppealView {
  appeal: Appeal;
  name: string;
  /** Who made the decision she appeals, and why. */
  original?: { by: string; reason: string };
  /** The rejected listing or event, for those appeals. */
  subject?: { title: string; href: string };
  evidence: number;
  /** Why this staff member may not decide it, if so. */
  blocked?: 'sameStaff' | 'supervisor';
}

function originalOf(appeal: Appeal, hostListings: HostListing[]): AppealView['original'] {
  switch (appeal.about) {
    case 'banned':
    case 'onHold': {
      const d = appeal.about === 'banned' ? bans[appeal.memberId] : holds[appeal.memberId];
      return d && { by: d.by, reason: d.reason };
    }
    case 'listing': {
      const l = hostListings.find((x) => x.id === appeal.subjectId);
      return l?.rejectedBy ? { by: l.rejectedBy, reason: l.rejectionReason ?? '' } : undefined;
    }
    case 'event': {
      const e = events.find((x) => x.id === appeal.subjectId);
      return e?.rejectedBy ? { by: e.rejectedBy, reason: e.rejectionReason ?? '' } : undefined;
    }
  }
}

function subjectOf(appeal: Appeal, hostListings: HostListing[]): AppealView['subject'] {
  if (appeal.about === 'listing') {
    const l = hostListings.find((x) => x.id === appeal.subjectId);
    return l && { title: l.draft.title, href: `/admin/listings/${l.id}` };
  }
  if (appeal.about === 'event') {
    const e = events.find((x) => x.id === appeal.subjectId);
    return e && { title: e.title, href: `/admin/content/event/${e.id}` };
  }
  return undefined;
}

function view(
  by: StaffMember,
  appeal: Appeal,
  name: string,
  hostListings: HostListing[],
): AppealView {
  const original = originalOf(appeal, hostListings);
  let blocked: AppealView['blocked'];
  if (original?.by === by.id) blocked = 'sameStaff';
  else if (appeal.about === 'banned' && !staffCan(by.role, 'reverseBan')) blocked = 'supervisor';
  return {
    appeal,
    name,
    original,
    subject: subjectOf(appeal, hostListings),
    evidence: reports.filter((r) => r.subjectId === appeal.memberId).length,
    blocked,
  };
}

export async function getAppeals(by: StaffMember): Promise<AppealView[]> {
  const nameOf = await memberNames(appeals.map((a) => a.memberId));
  const hostListings = await getAllHostListings();
  return appeals
    .map((a) => view(by, a, nameOf(a.memberId), hostListings))
    .sort(
      (a, b) =>
        Number(!!a.appeal.decision) - Number(!!b.appeal.decision) ||
        b.appeal.at.localeCompare(a.appeal.at),
    );
}

export type AppealResult =
  | { ok: true }
  | {
      ok: false;
      reason: 'notFound' | 'decided' | 'sameStaff' | 'supervisor' | 'failed' | 'invalid';
    };

/**
 * Upholding ("lift") lifts the hold, reverses the ban, or puts the listing or event live.
 * A warning only applies to a ban.
 */
export async function decideAppeal(
  by: StaffMember,
  appealId: string,
  decision: AppealDecision,
  now: Date,
): Promise<AppealResult> {
  const appeal = appeals.find((a) => a.id === appealId);
  if (!appeal) return { ok: false, reason: 'notFound' };
  if (appeal.decision) return { ok: false, reason: 'decided' };
  if (decision === 'warning' && appeal.about !== 'banned') return { ok: false, reason: 'invalid' };
  const v = view(by, appeal, await memberName(appeal.memberId), await getAllHostListings());
  if (v.blocked) return { ok: false, reason: v.blocked };
  if (decision !== 'keep') {
    if (appeal.about === 'listing' || appeal.about === 'event') {
      if (appeal.about === 'listing') {
        const listing = (await listingStore().get(appeal.subjectId ?? ''))?.host;
        if (!listing || listing.state !== 'rejected') return { ok: false, reason: 'failed' };
        await listingStore().publish(listing.id, now);
        await listingStore().update(listing.id, { rejectionReason: null });
      } else {
        const event = events.find((x) => x.id === appeal.subjectId);
        if (!event || event.state !== 'rejected') return { ok: false, reason: 'failed' };
        event.state = 'live';
        event.rejectionReason = undefined;
      }
    } else {
      const done =
        appeal.about === 'banned'
          ? await reverseBan(by, appeal.memberId, decision === 'warning', now)
          : await liftHold(by, appeal.memberId, 'Appeal upheld', now);
      if (!done.ok) return { ok: false, reason: 'failed' };
    }
  }
  appeal.decision = decision;
  appeal.decidedBy = by.id;
  appeal.decidedAt = now.toISOString();
  audit(by.id, 'decidedAppeal', v.subject?.title ?? v.name, decision, now);
  return { ok: true };
}
