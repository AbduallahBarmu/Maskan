import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, DoneNote, FilterTabs } from '@/features/admin/ui';
import { staffCan } from '@/lib/admin-rules';
import { getStaffViewer } from '@/server/services/admin/core';
import { getFlagged, type ContentKind } from '@/server/services/admin/content';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.content');
  return { title: t('title') };
}

const kinds: Array<ContentKind | 'all'> = ['all', 'message', 'plan', 'event', 'review'];

/** Found by trigger words, the safety scan, reports, and every new trip and event. */
async function FlaggedContentContent({ searchParams }: PageProps<'/admin/content'>) {
  await connection();
  const { staff } = await getStaffViewer();
  // Flagged messages are for admins: a moderator does not read chats.
  const shown = kinds.filter((k) => k !== 'message' || staffCan(staff.role, 'readChat'));
  const t = await getTranslations('admin');
  const tc = await getTranslations('messages.categories');
  const { show, done } = await searchParams;
  const kind = shown.includes(show as ContentKind) ? (show as ContentKind | 'all') : 'all';
  const items = await getFlagged(kind, staff.role);
  const doneKey = typeof done === 'string' && t.has(`content.done.${done}` as never) ? done : null;
  const when = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));
  const why = (w: string) =>
    t.has(`content.why.${w}` as never)
      ? t(`content.why.${w}` as 'content.why.reported')
      : tc.has(w as never)
        ? tc(w as 'safety')
        : null;

  return (
    <>
      <AdminHead
        eyebrow={t(
          staffCan(staff.role, 'readChat') ? 'content.eyebrow' : 'content.eyebrowModerator',
        )}
        title={t('content.title')}
      />
      {doneKey && (
        <DoneNote>{t(`content.done.${doneKey}` as 'content.done.eventApproved')}</DoneNote>
      )}
      <FilterTabs
        label={t('content.filterLabel')}
        tabs={shown.map((k) => ({
          href: k === 'all' ? '/admin/content' : `/admin/content?show=${k}`,
          label: t(`content.filter.${k}`),
          on: k === kind,
        }))}
      />
      <section className="card" aria-label={t(`content.filter.${kind}`)}>
        {items.length === 0 ? (
          <p className="muted">{t('content.empty')}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('content.col.type')}</th>
                <th scope="col">{t('content.col.where')}</th>
                <th scope="col">{t('content.col.why')}</th>
                <th scope="col">{t('content.col.score')}</th>
                <th scope="col">{t('content.col.when')}</th>
                <th scope="col">
                  <span className="sr-only">{t('open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={`${item.kind}-${item.id}`}>
                  <td data-l={t('content.col.type')}>
                    <span className="tag tag-grey">{t(`content.kind.${item.kind}`)}</span>
                  </td>
                  <td data-l={t('content.col.where')}>{item.where}</td>
                  <td data-l={t('content.col.why')}>
                    {item.why.map((w, i) => {
                      const label = why(w);
                      return (
                        <span key={w}>
                          {i > 0 && ', '}
                          {label ?? <mark>{w}</mark>}
                        </span>
                      );
                    })}
                  </td>
                  <td data-l={t('content.col.score')}>{item.score.toFixed(2)}</td>
                  <td data-l={t('content.col.when')}>{when(item.at)}</td>
                  <td className="act">
                    <Link className="btn btn-sm btn-line" href={item.href}>
                      {t('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}

export default function FlaggedContent(props: PageProps<'/admin/content'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <FlaggedContentContent {...props} />
    </Suspense>
  );
}
