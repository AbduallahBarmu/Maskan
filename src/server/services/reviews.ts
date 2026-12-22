import 'server-only';
import {
  containsPrivateDetails,
  daysLeft,
  editHoursLeft,
  isPublished,
  REPLY_MAX_LENGTH,
  reviewWindow,
  validateReview,
  type ReviewErrors,
  type ReviewInput,
  type WindowState,
} from '@/lib/review-rules';
import { ratingOf, type Rating } from '@/lib/member-stats';
import type { Member } from '@/types/member';
import type { Review, ReviewSubjectKind } from '@/types/review';
import type { MaskanEvent } from '@/types/event';
import type { Listing } from '@/types/listing';
import type { TravelPlan } from '@/types/plan';
import type { Stay } from '@/types/stay';
import { eventStore } from '../store/events';
import { listingStore } from '../store/listings';
import { planStore } from '../store/plans';
import { reviewStore } from '../store/reviews';
import { memberStore } from '../store/members';
import { stayStore } from '../store/stays';
import { getAllListings } from './listings';
import { memberMay } from './member-permissions';

export const FORMER_MEMBER = 'Former member';

/**
 * Two-way reviews (Stage 1.7). A guest and her host review each other after a stay, and
 * travel companions after a plan; an attendee reviews the organizer after an event.
 * Hidden until both have written or 14 days pass.
 */

/** Something she can review: one person, met through one stay, plan or event. */
export interface ReviewSlot {
  kind: ReviewSubjectKind;
  subjectId: string;
  aboutId: string;
  aboutName: string;
  /** Room title, route or event title. */
  title: string;
  /** ISO day it ended. */
  endDate: string;
  /** Her side of a stay: she was the guest or the host. */
  role?: 'guest' | 'host';
  /** Does the other one review her back? Then both publish together. */
  twoWay: boolean;
  window: WindowState;
  daysLeft: number;
  /** Her review for it, if she wrote one (or deleted one). */
  mine?: Review;
}

/** A deleted member's reviews stay, unsigned. */
async function namer(ids: Iterable<string>): Promise<(id: string) => string> {
  const found = await memberStore().getMany(ids);
  return (id) => {
    const member = found.get(id);
    return member?.deletedAt ? FORMER_MEMBER : (member?.firstName ?? '');
  };
}

/** The stays, rooms, plans and events reviews are about, read once per request. */
interface Context {
  stays: Stay[];
  listings: Listing[];
  plans: TravelPlan[];
  events: MaskanEvent[];
  reviews: Review[];
}

async function context(): Promise<Context> {
  const [stays, listings, plans, events, reviews] = await Promise.all([
    stayStore().all(),
    getAllListings(),
    planStore().all(),
    eventStore().all(),
    reviewStore().all(),
  ]);
  return { stays, listings, plans, events, reviews };
}

/** Everyone she met and can review, in any window state. */
async function allSlots(memberId: string, now: Date): Promise<ReviewSlot[]> {
  const { stays, listings, plans, events, reviews } = await context();
  const went = new Set(
    (await eventStore().rsvpsOf(memberId))
      .filter((r) => r.status === 'going' && r.checkedIn)
      .map((r) => r.eventId),
  );
  const slots: Omit<ReviewSlot, 'window' | 'daysLeft' | 'mine' | 'aboutName'>[] = [];
  for (const stay of stays) {
    if (stay.status !== 'completed') continue;
    const listing = listings.find((l) => l.id === stay.listingId);
    if (!listing) continue;
    const common = { kind: 'stay' as const, subjectId: stay.id, title: listing.title };
    if (stay.guestId === memberId) {
      slots.push({
        ...common,
        aboutId: listing.host.memberId,
        endDate: stay.checkOut,
        role: 'guest',
        twoWay: true,
      });
    } else if (listing.host.memberId === memberId) {
      slots.push({
        ...common,
        aboutId: stay.guestId,
        endDate: stay.checkOut,
        role: 'host',
        twoWay: true,
      });
    }
  }
  for (const plan of plans) {
    if (plan.cancelled || plan.state === 'rejected') continue;
    const inPlan = plan.members.filter((m) => m.status === 'accepted').map((m) => m.memberId);
    const common = {
      kind: 'plan' as const,
      subjectId: plan.id,
      title: plan.route.join(' → '),
      endDate: plan.endDate,
      twoWay: true,
    };
    if (plan.posterId === memberId) {
      for (const other of inPlan) slots.push({ ...common, aboutId: other });
    } else if (inPlan.includes(memberId)) {
      slots.push({ ...common, aboutId: plan.posterId });
    }
  }
  for (const event of events) {
    if (event.state !== 'finished' || event.organizerId === memberId) continue;
    if (went.has(event.id)) {
      slots.push({
        kind: 'event',
        subjectId: event.id,
        aboutId: event.organizerId,
        title: event.title,
        endDate: event.date,
        twoWay: false,
      });
    }
  }
  const nameOf = await namer(slots.map((slot) => slot.aboutId));
  return slots.map((slot) => ({
    ...slot,
    aboutName: nameOf(slot.aboutId),
    window: reviewWindow(slot.endDate, now),
    daysLeft: daysLeft(slot.endDate, now),
    mine: reviews.find(
      (r) =>
        r.authorId === memberId &&
        r.aboutId === slot.aboutId &&
        r.subject.kind === slot.kind &&
        r.subject.id === slot.subjectId,
    ),
  }));
}

