'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import type {
  AppealDecision,
  BanReason,
  DisputeOutcome,
  HoldLength,
  HoldReason,
  IdRejectReason,
  ModerationRules,
  StaffRole,
} from '@/types/admin';
import { isPermissionRole, type Permission } from '@/lib/role-permissions';
import { SHIFT_REPEATS, type ShiftRepeat } from '@/lib/shift-rules';
import type { VerificationTier } from '@/types/listing';
import { AUDIENCES } from '@/types/announcement';
import { announce, withdrawAnnouncement } from '../services/admin/announcements';
import { ban, putOnHold, liftHold, warn } from '../services/admin/accounts';
import { endSessions, forgetSignIn } from '../services/auth';
import { decideAppeal } from '../services/admin/appeals';
import { writeAboutCase, writeToMember } from '../services/admin/letters';
import { decideDispute } from '../services/admin/bookings';
import {
  addNeverFlag,
  addTriggerWord,
  clearFlag,
  findMessage,
  openChatFor,
  readChat,
  removeMessage,
  removeNeverFlag,
  removeTriggerWord,
  setThresholds,
} from '../services/admin/content';
import { getStaffViewer, may } from '../services/admin/core';
import {
  decideEvent,
  keepPost,
  makePlanPrivate,
  postHref,
  restorePost,
  reviewPlan,
  takeDownPost,
} from '../services/admin/posts';
import {
  decideListing,
  deleteListing,
  LISTING_CHECKS,
  type ListingCheck,
} from '../services/admin/listings';
import { assign, claimCase } from '../services/admin/ownership';
import { keepReview, removeReview, restoreReview } from '../services/admin/reviews';
import { saveRoleSettings } from '../services/admin/roles';
import {
  addShifts,
  addStaff,
  changeStaffRole,
  removeShift,
  removeStaff,
} from '../services/admin/staff';
import {
  closeCase,
  findReport,
  markIncident,
  noteAccountAction,
  openCaseChat,
  setStatus,
} from '../services/admin/reports';
import { addNote, changeTier, deleteForMember, signOutEverywhere } from '../services/admin/users';
import { answerRequest, askAdmin } from '../services/admin/requests';
import { decideIdCheck, lookAtId } from '../services/admin/verifications';

/**
 * Admin console actions (Stage 1.8). Each one checks who is signed in (staff only),
 * returns an error key the form shows, or moves on to the next page. Every change is
 * written to the audit log by the service.
 */

export interface FormState {
  /** A key under admin.errors. */
  error?: string;
  /** A key under admin.done, shown in a status line. */
  done?: string;
}

const text = (fd: FormData, name: string) => String(fd.get(name) ?? '');
const on = (fd: FormData, name: string) => fd.get(name) === 'on';

function refresh() {
  revalidatePath('/admin', 'layout');
}

/**
 * Only pages that show reviews. Refreshing the whole site ('/', 'layout') also rebuilds the
 * fixed pages while the app runs, and /no-access then fails to render.
 */
function refreshReviews() {
  revalidatePath('/members/[id]', 'page');
  revalidatePath('/listing/[id]', 'page');
  revalidatePath('/account', 'layout');
}

async function who() {
  return (await getStaffViewer()).staff;
}

// ----- Reports

export async function decideCaseAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  if (!(await may(by, 'reports'))) return { error: 'notAllowed' };
  const id = text(fd, 'id');
  const report = await findReport(id);
  if (!report) return { error: 'notFound' };
  const now = new Date();
  // Whoever acts first has the case; a colleague's is refused here.
  const claimed = await claimCase(by, id, now);
  if (!claimed.ok) return { error: claimed.reason };
  const status = text(fd, 'status');
  if (status === 'open' || status === 'investigating') await setStatus(by, id, status, now);
  if (on(fd, 'incident')) await markIncident(by, id, now);

  const act = text(fd, 'act');
  const subject = report.subjectId;
  if ((act === 'hold' || act === 'ban' || act === 'warn') && !subject)
    return { error: 'noAccount' };
  if (act === 'hold') redirect(`/admin/users/${subject}/hold?case=${id}`);
  if (act === 'ban') redirect(`/admin/users/${subject}/ban?case=${id}`);
  if (act === 'warn') {
    const warned = await warn(by, subject!, 'Please follow the community guidelines.', now);
    if (!warned.ok) return { error: warned.reason };
    await noteAccountAction(id, 'warned', by.id, now);
  }
  if (act === 'removeMessage') {
    if (report.target.kind !== 'message') return { error: 'noMessage' };
    await removeMessage(by, report.target.threadId, report.target.messageId, now);
    await noteAccountAction(id, 'removedMessage', by.id, now);
  }
  if (act === 'dismiss' || act === 'resolve') {
    const closed = await closeCase(by, id, act === 'dismiss' ? 'noRuleBroken' : 'actionTaken', now);
    if (!closed.ok) return { error: closed.reason };
  }
  refresh();
  return { done: act === 'warn' ? 'warned' : 'saved' };
}

