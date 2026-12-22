import { getTranslations } from 'next-intl/server';
import type { PostStatus } from '@/server/services/admin/posts';

const TONE: Record<PostStatus, string> = {
  waiting: 'tag tag-amber',
  live: 'tag tag-teal',
  over: 'tag tag-grey',
  rejected: 'tag tag-red',
  takenDown: 'tag tag-red',
  cancelled: 'tag tag-grey',
};

/** Where a trip or event stands. */
export async function PostStatusTag({ status }: { status: PostStatus }) {
  const t = await getTranslations('admin.posts.status');
  return <span className={TONE[status]}>{t(status)}</span>;
}
