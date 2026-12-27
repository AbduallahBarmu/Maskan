'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { Icon } from '@/components/Icon';
import { Photo } from '@/components/Photo';
import type { Photo as ListingPhoto } from '@/types/listing';

/**
 * The room's photos in one row that she swipes, scrolls or steps through. It is a plain
 * scrolling row, so it works before the script does; the script adds the arrows and count.
 */
export function PhotoCarousel({ photos }: { photos: ListingPhoto[] }) {
  const t = useTranslations('listing');
  const track = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const many = photos.length > 1;

  const slides = () => [...(track.current?.children ?? [])] as HTMLElement[];
  const start = (el: HTMLElement) => el.offsetLeft - slides()[0].offsetLeft;

  /** Past the last photo comes the first, so neither arrow ever goes dead. */
  const go = (step: number) => {
    const slide = slides()[(current + step + photos.length) % photos.length];
    track.current?.scrollTo({ left: start(slide) });
  };

  const onScroll = () => {
    const row = track.current;
    if (!row) return;
    const at = Math.abs(row.scrollLeft);
    if (at + row.clientWidth >= row.scrollWidth - 2) return setCurrent(photos.length - 1);
    const distance = slides().map((s) => Math.abs(Math.abs(start(s)) - at));
    setCurrent(distance.indexOf(Math.min(...distance)));
  };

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
