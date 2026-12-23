import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { AdminHead, Sla, TablePager } from '@/features/admin/ui';
import { pageHref, pageOf } from '@/lib/paging';
import { getFlagged } from '@/server/services/admin/content';
import { requireStaff } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.flagged');
  return { title: t('title') };
}

/** Messages the scan flagged, for admins. Opening a chat is a second, logged step. */
async function FlaggedContent({ searchParams }: PageProps<'/admin/flagged'>) {
  await connection();
  const { staff } = await requireStaff('readChat');
  const t = await getTranslations('admin.flagged');
  const ta = await getTranslations('admin');
  const { page: asked } = await searchParams;
  const page = pageOf(await getFlagged(staff, new Date()), asked);
  const when = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Istanbul',
    }).format(new Date(iso));
  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <section className="card" aria-label={t('title')}>
        {page.total === 0 ? (
          <p className="muted">{t('empty')}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('col.chat')}</th>
                <th scope="col">{t('col.why')}</th>
                <th scope="col">{t('col.score')}</th>
                <th scope="col">{t('col.when')}</th>
                <th scope="col">{ta('work.col.left')}</th>
                <th scope="col">
                  <span className="sr-only">{ta('open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((item) => (
                <tr key={item.id}>
                  <td data-l={t('col.chat')}>
                    <b>{item.chat}</b>
                  </td>
                  <td data-l={t('col.why')}>
                    {item.why.map((w, i) => (
                      <span key={w}>
                        {i > 0 && ', '}
                        {t.has(`why.${w}` as never) ? (
                          t(`why.${w}` as 'why.threat')
                        ) : (
                          <mark>{w}</mark>
                        )}
                      </span>
                    ))}
                  </td>
                  <td data-l={t('col.score')}>{item.score.toFixed(2)}</td>
                  <td data-l={t('col.when')}>{when(item.at)}</td>
                  <td data-l={ta('work.col.left')}>
                    <Sla left={item.left} />
                  </td>
                  <td className="act">
                    <Link
                      className="btn btn-sm btn-line"
                      href={`/admin/flagged/chat/${item.threadId}?message=${item.id}`}
                      aria-label={t('openChat', { names: item.chat })}
                    >
                      {ta('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {page.total > 0 && (
          <TablePager
            name={t('title')}
            page={page}
            href={(n) => pageHref('/admin/flagged', {}, n)}
          />
        )}
      </section>
    </>
  );
}

export default function Flagged(props: PageProps<'/admin/flagged'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <FlaggedContent {...props} />
    </Suspense>
  );
}
