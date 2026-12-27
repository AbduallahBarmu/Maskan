'use client';

import { useTranslations } from 'next-intl';
import { createContext, use, useState, type ReactNode } from 'react';
import { PushLink } from '@/components/PushButton';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { datesProblem, type ChosenDates, type DateRange } from '@/lib/stay-dates';

interface StayDatesValue {
  listingId: string;
  /** The first day a guest can come. */
  start: string;
  taken: readonly DateRange[];
  dates: ChosenDates;
  setDates: (dates: ChosenDates) => void;
}

const StayDatesContext = createContext<StayDatesValue | null>(null);

/** One choice of dates for the calendar, the booking card and the bar on phones. */
export function StayDates({
  initial,
  children,
  ...room
}: Omit<StayDatesValue, 'dates' | 'setDates'> & { initial: ChosenDates; children: ReactNode }) {
  const [dates, setDates] = useState(initial);
  return <StayDatesContext value={{ ...room, dates, setDates }}>{children}</StayDatesContext>;
}

export function useStayDates() {
  const value = use(StayDatesContext);
  if (!value) throw new Error('useStayDates needs StayDates around it');
  return { ...value, problem: datesProblem(value.dates, value.start, value.taken) };
}

/** On to the request with her dates, or up to the calendar while they are not right yet. */
export function RequestLink({ label, full }: { label: string; full?: boolean }) {
  const t = useTranslations('listing');
  const { listingId, dates, problem } = useStayDates();
  if (problem) return <PushLink small full={full} href="#dates" label={t('chooseDates')} />;
  const query = new URLSearchParams({ in: dates.checkIn, out: dates.checkOut });
  return (
    <PushLink small full={full} href={`${routes.request(listingId)}?${query}`} label={label} />
  );
}

/** Price, dates and the button, stuck to the bottom on phones. */
export function BookBar({
  price,
  label,
}: {
  price: { amount: string; unit: string };
  label: string;
}) {
  const t = useTranslations('listing');
  const tc = useTranslations('common');
  const { dates, problem } = useStayDates();
  return (
    <div className="bookbar">
      <div className="col-s" style={{ gap: 0 }}>
        <span className="price">
          {price.amount} <small>{price.unit}</small>
        </span>
        <span className="small">
          {problem
            ? t('paidToHost')
            : tc('dateRange', {
                from: formatDayMonth(dates.checkIn),
                to: formatDayMonth(dates.checkOut),
              })}
        </span>
      </div>
      <RequestLink label={label} />
    </div>
  );
}
