import type { TripShare, TrustedContact } from '@/types/safety';
import { SIGNED_IN_MEMBER_ID } from '../db/sample/members';

/** Trusted contacts per member, and Trip Share links. Changed in place by the service. */
export const trustedContacts: Record<string, TrustedContact[]> = {
  [SIGNED_IN_MEMBER_ID]: [{ id: 'contact-1', name: 'Amina (sister)', contact: '+212 600 111 222' }],
};

export const tripShares: TripShare[] = [
  {
    // Layla's stay at Hatice's tomorrow is shared (shareWithContacts on the stay).
    token: 'tsh-7f3a9c',
    memberId: SIGNED_IN_MEMBER_ID,
    kind: 'stay',
    subjectId: 'stay-1071',
    createdAt: new Date().toISOString(),
  },
];
