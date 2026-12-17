import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Avatar } from '@/components/Avatar';
import { priceParts } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { getSavedListings } from '@/server/services/saved';

/** Stays she saved with the heart on the Stays page, newest first. */
export async function SavedStays({ memberId }: { memberId: string }) {
  await connection();
  const t = await getTranslations('account.saved');
  const tAll = await getTranslations();
  const listings = await getSavedListings(memberId);

  return (
    <section className="card" aria-labelledby="saved-stays">
      <h2 className="h4" id="saved-stays">
        {t('title')}
      </h2>
      {listings.length === 0 ? (
        <>
          <p className="muted">{t('empty')}</p>
          <div>
            <Link className="btn btn-line" href={routes.search}>
              {t('find')}
            </Link>
          </div>
        </>
      ) : (
        listings.map((listing) => {
          const price = priceParts(listing.price, tAll);
          return (
            <div key={listing.id} className="li">
              <span className="row" style={{ gap: 12, flexWrap: 'nowrap', minWidth: 0 }}>
                <Avatar name={listing.host.firstName} photo={listing.host.photo} size="sm" />
                <span className="col-s" style={{ gap: 0, minWidth: 0 }}>
                  <span className="b">{listing.title}</span>
                  <span className="small">
                    {listing.neighbourhood}, {listing.city} · {price.amount} {price.unit}
                  </span>
                </span>
              </span>
              <Link
                className="btn btn-line btn-sm"
                href={routes.listing(listing.id)}
                aria-label={`${t('open')}: ${listing.title}`}
              >
                {t('open')}
              </Link>
            </div>
          );
        })
      )}
    </section>
  );
}

export function SavedStaysSkeleton() {
  return <div className="card skel" style={{ height: 140 }} aria-hidden="true" />;
}
