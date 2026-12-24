'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useOptimistic, useTransition } from 'react';
import { routes } from '@/lib/routes';
import { toggleDayAction } from '@/server/actions/hosting';
import type { CalendarRow } from '@/server/services/hosting';

const cell = {
  minHeight: 44,
  minWidth: 64,
  padding: 4,
  fontSize: 12,
  display: 'inline-grid',
  placeItems: 'center',
} as const;

/** Days across, rooms down. Tap a free day to close it; a booked day opens the stay. */
export function CalendarGrid({
  rows,
  days,
  today,
}: {
  rows: CalendarRow[];
  /** ISO date and its short label, e.g. "Th 17". */
  days: Array<{ date: string; label: string; long: string }>;
  today: string;
}) {
  const t = useTranslations('hosting.calendar');
  const [, start] = useTransition();
  const [optimistic, toggle] = useOptimistic(rows, (current, key: string) => {
    const [rowId, date] = key.split('|');
    return current.map((row) =>
      row.hostListingId !== rowId
        ? row
        : {
            ...row,
            days: row.days.map((d) =>
              d.date === date && d.state !== 'booked'
                ? { ...d, state: d.state === 'closed' ? ('free' as const) : ('closed' as const) }
                : d,
            ),
          },
    );
  });

  return (
    <div className="scroll-x">
      <table style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th />
            {days.map((d) => (
              <th key={d.date} className="cap" style={{ padding: 4 }} scope="col">
                {d.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {optimistic.map((row) => (
            <tr key={row.hostListingId}>
              <th
                scope="row"
                style={{
                  textAlign: 'start',
                  padding: '8px 8px 8px 0',
                  minWidth: 96,
                  maxWidth: 140,
                  fontSize: 14,
                  position: 'sticky',
                  insetInlineStart: 0,
                  zIndex: 1,
                  background: 'var(--surface)',
                }}
              >
                {row.title}
              </th>
              {row.days.map((day, i) => {
                const label = t('dayLabel', {
                  room: row.title,
                  date: days[i].long,
                  state: day.guest ?? (day.state === 'closed' ? t('closed') : t('free')),
                });
                return (
                  <td key={day.date} style={{ padding: 2 }}>
                    {day.state === 'booked' && day.stayId ? (
                      <Link
                        className="opt"
                        href={routes.hostingStay(day.stayId)}
                        aria-label={label}
                        style={{
                          ...cell,
                          background: 'var(--accent-tint)',
                          borderColor: 'var(--primary)',
                        }}
                      >
                        {day.guest}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="opt"
                        aria-label={label}
                        aria-pressed={day.state === 'closed'}
                        disabled={day.date < today}
                        style={{
                          ...cell,
                          ...(day.state === 'closed'
                            ? { background: 'var(--bg-2)', color: 'var(--ink-3)' }
                            : {}),
                        }}
                        onClick={() =>
                          start(async () => {
                            toggle(`${row.hostListingId}|${day.date}`);
                            await toggleDayAction(row.hostListingId, day.date);
                          })
                        }
                      >
                        {day.state === 'closed' ? t('closed') : t('free')}
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
