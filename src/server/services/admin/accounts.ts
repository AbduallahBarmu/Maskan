import 'server-only';
import { BAN_CONFIRM_WORD } from '@/lib/admin-rules';
import type { BanReason, HoldLength, HoldReason, StaffMember } from '@/types/admin';
import { adminStore } from '../../store/admin';
import { eventStore } from '../../store/events';
import { planStore } from '../../store/plans';
import { safetyStore } from '../../store/safety';
import { memberStore } from '../../store/members';
import { notify } from '../notices';
import { audit, findMember, madeByAdmin, namesReporter, may } from './core';
import { settleRequests } from './requests';

/**
 * Holds, bans and warnings, from a report, a user record, a flagged chat or an appeal.
 * A hold stops her booking, hosting, messaging, posting and joining (Stage 1.7); a ban
 * closes the account and removes what she posted.
 */

export { findMember };

export interface HoldInput {
  length: HoldLength;
  reason: HoldReason;
  message: string;
  signOut: boolean;
  hideContent: boolean;
  caseRef?: string;
}

export type AccountResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'notFound'
        | 'notAllowed'
        | 'already'
        | 'confirm'
        | 'message'
        | 'needsAdmin'
        | 'adminHold'
        | 'namesReporter'
        | 'empty';
    };

const DAY = 86_400_000;

export async function putOnHold(
  by: StaffMember,
  memberId: string,
  input: HoldInput,
  now: Date,
): Promise<AccountResult> {
  if (!(await may(by, 'hold'))) return { ok: false, reason: 'notAllowed' };
  // 30 days is an admin's decision: a moderator asks for it (./requests.ts).
  if (input.length === 'days30' && !(await may(by, 'longHold'))) {
    return { ok: false, reason: 'needsAdmin' };
  }
  const member = await findMember(memberId);
  if (!member) return { ok: false, reason: 'notFound' };
  if (member.standing === 'banned') return { ok: false, reason: 'already' };
  // Only an admin replaces a hold that is already there.
  if (member.standing === 'onHold' && !(await may(by, 'liftAdminHold'))) {
    return { ok: false, reason: 'already' };
  }
  const message = input.message.trim();
  if (!message) return { ok: false, reason: 'message' };
  if (await namesReporter(memberId, message)) return { ok: false, reason: 'namesReporter' };
  const until =
    input.length === 'review'
      ? undefined
      : new Date(now.getTime() + (input.length === 'days7' ? 7 : 30) * DAY).toISOString();
  await adminStore().changeStanding(memberId, 'onHold', {
    set: {
      kind: 'hold',
      decision: {
        by: by.id,
        at: now.toISOString(),
        reason: input.reason,
        until,
        message,
        hideContent: input.hideContent,
        caseRef: input.caseRef,
      },
    },
  });
  await notify(memberId, { kind: 'hold', by: by.id, text: message, until }, now);
  await audit(by.id, 'hold', member.firstName, input.caseRef ?? input.reason, now, {
    kind: 'member',
    id: memberId,
  });
  if (input.signOut)
    await audit(by.id, 'signOutAll', member.firstName, input.caseRef, now, {
      kind: 'member',
      id: memberId,
    });
  if (input.length === 'days30') await settleRequests(by, { memberId, kinds: ['longHold'] }, now);
  return { ok: true };
}

/**
 * A 7- or 30-day hold ends on its own when its end date passes (run by the upkeep job).
 * Logged as lifted by Maskan. A hold "until review" has no end date and waits for a person.
 */
export async function liftEndedHolds(now: Date): Promise<number> {
  let lifted = 0;
  for (const memberId of await adminStore().endedHolds(now)) {
    const member = await memberStore().get(memberId);
    if (!member || member.deletedAt) continue;
    // A ban made since outranks the old hold: only its record goes.
    const wasOnHold = member.standing === 'onHold';
    const standing = wasOnHold ? 'active' : (member.standing ?? 'active');
    await adminStore().changeStanding(memberId, standing, { end: ['hold'] });
    if (wasOnHold) {
      await notify(memberId, { kind: 'reopened', by: 'system' }, now);
      await audit('system', 'liftHold', member.firstName, 'Hold ended', now, {
        kind: 'member',
        id: memberId,
      });
      lifted++;
    }
  }
  return lifted;
}

export async function liftHold(
  by: StaffMember,
  memberId: string,
  reason: string,
  now: Date,
): Promise<AccountResult> {
  if (!(await may(by, 'hold'))) return { ok: false, reason: 'notAllowed' };
  return endHold(by, memberId, reason, now);
}

