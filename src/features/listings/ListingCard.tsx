import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Avatar } from '@/components/Avatar';
import { HomeTypeTag } from '@/components/HomeTypeTag';
import { Photo } from '@/components/Photo';
import { priceParts } from '@/lib/listings';
import { ratingText } from '@/lib/member-stats';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';

/** Compact photo-first card used on the landing page. */
export function ListingCard({ listing }: { listing: Listing }) {
  const t = useTranslations();
  const price = priceParts(listing.price, t);
  return (
    <Link className="lcard" href={routes.listing(listing.id)}>
      <Photo
        src={listing.photo.src}
        alt={listing.photo.alt}
        sizes="(max-width: 639px) 100vw, (max-width: 959px) 50vw, 300px"
      >
        <div className="over">
          <HomeTypeTag label={t(`common.homeType.${listing.homeType}`)} overPhoto />
          {listing.instantBook && <span className="tag tag-gold">{t('common.instantBook')}</span>}
        </div>
      </Photo>
      <div className="col-s" style={{ gap: 4 }}>
        <span className="small">
          {listing.neighbourhood} · {listing.roomSummary}
        </span>
        <h3>{listing.title}</h3>
        <span className="price">
          {price.amount} <small>{price.unit}</small>
        </span>
        <span className="row" style={{ gap: 8, marginTop: 4 }}>
          <Avatar name={listing.host.firstName} photo={listing.host.photo} size="sm" />
          <span className="small">
            {t('common.hostedBy', { name: listing.host.firstName })}
            {listing.stats && ` · ${ratingText(listing.stats.rating, t)}`}
          </span>
        </span>
      </div>
    </Link>
  );
}
