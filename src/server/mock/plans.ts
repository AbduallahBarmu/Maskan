import { addDays, isoDay } from '@/lib/stay-rules';
import type { TravelPlan } from '@/types/plan';
import { SIGNED_IN_MEMBER_ID } from './members';

/**
 * Sample travel plans, dated from when the server starts. Layla is a companion on
 * Fatima's plan, can ask to join Aisha's, and runs her own with a request waiting.
 */
const start = new Date();
const today = isoDay(start);
const daysAgo = (n: number) => new Date(start.getTime() - n * 86_400_000).toISOString();
const layla = SIGNED_IN_MEMBER_ID;

export const plans: TravelPlan[] = [
  {
    id: 'cappadocia',
    posterId: 'member-fatima',
    route: ['Istanbul', 'Cappadocia', 'Bursa'],
    startDate: addDays(today, 1),
    endDate: addDays(today, 5),
    purpose: 'tourism',
    transport: 'bus',
    companions: true,
    meetups: true,
    description: 'Tourism by bus. I would love company for Cappadocia and halal food walks.',
    visibility: 'all',
    places: 4,
    members: [
      {
        memberId: layla,
        status: 'accepted',
        role: 'member',
        message: 'Salam Fatima, may I join?',
        requestedAt: daysAgo(6),
      },
      {
        memberId: 'member-noor',
        status: 'accepted',
        role: 'cohost',
        message: 'I would love to come.',
        requestedAt: daysAgo(5),
      },
    ],
    createdAt: daysAgo(10),
  },
  {
    id: 'umrah-season',
    posterId: 'member-aisha',
    route: ['Cairo', 'Istanbul', 'Jeddah'],
    startDate: addDays(today, 27),
    endDate: addDays(today, 86),
    purpose: 'umrah',
    transport: 'flight',
    companions: false,
    meetups: true,
    description: 'ʿUmrah after a few weeks in Istanbul. Happy to meet sisters in each city.',
    visibility: 'all',
    places: 3,
    members: [],
    createdAt: daysAgo(4),
  },
  {
    id: 'casablanca-study',
    posterId: layla,
    route: ['Casablanca', 'Istanbul'],
    startDate: addDays(today, 27),
    endDate: addDays(today, 86),
    purpose: 'study',
    transport: 'flight',
    companions: true,
    meetups: true,
    description: 'Coming for a Turkish course. Looking for other students on the same flight.',
    visibility: 'all',
    places: 3,
    members: [
      {
        memberId: 'member-sara',
        status: 'requested',
        role: 'member',
        message: 'I join from Ankara.',
        requestedAt: daysAgo(1),
      },
      {
        memberId: 'member-noor',
        status: 'accepted',
        role: 'cohost',
        message: 'Same course!',
        requestedAt: daysAgo(3),
      },
      {
        memberId: 'member-aisha',
        status: 'accepted',
        role: 'member',
        message: 'Salam!',
        requestedAt: daysAgo(2),
      },
    ],
    createdAt: daysAgo(7),
  },
  {
    id: 'konya-weekend',
    posterId: 'member-zeynep',
    route: ['Istanbul', 'Konya'],
    startDate: addDays(today, 10),
    endDate: addDays(today, 12),
    purpose: 'ziyarah',
    transport: 'train',
    companions: true,
    meetups: false,
    description: 'A weekend in Konya to visit Mevlana. Two places, both taken now.',
    visibility: 'all',
    places: 2,
    members: [
      {
        memberId: 'member-sena',
        status: 'accepted',
        role: 'member',
        message: 'Count me in.',
        requestedAt: daysAgo(3),
      },
      {
        memberId: 'member-hatice',
        status: 'accepted',
        role: 'member',
        message: 'Me too.',
        requestedAt: daysAgo(3),
      },
    ],
    createdAt: daysAgo(5),
  },
  {
    // Ended five days ago: Layla and Fatima can review each other (Stage 1.7).
    id: 'izmir-weekend',
    posterId: 'member-fatima',
    route: ['Istanbul', 'Izmir'],
    startDate: addDays(today, -8),
    endDate: addDays(today, -5),
    purpose: 'tourism',
    transport: 'bus',
    companions: true,
    meetups: true,
    description: 'A long weekend by the sea in Izmir.',
    visibility: 'all',
    places: 2,
    members: [
      {
        memberId: layla,
        status: 'accepted',
        role: 'member',
        message: 'I would love to come.',
        requestedAt: daysAgo(20),
      },
    ],
    createdAt: daysAgo(25),
  },
  {
    id: 'bursa-autumn',
    posterId: 'member-sena',
    route: ['Istanbul', 'Bursa'],
    startDate: addDays(today, -40),
    endDate: addDays(today, -37),
    purpose: 'tourism',
    transport: 'car',
    companions: true,
    meetups: false,
    description: 'Three days in Bursa for the silk market.',
    visibility: 'all',
    places: 2,
    members: [
      {
        memberId: layla,
        status: 'accepted',
        role: 'member',
        message: 'Yes please!',
        requestedAt: daysAgo(50),
      },
    ],
    createdAt: daysAgo(55),
  },
];
