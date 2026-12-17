import 'server-only';
import { checkTriggerWord, flagScore, staffCan } from '@/lib/admin-rules';
import type { ModerationRules, StaffMember } from '@/types/admin';
import type { MaskanEvent } from '@/types/event';
import type { Message, Thread } from '@/types/message';
import type { TravelPlan } from '@/types/plan';
import { chatReads, clearedFlags, disputes, rules, takenDownPlans } from '../../mock/admin';
import { eventStore } from '../../store/events';
import { messageStore } from '../../store/messages';
import { planStore } from '../../store/plans';
import { reportStore } from '../../store/reports';
import { reviewStore } from '../../store/reviews';
import { audit, memberName, memberNames, openFlaggedMessages } from './core';

/**
 * Flagged content, travel plans, first events and the moderation rules (Stage 1.8).
 * Moderators read a chat only when it was flagged or reported, and each read is logged.
 */

export type ContentKind = 'message' | 'plan' | 'event' | 'review';

export interface FlaggedItem {
  kind: ContentKind;
  id: string;
  /** Where: "Chat: Layla and Selin", a plan's route, an event or review. */
  where: string;
  /** Why: the matched words, the scan flag, or the report category. */
  why: string[];
  score: number;
  at: string;
  /** Where "Open" goes. */
  href: string;
}

async function chatName(thread: Thread): Promise<string> {
  const nameOf = await memberNames(thread.memberIds);
  return thread.memberIds.map(nameOf).join(' and ');
}

export async function getFlagged(kind: ContentKind | 'all'): Promise<FlaggedItem[]> {
  const items: FlaggedItem[] = [];
  for (const { thread, message } of await openFlaggedMessages()) {
    items.push({
      kind: 'message',
      id: message.id,
      where: await chatName(thread),
      why: matchedWords(message),
      score: flagScore(message.flags ?? []),
      at: message.sentAt,
      href: `/admin/content/chat/${thread.id}?message=${message.id}`,
    });
  }
  const reports = await reportStore().all();
  for (const r of reports.filter((r) => r.status === 'open' || r.status === 'investigating')) {
    if (r.target.kind === 'review') {
      const t = r.target;
      const review = await reviewStore().get(t.reviewId);
      if (review && !review.removed) {
        items.push({
          kind: 'review',
          id: r.id,
          where: `Review of ${await memberName(review.aboutId)}`,
          why: [r.category],
          score: 0.7,
          at: r.createdAt,
          href: `/admin/reports/${r.id}`,
        });
      }
    }
  }
  for (const e of (await eventStore().all()).filter((e) => e.state === 'underReview')) {
    items.push({
      kind: 'event',
      id: e.id,
      where: e.title,
      why: ['firstEvent'],
      score: 0.5,
      at: e.createdAt,
      href: `/admin/content/event/${e.id}`,
    });
  }
  for (const p of (await planStore().all()).filter((p) => !p.cancelled)) {
    const count = reports.filter(
      (r) => r.target.kind === 'plan' && r.target.planId === p.id && r.status !== 'dismissed',
    ).length;
    if (count > 0) {
      items.push({
        kind: 'plan',
        id: p.id,
        where: p.route.join(' → '),
        why: ['reported'],
        score: 0.72,
        at: p.createdAt,
        href: `/admin/plans?open=${p.id}`,
      });
    }
  }
  return items
    .filter((i) => kind === 'all' || i.kind === kind)
    .sort((a, b) => b.score - a.score || b.at.localeCompare(a.at));
}

/** The trigger words a message matched, or its scan flags. */
function matchedWords(message: Message): string[] {
  const lower = message.body.toLowerCase();
  const words = rules.triggerWords.filter((w) => lower.includes(w));
  return words.length > 0 ? words : (message.flags ?? []).filter((f) => f !== 'trigger');
}

export interface ChatView {
  thread: Thread;
  names: Record<string, string>;
  flaggedIds: string[];
}

/**
 * May the desk read this chat at all: flagged, reported, or a disputed stay's. Each read
 * is logged by `readChat` before the page shows it.
 */
export async function chatReadable(threadId: string): Promise<boolean> {
  const thread = await messageStore().get(threadId);
  if (!thread) return false;
  const reports = await reportStore().all();
  return (
    reports.some((r) => r.target.kind === 'message' && r.target.threadId === threadId) ||
    (!!thread.stayId && disputes.some((d) => d.stayId === thread.stayId)) ||
    thread.messages.some((m) => (m.flags?.length ?? 0) > 0)
  );
}

/** Opens the chat to this staff member for 30 minutes, after `readChat` logged it. */
export function openChatFor(staffId: string, threadId: string, now: Date) {
  chatReads.set(`${staffId}:${threadId}`, now.getTime() + 30 * 60_000);
}

/** Did this staff member choose to read the chat in the last 30 minutes (logged)? */
export function chatOpenFor(staffId: string, threadId: string, now: Date): boolean {
  return (chatReads.get(`${staffId}:${threadId}`) ?? 0) > now.getTime();
}