/** Ends a hold as part of a decision already checked: a dismissed report, an appeal. */
export async function endHold(
  by: StaffMember,
  memberId: string,
  reason: string,
  now: Date,
): Promise<AccountResult> {
  const member = await findMember(memberId);
  if (!member || member.standing !== 'onHold') return { ok: false, reason: 'notFound' };
  if (!reason.trim()) return { ok: false, reason: 'empty' };
  const hold = await adminStore().decision('hold', memberId);
  if (hold && !(await may(by, 'liftAdminHold')) && (await madeByAdmin(hold.by))) {
    return { ok: false, reason: 'adminHold' };
  }
  await adminStore().changeStanding(memberId, 'active', { end: ['hold'] });
  await notify(memberId, { kind: 'reopened', by: by.id }, now);
  await audit(by.id, 'liftHold', member.firstName, reason, now, { kind: 'member', id: memberId });
  return { ok: true };
}

export interface BanInput {
  reason: BanReason;
  blockIdentity: boolean;
  /** She types BAN to confirm. */
  confirm: string;
  caseRef?: string;
}

/** Admins only. Her plans and events are cancelled and her shares stop. */
export async function ban(
  by: StaffMember,
  memberId: string,
  input: BanInput,
  now: Date,
): Promise<AccountResult> {
  if (!(await may(by, 'ban'))) return { ok: false, reason: 'notAllowed' };
  if (input.confirm.trim() !== BAN_CONFIRM_WORD) return { ok: false, reason: 'confirm' };
  const member = await findMember(memberId);
  if (!member) return { ok: false, reason: 'notFound' };
  if (member.standing === 'banned') return { ok: false, reason: 'already' };
  const at = now.toISOString();
  await adminStore().changeStanding(memberId, 'banned', {
    end: ['hold'],
    set: {
      kind: 'ban',
      decision: {
        by: by.id,
        at,
        reason: input.reason,
        blockIdentity: input.blockIdentity,
        caseRef: input.caseRef,
      },
    },
  });
  for (const plan of await planStore().forMember(memberId)) {
    if (plan.posterId === memberId && !plan.cancelled) {
      await planStore().save({ ...plan, cancelled: true });
    }
  }
  for (const event of await eventStore().all()) {
    if (event.organizerId === memberId && event.state !== 'finished') {
      await eventStore().save({ ...event, state: 'cancelled' });
    }
  }
  await safetyStore().stopSharesOf(memberId, at);
  await audit(by.id, 'ban', member.firstName, input.caseRef ?? input.reason, now, {
    kind: 'member',
    id: memberId,
  });
  await settleRequests(by, { memberId, kinds: ['ban', 'longHold'] }, now);
  return { ok: true };
}

/** Admins only, and never the person who banned her (appeals). */
export async function reverseBan(
  by: StaffMember,
  memberId: string,
  toWarning: boolean,
  now: Date,
): Promise<AccountResult> {
  if (!(await may(by, 'reverseBan'))) return { ok: false, reason: 'notAllowed' };
  const member = await findMember(memberId);
  if (!member || member.standing !== 'banned') return { ok: false, reason: 'notFound' };
  if ((await adminStore().decision('ban', memberId))?.by === by.id) {
    return { ok: false, reason: 'notAllowed' };
  }
  await adminStore().changeStanding(memberId, 'active', { end: ['ban'] });
  await notify(memberId, { kind: 'reopened', by: by.id }, now);
  if (toWarning) {
    await adminStore().warn(memberId, 'Ban changed to a warning on appeal.');
    await notify(memberId, { kind: 'warning', by: by.id, text: WARNING }, now);
  }
  await audit(
    by.id,
    'reverseBan',
    member.firstName,
    toWarning ? 'Changed to a warning' : undefined,
    now,
    { kind: 'member', id: memberId },
  );
  return { ok: true };
}

const WARNING = 'Please follow the community guidelines.';

/** She reads it in her account. */
export async function warn(
  by: StaffMember,
  memberId: string,
  text: string,
  now: Date,
): Promise<AccountResult> {
  if (!(await may(by, 'contact'))) return { ok: false, reason: 'notAllowed' };
  const member = await findMember(memberId);
  if (!member) return { ok: false, reason: 'notFound' };
  const words = text.trim() || WARNING;
  if (await namesReporter(memberId, words)) return { ok: false, reason: 'namesReporter' };
  await adminStore().warn(memberId, words);
  await notify(memberId, { kind: 'warning', by: by.id, text: words }, now);
  await audit(by.id, 'warn', member.firstName, text, now, { kind: 'member', id: memberId });
  return { ok: true };
}

export function holdOf(memberId: string) {
  return adminStore().decision('hold', memberId);
}

export function banOf(memberId: string) {
  return adminStore().decision('ban', memberId);
}
