import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/Avatar';
import { HomeTypeTag } from '@/components/HomeTypeTag';
import { Icon } from '@/components/Icon';
import { Photo } from '@/components/Photo';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { formatDayMonth, priceParts } from '@/lib/listings';
import { ratingText, replyTexts } from '@/lib/member-stats';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';

/** Search result card: photo first, then title and rating, area, key facts, host and price. */
export function ResultCard({ listing, eager = false }: { listing: Listing; eager?: boolean }) {
  const t = useTranslations();
  const price = priceParts(listing.price, t);
  const href = routes.listing(listing.id);
  const trusted = listing.host.tier === 'trusted';
  const replies = listing.stats ? replyTexts(listing.stats, t) : [];
  return (
    <article className="rcard">
      <Photo
        src={listing.photo.src}
        alt={listing.photo.alt}
        sizes="(max-width: 639px) 100vw, (max-width: 1100px) 50vw, 420px"
        eager={eager}
      >
        <div className="over">
          <HomeTypeTag label={t(`common.homeType.${listing.homeType}`)} overPhoto />
          {listing.instantBook && <span className="tag tag-gold">{t('common.instantBook')}</span>}
        </div>
      </Photo>
      <div className="body">
        <div className="rhead">
          <h3 className="h4">
            <Link className="ttl" href={href}>
              {listing.title}
            </Link>
          </h3>
          {listing.stats && (
            <span className="small rating">{ratingText(listing.stats.rating, t)}</span>
          )}
        </div>
        <span className="meta row" style={{ gap: 6, flexWrap: 'nowrap' }}>
          <Icon name="pin" size={16} />
          <span>
            {listing.neighbourhood}, {listing.city} · {listing.roomSummary}
          </span>
        </span>
        <div className="keys">
          {listing.keys.map((key) => (
            <span key={key.label}>
              <Icon name={key.icon} size={16} />
              {key.label}
            </span>
          ))}
        </div>
        <div className="row" style={{ gap: 10 }}>
          <Avatar name={listing.host.firstName} photo={listing.host.photo} size="sm" />
          <span className="small">{listing.host.firstName}</span>
          <VerifiedBadge
            tier={listing.host.tier}
            label={trusted ? t('common.trustedHost') : t('common.verifiedHost')}
            detail={
              trusted
                ? t('common.trustedDetail')
                : t('common.checked', { date: formatDayMonth(listing.host.checkedOn) })
            }
          />
        </div>
        {replies.length > 0 && <span className="small">{replies.join(' · ')}</span>}
        <div className="rfoot">
          <span className="price">
            {price.amount} <small>{price.unit}</small>
          </span>
          <span className="row" style={{ gap: 4 }}>
            <Link className="quiet link" href={routes.report({ kind: 'listing', id: listing.id })}>
              {t('common.report')}
            </Link>
            <Link className="btn btn-line btn-sm" href={href}>
              {listing.instantBook ? t('common.bookNow') : t('search.card.viewAndRequest')}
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
      <div className="ph skel" style={{ aspectRatio: '4/3', borderRadius: 18 }} />
      <div className="body">
        <div className="skel" style={{ width: '40%' }} />
        <div className="skel" style={{ height: 28, width: '80%' }} />
        <div className="skel" style={{ width: '60%' }} />
        <div className="skel" style={{ width: '70%' }} />
      </div>
    </div>
  );
}
