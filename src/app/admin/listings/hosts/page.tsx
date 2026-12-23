import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { pageHref, pageOf } from '@/lib/paging';
import { requireStaff } from '@/server/services/admin/core';
import { AdminHead, TablePager, Who } from '@/features/admin/ui';
import { getHostPerformance } from '@/server/services/admin/listings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.hosts');
  return { title: t('title') };
}

/** How hosts answer and how guests rate them, over 90 days. Complaints first. */
async function HostPerformancePageContent({ searchParams }: PageProps<'/admin/listings/hosts'>) {
  await connection();
  await requireStaff('listings');
  const t = await getTranslations('admin.hosts');
  const ta = await getTranslations('admin');
  const { page: asked } = await searchParams;
  const page = pageOf(await getHostPerformance(new Date()), asked);
  return (
    <>
      <Link className="link" href="/admin/listings">
        {t('back')}
      </Link>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <section className="card">
        <table className="tbl">
          <thead>
            <tr>
              <th scope="col">{t('col.host')}</th>
              <th scope="col">{t('col.listings')}</th>
              <th scope="col">{t('col.inTime')}</th>
              <th scope="col">{t('col.replies')}</th>
              <th scope="col">{t('col.rating')}</th>
              <th scope="col">{t('col.complaints')}</th>
              <th scope="col">
                <span className="sr-only">{ta('open')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {page.rows.map((r) => (
              <tr key={r.host.id}>
                <td data-l={t('col.host')}>
                  <Who name={r.host.firstName} sub={r.host.city ?? ''} />
                </td>
                <td data-l={t('col.listings')}>{r.listings}</td>
                <td data-l={t('col.inTime')}>
                  {r.answeredInTime === null ? '—' : `${r.answeredInTime}%`}
                </td>
                <td data-l={t('col.replies')}>
                  {r.replyHours === null ? '—' : t('hours', { n: r.replyHours })}
                </td>
                <td data-l={t('col.rating')}>
                  {r.rating === null ? '—' : t('rating', { rating: r.rating, count: r.reviews })}
                </td>
                <td data-l={t('col.complaints')}>
                  {r.complaints > 0 ? <span className="tag tag-red">{r.complaints}</span> : 0}
                </td>
                <td className="act">
                  <Link className="btn btn-sm btn-line" href={`/admin/users/${r.host.id}`}>
                    {ta('open')}
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {page.total > 0 && (
          <TablePager
            name={t('title')}
            page={page}
            href={(n) => pageHref('/admin/listings/hosts', {}, n)}
          />
        )}
      </section>
    </>
  );
}

export default function HostPerformancePage(props: PageProps<'/admin/listings/hosts'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <HostPerformancePageContent {...props} />
    </Suspense>
  );
}
