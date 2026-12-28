import type { IconName } from '@/components/Icon';
import type { EventCategory } from '@/types/event';

/** The icon of each kind of event, in the form and the filter. */
export const kindIcons: Record<EventCategory, IconName> = {
  walk: 'walk',
  study: 'book',
  craft: 'edit',
  social: 'cup',
};

const day = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "Sat 19 Dec". Event dates are local to the event's city, stored without a zone. */
export function eventDay(iso: string): string {
  return day.format(new Date(`${iso}T00:00:00Z`)).replace(',', '');
}
