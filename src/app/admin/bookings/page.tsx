import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { getStaffViewer } from '@/server/services/admin/core';
import { AdminHead, FilterTabs } from '@/features/admin/ui';
import { getBookings, type BookingFilter } from '@/server/services/admin/bookings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.bookings');
  return { title: t('title') };
}

const filters: BookingFilter[] = ['all', 'disputes', 'incidents', 'cancelled'];

/** Every stay. Open disputes first. Payment is never on Maskan. */
async function AdminBookingsContent({ searchParams }: PageProps<'/admin/bookings'>) {
  await connection();
  await getStaffViewer();
  const t = await getTranslations('admin.bookings');
  const ta = await getTranslations('admin');
  const { show } = await searchParams;
  const filter: BookingFilter = filters.includes(show as BookingFilter)
    ? (show as BookingFilter)
    : 'all';
  const rows = await getBookings(filter);
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));

  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <FilterTabs
        label={t('filterLabel')}
        tabs={filters.map((f) => ({
          href: f === 'all' ? '/admin/bookings' : `/admin/bookings?show=${f}`,
          label: t(`filter.${f}`),
          on: f === filter,
        }))}
      />
      <section className="card" aria-label={t(`filter.${filter}`)}>
        {rows.length === 0 ? (
          <p className="muted">{t('empty')}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('col.booking')}</th>
                <th scope="col">{t('col.guest')}</th>
                <th scope="col">{t('col.host')}</th>
                <th scope="col">{t('col.dates')}</th>
                <th scope="col">{t('col.city')}</th>
                <th scope="col">{t('col.status')}</th>
                <th scope="col">
                  <span className="sr-only">{ta('open')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ stay, listing, guestName, hostName, dispute }) => (
                <tr key={stay.id}>
                  <td data-l={t('col.booking')}>
                    <b>{stay.reference}</b>
                  </td>
                  <td data-l={t('col.guest')}>{guestName}</td>
                  <td data-l={t('col.host')}>{hostName}</td>
                  <td data-l={t('col.dates')}>
                    {t('dates', { from: day(stay.checkIn), to: day(stay.checkOut) })}
                  </td>
                  <td data-l={t('col.city')}>{listing.city}</td>
                  <td data-l={t('col.status')}>
                    {dispute?.status === 'open' ? (
                      <span className="tag tag-red">{t('disputeOpen')}</span>
                    ) : (
                      <span className="tag tag-grey">{t(`status.${stay.status}`)}</span>
                    )}
                  </td>
                  <td className="act">
                    <Link
                      className={
                        dispute?.status === 'open' ? 'btn btn-sm btn-teal' : 'btn btn-sm btn-line'
                      }
                      href={`/admin/bookings/${stay.id}`}
                      aria-label={t('openRef', { ref: stay.reference })}
                    >
                      {ta('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="hint">{t('noPayment')}</p>
      </section>
    </>
  );
}

export default function AdminBookings(props: PageProps<'/admin/bookings'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminBookingsContent {...props} />
    </Suspense>
  );
}