/** Waiting for her review: the window is open and she has not written one. */
export async function getSlotsToReview(memberId: string, now: Date): Promise<ReviewSlot[]> {
  return (await allSlots(memberId, now))
    .filter((s) => s.window === 'open' && !s.mine)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

/** One slot, for the write page; null if she never met this person through it. */
export async function getSlot(
  memberId: string,
  kind: ReviewSubjectKind,
  subjectId: string,
  aboutId: string,
  now: Date,
): Promise<ReviewSlot | null> {
  return (
    (await allSlots(memberId, now)).find(
      (s) => s.kind === kind && s.subjectId === subjectId && s.aboutId === aboutId,
    ) ?? null
  );
}

/**
 * A stay that has not ended yet, for "Not yet: you can review after check out".
 * True when she is the guest or host of a stay that is still to come or under way.
 */
export async function isFutureStay(memberId: string, stayId: string, now: Date): Promise<boolean> {
  const stay = await stayStore().get(stayId);
  if (!stay || stay.status !== 'confirmed') return false;
  const host = (await listingStore().get(stay.listingId))?.host.hostId;
  if (stay.guestId !== memberId && host !== memberId) return false;
  return reviewWindow(stay.checkOut, now) === 'tooEarly';
}

/** When it ended and whether the other side reviews back, for publishing. */
function subjectInfo(review: Review, ctx: Context): { endDate: string; twoWay: boolean } | null {
  const { kind, id } = review.subject;
  if (kind === 'stay') {
    const stay = ctx.stays.find((s) => s.id === id);
    return stay ? { endDate: stay.checkOut, twoWay: true } : null;
  }
  if (kind === 'plan') {
    const plan = ctx.plans.find((p) => p.id === id);
    return plan ? { endDate: plan.endDate, twoWay: true } : null;
  }
  const event = ctx.events.find((e) => e.id === id);
  return event ? { endDate: event.date, twoWay: false } : null;
}

/** The other side's review of the same meeting, if written. */
function answerTo(review: Review, ctx: Context): Review | undefined {
  return ctx.reviews.find(
    (r) =>
      r.authorId === review.aboutId &&
      r.aboutId === review.authorId &&
      r.subject.kind === review.subject.kind &&
      r.subject.id === review.subject.id &&
      // One that staff removed was still written: the answer to it stays as it is.
      !r.deleted,
  );
}

function published(review: Review, now: Date, ctx: Context): boolean {
  const info = subjectInfo(review, ctx);
  return !!info && isPublished(review, answerTo(review, ctx), info.endDate, info.twoWay, now);
}

export interface ReviewView {
  review: Review;
  authorName: string;
  aboutName: string;
  /** "Stayed Jan to Mar", the room, route or event. */
  title: string;
  published: boolean;
  /** Hours left for the writer to edit or delete; 0 once locked. */
  editHoursLeft: number;
  /** For stays: was the writer the guest or the host. */
  authorRole?: 'guest' | 'host';
  /** Staff removed it: why, for its writer. */
  removedReason?: string;
}

function titleOf(review: Review, ctx: Context): string {
  const { kind, id } = review.subject;
  if (kind === 'stay') {
    const stay = ctx.stays.find((s) => s.id === id);
    return ctx.listings.find((l) => l.id === stay?.listingId)?.title ?? '';
  }
  if (kind === 'plan') return ctx.plans.find((p) => p.id === id)?.route.join(' → ') ?? '';
  return ctx.events.find((e) => e.id === id)?.title ?? '';
}

function view(stored: Review, now: Date, nameOf: (id: string) => string, ctx: Context): ReviewView {
  // Members never learn who on the staff removed it.
  const { removal, ...review } = stored;
  return {
    review,
    removedReason: removal?.reason,
    authorName: nameOf(review.authorId),
    aboutName: nameOf(review.aboutId),
    title: titleOf(review, ctx),
    published: published(review, now, ctx),
    editHoursLeft: editHoursLeft(review, now),
    authorRole:
      review.subject.kind === 'stay'
        ? ctx.stays.find((s) => s.id === review.subject.id)?.guestId === review.authorId
          ? 'guest'
          : 'host'
        : undefined,
  };
}

async function views(list: Review[], now: Date, ctx?: Context): Promise<ReviewView[]> {
  const nameOf = await namer(list.flatMap((r) => [r.authorId, r.aboutId]));
  const loaded = ctx ?? (await context());
  return list.map((r) => view(r, now, nameOf, loaded));
}

/** Any reviews, newest first, for the console (./admin/reviews.ts). */
export async function getReviewViews(
  keep: (review: Review) => boolean,
  now: Date,
): Promise<ReviewView[]> {
  const ctx = await context();
  return views(ctx.reviews.filter(keep).sort(newestFirst), now, ctx);
}

const newestFirst = (a: Review, b: Review) => b.createdAt.localeCompare(a.createdAt);

/** Reviews she wrote and did not delete, published or still waiting for the other side. */
export async function getWrittenReviews(memberId: string, now: Date): Promise<ReviewView[]> {
  const ctx = await context();
  const found = ctx.reviews.filter((r) => r.authorId === memberId && !r.deleted).sort(newestFirst);
  return views(found, now, ctx);
}

/** Published reviews about her, for her profile, her listing and her account. */
export async function getReviewsAbout(memberId: string, now: Date): Promise<ReviewView[]> {
  const ctx = await context();
  const found = ctx.reviews
    .filter((r) => r.aboutId === memberId && published(r, now, ctx))
    .sort(newestFirst);
  return views(found, now, ctx);
}

/** Published reviews from guests who stayed at a listing. */
export async function getListingReviews(listingId: string, now: Date): Promise<ReviewView[]> {
  const ctx = await context();
  const host = ctx.listings.find((l) => l.id === listingId)?.host.memberId;
  const stayIds = new Set(ctx.stays.filter((s) => s.listingId === listingId).map((s) => s.id));
  const found = ctx.reviews
    .filter(
      (r) =>
        r.subject.kind === 'stay' &&
        stayIds.has(r.subject.id) &&
        r.aboutId === host &&
        published(r, now, ctx),
    )
    .sort(newestFirst);
  return views(found, now, ctx);
}

export async function getReviewForAuthor(
  memberId: string,
  reviewId: string,
  now: Date,
): Promise<ReviewView | null> {
  const review = await reviewStore().get(reviewId);
  if (!review || review.authorId !== memberId || review.deleted) return null;
  return (await views([review], now))[0];
}

export type WriteResult =
  | { ok: true; id: string }
  | { ok: false; reason: 'notFound' | 'tooEarly' | 'closed' | 'already' | 'locked' | 'turnedOff' }
  | { ok: false; reason: 'invalid'; errors: ReviewErrors };

export async function submitReview(
  author: Member,
  kind: ReviewSubjectKind,
  subjectId: string,
  aboutId: string,
  input: ReviewInput,
  now: Date,
): Promise<WriteResult> {
  const slot = await getSlot(author.id, kind, subjectId, aboutId, now);
  if (!slot) return { ok: false, reason: 'notFound' };
  if (slot.window !== 'open') return { ok: false, reason: slot.window };
  // A deleted review still counts: she cannot write another for this meeting.
  if (slot.mine) return { ok: false, reason: 'already' };
  if (!(await memberMay(author, 'writeReviews'))) return { ok: false, reason: 'turnedOff' };
  const errors = validateReview(input, kind === 'stay');
  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
  const id = crypto.randomUUID();
  await reviewStore().insert({
    id,
    subject: { kind, id: subjectId },
    authorId: author.id,
    aboutId,
    rating: input.rating!,
    again: kind === 'stay' ? !!input.again : undefined,
    text: input.text.trim(),
    createdAt: now.toISOString(),
  });
  return { ok: true, id };
}

export async function editReview(
  author: Member,
  reviewId: string,
  input: ReviewInput,
  now: Date,
): Promise<WriteResult> {
  const review = await reviewStore().get(reviewId);
  if (!review || review.authorId !== author.id || review.deleted) {
    return { ok: false, reason: 'notFound' };
  }
  if (editHoursLeft(review, now) === 0) return { ok: false, reason: 'locked' };
  const errors = validateReview(input, review.subject.kind === 'stay');
  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
  review.rating = input.rating!;
  if (review.subject.kind === 'stay') review.again = !!input.again;
  review.text = input.text.trim();
  review.editedAt = now.toISOString();
  await reviewStore().save(review);
  return { ok: true, id: review.id };
}

export type ReviewChange = { ok: true } | { ok: false; reason: 'notFound' | 'locked' };

/** The writer may delete within 48 hours (design proposal). It disappears for everyone. */
export async function deleteReview(
  author: Member,
  reviewId: string,
  now: Date,
): Promise<ReviewChange> {
  const review = await reviewStore().get(reviewId);
  if (!review || review.authorId !== author.id || review.deleted) {
    return { ok: false, reason: 'notFound' };
  }
  if (editHoursLeft(review, now) === 0) return { ok: false, reason: 'locked' };
  review.deleted = true;
  await reviewStore().save(review);
  return { ok: true };
}

export type ReplyResult =
  { ok: true } | { ok: false; reason: 'notFound' | 'already' | 'empty' | 'tooLong' | 'private' };

/** The reviewed woman replies once, in public. Be kind and factual. */
export async function replyToReview(
  member: Member,
  reviewId: string,
  text: string,
  now: Date,
): Promise<ReplyResult> {
  const review = await reviewStore().get(reviewId);
  if (!review || review.aboutId !== member.id || !published(review, now, await context())) {
    return { ok: false, reason: 'notFound' };
  }
  if (review.reply) return { ok: false, reason: 'already' };
  const trimmed = text.trim();
  if (!trimmed) return { ok: false, reason: 'empty' };
  if (trimmed.length > REPLY_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  if (containsPrivateDetails(trimmed)) return { ok: false, reason: 'private' };
  review.reply = { text: trimmed, at: now.toISOString() };
  await reviewStore().save(review);
  return { ok: true };
}

/** Who a rating is about her as: host or guest of a stay, plan companion, event organizer. */
export type RatingRole = 'host' | 'guest' | 'companion' | 'organizer';

export interface Ratings {
  /** From guests who stayed in this room, about its host. */
  listing(listingId: string): Rating;
  about(memberId: string, as: RatingRole): Rating;
}

/** Ratings from published reviews, read once: for cards, profiles, plans and events. */
export async function getRatings(now: Date): Promise<Ratings> {
  const ctx = await context();
  const stayOf = new Map(ctx.stays.map((s) => [s.id, s]));
  const hostOf = new Map(ctx.listings.map((l) => [l.id, l.host.memberId]));
  const shown = ctx.reviews.filter((r) => published(r, now, ctx));
  const role = (r: Review): RatingRole => {
    if (r.subject.kind === 'plan') return 'companion';
    if (r.subject.kind === 'event') return 'organizer';
    return stayOf.get(r.subject.id)?.guestId === r.aboutId ? 'guest' : 'host';
  };
  return {
    listing(listingId) {
      const host = hostOf.get(listingId);
      return ratingOf(
        shown
          .filter(
            (r) =>
              r.subject.kind === 'stay' &&
              r.aboutId === host &&
              stayOf.get(r.subject.id)?.listingId === listingId,
          )
          .map((r) => r.rating),
      );
    },
    about(memberId, as) {
      return ratingOf(
        shown.filter((r) => r.aboutId === memberId && role(r) === as).map((r) => r.rating),
      );
    },
  };
}

/** Average rating and count, for a profile or listing summary. */
export function summarise(list: ReviewView[]): Rating {
  return ratingOf(list.map((v) => v.review.rating));
}
