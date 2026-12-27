'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/components/Icon';
import { addMonths, formatDayMonth, nightsBetween } from '@/lib/listings';
import { canPick, freePeriods, isNightFree, pickDay } from '@/lib/stay-dates';
import { addDays } from '@/lib/stay-rules';
import { useStayDates } from './StayDates';

const WEEKDAYS = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su'] as const;
/** How far ahead she can look. */
const MONTHS_AHEAD = 12;
/** Free periods written out above the calendar; the calendar itself shows the rest. */
const PERIODS_SHOWN = 3;

const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
  utc(iso).toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' });
const longDay = (iso: string) => format(iso, { day: 'numeric', month: 'long', year: 'numeric' });
const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`;

/** The days of a month, and how many empty places come before the first (weeks start on Monday). */
function monthDays(month: string) {
  const days: string[] = [];
  for (let day = month; monthOf(day) === month; day = addDays(day, 1)) days.push(day);
  return { days, gap: (utc(month).getUTCDay() + 6) % 7 };
}

/**
 * Two months (one on phones) with the taken days crossed out. She presses her check in day,
 * then her check out day; the booking card follows. Arrow keys move between the days.
 */
export function DateCalendar() {
  const t = useTranslations('listing');
  const root = useTranslations();
  const { start, taken, dates, setDates } = useStayDates();
  const first = monthOf(start);
  const last = addMonths(first, MONTHS_AHEAD);
  const [month, setMonth] = useState(monthOf(dates.checkIn || start));
  const [focusDay, setFocusDay] = useState(dates.checkIn || start);
  const grid = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);

  const months = [month, addMonths(month, 1)];
  const shown = (day: string) => months.includes(monthOf(day));
  const tabDay = shown(focusDay) ? focusDay : month < start ? start : month;
  const button = (day: string) =>
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${day}"]`);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    button(focusDay)?.focus();
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const from = (e.target as HTMLElement).dataset.day;
    if (!from) return;
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const to = {
      ArrowLeft: addDays(from, rtl ? 1 : -1),
      ArrowRight: addDays(from, rtl ? -1 : 1),
      ArrowUp: addDays(from, -7),
      ArrowDown: addDays(from, 7),
    }[e.key];
    if (!to) return;
    e.preventDefault();
    if (to < start || monthOf(to) > last) return;
    // Another month, or the second one, which phones hide.
    const day = button(to);
    if (day?.offsetParent) {
      day.focus();
    } else {
      setMonth(monthOf(to));
      moveFocus.current = true;
    }
    setFocusDay(to);
  };

  const label = (day: string) => {
    const date = format(day, { weekday: 'long', day: 'numeric', month: 'long' });
    if (day === dates.checkIn) return t('dayCheckIn', { date });
    if (day === dates.checkOut) return t('dayCheckOut', { date });
    return canPick(dates, day, start, taken) ? date : t('dayTaken', { date });
  };
  const dayClass = (day: string) => {
    if (day === dates.checkIn) return dates.checkOut > dates.checkIn ? 'in' : 'in only';
    if (day === dates.checkOut && dates.checkIn) return 'out';
    if (dates.checkIn && day > dates.checkIn && day < dates.checkOut) return 'mid';
    if (day < start) return 'past';
    return isNightFree(day, start, taken) ? 'free' : 'x';
  };

  const nights = nightsBetween(dates.checkIn, dates.checkOut);
  return (
    <>
      <ul className="dc-free">
        {freePeriods(start, taken, addMonths(last, 1))
          .slice(0, PERIODS_SHOWN)
          .map(({ from, to }) => (
            <li key={from}>
              <Icon name="check" size={18} />
              {to
                ? t('freeBetween', { from: longDay(from), to: longDay(to) })
                : t('freeFrom', { from: longDay(from) })}
            </li>
          ))}
      </ul>
      <div className="between">
        <p className="meta" role="status">
          {nights > 0
            ? t('datesChosen', {
                from: formatDayMonth(dates.checkIn),
                to: formatDayMonth(dates.checkOut),
                nights: root('price.nights', { count: nights }),
              })
            : dates.checkIn
              ? t('pickCheckOut')
              : t('pickCheckIn')}
        </p>
        {dates.checkIn && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setDates({ checkIn: '', checkOut: '' })}
          >
            {t('clearDates')}
          </button>
        )}
      </div>
      <div className="dc" ref={grid} onKeyDown={onKeyDown}>
        <button
          type="button"
          className="dc-go prev"
          aria-label={t('previousMonth')}
          disabled={month <= first}
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <Icon name="chevron" size={20} />
        </button>
        <button
          type="button"
          className="dc-go next"
          aria-label={t('nextMonth')}
          disabled={month >= last}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <Icon name="chevron" size={20} />
        </button>
        {months.map((m) => {
          const { days, gap } = monthDays(m);
          const name = format(m, { month: 'long', year: 'numeric' });
          return (
            <div key={m} className="dc-month" role="group" aria-label={name}>
              <h3>{name}</h3>
              <div className="dc-days">
                {WEEKDAYS.map((day) => (
                  <span key={day} className="dc-wd" aria-hidden="true">
                    {t(`weekdays.${day}`)}
                  </span>
                ))}
                {days.map((day, i) => (
                  <button
                    key={day}
                    type="button"
                    data-day={day}
                    className={dayClass(day)}
                    style={i === 0 ? { gridColumnStart: gap + 1 } : undefined}
                    aria-label={label(day)}
                    aria-pressed={day === dates.checkIn || day === dates.checkOut}
                    aria-disabled={!canPick(dates, day, start, taken) || undefined}
                    tabIndex={day === tabDay ? 0 : -1}
                    onClick={() => {
                      setFocusDay(day);
                      setDates(pickDay(dates, day, start, taken));
                    }}
                  >
                    {Number(day.slice(8))}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <ul className="dc-key">
        <li>
          <span className="free" aria-hidden="true" />
          {t('keyFree')}
        </li>
        <li>
          <span className="x" aria-hidden="true">
            8
          </span>
          {t('keyTaken')}
        </li>
        <li>
          <span className="mid" aria-hidden="true" />
          {t('keyChosen')}
        </li>
      </ul>
    </>
  );
}
