import type { Member } from '@/types/member';

/**
 * Sample members until real accounts exist (Phase 2). The array is changed in
 * place by the mock services, so edits last until the server restarts.
 * Set Layla's tier to 'pending' to see the "check your identity first" gate.
 */
export const members: Member[] = [
  {
    id: 'member-layla',
    firstName: 'Layla',
    contact: 'layla@example.com',
    roles: ['traveler'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-12-02',
    birthDate: '2004-05-09',
    city: 'Istanbul',
    homeCity: 'Casablanca',
    bio: 'I study Turkish in Fatih. Quiet, tidy, I pray at home.',
    languages: ['Arabic', 'French', 'basic English'],
    prayerFoodNeeds: 'Prefers a halal kitchen',
    memberSince: '2026-12-01',
    completedStays: 0,
  },
  {
    id: 'member-maryam',
    firstName: 'Maryam',
    photo: '/images/host-maryam.jpg',
    contact: 'maryam@example.com',
    roles: ['host'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-11-12',
    birthDate: '1994-09-21',
    city: 'Istanbul',
    bio: 'I teach primary school and love having guests for a season.',
    languages: ['Arabic', 'Turkish'],
    memberSince: '2026-10-20',
    completedStays: 0,
    hostingNote: 'Hosts for income and reward',
  },
  {
    id: 'member-zeynep',
    firstName: 'Zeynep',
    contact: '+905550000001',
    roles: ['host'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-11-12',
    birthDate: '1988-02-03',
    city: 'Istanbul',
    bio: 'Mother of two. Our spare room is yours for the reward.',
    languages: ['Turkish', 'some English'],
    memberSince: '2026-11-01',
    completedStays: 0,
    hostingNote: 'Hosts for reward',
  },
  {
    id: 'member-hatice',
    firstName: 'Hatice',
    contact: 'hatice@example.com',
    roles: ['host'],
    tier: 'trusted',
    verification: 'verified',
    checkedOn: '2026-10-03',
    birthDate: '1979-07-11',
    city: 'Istanbul',
    bio: 'I run a small guesthouse for women near Sultanahmet.',
    languages: ['Arabic', 'English', 'Turkish'],
    memberSince: '2026-09-15',
    completedStays: 3,
    hostingNote: 'Hosts for income',
  },
  {
    id: 'member-sena',
    firstName: 'Sena',
    contact: '+905550000002',
    roles: ['host', 'traveler'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-11-12',
    birthDate: '1997-12-30',
    city: 'Istanbul',
    bio: 'Designer in Kadıköy. One calm cat lives here.',
    languages: ['Turkish', 'English'],
    memberSince: '2026-11-05',
    completedStays: 0,
    hostingNote: 'Hosts for income',
  },
];

/** The member every page treats as signed in. */
export const SIGNED_IN_MEMBER_ID = 'member-layla';

/** Sample passwords, keyed by contact. Mock only: real passwords are hashed (Phase 2). */
export const samplePasswords: Record<string, string> = {
  'layla@example.com': 'salam-istanbul',
};