/** Takes a case, hands it to a colleague, or gives it back. */
export async function ownerAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const act = text(fd, 'act');
  const to = act === 'take' ? by.id : act === 'handOver' ? text(fd, 'to') : null;
  if (act !== 'take' && act !== 'handOver' && act !== 'release') return { error: 'invalid' };
  if (act === 'handOver' && !to) return { error: 'personRequired' };
  const result = await assign(by, text(fd, 'id'), to, new Date());
  if (!result.ok) return { error: result.reason };
  refresh();
  return { done: act === 'take' ? 'taken' : act === 'release' ? 'released' : 'handedOver' };
}

/** Asks an admin to look at a case, or to ban: what a moderator may not decide alone. */
export async function askAdminAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const kind = text(fd, 'kind');
  if (kind !== 'case' && kind !== 'ban' && kind !== 'longHold') return { error: 'invalid' };
  const reason = text(fd, 'reason');
  if (kind === 'ban' && !BAN_REASONS.includes(reason as BanReason)) {
    return { error: 'reasonRequired' };
  }
  if (kind === 'longHold' && !HOLD_REASONS.includes(reason as HoldReason)) {
    return { error: 'reasonRequired' };
  }
  const result = await askAdmin(
    by,
    {
      kind,
      memberId: text(fd, 'memberId') || undefined,
      reportId: text(fd, 'case') || undefined,
      reason: kind === 'case' ? undefined : (reason as BanReason | HoldReason),
      note: text(fd, 'note'),
    },
    new Date(),
  );
  if (!result.ok) return { error: result.reason === 'empty' ? 'whyRequired' : result.reason };
  refresh();
  return { done: 'asked' };
}

/** An admin refuses a request, or marks a case as handled. */
export async function answerRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const status = text(fd, 'status');
  if (status !== 'handled' && status !== 'refused') return { error: 'invalid' };
  const result = await answerRequest(by, text(fd, 'id'), status, text(fd, 'answer'), new Date());
  if (!result.ok) return { error: result.reason === 'empty' ? 'whyRequired' : result.reason };
  refresh();
  return { done: 'answered' };
}

/** Writes to a member, from her record or from a case. She reads it in her account. */
export async function writeAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const caseId = text(fd, 'case');
  const now = new Date();
  let result;
  if (caseId) {
    const to = text(fd, 'to');
    if (to !== 'reporter' && to !== 'account') return { error: 'whoRequired' };
    result = await writeAboutCase(by, caseId, to, text(fd, 'text'), now);
  } else {
    result = await writeToMember(by, text(fd, 'memberId'), text(fd, 'text'), now);
  }
  if (!result.ok) return { error: result.reason === 'empty' ? 'messageRequired' : result.reason };
  refresh();
  revalidatePath('/account', 'layout');
  return { done: 'written' };
}

// ----- Accounts: hold, ban, lift

const HOLD_LENGTHS: HoldLength[] = ['review', 'days7', 'days30'];
const HOLD_REASONS: HoldReason[] = ['report', 'suspectedMan', 'fraud', 'rules'];
const BAN_REASONS: BanReason[] = ['man', 'fraud', 'safety', 'repeated'];

function backTo(memberId: string, caseId: string, done: string) {
  return caseId ? `/admin/reports/${caseId}?done=${done}` : `/admin/users/${memberId}?done=${done}`;
}

