import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/Avatar';
import { HomeTypeTag } from '@/components/HomeTypeTag';
import { Pattern } from '@/components/Pattern';
import { Photo } from '@/components/Photo';
import { priceParts } from '@/lib/listings';
import { formatAverage } from '@/lib/member-stats';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { SaveButton } from './SaveButton';

export interface ResultCardProps {
  listing: Listing;
  eager?: boolean;
  saved?: boolean;
  signedIn?: boolean;
}

/**
 * Search result: photo with who lives in the home and the host's picture or initial on its edge,
 * then the room's name, area, kind of room, host, price and rating. The whole card opens the stay;
 * the bookmark sits outside that link, so it saves on its own.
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

  return (
    <article className="rcard">
      <Link
        className="rlink"
        href={routes.listing(listing.id)}
        aria-label={t('search.card.open', { title: listing.title, name: host.firstName })}
        aria-describedby={factsId}
      >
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
          <Avatar name={host.firstName} photo={host.photo} />
        </div>

        <div className="body" id={factsId}>
          <HomeTypeTag label={t(`common.homeType.${listing.homeType}`)} overPhoto />
          <span className="rplace">
            <b>{listing.title}</b>
            <span>
              {listing.neighbourhood}, {listing.city}
            </span>
            <span>
              {listing.stayType && `${t(`search.filters.stayTypes.${listing.stayType}`)} · `}
              {t('common.hostedBy', { name: host.firstName })}
            </span>
          </span>
          <span className="rfoot">
            <span className="rprice">
              {price.amount}{' '}
              {listing.price.amount !== null && (
                <small>{t(`search.card.per.${listing.price.period}`)}</small>
              )}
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
        <div className="rphoto">
          <div className="ph skel" />
        </div>
        <div className="body">
          <div className="skel" style={{ height: 24, width: '55%' }} />
          <div className="rfoot">
            <div className="skel" style={{ width: 90, height: 22 }} />
            <div className="skel" style={{ width: 40 }} />
          </div>
        </div>
      </div>
    </div>
  );
}
