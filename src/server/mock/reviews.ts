import type { Review } from '@/types/review';
import { SIGNED_IN_MEMBER_ID } from '../db/sample/members';

/**
 * Sample reviews. Old ones are published; Sara's review of Maryam waits until Maryam
 * writes hers (they publish together). Changed in place by the reviews service.
 */
const start = new Date();
const hoursAgo = (h: number) => new Date(start.getTime() - h * 3_600_000).toISOString();
const layla = SIGNED_IN_MEMBER_ID;

export const reviews: Review[] = [
  {
    id: 'review-1',
    subject: { kind: 'stay', id: 'stay-0940' },
    authorId: 'member-aisha',
    aboutId: 'member-maryam',
    rating: 5,
    again: true,
    text: 'Maryam and her sister made me feel at home. Quiet, clean, and the tram is close.',
    createdAt: '2026-10-03T10:00:00Z',
  },
  {
    id: 'review-2',
    subject: { kind: 'stay', id: 'stay-0940' },
    authorId: 'member-maryam',
    aboutId: 'member-aisha',
    rating: 5,
    again: true,
    text: 'Aisha was a kind and tidy guest. Welcome back any time.',
    createdAt: '2026-10-04T09:00:00Z',
  },
  {
    id: 'review-3',
    subject: { kind: 'stay', id: 'stay-0988' },
    authorId: layla,
    aboutId: 'member-hatice',
    rating: 4,
    again: true,
    text: 'A warm guesthouse in the old city. Breakfast was lovely.',
    createdAt: '2026-11-05T12:00:00Z',
  },
  {
    id: 'review-4',
    subject: { kind: 'stay', id: 'stay-0988' },
    authorId: 'member-hatice',
    aboutId: layla,
    rating: 5,
    again: true,
    text: 'Layla was respectful and easy to host.',
    createdAt: '2026-11-06T08:00:00Z',
  },
  {
    id: 'review-5',
    subject: { kind: 'stay', id: 'stay-0990' },
    authorId: 'member-sara',
    aboutId: 'member-maryam',
    rating: 5,
    again: true,
    text: 'A calm room and a thoughtful host.',
    createdAt: hoursAgo(60),
  },
];
