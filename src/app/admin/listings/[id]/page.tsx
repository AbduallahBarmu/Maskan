import { AdminSkeleton } from '@/features/admin/AdminSkeleton';
import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { requireStaff } from '@/server/services/admin/core';
import { ListingDecide } from '@/features/admin/ListingForms';
import { awaitingReview, editsWaiting } from '@/lib/hosting-rules';
import { AdminHead, Sla } from '@/features/admin/ui';
import { getListingReview } from '@/server/services/admin/listings';
import { storedPhotoIds } from '@/server/services/photos';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('admin.listing');
  return { title: t('metadata') };
}

/** One listing in review: photos, the text, what we check, and the decision. */
async function ListingReviewPageContent({ params }: PageProps<'/admin/listings/[id]'>) {
  await connection();
  const { can } = await requireStaff('listings', 'deleteListings');
  const { id } = await params;
  const view = await getListingReview(id, new Date());
  if (!view) notFound();
  const t = await getTranslations('admin');
  const { listing, host, left, watchPhotos } = view;
  const d = listing.draft;
  const stored = new Set(await storedPhotoIds(listing.id));
  const submitted = listing.submittedAt
    ? new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Europe/Istanbul',
      }).format(new Date(listing.submittedAt))
    : '';

  return (
    <>
      <Link className="link" href="/admin/listings">
        {t('listing.back')}
      </Link>
      <AdminHead
        eyebrow={
          submitted
            ? t('listing.eyebrow', { name: host.firstName, when: submitted })
            : host.firstName
        }
        title={d.title || t('listing.untitled')}
      >
        {left ? (
          <Sla left={left} />
        ) : (
          <span className="tag tag-grey">{t(`listing.state.${listing.state}`)}</span>
        )}
      </AdminHead>
      <div className="case">
        <div className="col">
          <section className="card" aria-labelledby="photos-title">
            <h2 className="t2" id="photos-title">
              {t('listing.photos')}
            </h2>
            <ul className="g3" style={{ listStyle: 'none', padding: 0, margin: 0, gap: 12 }}>
              {d.photos.map((p, i) => (
                <li key={p} className="col-s" style={{ gap: 4 }}>
                  {stored.has(p) ? (
                    // Pending photos are served to staff only; already sized on the server.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`/api/photos/${p}/thumb`}
                      alt={t('listing.photoAlt', { n: i + 1 })}
                      style={{ width: '100%', height: 96, objectFit: 'cover', borderRadius: 12 }}
                    />
                  ) : (
                    <span
                      className="thumb"
                      style={{ width: '100%', height: 96 }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="muted">
                    {stored.has(p)
                      ? t('listing.photoAlt', { n: i + 1 })
                      : t('listing.photo', { n: i + 1, file: p })}
                    {watchPhotos.includes(i + 1) && (
                      <span className="tag tag-amber" style={{ marginInlineStart: 6 }}>
                        {t('listing.check')}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            {watchPhotos.length > 0 && (
              <div className="watch" role="note">
                <span>{t('listing.watchNote', { photos: watchPhotos.join(', ') })}</span>
              </div>
            )}
          </section>
          <section className="card" aria-labelledby="text-title">
            <h2 className="t2" id="text-title">
              {t('listing.text')}
            </h2>
            <p>{d.description}</p>
            <dl className="dl">
              <dt>{t('listing.womenOnly')}</dt>
              <dd>{d.womenOnly === 'full' ? t('listings.full') : t('listings.scheduled')}</dd>
              <dt>{t('listing.whoLives')}</dt>
              <dd>{d.whoLivesHere || '—'}</dd>
              <dt>{t('listing.price')}</dt>
              <dd>
                {d.free
                  ? t('listing.free')
                  : t('listing.amount', {
                      amount: d.amount ?? 0,
                      currency: d.currency,
                      period: d.period,
                    })}
              </dd>
              <dt>{t('listing.cancellation')}</dt>
              <dd>{d.cancellation ?? '—'}</dd>
              <dt>{t('listing.rules')}</dt>
              <dd>
                {t('listing.hours', { quiet: d.quietHours || '—', guests: d.guestHours || '—' })}
              </dd>
              <dt>{t('listing.masjid')}</dt>
              <dd>
                {d.masjidMinutes !== undefined ? t('listing.minutes', { n: d.masjidMinutes }) : '—'}
              </dd>
              <dt>{t('listing.area')}</dt>
              <dd>{d.address ? `${d.address.neighbourhood}, ${d.address.city}` : '—'}</dd>
            </dl>
          </section>
        </div>
        <aside className="col">
          <section className="card" aria-labelledby="listing-decide">
            <h2 className="t2" id="listing-decide">
              {t('listing.decide')}
            </h2>
            {editsWaiting(listing) && <p className="hint">{t('listing.changesNote')}</p>}
            {awaitingReview(listing) && can('listings') ? (
              <ListingDecide
                id={listing.id}
                host={host.firstName}
                womenOnlyFull={d.womenOnly === 'full'}
              />
            ) : (
              <p className="muted">{t(`listing.state.${listing.state}`)}</p>
            )}
          </section>
          {can('deleteListings') && (
            <section className="card" aria-labelledby="listing-delete">
              <h2 className="t2" id="listing-delete">
                {t('listing.delete.title')}
              </h2>
              <p className="hint">{t('listing.delete.hint')}</p>
              <Link
                className="btn btn-danger btn-full"
                href={`/admin/listings/${listing.id}/delete`}
              >
                {t('listing.delete.open')}
              </Link>
            </section>
          )}
          <section className="card">
            <h2 className="t2">{t('listing.host')}</h2>
            <dl className="dl">
              <dt>{t('listing.tier')}</dt>
              <dd>{t(`tier.${host.tier}`)}</dd>
              <dt>{t('listing.otherLive')}</dt>
              <dd>{view.hostLive}</dd>
            </dl>
            <Link className="btn btn-line btn-full" href={`/admin/users/${host.id}`}>
              {t('case.openUser')}
            </Link>
          </section>
        </aside>
      </div>
    </>
  );
}

export default function ListingReviewPage(props: PageProps<'/admin/listings/[id]'>) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <ListingReviewPageContent {...props} />
    </Suspense>
  );
}
