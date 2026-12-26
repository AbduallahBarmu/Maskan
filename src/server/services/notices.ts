import 'server-only';
import { isStaff } from '@/lib/account-rules';
import type { Notice } from '@/types/notice';
import { memberStore } from '../store/members';
import { noticeStore } from '../store/notices';

/**
 * "Messages from Maskan": what staff decided or wrote, in her account. Nothing goes out by
 * email or text until there is a provider (D-5). A notice never says who reported her, or
 * that a report is behind it.
 */

/** Longest message staff can write to her. */
export const NOTICE_MAX_LENGTH = 1000;

/** What she sees: never the staff member's name, or the case it came from. */
export type NoticeView = Omit<Notice, 'by' | 'reportId' | 'memberId'>;

/**
 * Tells her. Accounts that are gone, and staff accounts, are skipped. With an `id`, telling
 * her the same thing again changes nothing.
 */
export async function notify(
  memberId: string,
  notice: Omit<Notice, 'id' | 'memberId' | 'at' | 'readAt'>,
  now: Date,
  id = `ntc-${crypto.randomUUID()}`,
): Promise<void> {
  const member = await memberStore().get(memberId);
  if (!member || member.deletedAt || isStaff(member.roles)) return;
  await noticeStore().add({
    ...notice,
    id,
    memberId,
    at: now.toISOString(),
  });
}

/** Hers, newest first. */
export async function getNotices(memberId: string): Promise<NoticeView[]> {
  return (await noticeStore().forMember(memberId)).map(
    ({ id, kind, at, text, title, subject, until, readAt }) => ({
      id,
      kind,
      at,
      text,
      title,
      subject,
      until,
      readAt,
    }),
  );
}

export async function getUnreadNotices(memberId: string): Promise<NoticeView[]> {
  return (await getNotices(memberId)).filter((n) => !n.readAt);
}

/** She says she read it. Someone else's id changes nothing. */
export async function markNoticeRead(memberId: string, id: string, now: Date): Promise<void> {
  await noticeStore().markRead(memberId, id, now.toISOString());
}
