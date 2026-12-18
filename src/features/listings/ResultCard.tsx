import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { Pattern } from '@/components/Pattern';
import { Photo } from '@/components/Photo';
import { formatDayMonth, NEAR_MINUTES, priceParts } from '@/lib/listings';
import { formatAverage, replyTexts } from '@/lib/member-stats';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';
import { SaveButton } from './SaveButton';

type Tag = 'hijabi' | 'womenOnly' | 'halal' | 'masjid' | 'prayer' | 'familyFriendly' | 'wifi';

/** Up to three facts as pills, the ones guests ask about first. */
function tagsOf(listing: Listing): Tag[] {
  const all: Array<[Tag, boolean]> = [
    ['hijabi', listing.host.wearsHijab],
    ['womenOnly', listing.homeType === 'women-only'],
    ['halal', listing.halalKitchen],
    ['masjid', listing.masjidMinutes !== undefined && listing.masjidMinutes <= NEAR_MINUTES],
    ['prayer', listing.prayerSpace],
    ['familyFriendly', listing.amenities.includes('familyFriendly')],
    ['wifi', listing.amenities.includes('wifi')],
  ];
  return all.flatMap(([tag, on]) => (on ? [tag] : [])).slice(0, 3);
}

export interface ResultCardProps {
  listing: Listing;
  eager?: boolean;
  saved?: boolean;
  signedIn?: boolean;
}

/** Search result: photo, host, area, rating, a few facts and the price. */
export function ResultCard({
  listing,
  eager = false,
  saved = false,
  signedIn = false,
}: ResultCardProps) {
  const t = useTranslations();
  const price = priceParts(listing.price, t);
  const href = routes.listing(listing.id);
  const { host } = listing;
  const verified = host.tier !== 'pending';
  const rating = listing.stats?.rating;
  const replies = listing.stats ? replyTexts(listing.stats, t) : [];
  const checked = host.tier === 'trusted' ? t('common.trustedHost') : t('common.verifiedHost');

  return (
    <article className="rcard">
      <div className="rphoto">
        {listing.photo.src ? (
          <Photo
            src={listing.photo.src}
            alt={listing.photo.alt || listing.title}
            sizes="(max-width: 639px) 100vw, (max-width: 1100px) 50vw, 420px"
            eager={eager}
          />
        ) : (
          <div className="ph rph-empty" role="img" aria-label={listing.title}>
            <Pattern fade />
          </div>
        )}
        {verified && (
          <span className="rbadge">
            <Icon name="check" size={13} />
            {t('search.card.verified')}
          </span>
        )}
        <SaveButton
          listingId={listing.id}
          hostName={host.firstName}
          saved={saved}
          signedIn={signedIn}
        />
        <span className="rcap" aria-hidden="true">
          {t('search.card.caption', { name: host.firstName, city: listing.city })}
        </span>
      </div>

      <div className="body">
        <div className="rhead">
          <div className="col-s" style={{ gap: 2, minWidth: 0 }}>
            <h3 className="rname">
              <Link className="ttl" href={href}>
                {host.firstName}
              </Link>
            </h3>
            <span className="rloc">
              <Icon name="pin" size={16} />
              {listing.neighbourhood}, {listing.city}
            </span>
          </div>
          <div className="rrate">
            {rating && rating.average !== null ? (
              <>
                <span className="b">
                  <span className="star" aria-hidden="true">
                    ★
                  </span>{' '}
                  {formatAverage(rating.average)}
                </span>
                <small>{t('search.card.reviewCount', { count: rating.count })}</small>
              </>
            ) : (
              <small>{t('search.card.noReviews')}</small>
            )}
          </div>
        </div>

        {tagsOf(listing).length > 0 && (
          <div className="rtags">
            {tagsOf(listing).map((tag) => (
              <span key={tag}>{t(`search.card.tags.${tag}`)}</span>
            ))}
          </div>
        )}

        <div className="rhost">
          <Avatar name={host.firstName} photo={host.photo} size="sm" />
          <span>
            {checked}
            {host.checkedOn &&
              ` · ${t('common.checked', { date: formatDayMonth(host.checkedOn) })}`}
            {replies.length > 0 && ` · ${replies.join(' · ')}`}
          </span>
        </div>

        <div className="rfoot">
          <span className="rprice">
            {price.amount}{' '}
            {listing.price.amount !== null && (
              <small>{t(`search.card.per.${listing.price.period}`)}</small>
            )}
          </span>
          <span className="row" style={{ gap: 4 }}>
            <Link className="quiet link" href={routes.report({ kind: 'listing', id: listing.id })}>
              {t('common.report')}
            </Link>
            <Link
              className="btn btn-line btn-sm"
              href={href}
              aria-label={`${listing.instantBook ? t('common.bookNow') : t('search.card.view')}: ${listing.title}`}
            >
              {listing.instantBook ? t('common.bookNow') : t('search.card.view')}
            </Link>
          </span>
        </div>
      </div>
    </article>
  );
}

/** Placeholder that mirrors the result card while stays load. */
export function ResultCardSkeleton() {
  return (
    <div className="rcard" aria-hidden="true">
      <div className="ph skel" style={{ aspectRatio: '16/10', borderRadius: 0 }} />
      <div className="body">
        <div className="skel" style={{ height: 24, width: '50%' }} />
        <div className="skel" style={{ width: '70%' }} />
        <div className="skel" style={{ width: '80%' }} />
        <div className="skel" style={{ width: '40%' }} />
      </div>
    </div>
  );
}
