'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useMemo } from 'react';
import { Icon } from '@/components/Icon';
import { PhotoButton } from '@/features/account/PhotoButton';
import type { EventCategory } from '@/types/event';
import { PosterArt, posterClass } from './PosterArt';

/** One of the two pictures: a new file, the one already saved, or none. */
export interface Picked {
  file?: File;
  /** The saved picture's id. */
  id?: string;
  /** Where the saved picture is served from. */
  src?: string;
}

/**
 * One picture place in the event form, in the shape it will have. With no picture it shows
 * the drawing the event gets instead.
 */
export function PicturePicker({
  place,
  picked,
  category,
  startTime,
  onChange,
}: {
  place: 'card' | 'banner';
  picked: Picked;
  category: EventCategory;
  startTime: string;
  onChange: (next: Picked) => void;
}) {
  const t = useTranslations('events.form.pictures');
  const url = useMemo(() => (picked.file ? URL.createObjectURL(picked.file) : null), [picked.file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const src = url ?? picked.src;
  return (
    <div className="pp">
      <span className="lbl">{t(`${place}.label`)}</span>
      <div className={`pp-frame pp-${place} ${posterClass({ category, startTime })}`}>
        {src ? (
          // Her own pick, or a picture the server has already sized.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="po-photo" src={src} alt={t(`${place}.alt`)} />
        ) : (
          <PosterArt category={category} />
        )}
        {src && (
          <button
            type="button"
            className="pp-x"
            aria-label={`${t('remove')} ${t(`${place}.label`)}`}
            onClick={() => onChange({})}
          >
            <Icon name="close" size={16} />
          </button>
        )}
      </div>
      <div>
        <PhotoButton className="pp-add" onPick={(file) => onChange({ file })}>
          <Icon name={src ? 'image' : 'plus'} size={16} />
          {src ? t('change') : t('add')} <span className="sr-only">{t(`${place}.label`)}</span>
        </PhotoButton>
      </div>
    </div>
  );
}
