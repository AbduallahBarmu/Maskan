import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Photo } from '@/components/Photo';
import { priceParts } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { getSavedListings } from '@/server/services/saved';
import { SavedRow } from './SavedRow';

/** Stays she saved with the bookmark on the Stays page, newest first. */
export async function SavedStays({ memberId }: { memberId: string }) {
  await connection();
  const t = await getTranslations('account.saved');
  const tAll = await getTranslations();
  const listings = await getSavedListings(memberId);

  return (
    <section className="card acc-card" aria-labelledby="saved-stays">
      <h2 className="h4" id="saved-stays">
        {t('title')}
      </h2>
      {listings.length === 0 ? (
        <div className="acc-empty">
          <p>{t('empty')}</p>
          <Link className="btn btn-line btn-sm" href={routes.search}>
            {t('find')}
          </Link>
        </div>
      ) : (
        <SavedRow>
          {listings.map((listing) => {
            const price = priceParts(listing.price, tAll);
            return (
              <li key={listing.id}>
                <Link href={routes.listing(listing.id)}>
                  <Photo
                    src={listing.photo.src}
                    alt={listing.photo.alt}
                    className="ratio-43"
                    sizes="(max-width: 700px) 90vw, 400px"
                  />
                  <b>{listing.title}</b>
                  <span className="small">{listing.neighbourhood}</span>
                  <span className="small">
                    {price.amount} {price.unit}
                  </span>
                </Link>
              </li>
            );
          })}
        </SavedRow>
      )}
    </section>
  );
}

export function SavedStaysSkeleton() {
  return <div className="card skel" style={{ height: 420 }} aria-hidden="true" />;
}
