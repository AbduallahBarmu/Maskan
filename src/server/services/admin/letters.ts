import 'server-only';
import type { StaffMember } from '@/types/admin';
import type { Notice } from '@/types/notice';
import { noticeStore } from '../../store/notices';
import { reportStore } from '../../store/reports';
import { NOTICE_MAX_LENGTH, notify } from '../notices';
import { claimCase, workedByOther, type OwnerResult } from './ownership';
import { audit, findMember, logCase, memberNames, namesReporter, may } from './core';

/**
 * Staff write to a member: she reads it in her account, signed "Maskan". From a case it goes
 * to the woman who reported or to the reported account, and neither learns of the other.
 */

export type LetterTo = 'reporter' | 'account';

export type LetterResult =
  OwnerResult | { ok: false; reason: 'empty' | 'tooLong' | 'namesReporter' };

export async function writeToMember(
  by: StaffMember,
  memberId: string,
  text: string,
  now: Date,
  report?: { id: string; reference: string },
): Promise<LetterResult> {
  if (!(await may(by, 'contact'))) return { ok: false, reason: 'notAllowed' };
  const member = await findMember(memberId);
  if (!member) return { ok: false, reason: 'notFound' };
  const words = text.trim();
  if (!words) return { ok: false, reason: 'empty' };
  if (words.length > NOTICE_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  if (await namesReporter(memberId, words)) return { ok: false, reason: 'namesReporter' };
  await notify(memberId, { kind: 'message', by: by.id, text: words, reportId: report?.id }, now);
  await audit(by.id, 'messaged', member.firstName, report?.reference, now, {
    kind: 'member',
    id: memberId,
  });
  return { ok: true };
}

export async function writeAboutCase(
  by: StaffMember,
  reportId: string,
  to: LetterTo,
  text: string,
  now: Date,
): Promise<LetterResult> {
  const report = await reportStore().get(reportId);
  const memberId = to === 'reporter' ? report?.reporterId : report?.subjectId;
  if (!report || !memberId) return { ok: false, reason: 'notFound' };
  if (await workedByOther(by, [reportId])) return { ok: false, reason: 'owned' };
  const sent = await writeToMember(by, memberId, text, now, report);
  if (sent.ok) {
    await claimCase(by, reportId, now);
    await logCase(report.id, 'messaged', by.id, now, to);
  }
  return sent;
}

/** What a member was told, newest first, and whether she read it. */
export function getLettersTo(memberId: string): Promise<Notice[]> {
  return noticeStore().forMember(memberId);
}

/** What staff wrote from a case, with the first name each went to. */
export async function getCaseLetters(
  reportId: string,
): Promise<Array<{ notice: Notice; name: string }>> {
  const found = await noticeStore().aboutReport(reportId);
  const nameOf = await memberNames(found.map((n) => n.memberId));
  return found.map((notice) => ({ notice, name: nameOf(notice.memberId) }));
}
