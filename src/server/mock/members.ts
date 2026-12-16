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
    contact: 'sena@example.com',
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
  {
    id: 'member-fatima',
    firstName: 'Fatima',
    contact: 'fatima@example.com',
    roles: ['traveler'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-11-20',
    birthDate: '2001-02-14',
    city: 'Istanbul',
    homeCity: 'Kuala Lumpur',
    bio: 'I am a nurse on a short course in Istanbul.',
    languages: ['Malay', 'English'],
    memberSince: '2026-11-01',
    completedStays: 0,
  },
  {
    id: 'member-aisha',
    firstName: 'Aisha',
    contact: 'aisha@example.com',
    roles: ['traveler'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-11-20',
    birthDate: '1997-07-03',
    city: 'Istanbul',
    homeCity: 'Cairo',
    bio: 'Architect visiting old mosques.',
    languages: ['Arabic', 'English'],
    memberSince: '2026-11-01',
    completedStays: 1,
  },
  {
    id: 'member-noor',
    firstName: 'Noor',
    contact: 'noor@example.com',
    roles: ['traveler'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-11-20',
    birthDate: '2003-11-23',
    city: 'Istanbul',
    homeCity: 'Amman',
    bio: 'Student, here for a language exchange.',
    languages: ['Arabic'],
    memberSince: '2026-11-01',
    completedStays: 0,
  },
  {
    id: 'member-sara',
    firstName: 'Sara',
    contact: 'sara@example.com',
    roles: ['traveler'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-11-20',
    birthDate: '1999-04-30',
    city: 'Istanbul',
    homeCity: 'Sarajevo',
    bio: 'I travel for work and like calm homes.',
    languages: ['Bosnian', 'English', 'Turkish'],
    memberSince: '2026-11-01',
    completedStays: 0,
  },
  {
    // Staff, not a member: she works in the admin console. Never shown in member lists.
    id: 'staff-admin',
    firstName: 'Nadia',
    contact: 'admin@example.com',
    roles: ['admin'],
    tier: 'verified',
    verification: 'verified',
    checkedOn: '2026-11-01',
    birthDate: '1990-02-14',
    city: 'Istanbul',
    bio: 'Maskan admin.',
    languages: ['Arabic', 'English', 'Turkish'],
    memberSince: '2026-11-01',
    completedStays: 0,
  },
];

/**
 * Test accounts for each kind of user, until real accounts exist (Phase 2). Sign in at
 * /sign-in with the contact and the password in samplePasswords below. What each may do
 * is in src/lib/permissions.ts and the plan (section 2.2 and D-36).
 */
export const TEST_ACCOUNTS = {
  guest: 'member-layla',
  host: 'member-maryam',
  both: 'member-sena',
  admin: 'staff-admin',
} as const;

/** Signs in when a code is sent to a contact with no sample account (sign up, mock). */
export const SIGNED_IN_MEMBER_ID = 'member-layla';

/** The sample host (the Host test account): she hosts the room Layla booked. */
export const HOSTING_MEMBER_ID = 'member-maryam';

/** Sample passwords, keyed by contact. Mock only: real passwords are hashed (Phase 2). */
export const samplePasswords: Record<string, string> = {
  'layla@example.com': 'salam-istanbul', // Guest
  'maryam@example.com': 'maskan-host', // Host
  'sena@example.com': 'maskan-both', // Both
  'admin@example.com': 'maskan-admin', // Admin
};
