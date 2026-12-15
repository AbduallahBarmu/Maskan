import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { MapArt } from '@/components/MapArt';
import { Note } from '@/components/Note';
import { pinLabel } from '@/lib/listings';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';

export interface SearchMapProps {
  listings: Listing[];
  /** The listing whose pin is highlighted. */
  activeId?: string;
}

/** Map of approximate areas. Circles show an area, never an address. */
export function SearchMap({ listings, activeId }: SearchMapProps) {
  const t = useTranslations();
  return (
    <div className="map" role="region" aria-label={t('search.map.label')}>
      <MapArt />
      {listings.map((listing) => (
        <div
          key={listing.id}
          className={listing.id === activeId ? 'pin on' : 'pin'}
          style={{ left: `${listing.mapArea.x}%`, top: `${listing.mapArea.y}%` }}
        >
          <div className="zone" />
          <Link
            href={routes.listing(listing.id)}
            aria-label={`${listing.title}, ${pinLabel(listing.price, t)}`}
          >
            {pinLabel(listing.price, t)}
          </Link>
        </div>
      ))}
      <Note icon="lock" tone="teal">
        {t('search.map.note')}
      </Note>
    </div>
  );
}
