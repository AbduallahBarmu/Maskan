'use client';

import { useTranslations } from 'next-intl';
import { Children, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { useSlides } from '@/lib/use-slides';

/** Her saved stays in one row, with arrows under it when there are more than fit. */
export function SavedRow({ children }: { children: ReactNode }) {
  const t = useTranslations('account.saved');
  const { track, current, scrolls, go, onScroll } = useSlides<HTMLUListElement>();
  const count = Children.count(children);

  return (
    <>
      <ul ref={track} className="acc-saved" onScroll={onScroll}>
        {children}
      </ul>
      {count > 1 && scrolls && (
        <div className="acc-saved-ctl">
          <button type="button" aria-label={t('previous')} onClick={() => go(-1)}>
            <Icon name="chevron" size={20} />
          </button>
          <span role="status">{t('position', { number: current + 1, count })}</span>
          <button type="button" aria-label={t('next')} onClick={() => go(1)}>
            <Icon name="chevron" size={20} />
          </button>
        </div>
      )}
    </>
  );
}
