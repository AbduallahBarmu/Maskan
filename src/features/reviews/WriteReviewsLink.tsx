import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { routes } from '@/lib/routes';
import type { ReviewSubjectKind } from '@/types/review';
import { getSlotsToReview } from '@/server/services/reviews';

/**
 * After a plan or an event ends: a link to review the women she met through it.
 * One woman opens her review straight away; several open her reviews list.
 * Nothing shows when she has none left to write.
 */
export async function WriteReviewsLink({
  memberId,
  kind,
  subjectId,
  now,
}: {
  memberId: string;
  kind: ReviewSubjectKind;
  subjectId: string;
  now: Date;
}) {
  if (!memberId) return null;
  const slots = (await getSlotsToReview(memberId, now)).filter(
    (s) => s.kind === kind && s.subjectId === subjectId,
  );
  if (slots.length === 0) return null;
  const t = await getTranslations('reviews');
  const [only] = slots;
  const href =
    slots.length === 1 && only
      ? routes.writeReview(only.kind, only.subjectId, only.aboutId)
      : routes.accountReviews;
  return (
    <div>
      <Link className="btn btn-teal" href={href}>
        {slots.length === 1 && only
          ? t('writeFor', { name: only.aboutName })
          : t('writeCount', { count: slots.length })}
      </Link>
    </div>
  );
}
