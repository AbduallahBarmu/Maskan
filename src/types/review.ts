import type { Takedown } from './admin';

/** What a review is about: a stay, a travel plan or an event that has ended. */
export type ReviewSubjectKind = 'stay' | 'plan' | 'event';

export interface ReviewReply {
  text: string;
  at: string;
}

/**
 * A review one woman writes about another after they met through Maskan: a guest about
 * her host and the host about her guest, travel companions about each other, an
 * attendee about the organizer.
 */
export interface Review {
  id: string;
  subject: { kind: ReviewSubjectKind; id: string };
  authorId: string;
  aboutId: string;
  /** 1 to 5, 5 is best. */
  rating: number;
  /** Stays only: would she stay (or host her) again? */
  again?: boolean;
  text: string;
  createdAt: string;
  editedAt?: string;
  /** The reviewed woman may reply once, in public. */
  reply?: ReviewReply;
  /** The writer deleted it, within 48 hours. She cannot write another for this. */
  deleted?: boolean;
  /** A moderator removed it for breaking the rules. */
  removed?: boolean;
  /** Who removed it, when, and why in words the writer reads. */
  removal?: Takedown;
}
