'use server';

import { revalidatePath } from 'next/cache';
import type { ReviewInput } from '@/lib/review-rules';
import { routes } from '@/lib/routes';
import type { ReviewSubjectKind } from '@/types/review';
import {
  deleteReview,
  editReview,
  replyToReview,
  submitReview,
  type ReplyResult,
  type ReviewChange,
  type WriteResult,
} from '../services/reviews';
import { getActingMember, getCurrentMember } from '../services/session';

function refresh() {
  revalidatePath(routes.accountReviews);
  revalidatePath(routes.hostingReviews);
}

export async function submitReviewAction(
  kind: ReviewSubjectKind,
  subjectId: string,
  aboutId: string,
  input: ReviewInput,
): Promise<WriteResult> {
  const result = await submitReview(
    await getActingMember(),
    kind,
    subjectId,
    aboutId,
    input,
    new Date(),
  );
  refresh();
  return result;
}

export async function editReviewAction(reviewId: string, input: ReviewInput): Promise<WriteResult> {
  const result = await editReview(await getActingMember(), reviewId, input, new Date());
  refresh();
  return result;
}

export async function deleteReviewAction(reviewId: string): Promise<ReviewChange> {
  const result = await deleteReview(await getCurrentMember(), reviewId, new Date());
  refresh();
  return result;
}

export async function replyAction(reviewId: string, text: string): Promise<ReplyResult> {
  const result = await replyToReview(await getActingMember(), reviewId, text, new Date());
  refresh();
  return result;
}
