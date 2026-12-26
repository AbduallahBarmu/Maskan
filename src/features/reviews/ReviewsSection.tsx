import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { getListingReviews, getReviewsAbout, summarise } from '@/server/services/reviews';
import { getViewer } from '@/server/services/session';
import { ReviewCard } from './ReviewCard';

/**
 * Published reviews, newest first, with the average. About a member (her profile), or
 * from guests of one listing. Reviews publish over time, so this renders per request.
 */
export async function ReviewsSection({
  about,
  listingId,
  headingLevel = 2,
  limit = 5,
  anonymous = false,
}: {
  about?: string;
  listingId?: string;
  headingLevel?: 2 | 3;
  limit?: number;
  /** For visitors without an account: no names of who wrote or replied (D-15). */
  anonymous?: boolean;
}) {
  await connection();
  const now = new Date();
  const viewerId = (await getViewer())?.id;
  const t = await getTranslations('reviews');
  const list = listingId
    ? await getListingReviews(listingId, now)
    : about
      ? await getReviewsAbout(about, now)
      : [];
  const { count, average } = summarise(list);
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section className="col-s" aria-labelledby="reviews-heading">
      <div className="between">
        <Heading className={headingLevel === 2 ? 'h4' : 'h3'} id="reviews-heading">
          {t('title')}
        </Heading>
        {average !== null && <span className="meta">{t('summary', { average, count })}</span>}
      </div>
      {count === 0 && <p className="muted">{t('noneYet')}</p>}
      {list.slice(0, limit).map((view) => (
        <ReviewCard
          key={view.review.id}
          view={view}
          anonymous={anonymous}
          reportable={view.review.authorId !== viewerId}
        />
      ))}
    </section>
  );
}
