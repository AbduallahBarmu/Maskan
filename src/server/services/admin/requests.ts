import 'server-only';
import { staffCan } from '@/lib/admin-rules';
import type {
  BanReason,
  HoldReason,
  StaffMember,
  StaffRequest,
  StaffRequestKind,
} from '@/types/admin';
import { adminStore } from '../../store/admin';
import { reportStore } from '../../store/reports';
import { audit, findMember, logCase } from './core';

/**
 * What a moderator may not decide alone she asks an admin for: a 30-day hold, a ban, or a
 * look at a case. An admin approves a hold or ban by doing it on the usual page, which
 * settles the request (`settleRequests`), or refuses it with a reason the moderator reads.
 */

export const REQUEST_NOTE_MAX = 1000;

export interface RequestInput {
  kind: StaffRequestKind;
  memberId?: string;
  reportId?: string;
  reason?: HoldReason | BanReason;
  note: string;
}

export type RequestResult =
  | { ok: true }
  | { ok: false; reason: 'notFound' | 'notAllowed' | 'empty' | 'asked' | 'already' | 'decided' };

export async function askAdmin(
  by: StaffMember,
  input: RequestInput,
  now: Date,
): Promise<RequestResult> {
  const note = input.note.trim().slice(0, REQUEST_NOTE_MAX);
  if (!note) return { ok: false, reason: 'empty' };
  const report = input.reportId ? await reportStore().get(input.reportId) : undefined;
  if (input.reportId && !report) return { ok: false, reason: 'notFound' };
  const memberId = input.kind === 'case' ? report?.subjectId : input.memberId;
  if (input.kind === 'case' && !report) return { ok: false, reason: 'notFound' };
  let about = report?.reference ?? '';
  if (input.kind !== 'case') {
    const member = memberId ? await findMember(memberId) : undefined;
    if (!member) return { ok: false, reason: 'notFound' };
    if (member.standing === 'banned') return { ok: false, reason: 'already' };
    about = member.firstName;
  }
  const waiting = (await adminStore().requests()).some(
    (q) =>
      q.status === 'waiting' &&
      q.kind === input.kind &&
      (input.kind === 'case' ? q.reportId === input.reportId : q.memberId === memberId),
  );
  if (waiting) return { ok: false, reason: 'asked' };
  await adminStore().saveRequest({
    id: `req-${crypto.randomUUID()}`,
    kind: input.kind,
    memberId,
    reportId: report?.id,
    reason: input.reason,
    note,
    by: by.id,
    at: now.toISOString(),
    status: 'waiting',
  });
  if (report) await logCase(report.id, 'toSupervisor', by.id, now, input.kind);
  await audit(by.id, 'toSupervisor', about, note, now);
  return { ok: true };
}

async function answer(
  by: StaffMember,
  request: StaffRequest,
  status: 'approved' | 'refused',
  text: string,
  now: Date,
) {
  await adminStore().saveRequest({
    ...request,
    status,
    answeredBy: by.id,
    answeredAt: now.toISOString(),
    answer: text.trim().slice(0, REQUEST_NOTE_MAX) || undefined,
  });
  if (request.reportId) await logCase(request.reportId, 'answered', by.id, now, status);
}

/** Refuses a request, or marks a case as handled. Admins only; the moderator reads why. */
export async function answerRequest(
  by: StaffMember,
  id: string,
  status: 'handled' | 'refused',
  text: string,
  now: Date,
): Promise<RequestResult> {
  if (!staffCan(by.role, 'answerRequests')) return { ok: false, reason: 'notAllowed' };
  const request = (await adminStore().requests()).find((q) => q.id === id);
  if (!request) return { ok: false, reason: 'notFound' };
  if (request.status !== 'waiting') return { ok: false, reason: 'decided' };
  // A hold or a ban is approved by doing it, never by an answer alone.
  if (status === 'handled' && request.kind !== 'case') return { ok: false, reason: 'notAllowed' };
  if (!text.trim()) return { ok: false, reason: 'empty' };
  await answer(by, request, status === 'handled' ? 'approved' : 'refused', text, now);
  await audit(
    by.id,
    'answeredRequest',
    (request.memberId && (await findMember(request.memberId))?.firstName) || request.id,
    text,
    now,
  );
  return { ok: true };
}

/** An admin did what was asked, or closed the case: its waiting requests are answered. */
export async function settleRequests(
  by: StaffMember,
  about: { memberId?: string; reportId?: string; kinds: StaffRequestKind[] },
  now: Date,
): Promise<void> {
  if (!staffCan(by.role, 'answerRequests')) return;
  for (const q of await adminStore().requests()) {
    if (q.status !== 'waiting' || !about.kinds.includes(q.kind)) continue;
    if (about.memberId ? q.memberId !== about.memberId : q.reportId !== about.reportId) continue;
    await answer(by, q, 'approved', '', now);
  }
}

/** Requests with the first name each is about, waiting first, then newest. */
export async function getRequests(about?: { memberId?: string; reportId?: string }) {
  const found = (await adminStore().requests()).filter(
    (q) =>
      !about ||
      (!!about.memberId && q.memberId === about.memberId) ||
      (!!about.reportId && q.reportId === about.reportId),
  );
  return found.sort(
    (a, b) =>
      Number(a.status !== 'waiting') - Number(b.status !== 'waiting') ||
      (a.status === 'waiting' ? a.at.localeCompare(b.at) : b.at.localeCompare(a.at)),
  );
}
