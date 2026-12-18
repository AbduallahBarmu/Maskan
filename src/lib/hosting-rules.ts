import type { ListingDraft } from '@/types/hosting';
import type { Stay } from '@/types/stay';
import { isWaiting, overlaps } from './stay-rules';

/** A listing needs at least this many photos before it can be sent for review. */
export const MIN_PHOTOS = 5;
export const LISTING_STEPS = 6;
export const TITLE_MAX_LENGTH = 80;
/** Walking minutes to a masjid or a stop: whole minutes, up to two hours. Also a database check. */
export const MAX_WALK_MINUTES = 120;

/** Whether a walking time is left empty or is a whole number of minutes in range. */
export function validWalkMinutes(minutes: number | undefined): boolean {
  return (
    minutes === undefined ||
    (Number.isInteger(minutes) && minutes >= 0 && minutes <= MAX_WALK_MINUTES)
  );
}

export type DraftErrors = Partial<
  Record<
    | 'roomType'
    | 'bathroom'
    | 'womenOnly'
    | 'title'
    | 'description'
    | 'photos'
    | 'price'
    | 'why'
    | 'nights'
    | 'cancellation'
    | 'masjidMinutes'
    | 'transportMinutes',
    'required' | 'tooFew' | 'order' | 'tooLong' | 'range'
  >
>;

/** What each step needs before she can continue. Step 6 checks everything. */
export function validateStep(step: number, draft: ListingDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (step === 1 || step === 6) {
    if (!draft.roomType) errors.roomType = 'required';
    if (!draft.bathroom) errors.bathroom = 'required';
    if (!draft.womenOnly) errors.womenOnly = 'required';
    if (!draft.title.trim()) errors.title = 'required';
    else if (draft.title.trim().length > TITLE_MAX_LENGTH) errors.title = 'tooLong';
    if (!draft.description.trim()) errors.description = 'required';
  }
  if ((step === 2 || step === 6) && draft.photos.length < MIN_PHOTOS) errors.photos = 'tooFew';
  if (step === 3 || step === 6) {
    if (draft.free === undefined) errors.price = 'required';
    else if (!draft.free && !(draft.amount && draft.amount > 0)) errors.price = 'required';
    if (!draft.why) errors.why = 'required';
  }
  if ((step === 4 || step === 6) && (draft.minNights < 1 || draft.maxNights < draft.minNights)) {
    errors.nights = 'order';
  }
  if (step === 5 || step === 6) {
    if (!draft.cancellation) errors.cancellation = 'required';
    if (!validWalkMinutes(draft.masjidMinutes)) errors.masjidMinutes = 'range';
    if (!validWalkMinutes(draft.transportMinutes)) errors.transportMinutes = 'range';
  }
  return errors;
}

/** How many steps in a row are complete, for "Draft · 3 of 6 steps done". */
export function stepsComplete(draft: ListingDraft): number {
  let done = 0;
  for (let step = 1; step < LISTING_STEPS; step++) {
    if (Object.keys(validateStep(step, draft)).length > 0) break;
    done = step;
  }
  return done;
}

export function canSubmit(draft: ListingDraft): boolean {
  return Object.keys(validateStep(6, draft)).length === 0;
}

export function photosMissing(draft: Pick<ListingDraft, 'photos'>): number {
  return Math.max(0, MIN_PHOTOS - draft.photos.length);
}

export function emptyDraft(): ListingDraft {
  return {
    title: '',
    description: '',
    photos: [],
    period: 'night',
    currency: 'TRY',
    closedDates: [],
    minNights: 1,
    maxNights: 30,
    booking: 'request',
    whoMayAsk: 'verified',
    amenities: [],
    quietHours: '',
    guestHours: '',
    whoLivesHere: '',
    pets: 'none',
  };
}

/**
 * Accepting a request blocks its dates, so other waiting requests for the same
 * room and nights close at once (the guests are shown similar rooms).
 */
export function requestsClosedByAccepting(accepted: Stay, all: Stay[]): Stay[] {
  return all.filter(
    (other) =>
      other.id !== accepted.id &&
      other.listingId === accepted.listingId &&
      isWaiting(other.status) &&
      overlaps(other, accepted),
  );
}