export async function holdAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const memberId = text(fd, 'memberId');
  const caseId = text(fd, 'case');
  const length = text(fd, 'length') as HoldLength;
  const reason = text(fd, 'reason') as HoldReason;
  if (!(await may(by, 'hold'))) return { error: 'notAllowed' };
  if (!HOLD_LENGTHS.includes(length) || !HOLD_REASONS.includes(reason)) return { error: 'invalid' };
  const now = new Date();
  const report = caseId ? await findReport(caseId) : undefined;
  if (report) {
    const claimed = await claimCase(by, report.id, now);
    if (!claimed.ok) return { error: claimed.reason };
  }
  // 30 days is an admin's decision: a moderator holds the account now and asks for it.
  const asks = length === 'days30' && !(await may(by, 'longHold'));
  if (asks && !text(fd, 'note').trim()) return { error: 'whyRequired' };
  const result = await putOnHold(
    by,
    memberId,
    {
      length: asks ? 'review' : length,
      reason,
      message: text(fd, 'message'),
      signOut: on(fd, 'signOut'),
      hideContent: on(fd, 'hideContent'),
      caseRef: report?.reference,
    },
    now,
  );
  if (!result.ok) return { error: result.reason === 'message' ? 'messageRequired' : result.reason };
  if (on(fd, 'signOut')) await endSessions(memberId);
  if (asks) {
    await askAdmin(
      by,
      { kind: 'longHold', memberId, reportId: report?.id, reason, note: text(fd, 'note') },
      now,
    );
  }
  if (report) {
    await noteAccountAction(report.id, 'hold', by.id, now);
    await closeCase(by, report.id, 'actionTaken', now);
  }
  refresh();
  redirect(backTo(memberId, caseId, asks ? 'heldAsked' : 'held'));
}

export async function banAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const memberId = text(fd, 'memberId');
  const caseId = text(fd, 'case');
  const reason = text(fd, 'reason') as BanReason;
  if (!(await may(by, 'ban'))) return { error: 'notAllowed' };
  if (!BAN_REASONS.includes(reason)) return { error: 'reasonRequired' };
  const now = new Date();
  const report = caseId ? await findReport(caseId) : undefined;
  if (report) {
    const claimed = await claimCase(by, report.id, now);
    if (!claimed.ok) return { error: claimed.reason };
  }
  const result = await ban(
    by,
    memberId,
    {
      reason,
      blockIdentity: on(fd, 'blockIdentity'),
      confirm: text(fd, 'confirm'),
      caseRef: report?.reference,
    },
    now,
  );
  if (!result.ok) return { error: result.reason === 'confirm' ? 'typeBan' : result.reason };
  // A banned account is closed: signed out everywhere at once.
  await endSessions(memberId);
  if (report) {
    await noteAccountAction(report.id, 'ban', by.id, now);
    await closeCase(by, report.id, 'actionTaken', now);
  }
  refresh();
  redirect(backTo(memberId, caseId, 'banned'));
}

export async function liftHoldAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const result = await liftHold(by, text(fd, 'memberId'), text(fd, 'reason'), new Date());
  if (!result.ok) return { error: result.reason === 'empty' ? 'reasonRequired' : result.reason };
  refresh();
  return { done: 'lifted' };
}

// ----- ID checks

const ID_REASONS: IdRejectReason[] = ['face', 'unreadable', 'expired', 'man', 'other'];

export async function lookAtIdAction(id: string, what: 'id' | 'selfie'): Promise<{ ok: boolean }> {
  const by = await who();
  const result = await lookAtId(by, id, what, new Date());
  refresh();
  return result;
}

export async function decideIdAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const id = text(fd, 'id');
  const kind = text(fd, 'kind');
  const note = text(fd, 'note');
  const now = new Date();
  let result;
  if (kind === 'approve') {
    result = await decideIdCheck(by, id, { kind: 'approve', note }, now);
  } else if (kind === 'newSelfie') {
    result = await decideIdCheck(
      by,
      id,
      { kind: 'newSelfie', message: text(fd, 'message'), note },
      now,
    );
  } else if (kind === 'reject') {
    const reason = text(fd, 'reason') as IdRejectReason;
    if (!ID_REASONS.includes(reason)) return { error: 'reasonRequired' };
    result = await decideIdCheck(
      by,
      id,
      { kind: 'reject', reason, message: text(fd, 'message'), note },
      now,
    );
  } else {
    return { error: 'invalid' };
  }
  if (!result.ok) return { error: result.reason === 'message' ? 'messageRequired' : result.reason };
  refresh();
  redirect(`/admin/verifications?done=${kind}&id=${id}`);
}

// ----- Listings and events

