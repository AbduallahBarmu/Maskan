import 'server-only';
import { staffCan } from '@/lib/admin-rules';
import type { AccountDecision, AppealDecision, StaffMember } from '@/types/admin';
import type { Appeal } from '@/types/report';
import { bans, holds } from '../../mock/admin';
import { appeals, reports } from '../../mock/reports';
import { liftHold, reverseBan } from './accounts';
import { audit, memberName } from './core';

/**
 * Appeals against a hold or a ban, answered within 7 days. A different person from the
 * one who decided must answer; reversing a ban needs a supervisor.
 */

export interface AppealView {
  appeal: Appeal;
  name: string;
  original: AccountDecision | undefined;
  evidence: number;
  /** Why this staff member may not decide it, if so. */
  blocked?: 'sameStaff' | 'supervisor';
}

function blockedFor(by: StaffMember, appeal: Appeal, original?: AccountDecision) {
  if (original?.by === by.id) return 'sameStaff' as const;
  if (appeal.about === 'banned' && !staffCan(by.role, 'reverseBan')) return 'supervisor' as const;
  return undefined;
}

function view(by: StaffMember, appeal: Appeal): AppealView {
  const original = appeal.about === 'banned' ? bans[appeal.memberId] : holds[appeal.memberId];
  return {
    appeal,
    name: memberName(appeal.memberId),
    original,
    evidence: reports.filter((r) => r.subjectId === appeal.memberId).length,
    blocked: blockedFor(by, appeal, original),
  };
}

export async function getAppeals(by: StaffMember): Promise<AppealView[]> {
  return appeals
    .map((a) => view(by, a))
    .sort(
      (a, b) =>
        Number(!!a.appeal.decision) - Number(!!b.appeal.decision) ||
        b.appeal.at.localeCompare(a.appeal.at),
    );
}

export type AppealResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'decided' | 'sameStaff' | 'supervisor' | 'failed' };

export async function decideAppeal(
  by: StaffMember,
  memberId: string,
  decision: AppealDecision,
  now: Date,
): Promise<AppealResult> {
  const appeal = appeals.find((a) => a.memberId === memberId && !a.decision);
  if (!appeal) return { ok: false, reason: 'notFound' };
  const v = view(by, appeal);
  if (v.blocked) return { ok: false, reason: v.blocked };
  if (decision !== 'keep') {
    const done =
      appeal.about === 'banned'
        ? await reverseBan(by, memberId, decision === 'warning', now)
        : await liftHold(by, memberId, 'Appeal upheld', now);
    if (!done.ok) return { ok: false, reason: 'failed' };
  }
  appeal.decision = decision;
  appeal.decidedBy = by.id;
  appeal.decidedAt = now.toISOString();
  audit(by.id, 'decidedAppeal', v.name, decision, now);
  return { ok: true };
}
