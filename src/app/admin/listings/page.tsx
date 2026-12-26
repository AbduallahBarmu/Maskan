import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { editsWaiting } from '@/lib/hosting-rules';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { pageHref, pageOf } from '@/lib/paging';
import { requireStaff } from '@/server/services/admin/core';
import { AdminHead, DoneNote, FilterTabs, Sla, TablePager, Who } from '@/features/admin/ui';
import { getListingQueue, type ListingFilter } from '@/server/services/admin/listings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.listings');
  return { title: t('title') };
}

const filters: ListingFilter[] = ['waiting', 'live', 'paused', 'changes', 'rejected'];

/** New listings go live only after a person checks them; 48 hours, oldest first. */
async function AdminListingsContent({ searchParams }: PageProps<'/admin/listings'>) {
  await connection();
  const { can } = await requireStaff('listings', 'deleteListings');
  const now = new Date();
  const t = await getTranslations('admin');
  const { show, done, page: asked } = await searchParams;
  const filter: ListingFilter = filters.includes(show as ListingFilter)
    ? (show as ListingFilter)
    : 'waiting';
  const page = pageOf(await getListingQueue(filter, now), asked);
  const doneKey = typeof done === 'string' && t.has(`listings.done.${done}` as never) ? done : null;

  return (
    <>
      <AdminHead eyebrow={t('listings.eyebrow')} title={t('listings.title')}>
        {can('listings') && (
          <Link className="btn btn-line btn-sm" href="/admin/listings/hosts">
            {t('listings.hosts')}
          </Link>
        )}
      </AdminHead>
      {doneKey && <DoneNote>{t(`listings.done.${doneKey}` as 'listings.done.approve')}</DoneNote>}
      <FilterTabs
        label={t('listings.filterLabel')}
        tabs={filters.map((f) => ({
          href: f === 'waiting' ? '/admin/listings' : `/admin/listings?show=${f}`,
          label: t(`listings.filter.${f}`),
          on: f === filter,
        }))}
      />
      <section className="card" aria-label={t(`listings.filter.${filter}`)}>
        {page.total === 0 ? (
          <p className="muted">{t('listings.empty')}</p>
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th scope="col">{t('listings.col.listing')}</th>
                <th scope="col">{t('listings.col.host')}</th>
                <th scope="col">{t('listings.col.womenOnly')}</th>
                <th scope="col">
                  {filter === 'waiting' ? t('listings.col.left') : t('listings.col.state')}
                </th>
                <th scope="col">
                  <span className="sr-only">{t('listings.review')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map(({ listing, host, left, watchPhotos }) => (
                <tr key={listing.id}>
                  <td data-l={t('listings.col.listing')}>
                    <div className="who">
                      <span className="thumb" aria-hidden="true" />
                      <div>
                        <b>{listing.draft.title}</b>
                        {editsWaiting(listing) && (
                          <span className="tag tag-amber">{t('listings.changesToLive')}</span>
                        )}
                        <span>
                          {t('listings.photos', { count: listing.draft.photos.length })}
                          {watchPhotos.length > 0 &&
                            ` · ${t('listings.watch', { count: watchPhotos.length })}`}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td data-l={t('listings.col.host')}>
                    <Who name={host.firstName} sub={t(`tier.${host.tier}`)} />
                  </td>
                  <td data-l={t('listings.col.womenOnly')}>
                    {listing.draft.womenOnly === 'full' ? (
                      <span className="tag tag-teal">{t('listings.full')}</span>
                    ) : (
                      <span className="tag tag-grey">{t('listings.scheduled')}</span>
                    )}
                  </td>
                  <td
                    data-l={filter === 'waiting' ? t('listings.col.left') : t('listings.col.state')}
                  >
                    {left ? (
                      <Sla left={left} />
                    ) : (
                      <span className="tag tag-grey">{t(`listings.filter.${filter}`)}</span>
                    )}
                  </td>
                  <td className="act">
                    <Link
                      className={
                        filter === 'waiting' ? 'btn btn-sm btn-teal' : 'btn btn-sm btn-line'
                      }
                      href={`/admin/listings/${listing.id}`}
                      aria-label={t('listings.reviewTitle', { title: listing.draft.title })}
                    >
                      {filter === 'waiting' ? t('listings.review') : t('open')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {page.total > 0 && (
          <TablePager
            name={t('listings.title')}
            page={page}
            href={(n) => pageHref('/admin/listings', { show: filter }, n)}
          />
        )}
      </section>
    </>
  );
}

export default function AdminListings(props: PageProps<'/admin/listings'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminListingsContent {...props} />
    </Suspense>
  );
}
