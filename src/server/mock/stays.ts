import { addDays, isoDay } from '@/lib/stay-rules';
import type { Stay } from '@/types/stay';
import { SIGNED_IN_MEMBER_ID } from './members';

/**
 * Sample stays for Layla, one in every state the design shows. Waiting requests and
 * the arrival are set relative to when the server starts, so their clocks are live.
 */
const start = new Date();
const hours = (h: number) => new Date(start.getTime() + h * 60 * 60 * 1000).toISOString();
const today = isoDay(start);

const base = { guestId: SIGNED_IN_MEMBER_ID, guests: 1, shareWithContacts: false };

export const stays: Stay[] = [
  {
    ...base,
    id: 'stay-1042',
    reference: 'MSK-1042',
    listingId: 'room-near-university',
    checkIn: '2027-01-12',
    checkOut: '2027-03-12',
    message: 'Salam Maryam, I start a Turkish course at the university in January.',
    status: 'confirmed',
    instant: false,
    sentAt: hours(-30),
    confirmedAt: hours(-2),
  },
  {
    ...base,
    id: 'stay-1057',
    reference: 'MSK-1057',
    listingId: 'family-spare-room',
    checkIn: '2027-03-03',
    checkOut: '2027-03-06',
    message: 'Salam Zeynep, I visit Istanbul for a conference.',
    status: 'requested',
    instant: false,
    sentAt: hours(-6),
    expiresAt: hours(18),
  },
  {
    ...base,
    id: 'stay-1063',
    reference: 'MSK-1063',
    listingId: 'bright-room-by-the-sea',
    checkIn: '2027-02-01',
    checkOut: '2027-04-01',
    message: 'Salam Sena, I would love a quiet room for my thesis months.',
    status: 'question',
    instant: false,
    sentAt: hours(-10),
    expiresAt: hours(14),
    question: { text: 'Do you arrive before 22:00 on the 1st?', askedAt: hours(-1) },
  },
  {
    ...base,
    id: 'stay-1071',
    reference: 'MSK-1071',
    listingId: 'guesthouse-sultanahmet',
    checkIn: addDays(today, 1),
    checkOut: addDays(today, 3),
    message: 'Salam Hatice, a short visit to see the old city.',
    status: 'confirmed',
    instant: true,
    sentAt: hours(-72),
    confirmedAt: hours(-72),
    shareWithContacts: true,
  },
  {
    ...base,
    id: 'stay-0988',
    reference: 'MSK-0988',
    listingId: 'guesthouse-sultanahmet',
    checkIn: '2026-11-02',
    checkOut: '2026-11-04',
    message: 'Salam Hatice!',
    status: 'completed',
    instant: true,
    sentAt: '2026-10-20T09:00:00Z',
    confirmedAt: '2026-10-20T09:00:00Z',
  },
  {
    ...base,
    id: 'stay-1012',
    reference: 'MSK-1012',
    listingId: 'family-spare-room',
    checkIn: '2026-12-20',
    checkOut: '2026-12-23',
    message: 'Salam Zeynep, a few nights before the new year.',
    status: 'declined',
    instant: false,
    sentAt: '2026-12-05T10:00:00Z',
  },
  {
    ...base,
    id: 'stay-1009',
    reference: 'MSK-1009',
    listingId: 'bright-room-by-the-sea',
    checkIn: '2026-12-27',
    checkOut: '2027-01-03',
    message: 'Salam Sena, may I stay over the new year?',
    status: 'requested',
    instant: false,
    sentAt: '2026-12-01T08:00:00Z',
    expiresAt: '2026-12-02T08:00:00Z',
  },
  {
    ...base,
    id: 'stay-0951',
    reference: 'MSK-0951',
    listingId: 'room-near-university',
    checkIn: '2026-10-01',
    checkOut: '2026-11-01',
    message: 'Salam Maryam, for October please.',
    status: 'cancelledByHost',
    instant: false,
    sentAt: '2026-09-10T08:00:00Z',
    confirmedAt: '2026-09-10T20:00:00Z',
  },
];

/** Bookings by other guests, so instant book can find dates already taken. */
export const otherGuestsDates: Array<{ listingId: string; checkIn: string; checkOut: string }> = [
  { listingId: 'guesthouse-sultanahmet', checkIn: '2027-04-02', checkOut: '2027-04-04' },
];

/**
 * Exact addresses. Kept apart from listings so that no page can show one by mistake:
 * only a confirmed guest and the host may see it.
 */
export const addresses: Record<string, string> = {
  'room-near-university': '[Street, building and door], Fatih, Istanbul',
  'family-spare-room': '[Street, building and door], Üsküdar, Istanbul',
  'guesthouse-sultanahmet': '[Street, building and door], Sultanahmet, Istanbul',
  'bright-room-by-the-sea': '[Street, building and door], Kadıköy, Istanbul',
};
