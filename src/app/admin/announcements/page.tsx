import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { NEWS_TONES, newsLastDay, newsTime } from '@/features/admin/news-time';
import { AdminHead, TablePager } from '@/features/admin/ui';
import { pageHref, pageOf } from '@/lib/paging';
import { getAnnouncements } from '@/server/services/admin/announcements';
import { requireStaff } from '@/server/services/admin/core';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.news');
  return { title: t('heading') };
}

/** All news, also what is planned, over or withdrawn. */
async function AnnouncementsContent({ searchParams }: PageProps<'/admin/announcements'>) {
  await connection();
  const { staff } = await requireStaff('announce');
  const t = await getTranslations('admin.news');
  const ta = await getTranslations('admin');
  const rows = await getAnnouncements(staff, new Date());
  if (!rows) notFound();
  const page = pageOf(rows, (await searchParams).page);
  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('heading')}>
        <Link className="btn btn-teal" href="/admin/announcements/new">
          {t('new')}
        </Link>
      </AdminHead>
      <section className="card" aria-label={t('heading')}>
        {page.total === 0 ? (
          <p className="muted">{t('empty')}</p>
        ) : (
          <>
            <table className="tbl">
              <thead>
                <tr>
                  <th scope="col">{t('col.title')}</th>
                  <th scope="col">{t('col.audience')}</th>
                  <th scope="col">{t('col.starts')}</th>
                  <th scope="col">{t('col.ends')}</th>
                  <th scope="col">{t('col.state')}</th>
                  <th scope="col">
                    <span className="sr-only">{ta('open')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {page.rows.map(({ announcement: a, state }) => (
                  <tr key={a.id}>
                    <td data-l={t('col.title')}>
                      <b>{a.title}</b>
                    </td>
                    <td data-l={t('col.audience')}>{t(`audiences.${a.audience}`)}</td>
                    <td data-l={t('col.starts')}>{newsTime(a.startsAt)}</td>
                    <td data-l={t('col.ends')}>{a.endsAt ? newsLastDay(a.endsAt) : t('noEnd')}</td>
                    <td data-l={t('col.state')}>
                      <span className="row" style={{ gap: 6 }}>
                        <span className={NEWS_TONES[state]}>{t(`state.${state}`)}</span>
                        {a.important && <span className="tag tag-grey">{t('onHome')}</span>}
                      </span>
                    </td>
                    <td className="act">
                      <Link
                        className="btn btn-sm btn-line"
                        href={`/admin/announcements/${a.id}`}
                        aria-label={t('open', { title: a.title })}
                      >
                        {ta('open')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <TablePager
              name={t('heading')}
              page={page}
              href={(n) => pageHref('/admin/announcements', {}, n)}
            />
          </>
        )}
      </section>
    </>
  );
}

export default function Announcements(props: PageProps<'/admin/announcements'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AnnouncementsContent {...props} />
    </Suspense>
  );
}
