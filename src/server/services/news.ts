import 'server-only';
import { isStaff } from '@/lib/account-rules';
import { isFor, stateOf } from '@/lib/announcement-rules';
import { istanbulDay } from '@/lib/shift-rules';
import type { Announcement } from '@/types/announcement';
import type { Member } from '@/types/member';
import { announcementStore } from '../store/announcements';
import { getUnreadNotices } from './notices';

/** News from Maskan as a member reads it. Never who on the staff wrote it. */
export interface NewsItem extends Pick<
  Announcement,
  'id' | 'title' | 'body' | 'important' | 'startsAt'
> {
  /** She has not opened it. News from before she joined is never new to her. */
  unread: boolean;
}

type Reader = Pick<Member, 'id' | 'roles' | 'memberSince'>;

/** How many she sees: older news is no longer news. */
const SHOWN = 20;

/** What is out now for her, newest first. */
export async function getNews(member: Reader, now: Date): Promise<NewsItem[]> {
  if (isStaff(member.roles)) return [];
  const [all, reads] = await Promise.all([
    announcementStore().all(),
    announcementStore().readsOf(member.id),
  ]);
  return all
    .filter((a) => stateOf(a, now) === 'live' && isFor(a.audience, member.roles))
    .slice(0, SHOWN)
    .map(({ id, title, body, important, startsAt }) => ({
      id,
      title,
      body,
      important,
      startsAt,
      unread: !reads.has(id) && istanbulDay(new Date(startsAt)) >= member.memberSince,
    }));
}

/** The one for Home: the newest important one she has not read or closed. */
export async function getNewsBanner(member: Reader, now: Date): Promise<NewsItem | null> {
  return (await getNews(member, now)).find((n) => n.important && n.unread) ?? null;
}

/** She opened or closed it. Ids that are not out for her change nothing. */
export async function markNewsRead(member: Reader, ids: string[], now: Date): Promise<void> {
  const unread = (await getNews(member, now)).filter((n) => n.unread && ids.includes(n.id));
  await announcementStore().markRead(
    member.id,
    unread.map((n) => n.id),
    now.toISOString(),
  );
}

/** The bell: what is unread from Maskan, to her alone and to everyone. */
export async function getBell(
  member: Reader,
  now: Date,
): Promise<{ forYou: number; news: number; total: number }> {
  const [notices, items] = await Promise.all([getUnreadNotices(member.id), getNews(member, now)]);
  const news = items.filter((n) => n.unread).length;
  return { forYou: notices.length, news, total: notices.length + news };
}
