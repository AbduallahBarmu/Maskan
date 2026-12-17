import { addDays, isoDay } from '@/lib/stay-rules';
import type { MaskanEvent, Rsvp } from '@/types/event';
import { SIGNED_IN_MEMBER_ID } from '../db/sample/members';

/**
 * Sample events in Istanbul, dated from when the server starts. Layla is going to the
 * food walk and runs a study circle today, so check-in can be tried.
 */
const start = new Date();
const today = isoDay(start);
const minutesAgo = (n: number) => new Date(start.getTime() - n * 60_000).toISOString();
const layla = SIGNED_IN_MEMBER_ID;

export const events: MaskanEvent[] = [
  {
    id: 'food-walk',
    organizerId: 'member-hatice',
    title: 'Halal food walk',
    description: 'We walk, taste and talk. Comfortable shoes. Prayer break at a masjid on the way.',
    city: 'Istanbul',
    area: 'Balat',
    meetingPoint: '[exact meeting point], by the fountain in Balat',
    date: addDays(today, 3),
    startTime: '11:00',
    endTime: '14:00',
    languages: ['Arabic', 'English'],
    category: 'walk',
    capacity: 12,
    price: null,
    approval: false,
    state: 'live',
    createdAt: minutesAgo(20_000),
  },
  {
    id: 'turkish-circle',
    organizerId: 'member-zeynep',
    title: 'Turkish conversation circle',
    description: 'Practise Turkish over tea with patient native speakers. Beginners welcome.',
    city: 'Istanbul',
    area: 'Fatih',
    meetingPoint: '[exact meeting point], a tea house near the Fatih mosque',
    date: addDays(today, 5),
    startTime: '18:00',
    endTime: '20:00',
    languages: ['Turkish'],
    category: 'study',
    capacity: 3,
    price: null,
    approval: false,
    state: 'live',
    createdAt: minutesAgo(15_000),
  },
  {
    id: 'calligraphy',
    organizerId: 'member-sena',
    title: 'Calligraphy morning',
    description: 'An introduction to Arabic calligraphy with reed pens. All materials included.',
    city: 'Istanbul',
    area: 'Üsküdar',
    meetingPoint: '[exact meeting point], a private studio in Üsküdar',
    date: addDays(today, 11),
    startTime: '10:00',
    endTime: '12:30',
    languages: ['English'],
    category: 'craft',
    capacity: 8,
    price: 250,
    approval: true,
    state: 'live',
    createdAt: minutesAgo(10_000),
  },
  {
    id: 'study-circle',
    organizerId: layla,
    title: 'Students’ study circle',
    description: 'Bring your books; we study together and break for ʿaṣr.',
    city: 'Istanbul',
    area: 'Beyazıt',
    meetingPoint: '[exact meeting point], the women’s reading room',
    date: today,
    startTime: '17:00',
    endTime: '19:00',
    languages: ['English', 'Arabic'],
    category: 'study',
    capacity: 8,
    price: null,
    approval: true,
    state: 'live',
    createdAt: minutesAgo(30_000),
  },
  {
    id: 'bosphorus-sunset',
    organizerId: 'member-maryam',
    title: 'Sunset walk on the Bosphorus',
    description: 'An easy walk from Bebek to Arnavutköy, then maghrib together.',
    city: 'Istanbul',
    area: 'Bebek',
    meetingPoint: '[exact meeting point], Bebek park entrance',
    date: addDays(today, 20),
    startTime: '15:30',
    languages: ['English', 'Turkish'],
    category: 'walk',
    capacity: 15,
    price: null,
    approval: false,
    state: 'live',
    createdAt: minutesAgo(5_000),
  },
  {
    // Finished two days ago: Layla went and can review it (Stage 1.7).
    id: 'tea-morning',
    organizerId: 'member-hatice',
    title: 'Tea and Turkish morning',
    description: 'Tea, simit and slow Turkish conversation.',
    city: 'Istanbul',
    area: 'Fatih',
    meetingPoint: '[exact meeting point], Fatih',
    date: addDays(today, -2),
    startTime: '10:00',
    endTime: '12:00',
    languages: ['Turkish', 'English'],
    category: 'social',
    capacity: 10,
    price: null,
    approval: false,
    state: 'finished',
    createdAt: minutesAgo(30_000),
  },
];

const going = (eventId: string, memberId: string, ago: number): Rsvp => ({
  eventId,
  memberId,
  status: 'going',
  at: minutesAgo(ago),
});

export const rsvps: Rsvp[] = [
  { ...going('tea-morning', layla, 6000), checkedIn: true },
  going('food-walk', layla, 1500),
  ...[
    'member-aisha',
    'member-noor',
    'member-sara',
    'member-fatima',
    'member-sena',
    'member-maryam',
  ].map((m, i) => going('food-walk', m, 1400 - i * 10)),
  ...['member-fatima', 'member-aisha', 'member-hatice'].map((m, i) =>
    going('turkish-circle', m, 900 - i),
  ),
  { eventId: 'turkish-circle', memberId: 'member-sara', status: 'waitlist', at: minutesAgo(600) },
  ...['member-fatima', 'member-aisha', 'member-noor'].map((m, i) =>
    going('study-circle', m, 2000 - i),
  ),
  { eventId: 'study-circle', memberId: 'member-sara', status: 'requested', at: minutesAgo(100) },
];

/** No-shows per member, counted when an organizer finishes an event. */
export const noShows: Record<string, number> = {};

/** Events each organizer held before these samples, for the first-two-reviewed rule. */
export const eventsHeldBefore: Record<string, number> = {
  'member-hatice': 6,
  'member-zeynep': 3,
  'member-sena': 2,
  'member-maryam': 4,
  [layla]: 2,
};
