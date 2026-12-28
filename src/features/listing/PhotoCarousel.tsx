'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@/components/Icon';
import { Photo } from '@/components/Photo';
import { useSlides } from '@/lib/use-slides';
import type { Photo as ListingPhoto } from '@/types/listing';

/**
 * The room's photos in one row that she swipes, scrolls or steps through. It is a plain
 * scrolling row, so it works before the script does; the script adds the arrows and count.
 */
export function PhotoCarousel({ photos }: { photos: ListingPhoto[] }) {
  const t = useTranslations('listing');
  const { track, current, go, onScroll } = useSlides<HTMLUListElement>();
  const many = photos.length > 1;

  return (
    <section className="pc" aria-label={t('photos')} aria-roledescription="carousel">
      <ul
        ref={track}
        className={many ? 'pc-track many' : 'pc-track'}
        tabIndex={many ? 0 : undefined}
        aria-label={many ? t('photos') : undefined}
        onScroll={onScroll}
      >
        {photos.map((photo, i) => (
          <li key={`${i}-${photo.src}`}>
            <Photo
              src={photo.src}
              alt={photo.alt}
              sizes="(max-width: 639px) 90vw, 900px"
              eager={i === 0}
            />
          </li>
        ))}
      </ul>
      {many && (
        <div className="pc-ctl">
          <span role="status">{t('photoOf', { number: current + 1, count: photos.length })}</span>
          <button type="button" aria-label={t('previousPhoto')} onClick={() => go(-1)}>
            <Icon name="chevron" size={20} />
          </button>
          <button type="button" aria-label={t('nextPhoto')} onClick={() => go(1)}>
            <Icon name="chevron" size={20} />
          </button>
        </div>
      )}
    </section>
  );
}
