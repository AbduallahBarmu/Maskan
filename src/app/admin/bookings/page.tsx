import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { DISPUTE_HOURS, timeLeft } from '@/lib/admin-rules';
import { pageHref, pageOf } from '@/lib/paging';
import { requireStaff } from '@/server/services/admin/core';
import { AdminHead, FilterBar, FilterSelect, Sla, TablePager } from '@/features/admin/ui';
import {
  BOOKING_STATUSES,
  getBookings,
  type BookingFilter,
} from '@/server/services/admin/bookings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.bookings');
  return { title: t('title') };
}

const day = (value: unknown) =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;

/** Every stay. Open disputes first. Payment is never on Maskan. */
async function AdminBookingsContent({ searchParams }: PageProps<'/admin/bookings'>) {
  await connection();
  await requireStaff('bookings');
  const t = await getTranslations('admin.bookings');
  const ta = await getTranslations('admin');
  const params = await searchParams;
  const filter: BookingFilter = {
    from: day(params.from),
    to: day(params.to),
    city: typeof params.city === 'string' && params.city ? params.city : undefined,
    status: BOOKING_STATUSES.find((s) => s === params.status),
  };
  const { rows, cities } = await getBookings(filter);
  const page = pageOf(rows, params.page);
  const now = new Date();
  const shortDay = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));

  return (
    <>
      <AdminHead eyebrow={t('eyebrow')} title={t('title')} />
      <FilterBar
        label={t('filterLabel')}
        action="/admin/bookings"
        active={Object.values(filter).some(Boolean)}
      >
        <div className="fld">
          <label htmlFor="filter-from">{t('from')}</label>
          <input id="filter-from" name="from" type="date" defaultValue={filter.from} />
        </div>
        <div className="fld">
          <label htmlFor="filter-to">{t('to')}</label>
          <input id="filter-to" name="to" type="date" defaultValue={filter.to} />
        </div>
        <FilterSelect
          name="city"
          label={t('col.city')}
          value={filter.city}
          options={cities.map((v) => ({ value: v, label: v }))}
        />
        <FilterSelect
          name="status"
          label={t('col.status')}
          value={filter.status}
          options={BOOKING_STATUSES.map((v) => ({ value: v, label: t(`status.${v}`) }))}
        />
      </FilterBar>
      <section className="card" aria-label={t('title')}>
        {page.total === 0 ? (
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
              {page.rows.map(({ stay, listing, guestName, hostName, dispute }) => (
                <tr key={stay.id}>
                  <td data-l={t('col.booking')}>
                    <b>{stay.reference}</b>
                  </td>
                  <td data-l={t('col.guest')}>{guestName}</td>
                  <td data-l={t('col.host')}>{hostName}</td>
                  <td data-l={t('col.dates')}>
                    {t('dates', { from: shortDay(stay.checkIn), to: shortDay(stay.checkOut) })}
                  </td>
                  <td data-l={t('col.city')}>{listing.city}</td>
                  <td data-l={t('col.status')}>
                    <span className="row" style={{ gap: 6 }}>
                      {dispute?.status === 'open' && (
                        <>
                          <span className="tag tag-red">{t('status.dispute')}</span>
                          <Sla left={timeLeft(dispute.openedAt, DISPUTE_HOURS, now)} />
                        </>
                      )}
                      {dispute?.incident && (
                        <span className="tag tag-amber">{t('status.incident')}</span>
                      )}
                      <span className="tag tag-grey">{t(`status.${stay.status}`)}</span>
                    </span>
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
        {page.total > 0 && (
          <TablePager
            name={t('title')}
            page={page}
            href={(n) => pageHref('/admin/bookings', { ...filter }, n)}
          />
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
