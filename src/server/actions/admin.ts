'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type {
  AppealDecision,
  BanReason,
  DisputeOutcome,
  HoldLength,
  HoldReason,
  IdRejectReason,
  ModerationRules,
} from '@/types/admin';
import type { VerificationTier } from '@/types/listing';
import { ban, putOnHold, liftHold, warn } from '../services/admin/accounts';
import { endSessions, forgetSignIn } from '../services/auth';
import { decideAppeal } from '../services/admin/appeals';
import { decideDispute } from '../services/admin/bookings';
import {
  addNeverFlag,
  addTriggerWord,
  clearFlag,
  decideEvent,
  decidePlan,
  reviewPlan,
  findMessage,
  openChatFor,
  readChat,
  removeMessage,
  removeNeverFlag,
  removeTriggerWord,
  setThresholds,
} from '../services/admin/content';
import { getStaffViewer } from '../services/admin/core';
import { decideListing, LISTING_CHECKS, type ListingCheck } from '../services/admin/listings';
import {
  alertContacts,
  assign,
  closeCase,
  findReport,
  markIncident,
  messageFromCase,
  noteAccountAction,
  openCaseChat,
  sendToSupervisor,
  setStatus,
} from '../services/admin/reports';
import {
  addNote,
  changeTier,
  deleteForMember,
  exportForMember,
  signOutEverywhere,
} from '../services/admin/users';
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

async function who() {
  return (await getStaffViewer()).staff;
}

// ----- Reports

export async function decideCaseAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const id = text(fd, 'id');
  const report = await findReport(id);
  if (!report) return { error: 'notFound' };
  const now = new Date();
  const status = text(fd, 'status');
  if (status === 'open' || status === 'investigating') await setStatus(by, id, status, now);
  const assignee = text(fd, 'assignee');
  if (assignee) await assign(by, id, assignee, now);
  if (on(fd, 'incident')) await markIncident(by, id, now);

  const act = text(fd, 'act');
  const subject = report.subjectId;
  if ((act === 'hold' || act === 'ban' || act === 'warn') && !subject)
    return { error: 'noAccount' };
  if (act === 'hold') redirect(`/admin/users/${subject}/hold?case=${id}`);
  if (act === 'ban') redirect(`/admin/users/${subject}/ban?case=${id}`);
  if (act === 'warn') {
    await warn(by, subject!, 'Please follow the community guidelines.', now);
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
  return { done: 'saved' };
}

/** Neither message says who reported. Either box can be left empty, not both. */
export async function caseMessageAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const id = text(fd, 'id');
  const toReporter = text(fd, 'toReporter').trim();
  const toReported = text(fd, 'toReported').trim();
  if (!toReporter && !toReported) return { error: 'messageRequired' };
  const now = new Date();
  for (const [to, body] of [
    ['reporter', toReporter],
    ['reported', toReported],
  ] as const) {
    if (!body) continue;
    const result = await messageFromCase(by, id, to, body, now);
    if (!result.ok) return { error: result.reason === 'empty' ? 'noAccount' : result.reason };
  }
  refresh();
  return { done: 'messageSent' };
}

export async function toSupervisorAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const id = text(fd, 'id');
  const result = await sendToSupervisor(by, id, new Date());
  if (!result.ok) return { error: result.reason };
  refresh();
  redirect(`/admin/reports/${id}?done=toSupervisor`);
}

export async function alertContactsAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const id = text(fd, 'id');
  const result = await alertContacts(by, id, on(fd, 'tellHer'), new Date());
  if (!result.ok) return { error: result.reason === 'empty' ? 'noContacts' : result.reason };
  refresh();
  redirect(`/admin/reports/${id}?done=alerted`);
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
  if (!HOLD_LENGTHS.includes(length) || !HOLD_REASONS.includes(reason)) return { error: 'invalid' };
  const now = new Date();
  const report = caseId ? await findReport(caseId) : undefined;
  const result = await putOnHold(
    by,
    memberId,
    {
      length,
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
  if (report) {
    await noteAccountAction(report.id, 'hold', by.id, now);
    await closeCase(by, report.id, 'actionTaken', now);
  }
  refresh();
  redirect(backTo(memberId, caseId, 'held'));
}

export async function banAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const memberId = text(fd, 'memberId');
  const caseId = text(fd, 'case');
  const reason = text(fd, 'reason') as BanReason;
  if (!BAN_REASONS.includes(reason)) return { error: 'reasonRequired' };
  const now = new Date();
  const report = caseId ? await findReport(caseId) : undefined;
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
  if (!result.ok) return { error: result.reason };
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
  redirect(`/admin/content?done=${approve ? 'eventApproved' : 'eventRejected'}`);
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
  redirect(`/admin/content?done=${approve ? 'planApproved' : 'planRejected'}`);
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

/**
 * Her data goes to her, never to the desk: logged here, and emailed to her once Maskan
 * sends email (D-5). Until then she downloads it from her account.
 */
export async function sendDataAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const data = await exportForMember(by, text(fd, 'memberId'), new Date());
  if (!data) return { error: 'notFound' };
  refresh();
  return { done: 'dataSent' };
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
  if (!view) return { error: 'notFound' };
  await openChatFor(by.id, threadId, now);
  if (reportId) await openCaseChat(by, reportId, now);
  refresh();
  redirect(`/admin/content/chat/${threadId}${reportId ? `?case=${reportId}` : ''}`);
}

export async function messageModerationAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const threadId = text(fd, 'threadId');
  const messageId = text(fd, 'messageId');
  const act = text(fd, 'act');
  const now = new Date();
  const { message } = await findMessage(threadId, messageId);
  if (!message) return { error: 'notFound' };
  if (act === 'remove') await removeMessage(by, threadId, messageId, now);
  else if (act === 'warn')
    await warn(by, message.senderId, 'A message broke the community guidelines.', now);
  else if (act === 'hold') redirect(`/admin/users/${message.senderId}/hold`);
  else if (act === 'clear' || act === 'never') {
    const result = await clearFlag(by, threadId, messageId, act === 'never', now);
    if (!result.ok) return { error: result.reason };
  } else return { error: 'invalid' };
  refresh();
  return { done: act === 'remove' ? 'removed' : act === 'warn' ? 'warned' : 'cleared' };
}

export async function planAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const decision = text(fd, 'decision');
  if (decision !== 'takeDown' && decision !== 'private' && decision !== 'keep') {
    return { error: 'invalid' };
  }
  const result = await decidePlan(by, text(fd, 'id'), decision, new Date());
  if (!result.ok) return { error: result.reason };
  refresh();
  revalidatePath('/plans', 'layout');
  return { done: `plan_${decision}` };
}

// ----- Appeals

export async function appealAction(_: FormState, fd: FormData): Promise<FormState> {
  const by = await who();
  const decision = text(fd, 'decision') as AppealDecision;
  if (!['lift', 'warning', 'keep'].includes(decision)) return { error: 'invalid' };
  const result = await decideAppeal(by, text(fd, 'appealId'), decision, new Date());
  if (!result.ok) return { error: result.reason };
  refresh();
  return { done: `appeal_${decision}` };
}

// ----- Moderation rules (supervisors)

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
