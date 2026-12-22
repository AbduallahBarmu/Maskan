/** "22 Dec 2026, 14:05" in Istanbul. */
export const newsTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(iso));

/** The last day it shows: it ends at midnight after it. */
export const newsLastDay = (endsAt: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Istanbul',
  }).format(new Date(Date.parse(endsAt) - 1));

export const NEWS_TONES = {
  scheduled: 'tag tag-amber',
  live: 'tag tag-teal',
  ended: 'tag tag-grey',
  withdrawn: 'tag tag-red',
} as const;
