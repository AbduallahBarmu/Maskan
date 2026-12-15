import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { HomeTypeTag } from '@/components/HomeTypeTag';
import { Icon } from '@/components/Icon';
import { Photo } from '@/components/Photo';
import { VerifiedBadge } from '@/components/VerifiedBadge';
import { listingCopyByLocale } from '@/i18n/listing';
import { formatDayMonth, priceParts } from '@/lib/listings';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';

const t = listingCopyByLocale.en;

/** Wide search result: photo, home type, key facts, host and price. */
export function ResultCard({ listing, eager = false }: { listing: Listing; eager?: boolean }) {
  const price = priceParts(listing.price);
  const href = routes.listing(listing.id);
  const trusted = listing.host.tier === 'trusted';
  return (
    <article className="rcard">
      <Photo
        src={listing.photo.src}
        alt={listing.photo.alt}
        sizes="(max-width: 639px) 100vw, 280px"
        eager={eager}
      />
      <div className="body">
        <div className="row" style={{ gap: 8 }}>
          <HomeTypeTag homeType={listing.homeType} labels={t.homeType} />
          {listing.instantBook && <span className="tag tag-gold">Instant book</span>}
        </div>
        <h3 className="h3" style={{ fontSize: 28 }}>
          <Link className="ttl" href={href}>
            {listing.title}
          </Link>
        </h3>
        <span className="meta">
          {listing.neighbourhood}, {listing.city} · {listing.roomSummary}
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
            label={trusted ? 'Trusted host' : 'Verified host'}
            detail={trusted ? '3+ stays' : `Checked ${formatDayMonth(listing.host.checkedOn)}`}
          />
        </div>
        <div
          className="between"
          style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--line)' }}
        >
          <span className="price">
            {price.amount} <small>{price.unit}</small>
          </span>
          <span className="row" style={{ gap: 4 }}>
            <Link className="quiet link" href={routes.report}>
              Report
            </Link>
            <Link className="btn btn-teal btn-sm" href={href}>
              {listing.instantBook ? 'Book now' : 'View and request'}
            </Link>
          </span>
        </div>
        <span className="small">[rating] · [n] reviews · replies in [time]</span>
      </div>
    </article>
  );
}

/** Placeholder that mirrors the result card while stays load. */
export function ResultCardSkeleton() {
  return (
    <div className="rcard" aria-hidden="true">
      <div className="ph skel" style={{ minHeight: 220, borderRadius: 18 }} />
      <div className="body">
        <div className="skel" style={{ width: '40%' }} />
        <div className="skel" style={{ height: 28, width: '80%' }} />
        <div className="skel" style={{ width: '60%' }} />
        <div className="skel" style={{ width: '70%' }} />
      </div>
    </div>
  );
}