export async function decideListingAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const id = text(fd, 'id');
  const kind = text(fd, 'kind');
  const now = new Date();
  let result;
  if (kind === 'approve') {
    const checks = fd.getAll('checks').map(String) as ListingCheck[];
    result = await decideListing(
      by,
      id,
      { kind: 'approve', checks: checks.filter((c) => LISTING_CHECKS.includes(c)) },
      now,
    );
  } else if (kind === 'changes') {
    const fixes = [...fd.getAll('fixes').map(String), text(fd, 'otherFix')];
    result = await decideListing(
      by,
      id,
      { kind: 'changes', fixes, message: text(fd, 'message') },
      now,
    );
  } else if (kind === 'reject') {
    result = await decideListing(by, id, { kind: 'reject', reason: text(fd, 'reason') }, now);
  } else {
    return { error: 'invalid' };
  }
  if (!result.ok) {
    const map: Record<string, string> = {
      checks: 'checksRequired',
      fixes: 'fixesRequired',
      reason: 'reasonRequired',
    };
    return { error: map[result.reason] ?? result.reason };
  }
  refresh();
  revalidatePath('/account/hosting', 'layout');
  redirect(`/admin/listings?done=${kind}`);
}

export async function deleteListingAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const id = text(fd, 'id');
  const result = await deleteListing(by, id, text(fd, 'reason'), new Date());
  if (!result.ok) return { error: result.reason === 'reason' ? 'whyRequired' : result.reason };
  refresh();
  revalidatePath('/');
  revalidatePath('/search');
  revalidatePath(`/listing/${id}`, 'layout');
  revalidatePath('/account', 'layout');
  redirect('/admin/listings?done=delete');
}

export async function decideEventAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const approve = text(fd, 'kind') === 'approve';
  const result = await decideEvent(
    by,
    text(fd, 'id'),
    approve,
    text(fd, 'reason'),
    new Date(),
    text(fd, 'seen'),
  );
  if (!result.ok) return { error: result.reason === 'invalid' ? 'reasonRequired' : result.reason };
  refresh();
  revalidatePath('/events', 'layout');
  redirect(`/admin/posts?done=${approve ? 'eventApproved' : 'eventRejected'}`);
}

export async function reviewPlanAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const approve = text(fd, 'kind') === 'approve';
  const result = await reviewPlan(
    by,
    text(fd, 'id'),
    approve,
    text(fd, 'reason'),
    new Date(),
    text(fd, 'seen'),
  );
  if (!result.ok) return { error: result.reason === 'invalid' ? 'reasonRequired' : result.reason };
  refresh();
  revalidatePath('/plans', 'layout');
  redirect(`/admin/posts?done=${approve ? 'planApproved' : 'planRejected'}`);
}

// ----- Users

export async function noteAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const result = await addNote(by, text(fd, 'memberId'), text(fd, 'note'), new Date());
  if (!result.ok) return { error: result.reason === 'empty' ? 'noteRequired' : result.reason };
  refresh();
  return { done: 'noteSaved' };
}

export async function tierAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const tier = text(fd, 'tier');
  if (tier === 'keep') return { error: 'tierUnchanged' };
  if (tier !== 'verified' && tier !== 'trusted') return { error: 'invalid' };
  const result = await changeTier(
    by,
    text(fd, 'memberId'),
    tier as Exclude<VerificationTier, 'pending'>,
    text(fd, 'reason'),
    new Date(),
  );
  if (!result.ok) return { error: result.reason === 'empty' ? 'reasonRequired' : result.reason };
  refresh();
  return { done: 'tierChanged' };
}

export async function signOutAllAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const memberId = text(fd, 'memberId');
  const result = await signOutEverywhere(by, memberId, new Date());
  if (!result.ok) return { error: result.reason };
  await endSessions(memberId);
  refresh();
  return { done: 'signedOut' };
}

export async function deleteMemberAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  if (text(fd, 'confirm').trim() !== 'DELETE') return { error: 'typeDelete' };
  const memberId = text(fd, 'memberId');
  const result = await deleteForMember(by, memberId, new Date());
  if (!result.ok) return { error: result.reason };
  await forgetSignIn(memberId);
  refresh();
  redirect('/admin/users?done=deleted');
}

// ----- Bookings

const OUTCOMES: DisputeOutcome[] = ['noRuleBroken', 'hostBroke', 'guestBroke'];

export async function disputeAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const outcome = text(fd, 'outcome') as DisputeOutcome;
  if (!OUTCOMES.includes(outcome)) return { error: 'outcomeRequired' };
  const result = await decideDispute(
    by,
    text(fd, 'id'),
    {
      outcome,
      incident: on(fd, 'incident'),
      recheckListing: on(fd, 'recheck'),
      message: text(fd, 'message'),
    },
    new Date(),
  );
  if (!result.ok) return { error: result.reason === 'message' ? 'messageRequired' : result.reason };
  refresh();
  return { done: 'decided' };
}

// ----- Flagged content and plans

