'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { Icon } from '@/components/Icon';
import { formatDayMonth, stayCost } from '@/lib/listings';
import type { Listing } from '@/types/listing';
import { RequestLink, useStayDates } from './StayDates';

export interface BookingPanelProps {
  listing: Pick<Listing, 'price' | 'cancellation'>;
  hostName: string;
  /** "Request to book" or "Book now". */
  cta: string;
  price: { amount: string; unit: string };
  shortStayNote?: string;
  guestsHint: string;
}

/** Sticky card beside the listing: price, dates, what they cost and the request button. */
export function BookingPanel({
  listing,
  hostName,
  cta,
  price,
  shortStayNote,
  guestsHint,
}: BookingPanelProps) {
  const id = useId();
  const t = useTranslations('listing');
  const tc = useTranslations('common');
  const root = useTranslations();
  const { start, dates, setDates, problem } = useStayDates();
  const cost = problem ? null : stayCost(listing.price, dates.checkIn, dates.checkOut, root);

  return (
    <aside className="book">
      <div className="card lift">
        <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
          <span className="price lp-price">{price.amount}</span>
          <span className="meta">{price.unit}</span>
        </div>
        {shortStayNote && <span className="small">{shortStayNote}</span>}
        <div className="g2 lp-dates">
          <div className="fld">
            <label htmlFor={`${id}-in`}>{tc('checkIn')}</label>
            <input
              id={`${id}-in`}
              type="date"
              value={dates.checkIn}
              min={start}
              aria-describedby={`${id}-note`}
              onChange={(e) => setDates({ ...dates, checkIn: e.target.value })}
            />
          </div>
          <div className="fld">
            <label htmlFor={`${id}-out`}>{tc('checkOut')}</label>
            <input
              id={`${id}-out`}
              type="date"
              value={dates.checkOut}
              min={dates.checkIn || start}
              aria-describedby={`${id}-note`}
              onChange={(e) => setDates({ ...dates, checkOut: e.target.value })}
            />
          </div>
        </div>
        <p id={`${id}-note`} role="status" className={problem ? 'err' : 'sr-only'}>
          {problem ? t(`datesProblem.${problem}`, { date: formatDayMonth(start) }) : ''}
        </p>
        <p className="lp-fact">
          <Icon name="users" size={20} />
          {guestsHint}
        </p>
        {cost && (
          <p className="lp-cost">
            <span>{cost.label}</span>
            <b>{cost.total}</b>
          </p>
        )}
        <RequestLink className="btn btn-teal btn-full" label={cta} />
        <p className="small center">{t('hostHasDay', { name: hostName })}</p>
        <div className="divider" />
        <p className="lp-fact">
          <Icon name="coin" size={20} />
          {tc('payDirect')}
        </p>
        <p className="lp-fact">
          <Icon name="shield" size={20} />
          {t(`cancellationNote.${listing.cancellation}`)}
        </p>
      </div>
    </aside>
  );
}
