import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { Photo } from '@/components/Photo';
import { formatDayMonth } from '@/lib/listings';
import type { StayView } from '@/server/services/stays';
import { statusTag } from './status';

/** Photo, status pill, room and the dates, guests and host rows. */
export async function StaySlip({
  view,
  now,
  headingLevel = 3,
  tag: tagOverride,
  hostLabel,
  action,
}: {
  view: StayView;
  now: Date;
  headingLevel?: 2 | 3;
  /** The host's side words it differently, e.g. "Accepted · You, today". */
  tag?: { label: string; tone: 'teal' | 'gold' | 'plain' };
  hostLabel?: string;
  /** What to do with this stay, at the end of its card. */
  action?: ReactNode;
}) {
  const t = await getTranslations('stays');
  const tc = await getTranslations('common');
  const root = await getTranslations();
  const { stay, listing } = view;
  const tag = tagOverride ?? statusTag(view, now, root);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article className="slipcard">
      <Photo src={listing.photo.src} alt="" sizes="124px" />
      <div className="col-s" style={{ gap: 8, flex: 1, minWidth: 0 }}>
        <span
          className={tag.tone === 'plain' ? 'tag' : `tag tag-${tag.tone}`}
          style={{ alignSelf: 'flex-start' }}
        >
          {tag.label}
        </span>
        <Heading className="h4">
          {listing.title.includes(listing.neighbourhood)
            ? listing.title
            : `${listing.title}, ${listing.neighbourhood}`}
        </Heading>
        <dl className="slip-rows">
          <div className="slip-row">
            <dt>{t('rows.dates')}</dt>
            <dd>
              {tc('dateRange', {
                from: formatDayMonth(stay.checkIn),
                to: formatDayMonth(stay.checkOut),
              })}
            </dd>
          </div>
          <div className="slip-row">
            <dt>{t('rows.guests')}</dt>
            <dd>{stay.guests}</dd>
          </div>
          <div className="slip-row">
            <dt>{t('rows.host')}</dt>
            <dd>{hostLabel ?? listing.host.firstName}</dd>
          </div>
        </dl>
        {action && <div className="slip-act">{action}</div>}
      </div>
    </article>
  );
}
