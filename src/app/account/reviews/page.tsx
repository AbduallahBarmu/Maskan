import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SiteShell } from '@/components/SiteShell';
import { ReplyForm } from '@/features/reviews/ReplyForm';
import { ReviewCard } from '@/features/reviews/ReviewCard';
import { formatDayMonth } from '@/lib/listings';
import { routes } from '@/lib/routes';
import { getDecisionAppeal } from '@/server/services/reports';
import { getReviewsAbout, getSlotsToReview, getWrittenReviews } from '@/server/services/reviews';
import { getCurrentMember } from '@/server/services/session';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reviews');
  return { title: t('title') };
}

/** To write, written by her, and about her (with one reply each). */
async function Reviews() {
  await connection();
  const now = new Date();
  const member = await getCurrentMember();
  const t = await getTranslations('reviews');
  const [toReview, written, about] = await Promise.all([
    getSlotsToReview(member.id, now),
    getWrittenReviews(member.id, now),
    getReviewsAbout(member.id, now),
  ]);
  const appealed = new Set<string>();
  for (const { review } of written) {
    if (review.removed && (await getDecisionAppeal(member.id, 'review', review.id))) {
      appealed.add(review.id);
    }
  }
  return (
    <SiteShell activeTab="account">
      <main className="wrap main tight">
        <div className="narrow col">
          <h1 className="d2">{t('title')}</h1>

          <section className="card" aria-labelledby="to-review">
            <h2 className="h4" id="to-review">
              {t('toReview')}
            </h2>
            {toReview.length === 0 && <p className="muted">{t('toReviewNone')}</p>}
            {toReview.map((slot) => (
              <div key={`${slot.kind}-${slot.subjectId}-${slot.aboutId}`} className="li">
                <div className="col-s" style={{ gap: 0, flex: 1, minWidth: 180 }}>
                  <span className="strong">
                    {slot.kind === 'event' ? slot.title : slot.aboutName}
                  </span>
                  <span className="muted">
                    {t(`ended.${slot.kind}`, { date: formatDayMonth(slot.endDate) })} ·{' '}
                    {t('daysLeft', { count: slot.daysLeft })}
                  </span>
                </div>
                <Link
                  className="btn btn-teal btn-sm"
                  href={routes.writeReview(slot.kind, slot.subjectId, slot.aboutId)}
                  aria-label={t('writeLabel', {
                    name: slot.kind === 'event' ? slot.title : slot.aboutName,
                  })}
                >
                  {t('write')}
                </Link>
              </div>
            ))}
          </section>

          <h2 className="h4">{t('written')}</h2>
          {written.length === 0 && <p className="muted">{t('writtenNone')}</p>}
          {written.map((view) => (
            <ReviewCard
              key={view.review.id}
              view={view}
              reportable={false}
              actions={
                <>
                  <p className="meta">
                    {view.review.removed
                      ? t('removed')
                      : view.published
                        ? t('published')
                        : t('waiting', { name: view.aboutName })}
                  </p>
                  {view.review.removed ? (
                    <>
                      {view.removedReason && (
                        <p>{t('removedWhy', { reason: view.removedReason })}</p>
                      )}
                      <div>
                        <Link
                          className="btn btn-line btn-sm"
                          href={routes.reviewAppeal(view.review.id)}
                          aria-label={t(
                            appealed.has(view.review.id) ? 'yourAppealLabel' : 'appealLabel',
                            { name: view.aboutName },
                          )}
                        >
                          {t(appealed.has(view.review.id) ? 'yourAppeal' : 'appeal')}
                        </Link>
                      </div>
                    </>
                  ) : view.editHoursLeft > 0 ? (
                    <div>
                      <Link
                        className="btn btn-line btn-sm"
                        href={routes.writeReview(
                          view.review.subject.kind,
                          view.review.subject.id,
                          view.review.aboutId,
                        )}
                        aria-label={t('editLabel', { name: view.aboutName })}
                      >
                        {t('edit')}
                      </Link>{' '}
                      <span className="hint">{t('hoursLeft', { count: view.editHoursLeft })}</span>
                    </div>
                  ) : (
                    <p className="hint">{t('lockedHint')}</p>
                  )}
                </>
              }
            />
          ))}

          <h2 className="h4">{t('about')}</h2>
          {about.length === 0 && <p className="muted">{t('aboutNone')}</p>}
          {about.map((view) => (
            <ReviewCard
              key={view.review.id}
              view={view}
              actions={
                view.review.reply ? null : (
                  <ReplyForm reviewId={view.review.id} authorName={view.authorName} />
                )
              }
            />
          ))}
        </div>
      </main>
    </SiteShell>
  );
}

export default function ReviewsPage() {
  return (
    <Suspense fallback={<PageSkeleton activeTab="account" />}>
      <Reviews />
    </Suspense>
  );
}
