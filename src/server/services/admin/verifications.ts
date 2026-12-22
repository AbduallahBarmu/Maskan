import 'server-only';
import { ID_CHECK_HOURS, LOOK_MINUTES, timeLeft, type TimeLeft } from '@/lib/admin-rules';
import type { IdCheck, IdRejectReason, StaffMember } from '@/types/admin';
import type { Member } from '@/types/member';
import { adminStore } from '../../store/admin';
import { memberStore } from '../../store/members';
import { reportStore } from '../../store/reports';
import { audit, may } from './core';

/**
 * ID checks a person decides (Stage 1.8). Until there is an ID vendor (D-6) that is every
 * check: her pictures are in private storage (src/server/services/verification.ts). The
 * console shows them blurred until a staff member chooses to look, and each look is
 * logged. The files are deleted 30 days after the decision (D-38); only the result and
 * date stay on her record.
 */

export type IdFilter = 'waiting' | 'approved' | 'rejected';

export interface IdCheckView {
  check: IdCheck;
  member: Member;
  left: TimeLeft;
  reported: boolean;
}

function view(
  check: IdCheck,
  member: Member | undefined,
  reported: Set<string>,
  now: Date,
): IdCheckView | null {
  if (!member) return null;
  return {
    check,
    member,
    left: timeLeft(check.submittedAt, ID_CHECK_HOURS, now),
    reported: reported.has(member.id),
  };
}

/** Members someone has reported, to warn the desk. */
async function reportedMembers(): Promise<Set<string>> {
  return new Set((await reportStore().all()).flatMap((r) => (r.subjectId ? [r.subjectId] : [])));
}

export async function getIdChecks(filter: IdFilter, now: Date): Promise<IdCheckView[]> {
  const keep = (c: IdCheck) =>
    filter === 'waiting'
      ? c.status === 'waiting'
      : filter === 'approved'
        ? c.status === 'approved'
        : c.status === 'rejected' || c.status === 'newSelfie';
  const kept = (await adminStore().idChecks())
    .filter(keep)
    // Then by id: the table's pages never repeat or skip a row.
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt) || a.id.localeCompare(b.id));
  const found = await memberStore().getMany(kept.map((c) => c.memberId));
  const reported = await reportedMembers();
  return kept
    .map((c) => view(c, found.get(c.memberId), reported, now))
    .filter((v): v is IdCheckView => !!v);
}

export async function getIdCheck(id: string, now: Date): Promise<IdCheckView | null> {
  const check = (await adminStore().idChecks()).find((c) => c.id === id);
  if (!check) return null;
  return view(check, await memberStore().get(check.memberId), await reportedMembers(), now);
}

/** Looking at the ID or the selfie is logged with her name. */
export async function lookAtId(by: StaffMember, id: string, what: 'id' | 'selfie', now: Date) {
  if (!(await may(by, 'idChecks'))) return { ok: false as const };
  const v = (await adminStore().idChecks()).find((c) => c.id === id);
  if (!v) return { ok: false as const };
  const name = (await memberStore().get(v.memberId))?.firstName ?? '';
  await audit(by.id, 'lookedAtId', name, what === 'id' ? 'ID photo' : 'Live selfie', now, {
    kind: 'member',
    id: v.memberId,
  });
  await adminStore().look(by.id, id, what, now);
  return { ok: true as const };
}

/** Did this staff member choose to look in the last 30 minutes? Then the picture is open to her. */
export async function hasLooked(
  staffId: string,
  id: string,
  what: 'id' | 'selfie',
  now: Date,
): Promise<boolean> {
  const at = await adminStore().lookedAt(staffId, id, what);
  return !!at && now.getTime() - at.getTime() < LOOK_MINUTES * 60_000;
}

export type IdDecision =
  | { kind: 'approve'; note?: string }
  | { kind: 'newSelfie'; message: string; note?: string }
  | { kind: 'reject'; reason: IdRejectReason; message: string; note?: string };

export type IdResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'notAllowed' | 'decided' | 'message' | 'sameReviewer' };

/** She reads it on her verification page. A second rejection lets her appeal to a person. */
export async function decideIdCheck(
  by: StaffMember,
  id: string,
  decision: IdDecision,
  now: Date,
): Promise<IdResult> {
  if (!(await may(by, 'idChecks'))) return { ok: false, reason: 'notAllowed' };
  const check = (await adminStore().idChecks()).find((c) => c.id === id);
  const member = check && (await memberStore().get(check.memberId));
  if (!check || !member) return { ok: false, reason: 'notFound' };
  if (check.status !== 'waiting') return { ok: false, reason: 'decided' };
  // Her second review goes to someone other than whoever decided first.
  if (check.appeal && check.firstDecidedBy === by.id) return { ok: false, reason: 'sameReviewer' };
  if (decision.kind !== 'approve' && !decision.message.trim()) {
    return { ok: false, reason: 'message' };
  }
  check.decidedBy = by.id;
  check.decidedAt = now.toISOString();
  check.note = decision.note?.trim() || undefined;
  if (decision.kind === 'approve') {
    check.status = 'approved';
    await memberStore().update(member.id, {
      verification: 'verified',
      checkedOn: now.toISOString().slice(0, 10),
      ...(member.tier === 'pending' && { tier: 'verified' as const }),
    });
    await audit(by.id, 'approvedId', member.firstName, check.note, now, {
      kind: 'member',
      id: member.id,
    });
  } else if (decision.kind === 'newSelfie') {
    check.status = 'newSelfie';
    check.message = decision.message.trim();
    await audit(by.id, 'askedSelfie', member.firstName, check.note, now, {
      kind: 'member',
      id: member.id,
    });
  } else {
    check.status = 'rejected';
    check.rejections += 1;
    check.rejectReason = decision.reason;
    check.message = decision.message.trim();
    await memberStore().update(member.id, { verification: 'rejected' });
  }
  await adminStore().saveIdCheck(check);
  if (decision.kind === 'reject') {
    await audit(by.id, 'rejectedId', member.firstName, decision.reason, now, {
      kind: 'member',
      id: member.id,
    });
  }
  return { ok: true };
}