async function namesIn(ids: string[]): Promise<Record<string, string>> {
  const nameOf = await memberNames(ids);
  return Object.fromEntries(ids.map((id) => [id, nameOf(id)]));
}

/** The chat as the desk sees it, after the read was logged. */
export async function chatView(threadId: string): Promise<ChatView | null> {
  const thread = await messageStore().get(threadId);
  if (!thread || !(await chatReadable(threadId))) return null;
  return {
    thread,
    names: await namesIn(thread.memberIds),
    flaggedIds: thread.messages
      .filter((m) => (m.flags?.length ?? 0) > 0 && !clearedFlags.has(m.id) && !m.removedAt)
      .map((m) => m.id),
  };
}

/** Reading a chat is logged; the member it belongs to can ask who read it. */
export async function readChat(
  by: StaffMember,
  threadId: string,
  now: Date,
): Promise<ChatView | null> {
  const thread = await messageStore().get(threadId);
  if (!thread) return null;
  const reports = await reportStore().all();
  const reported = reports.some(
    (r) => r.target.kind === 'message' && r.target.threadId === threadId,
  );
  const disputed = !!thread.stayId && disputes.some((d) => d.stayId === thread.stayId);
  const flagged = thread.messages.filter((m) => (m.flags?.length ?? 0) > 0);
  if (!reported && !disputed && flagged.length === 0) return null;
  audit(
    by.id,
    'openedChat',
    await chatName(thread),
    reported ? 'Reported' : disputed ? 'Dispute' : 'Flagged',
    now,
  );
  return {
    thread,
    names: await namesIn(thread.memberIds),
    flaggedIds: flagged.filter((m) => !clearedFlags.has(m.id) && !m.removedAt).map((m) => m.id),
  };
}

export async function findMessage(threadId: string, messageId: string) {
  const thread = await messageStore().get(threadId);
  return { thread, message: thread?.messages.find((m) => m.id === messageId) };
}

export type ContentResult =
  { ok: true } | { ok: false; reason: 'notFound' | 'notAllowed' | 'invalid' };

export async function removeMessage(
  by: StaffMember,
  threadId: string,
  messageId: string,
  now: Date,
): Promise<ContentResult> {
  const { thread, message } = await findMessage(threadId, messageId);
  if (!thread || !message) return { ok: false, reason: 'notFound' };
  if (!message.removedAt) {
    await messageStore().updateMessage(threadId, messageId, { removedAt: now.toISOString() });
  }
  audit(by.id, 'removedMessage', await memberName(message.senderId), await chatName(thread), now);
  return { ok: true };
}

/**
 * "Not a problem" clears the flag. "Never flag this phrase again" also puts the matched
 * words on the never-flag list, which changes the rules: supervisors only.
 */
export async function clearFlag(
  by: StaffMember,
  threadId: string,
  messageId: string,
  never: boolean,
  now: Date,
): Promise<ContentResult> {
  const { thread, message } = await findMessage(threadId, messageId);
  if (!thread || !message) return { ok: false, reason: 'notFound' };
  if (never && !staffCan(by.role, 'rules')) return { ok: false, reason: 'notAllowed' };
  clearedFlags.add(message.id);
  audit(by.id, 'clearedFlag', await chatName(thread), undefined, now);
  if (never) {
    for (const word of matchedWords(message)) {
      if (!rules.triggerWords.includes(word)) continue;
      if (rules.neverFlag.some((n) => n.phrase === word)) continue;
      rules.neverFlag.push({ phrase: word, by: by.id, at: now.toISOString() });
      audit(by.id, 'neverFlag', word, undefined, now);
    }
  }
  return { ok: true };
}

export interface PlanRow {
  plan: TravelPlan;
  posterName: string;
  posterVerified: boolean;
  reports: number;
  reasons: string[];
  takenDown: boolean;
}

export async function getPlanRows(): Promise<PlanRow[]> {
  const [plans, reports] = await Promise.all([planStore().all(), reportStore().all()]);
  const nameOf = await memberNames(plans.map((p) => p.posterId));
  return plans
    .map((plan) => {
      const about = reports.filter(
        (r) => r.target.kind === 'plan' && r.target.planId === plan.id && r.status !== 'dismissed',
      );
      return {
        plan,
        posterName: nameOf(plan.posterId),
        posterVerified: true,
        reports: about.length,
        reasons: about.map((r) => r.details),
        takenDown: takenDownPlans.has(plan.id),
      };
    })
    .sort((a, b) => b.reports - a.reports || a.plan.startDate.localeCompare(b.plan.startDate));
}

