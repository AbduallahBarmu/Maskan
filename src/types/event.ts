export type EventCategory = 'walk' | 'study' | 'craft' | 'social';

/** Every event waits for a moderator; then they go live, are cancelled or finish. */
export type EventState = 'underReview' | 'rejected' | 'live' | 'cancelled' | 'finished';

export interface MaskanEvent {
  id: string;
  organizerId: string;
  title: string;
  description: string;
  city: string;
  /** Shown to everyone. */
  area: string;
  /** Shown only to women who are going, and to the organizer. */
  meetingPoint: string;
  date: string;
  startTime: string;
  endTime?: string;
  languages: string[];
  category: EventCategory;
  capacity: number;
  /** null: free. Paid events are paid to the organizer, never to Maskan. */
  price: number | null;
  /** She approves each woman, instead of anyone verified joining. */
  approval: boolean;
  state: EventState;
  rejectionReason?: string;
  /** The moderator who rejected it, so a different one answers an appeal. */
  rejectedBy?: string;
  /** The organizer's own pictures, by id: square for the card, wide for its page. */
  cardImage?: string;
  bannerImage?: string;
  createdAt: string;
}

export type RsvpStatus = 'requested' | 'going' | 'waitlist' | 'declined' | 'cancelled';

export interface Rsvp {
  eventId: string;
  memberId: string;
  status: RsvpStatus;
  at: string;
  checkedIn?: boolean;
  /** The date, time or meeting point changed after she said she is coming: is she still? */
  askStillComing?: boolean;
}

/** What she wants in each place: an uploaded picture's id, or null for none. */
export interface EventPictures {
  card?: string | null;
  banner?: string | null;
}

export interface EventInput {
  title: string;
  date: string;
  startTime: string;
  area: string;
  meetingPoint: string;
  capacity: number;
  price: number | null;
  approval: boolean;
  description: string;
  category: EventCategory;
  languages: string[];
  venueConfirmed: boolean;
  /** Left out: her pictures stay as they are. */
  pictures?: EventPictures;
}
