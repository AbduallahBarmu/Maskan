'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { Note } from '@/components/Note';
import { routes } from '@/lib/routes';
import type { Listing } from '@/types/listing';

export interface BookingPanelProps {
  listing: Listing;
  /** Already-translated strings for this listing. */
  labels: {
    checkIn: string;
    checkOut: string;
    guests: string;
    oneGuest: string;
    cta: string;
    hostHasDay: string;
    payDirect: string;
    cancellationNote: string;
  };
  price: { amount: string; unit: string };
  shortStayNote?: string;
  guestsHint: string;
  defaultCheckIn: string;
  defaultCheckOut: string;
}

/** Sticky card beside the listing: dates, guests and the request button. */
export function BookingPanel({
  listing,
  labels: t,
  price,
  shortStayNote,
  guestsHint,
  defaultCheckIn,
  defaultCheckOut,
}: BookingPanelProps) {
  const id = useId();
  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const href = `${routes.request(listing.id)}?${new URLSearchParams({ in: checkIn, out: checkOut })}`;

  return (
    <aside className="book">
      <div className="card lift">
        <div className="row" style={{ alignItems: 'baseline', gap: 8 }}>
          <span className="price" style={{ fontSize: 32 }}>
            {price.amount}
          </span>
          <span className="meta">{price.unit}</span>
        </div>
        {shortStayNote && <span className="small">{shortStayNote}</span>}
        <div className="g2" style={{ gap: 12 }}>
          <div className="fld">
            <label htmlFor={`${id}-in`}>{t.checkIn}</label>
            <input
              id={`${id}-in`}
              type="date"
              value={checkIn}
              min={listing.availableFrom}
              onChange={(e) => setCheckIn(e.target.value)}
            />
          </div>
          <div className="fld">
            <label htmlFor={`${id}-out`}>{t.checkOut}</label>
            <input
              id={`${id}-out`}
              type="date"
              value={checkOut}
              min={checkIn}
              onChange={(e) => setCheckOut(e.target.value)}
            />
          </div>
        </div>
        <div className="fld">
          <label htmlFor={`${id}-g`}>{t.guests}</label>
          <select id={`${id}-g`} aria-describedby={`${id}-gh`}>
            <option>{t.oneGuest}</option>
          </select>
          <div className="hint" id={`${id}-gh`}>
            {guestsHint}
          </div>
        </div>
        <Link className="btn btn-teal btn-full" href={href}>
          {t.cta}
        </Link>
        <p className="small" style={{ textAlign: 'center' }}>
          {t.hostHasDay}
        </p>
        <div className="divider" />
        <Note icon="coin">{t.payDirect}</Note>
        <Note icon="shield" tone="teal">
          {t.cancellationNote}
        </Note>
      </div>
    </aside>
  );
}