export async function decidePlan(
  by: StaffMember,
  id: string,
  decision: 'takeDown' | 'private' | 'keep',
  now: Date,
): Promise<ContentResult> {
  const plan = await planStore().get(id);
  if (!plan) return { ok: false, reason: 'notFound' };
  const label = plan.route.join(' → ');
  const open = (await reportStore().all()).filter(
    (r) =>
      r.target.kind === 'plan' &&
      r.target.planId === id &&
      (r.status === 'open' || r.status === 'investigating'),
  );
  if (decision === 'takeDown') {
    plan.cancelled = true;
    takenDownPlans.add(id);
    audit(by.id, 'planTakenDown', label, undefined, now);
  } else if (decision === 'private') {
    plan.visibility = 'link';
    audit(by.id, 'planPrivate', label, undefined, now);
  } else {
    audit(by.id, 'planKept', label, 'No rule broken', now);
  }
  if (decision !== 'keep') await planStore().save(plan);
  for (const r of open) {
    r.status = decision === 'keep' ? 'dismissed' : 'resolved';
    r.outcome = decision === 'keep' ? 'noRuleBroken' : 'actionTaken';
    await reportStore().save(r);
  }
  return { ok: true };
}

export async function getEventInReview(id: string): Promise<MaskanEvent | null> {
  const event = await eventStore().get(id);
  return event?.state === 'underReview' ? event : null;
}

/** An organizer's first 2 events wait for a person (D-18). */
export async function decideEvent(
  by: StaffMember,
  id: string,
  approve: boolean,
  reason: string,
  now: Date,
): Promise<ContentResult> {
  const event = await getEventInReview(id);
  if (!event) return { ok: false, reason: 'notFound' };
  if (!approve && !reason.trim()) return { ok: false, reason: 'invalid' };
  event.state = approve ? 'live' : 'rejected';
  if (!approve) {
    event.rejectionReason = reason.trim();
    event.rejectedBy = by.id;
  }
  await eventStore().save(event);
  audit(
    by.id,
    approve ? 'approvedEvent' : 'rejectedEvent',
    event.title,
    approve ? undefined : reason,
    now,
  );
  return { ok: true };
}

export function getRules(): ModerationRules {
  return rules;
}

export type RulesResult =
  | { ok: true }
  | { ok: false; reason: 'notAllowed' | 'empty' | 'tooLong' | 'duplicate' | 'notFound' };

/** Supervisors only. Changes apply to new messages. */
export async function addTriggerWord(
  by: StaffMember,
  word: string,
  now: Date,
): Promise<RulesResult> {
  if (!staffCan(by.role, 'rules')) return { ok: false, reason: 'notAllowed' };
  const check = checkTriggerWord(word, rules.triggerWords);
  if (check !== 'ok') return { ok: false, reason: check };
  rules.triggerWords.push(word.trim().toLowerCase());
  audit(by.id, 'rules', 'Trigger words', `Added "${word.trim()}"`, now);
  return { ok: true };
}

export async function removeTriggerWord(
  by: StaffMember,
  word: string,
  now: Date,
): Promise<RulesResult> {
  if (!staffCan(by.role, 'rules')) return { ok: false, reason: 'notAllowed' };
  if (!rules.triggerWords.includes(word)) return { ok: false, reason: 'notFound' };
  rules.triggerWords = rules.triggerWords.filter((w) => w !== word);
  audit(by.id, 'rules', 'Trigger words', `Removed "${word}"`, now);
  return { ok: true };
}

export async function removeNeverFlag(
  by: StaffMember,
  phrase: string,
  now: Date,
): Promise<RulesResult> {
  if (!staffCan(by.role, 'rules')) return { ok: false, reason: 'notAllowed' };
  const before = rules.neverFlag.length;
  rules.neverFlag = rules.neverFlag.filter((n) => n.phrase !== phrase);
  if (rules.neverFlag.length === before) return { ok: false, reason: 'notFound' };
  audit(by.id, 'rules', 'Never flag', `Removed "${phrase}"`, now);
  return { ok: true };
}

export async function addNeverFlag(
  by: StaffMember,
  phrase: string,
  now: Date,
): Promise<RulesResult> {
  if (!staffCan(by.role, 'rules')) return { ok: false, reason: 'notAllowed' };
  const check = checkTriggerWord(
    phrase,
    rules.neverFlag.map((n) => n.phrase),
  );
  if (check !== 'ok') return { ok: false, reason: check };
  rules.neverFlag.push({ phrase: phrase.trim().toLowerCase(), by: by.id, at: now.toISOString() });
  audit(by.id, 'rules', 'Never flag', `Added "${phrase.trim()}"`, now);
  return { ok: true };
}

export async function setThresholds(
  by: StaffMember,
  reviewAbove: ModerationRules['reviewAbove'],
  pauseAbove: ModerationRules['pauseAbove'],
  now: Date,
): Promise<RulesResult> {
  if (!staffCan(by.role, 'rules')) return { ok: false, reason: 'notAllowed' };
  rules.reviewAbove = reviewAbove;
  rules.pauseAbove = pauseAbove;
  audit(
    by.id,
    'rules',
    'Safety check',
    `Review above ${reviewAbove}, pause ${pauseAbove ?? 'never'}`,
    now,
  );
  return { ok: true };
}
