import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/Avatar';
import { Pattern } from '@/components/Pattern';
import { Photo } from '@/components/Photo';
import { priceParts } from '@/lib/listings';
import { formatAverage } from '@/lib/member-stats';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { SaveButton } from './SaveButton';

export interface ResultCardProps {
  listing: Listing;
  /** Above the fold: its photo loads at once. */
  eager?: boolean;
  saved?: boolean;
  signedIn?: boolean;
}

/**
 * Search result: a colored panel with the room's photo, the price on it, then the room's name in
 * large letters, the kind of room and home and the area; under the panel the host and the stay's
 * rating. The whole card opens the stay; the bookmark sits outside that link, so it saves on its own.
 */
export function ResultCard({
  listing,
  eager = false,
  saved = false,
  signedIn = false,
}: ResultCardProps) {
  const t = useTranslations();
  const price = priceParts(listing.price, t);
  const { host } = listing;
  const rating = listing.stats?.rating;
  const factsId = `stay-${listing.id}`;
  const rateId = `${factsId}-rating`;

  return (
    <article className="rcard">
      <Link
        className="rlink"
        href={routes.listing(listing.id)}
        aria-label={t('search.card.open', { title: listing.title, name: host.firstName })}
        aria-describedby={`${factsId} ${rateId}`}
      >
        <div className="rpanel" id={factsId}>
          <div className="rphoto">
            {listing.photo.src ? (
              <Photo
                src={listing.photo.src}
                alt=""
                sizes="(max-width: 639px) 100vw, (max-width: 1100px) 50vw, 360px"
                eager={eager}
              />
            ) : (
              <div className="ph rph-empty">
                <Pattern fade />
              </div>
            )}
            <span className="rprice">
              {price.amount}{' '}
              {listing.price.amount !== null && (
                <small>{t(`search.card.per.${listing.price.period}`)}</small>
              )}
            </span>
          </div>
          <div className="rtext">
            <b className="rtitle">{listing.title}</b>
            <span className="rfacts">
              <span className="rtypes">
                {listing.stayType && (
                  <span>{t(`search.filters.stayTypes.${listing.stayType}`)}</span>
                )}
                <span>{t(`common.homeType.${listing.homeType}`)}</span>
              </span>
              <span>
                {listing.neighbourhood}, {listing.city}
              </span>
            </span>
          </div>
        </div>

        <div className="rhost">
          <Avatar name={host.firstName} photo={host.photo} size="sm" />
          <span className="rhost-name">{t('common.hostedBy', { name: host.firstName })}</span>
          <span className="rrate" id={rateId}>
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
          <div className="rphoto">
            <div className="ph skel" />
          </div>
          <div className="rtext">
            <div className="skel" style={{ height: 30, width: '80%' }} />
            <div className="rfacts">
              <div className="skel" style={{ width: '60%' }} />
              <div className="skel" style={{ width: '45%' }} />
            </div>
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
