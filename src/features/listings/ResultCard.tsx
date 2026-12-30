import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/Avatar';
import { priceParts } from '@/lib/listings';
import { formatAverage } from '@/lib/member-stats';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { SaveButton } from './SaveButton';

export interface ResultCardProps {
  listing: Listing;
  saved?: boolean;
  signedIn?: boolean;
}

/**
 * Search result: a colored panel with the price, the room's name in large letters, the kind of
 * room and home, the area and the rating; under it the host and "View". The whole card opens the
 * stay; the bookmark sits outside that link, so it saves on its own.
 */
export function ResultCard({ listing, saved = false, signedIn = false }: ResultCardProps) {
  const t = useTranslations();
  const price = priceParts(listing.price, t);
  const { host } = listing;
  const rating = listing.stats?.rating;
  const factsId = `stay-${listing.id}`;

  return (
    <article className="rcard">
      <Link
        className="rlink"
        href={routes.listing(listing.id)}
        aria-label={t('search.card.open', { title: listing.title, name: host.firstName })}
        aria-describedby={factsId}
      >
        <div className="rpanel" id={factsId}>
          <span className="rprice">
            {price.amount}{' '}
            {listing.price.amount !== null && (
              <small>{t(`search.card.per.${listing.price.period}`)}</small>
            )}
          </span>
          <b className="rtitle">{listing.title}</b>
          <span className="rfacts">
            <span className="rtypes">
              {listing.stayType && <span>{t(`search.filters.stayTypes.${listing.stayType}`)}</span>}
              <span>{t(`common.homeType.${listing.homeType}`)}</span>
            </span>
            <span className="rfoot">
              <span>
                {listing.neighbourhood}, {listing.city}
              </span>
              <span className="rrate">
                {rating && rating.average !== null ? (
                  <>
                    <span className="star" aria-hidden="true">
                      ★
                    </span>
                    {formatAverage(rating.average)}
                  </>
                ) : (
                  t('search.card.noReviews')
                )}
              </span>
            </span>
          </span>
        </div>

        <div className="rhost">
          <Avatar name={host.firstName} photo={host.photo} size="sm" />
          <span className="rhost-name">{t('common.hostedBy', { name: host.firstName })}</span>
          {/* Looks like the button it is part of: the whole card is the link. */}
          <span className="rview" aria-hidden="true">
            {t('search.card.view')}
          </span>
        </div>
      </Link>

      <SaveButton
        listingId={listing.id}
        hostName={host.firstName}
        saved={saved}
        signedIn={signedIn}
      />
    </article>
  );
}

/** Placeholder that mirrors the result card while stays load. */
export function ResultCardSkeleton() {
  return (
    <div className="rcard" aria-hidden="true">
      <div className="rlink">
        <div className="rpanel">
          <div className="skel" style={{ width: 90, height: 22 }} />
          <div className="skel rtitle" style={{ height: 30, width: '80%' }} />
          <div className="rfacts">
            <div className="skel" style={{ width: '60%' }} />
            <div className="skel" style={{ width: '45%' }} />
          </div>
        </div>
        <div className="rhost">
          <div className="skel" style={{ width: 36, height: 36, borderRadius: '50%' }} />
          <div className="skel" style={{ flex: 1 }} />
        </div>
      </div>
    </div>
  );
}