/** Reading a flagged or reported chat: logged first, then open for 30 minutes. */
export async function readChatAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const threadId = text(fd, 'threadId');
  const reportId = text(fd, 'case');
  const now = new Date();
  const view = await readChat(by, threadId, now);
  if (!(await may(by, 'readChat'))) return { error: 'notAllowed' };
  if (!view) return { error: 'notFound' };
  await openChatFor(by.id, threadId, now);
  if (reportId) await openCaseChat(by, reportId, now);
  refresh();
  redirect(`/admin/flagged/chat/${threadId}${reportId ? `?case=${reportId}` : ''}`);
}

export async function messageModerationAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  if (!(await may(by, 'readChat'))) return { error: 'notAllowed' };
  const threadId = text(fd, 'threadId');
  const messageId = text(fd, 'messageId');
  const act = text(fd, 'act');
  const now = new Date();
  const { message } = await findMessage(threadId, messageId);
  if (!message) return { error: 'notFound' };
  if (act === 'remove') await removeMessage(by, threadId, messageId, now);
  else if (act === 'warn') {
    const warned = await warn(
      by,
      message.senderId,
      'One of your messages broke the community guidelines.',
      now,
    );
    if (!warned.ok) return { error: warned.reason };
  } else if (act === 'hold') redirect(`/admin/users/${message.senderId}/hold`);
  else if (act === 'clear' || act === 'never') {
    const result = await clearFlag(by, threadId, messageId, act === 'never', now);
    if (!result.ok) return { error: result.reason };
  } else return { error: 'invalid' };
  refresh();
  return { done: act === 'remove' ? 'removed' : act === 'warn' ? 'warned' : 'cleared' };
}

/** Takes a trip or event down, restores it, or answers the reports about it. */
export async function postAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const kind = text(fd, 'kind');
  if (kind !== 'plan' && kind !== 'event') return { error: 'invalid' };
  const id = text(fd, 'id');
  const decision = text(fd, 'decision');
  const now = new Date();
  let result;
  if (decision === 'takeDown') result = await takeDownPost(by, kind, id, text(fd, 'reason'), now);
  else if (decision === 'restore')
    result = await restorePost(by, kind, id, text(fd, 'reason'), now);
  else if (decision === 'keep') result = await keepPost(by, kind, id, now);
  else if (decision === 'private' && kind === 'plan') result = await makePlanPrivate(by, id, now);
  else return { error: 'invalid' };
  if (!result.ok) return { error: result.reason === 'invalid' ? 'reasonRequired' : result.reason };
  refresh();
  revalidatePath(kind === 'plan' ? '/plans' : '/events', 'layout');
  redirect(`${postHref(kind, id)}?done=${decision}`);
}

/** Removes a review, puts it back, or answers the reports about it. */
export async function reviewAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const id = text(fd, 'id');
  const decision = text(fd, 'decision');
  const now = new Date();
  let result;
  if (decision === 'remove') result = await removeReview(by, id, text(fd, 'reason'), now);
  else if (decision === 'restore') result = await restoreReview(by, id, text(fd, 'reason'), now);
  else if (decision === 'keep') result = await keepReview(by, id, now);
  else return { error: 'invalid' };
  if (!result.ok) return { error: result.reason === 'invalid' ? 'reasonRequired' : result.reason };
  refresh();
  refreshReviews();
  redirect(`/admin/reviews/${id}?done=${decision}`);
}

// ----- Staff (admins)

export async function shiftAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const repeat = text(fd, 'repeat') as ShiftRepeat;
  if (!SHIFT_REPEATS.includes(repeat)) return { error: 'invalid' };
  if (!text(fd, 'staffId')) return { error: 'personRequired' };
  const result = await addShifts(
    by,
    text(fd, 'staffId'),
    { day: text(fd, 'day'), from: text(fd, 'from'), to: text(fd, 'to'), repeat },
    new Date(),
  );
  if (!result.ok) {
    const own = ['invalid', 'tooLong', 'past', 'overlap'].includes(result.reason);
    return { error: own ? `shift_${result.reason}` : result.reason };
  }
  refresh();
  return { done: 'shiftAdded' };
}

export async function removeShiftAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const result = await removeShift(by, text(fd, 'id'), new Date());
  if (!result.ok) return { error: result.reason };
  refresh();
  return { done: 'shiftRemoved' };
}

const STAFF_ROLES: StaffRole[] = ['moderator', 'supervisor', 'owner'];

