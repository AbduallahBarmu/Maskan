import { timeZone } from '@/i18n/locales';
import type { Translator } from '@/i18n/types';
import { formatDayMonth } from '@/lib/listings';
import { hoursLeft, isoDay } from '@/lib/stay-rules';
import type { StayView } from '@/server/services/stays';

export type TagTone = 'teal' | 'gold' | 'plain';

/** The pill on a stay, e.g. "Requested · 18 hours left" or "Accepted · Maryam, today". */
export function statusTag(
  view: StayView,
  now: Date,
  t: Translator<never>,
): { label: string; tone: TagTone } {
  const host = view.listing.host.firstName;
  const { stay, status } = view;
  const when = (iso?: string) =>
    iso && isoDay(new Date(iso)) === isoDay(now)
      ? t('stays.today')
      : formatDayMonth((iso ?? '').slice(0, 10));
  switch (status) {
    case 'requested':
      return { label: t('stays.status.requested', { hours: hoursLeft(stay, now) }), tone: 'gold' };
    case 'question':
      return {
        label: t('stays.status.question', { host, hours: hoursLeft(stay, now) }),
        tone: 'gold',
      };
    case 'confirmed':
      return {
        label: stay.instant
          ? t('stays.status.instant', { when: when(stay.confirmedAt) })
          : t('stays.status.accepted', { host, when: when(stay.confirmedAt) }),
        tone: 'teal',
      };
    default:
      return { label: t(`stays.status.${status}`), tone: 'plain' };
  }
}

/** "tomorrow 14:20" or "today 14:20", in Istanbul time. */
export function deadlineText(expiresAt: string, now: Date, t: Translator<never>): string {
  const deadline = new Date(expiresAt);
  const time = deadline.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });
  const day = (d: Date) => d.toLocaleDateString('en-CA', { timeZone });
  return day(deadline) === day(now)
    ? t('stays.waiting.todayAt', { time })
    : t('stays.waiting.tomorrow', { time });
}
