/**
 * Where a stay is in its life. `requested` and `question` wait for the host; the
 * others are settled. An unanswered request becomes `expired` when its clock runs out.
 */
export type StayStatus =
  | 'requested'
  | 'question'
  | 'confirmed'
  | 'completed'
  | 'declined'
  | 'expired'
  | 'withdrawn'
  | 'cancelledByGuest'
  | 'cancelledByHost'
  /** Staff deleted the listing: neither woman cancelled. */
  | 'cancelledByMaskan';

export interface HostQuestion {
  text: string;
  /** ISO timestamp. */
  askedAt: string;
  answer?: string;
}

/** A booking request or a confirmed stay, from the guest's side. */
export interface Stay {
  id: string;
  /** MSK-#### */
  reference: string;
  listingId: string;
  guestId: string;
  /** ISO dates. */
  checkIn: string;
  checkOut: string;
  guests: number;
  /** Her first message to the host. */
  message: string;
  status: StayStatus;
  /** Booked at once, without the host answering. */
  instant: boolean;
  /** ISO timestamps. */
  sentAt: string;
  /** When the host's time to answer runs out. Only while she waits. */
  expiresAt?: string;
  /** When the host accepted, or the instant booking went through. */
  confirmedAt?: string;
  /** Set once the clock has restarted, after a host question. It restarts only once. */
  clockRestarted?: boolean;
  question?: HostQuestion;
  arrivedAt?: string;
  /** When Maskan sent both women the day-before reminder; it is sent once. */
  remindedAt?: string;
  /** Host side. Never shown to the guest, who sees a kind standard message. */
  declineReason?: DeclineReason;
  hostCancelReason?: HostCancelReason;
  shareWithContacts: boolean;
  /**
   * The host reported her while the request waited: it is held, and the clock stopped with
   * `leftMs` to go, until a moderator closes the report. Never shown to the guest.
   */
  heldForReport?: { reportId: string; leftMs: number };
  /** A paid stay: when each side marked how she pays as agreed (ISO timestamps). */
  termsAgreed?: { guest?: string; host?: string };
}

export type DeclineReason = 'datesTaken' | 'tooLong' | 'notFit' | 'safety';
export type HostCancelReason = 'ill' | 'unavailable' | 'safety';