export async function addStaffAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const role = text(fd, 'role') as StaffRole;
  if (!STAFF_ROLES.includes(role)) return { error: 'staff_role' };
  const input = { contact: text(fd, 'contact'), name: text(fd, 'name'), role };
  const result = await addStaff(by, input, new Date());
  if (!result.ok) return { error: `staff_${result.reason}` };
  refresh();
  return { done: 'staffAdded' };
}

export async function changeStaffAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const role = text(fd, 'role') as StaffRole;
  if (!STAFF_ROLES.includes(role)) return { error: 'staff_role' };
  const result = await changeStaffRole(by, text(fd, 'id'), role, new Date());
  if (!result.ok) return { error: `staff_${result.reason}` };
  refresh();
  return { done: 'staffChanged' };
}

export async function removeStaffAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const result = await removeStaff(by, text(fd, 'id'), new Date());
  if (!result.ok) return { error: `staff_${result.reason}` };
  refresh();
  redirect('/admin/staff?done=removed');
}

// ----- Announcements

export async function announceAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const audience = AUDIENCES.find((a) => a === text(fd, 'audience'));
  if (!audience) return { error: 'invalid' };
  const later = fd.get('later') === 'on';
  const [day, time] = [text(fd, 'day'), text(fd, 'time')];
  // She chose a later moment and did not say when: that is not "now".
  if (later && (!day || !time)) return { error: 'news_start' };
  const result = await announce(
    by,
    {
      title: text(fd, 'title'),
      body: text(fd, 'body'),
      audience,
      important: fd.get('important') === 'on',
      day: later ? day : '',
      time: later ? time : '',
      lastDay: text(fd, 'lastDay'),
    },
    new Date(),
  );
  if (!result.ok) return { error: `news_${result.reason}` };
  refresh();
  redirect(`/admin/announcements/${result.id}?done=added`);
}

export async function withdrawNewsAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const result = await withdrawAnnouncement(by, text(fd, 'id'), new Date());
  if (!result.ok) return { error: `news_${result.reason}` };
  refresh();
  return { done: 'withdrawn' };
}

// ----- Roles (owners)

/** Each changed switch is sent as "permission:before:after". */
export async function saveRoleAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const role = text(fd, 'role');
  if (!isPermissionRole(role)) return { error: 'invalid' };
  const wanted = fd.getAll('set').map((value) => {
    const [permission, was, allowed] = String(value).split(':');
    return { permission: permission as Permission, was: was === 'on', allowed: allowed === 'on' };
  });
  const [tr, tp] = await Promise.all([
    getTranslations('admin.roleNames'),
    getTranslations('admin.perms'),
  ]);
  const result = await saveRoleSettings(by, role, wanted, new Date(), {
    role: tr(role),
    permission: (permission) => tp(permission),
  });
  if (!result.ok) return { error: `role_${result.reason}` };
  refresh();
  redirect(`/admin/roles?role=${role}&done=saved`);
}

// ----- Appeals

export async function appealAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const decision = text(fd, 'decision') as AppealDecision;
  if (!['lift', 'warning', 'keep'].includes(decision)) return { error: 'invalid' };
  const result = await decideAppeal(by, text(fd, 'appealId'), decision, new Date());
  if (!result.ok) return { error: result.reason };
  refresh();
  refreshReviews();
  return { done: `appeal_${decision}` };
}

// ----- Moderation rules (admins)

export async function ruleWordAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const list = text(fd, 'list');
  const op = text(fd, 'op');
  const word = text(fd, 'word');
  const now = new Date();
  const result =
    list === 'never'
      ? op === 'remove'
        ? await removeNeverFlag(by, word, now)
        : await addNeverFlag(by, word, now)
      : op === 'remove'
        ? await removeTriggerWord(by, word, now)
        : await addTriggerWord(by, word, now);
  if (!result.ok) return { error: `word_${result.reason}` };
  refresh();
  return { done: op === 'remove' ? 'wordRemoved' : 'wordAdded' };
}

export async function thresholdsAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const review = Number(text(fd, 'reviewAbove'));
  const pause = text(fd, 'pauseAbove');
  if (![0.6, 0.7, 0.8].includes(review) || !['0.9', '0.95', 'never'].includes(pause)) {
    return { error: 'invalid' };
  }
  const result = await setThresholds(
    by,
    review as ModerationRules['reviewAbove'],
    pause === 'never' ? null : (Number(pause) as 0.9 | 0.95),
    new Date(),
  );
  if (!result.ok) return { error: `word_${result.reason}` };
  refresh();
  return { done: 'rulesSaved' };
}
